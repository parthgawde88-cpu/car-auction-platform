import prisma from "../config/prisma.js";
import { AppError } from "../utils/errors.js";
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
  maskAccountNumber,
} from "../utils/encryption.js";
import {
  REQUIRED_SHOWROOM_DOCUMENT_TYPES,
  validateBigIntId,
  validateRejectionReason,
  validateShowroomApplicationInput,
} from "../utils/showroomValidators.js";
import {
  recordActivityLog,
  serializeActivityLog,
} from "./activityLog.service.js";

const SHOWROOM_DETAIL_INCLUDE = {
  users: {
    select: {
      id: true,
      full_name: true,
      phone: true,
      user_type: true,
      status: true,
    },
  },
  showroom_documents: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      document_type: true,
      document_url: true,
      uploaded_at: true,
      verified: true,
      verified_at: true,
    },
  },
  bank_accounts: {
    select: {
      id: true,
      account_holder_name: true,
      bank_name: true,
      account_number_encrypted: true,
      ifsc_code: true,
      upi_id: true,
      is_default: true,
      created_at: true,
    },
  },
  showroom_members: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      user_id: true,
      role: true,
      status: true,
      joined_at: true,
      users: {
        select: {
          id: true,
          full_name: true,
          phone: true,
        },
      },
    },
  },
  activity_logs: {
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      id: true,
      actor_user_id: true,
      action: true,
      entity_type: true,
      entity_id: true,
      details: true,
      created_at: true,
      users: {
        select: {
          id: true,
          full_name: true,
          user_type: true,
        },
      },
    },
  },
};

function formatSafeBankAccount(bankAccount) {
  if (!bankAccount) {
    return null;
  }

  let accountNumberMasked = "****";
  try {
    const plain = decryptSensitiveValue(bankAccount.account_number_encrypted);
    accountNumberMasked = maskAccountNumber(plain);
  } catch {
    accountNumberMasked = "****";
  }

  return {
    id: String(bankAccount.id),
    accountHolderName: bankAccount.account_holder_name,
    bankName: bankAccount.bank_name,
    accountNumberMasked,
    ifscCode: bankAccount.ifsc_code,
    upiId: bankAccount.upi_id,
    isDefault: bankAccount.is_default,
    createdAt: bankAccount.created_at,
  };
}

function serializeShowroomDocument(doc) {
  return {
    id: String(doc.id),
    showroomId: doc.showroom_id !== undefined ? String(doc.showroom_id) : undefined,
    documentType: doc.document_type,
    documentUrl: doc.document_url,
    uploadedAt: doc.uploaded_at,
    verified: doc.verified,
    verifiedAt: doc.verified_at,
  };
}

function serializeShowroom(showroom, { includeActivity = false, includeMembers = false } = {}) {
  const result = {
    id: String(showroom.id),
    showroomName: showroom.showroom_name,
    ownerUserId: String(showroom.owner_user_id),
    phone: showroom.phone,
    email: showroom.email,
    address: showroom.address,
    city: showroom.city,
    state: showroom.state,
    pinCode: showroom.pin_code,
    status: showroom.status,
    approvedAt: showroom.approved_at,
    rejectionReason: showroom.rejection_reason,
    rejectedAt: showroom.rejected_at,
    reviewedAt: showroom.reviewed_at,
    createdAt: showroom.created_at,
    updatedAt: showroom.updated_at,
  };

  if (showroom.users) {
    result.applicant = {
      id: String(showroom.users.id),
      fullName: showroom.users.full_name,
      phone: showroom.users.phone,
      userType: showroom.users.user_type,
      status: showroom.users.status,
    };
  }

  if (Array.isArray(showroom.showroom_documents)) {
    result.documents = showroom.showroom_documents.map((doc) =>
      serializeShowroomDocument(doc)
    );
  }

  if ("bank_accounts" in showroom) {
    result.bankAccount = formatSafeBankAccount(showroom.bank_accounts);
  }

  if (includeMembers && Array.isArray(showroom.showroom_members)) {
    result.members = showroom.showroom_members.map((member) => ({
      id: String(member.id),
      userId: String(member.user_id),
      role: member.role,
      status: member.status,
      joinedAt: member.joined_at,
      user: member.users
        ? {
            id: String(member.users.id),
            fullName: member.users.full_name,
            phone: member.users.phone,
          }
        : null,
    }));
  }

  if (includeActivity && Array.isArray(showroom.activity_logs)) {
    result.activityLogs = showroom.activity_logs.map((log) =>
      serializeActivityLog(log)
    );
  }

  return result;
}

/**
 * Submits a new PENDING showroom application for an authenticated BUYER.
 */
export async function submitShowroomApplication({ userId, payload }) {
  const input = validateShowroomApplicationInput(payload);
  const ownerId = BigInt(userId);
  const now = new Date();

  const createdShowroom = await prisma.$transaction(async (tx) => {
    // Serialize concurrent application attempts from the same buyer
    const lockedUsers = await tx.$queryRaw`
      SELECT id
      FROM public.users
      WHERE id = ${ownerId}
      FOR UPDATE
    `;

    if (lockedUsers.length === 0) {
      throw new AppError("Active applicant account not found.", 403);
    }

    const applicant = await tx.users.findUnique({
      where: { id: ownerId },
      select: {
        id: true,
        full_name: true,
        user_type: true,
        status: true,
        showroom_members: {
          select: { id: true, showroom_id: true },
        },
      },
    });

    if (!applicant || applicant.status !== "ACTIVE") {
      throw new AppError("Active applicant account not found.", 403);
    }

    if (applicant.user_type !== "BUYER") {
      throw new AppError(
        "Only buyers can submit a showroom registration application.",
        403
      );
    }

    if (applicant.showroom_members) {
      throw new AppError(
        "User is already linked to a showroom and cannot register another.",
        409
      );
    }

    const existingActive = await tx.showrooms.findFirst({
      where: {
        owner_user_id: ownerId,
        status: { in: ["PENDING", "APPROVED"] },
      },
      select: { id: true, status: true },
    });

    if (existingActive) {
      const msg =
        existingActive.status === "PENDING"
          ? "You already have a pending showroom application awaiting review."
          : "You already own an approved showroom.";
      throw new AppError(msg, 409);
    }

    const showroom = await tx.showrooms.create({
      data: {
        showroom_name: input.showroomName,
        owner_user_id: ownerId,
        phone: input.phone,
        email: input.email,
        address: input.address,
        city: input.city,
        state: input.state,
        pin_code: input.pinCode,
        status: "PENDING",
        created_at: now,
        updated_at: now,
      },
    });

    await tx.showroom_documents.createMany({
      data: input.documents.map((doc) => ({
        showroom_id: showroom.id,
        document_type: doc.documentType,
        document_url: doc.documentUrl,
        verified: false,
        uploaded_at: now,
      })),
    });

    if (input.bankAccount) {
      await tx.bank_accounts.create({
        data: {
          showroom_id: showroom.id,
          user_id: null,
          account_holder_name: input.bankAccount.accountHolderName,
          bank_name: input.bankAccount.bankName,
          account_number_encrypted: encryptSensitiveValue(
            input.bankAccount.accountNumber
          ),
          ifsc_code: input.bankAccount.ifscCode,
          upi_id: input.bankAccount.upiId,
          is_default: true,
          created_at: now,
        },
      });
    }

    await recordActivityLog(tx, {
      showroomId: showroom.id,
      actorUserId: ownerId,
      actorSnapshot: {
        fullName: applicant.full_name,
        userType: applicant.user_type,
        role: applicant.user_type,
      },
      action: "SHOWROOM_APPLICATION_SUBMITTED",
      entityType: "SHOWROOM",
      entityId: showroom.id,
      details: {
        showroomName: showroom.showroom_name,
        city: showroom.city,
        state: showroom.state,
        pinCode: showroom.pin_code,
        documentCount: input.documents.length,
      },
      createdAt: now,
    });

    return tx.showrooms.findUnique({
      where: { id: showroom.id },
      include: {
        users: SHOWROOM_DETAIL_INCLUDE.users,
        showroom_documents: SHOWROOM_DETAIL_INCLUDE.showroom_documents,
        bank_accounts: SHOWROOM_DETAIL_INCLUDE.bank_accounts,
      },
    });
  });

  return serializeShowroom(createdShowroom);
}

/**
 * Retrieves the authenticated applicant's latest showroom application and history.
 */
export async function getMyShowroomApplications({ userId }) {
  const ownerId = BigInt(userId);

  const applications = await prisma.showrooms.findMany({
    where: { owner_user_id: ownerId },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    include: {
      showroom_documents: SHOWROOM_DETAIL_INCLUDE.showroom_documents,
      bank_accounts: SHOWROOM_DETAIL_INCLUDE.bank_accounts,
    },
  });

  if (applications.length === 0) {
    throw new AppError(
      "You have not submitted any showroom application yet.",
      404
    );
  }

  const serialized = applications.map((item) => serializeShowroom(item));
  return {
    latestApplication: serialized[0],
    applications: serialized,
  };
}

/**
 * Retrieves approved showroom details for an authorized active showroom member.
 */
export async function getApprovedShowroomForMember({ showroomId }) {
  const id = BigInt(showroomId);

  const showroom = await prisma.showrooms.findUnique({
    where: { id },
    include: {
      users: SHOWROOM_DETAIL_INCLUDE.users,
      showroom_documents: SHOWROOM_DETAIL_INCLUDE.showroom_documents,
      bank_accounts: SHOWROOM_DETAIL_INCLUDE.bank_accounts,
      showroom_members: SHOWROOM_DETAIL_INCLUDE.showroom_members,
    },
  });

  if (!showroom) {
    throw new AppError("Showroom not found.", 404);
  }

  if (showroom.status !== "APPROVED") {
    throw new AppError(
      "Only approved showrooms can access operational showroom details.",
      403
    );
  }

  return serializeShowroom(showroom, { includeMembers: true });
}

/**
 * Lists all pending showroom applications for PLATFORM_ADMIN review.
 */
export async function listPendingShowroomApplications() {
  const pending = await prisma.showrooms.findMany({
    where: { status: "PENDING" },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    include: {
      users: SHOWROOM_DETAIL_INCLUDE.users,
      showroom_documents: SHOWROOM_DETAIL_INCLUDE.showroom_documents,
    },
  });

  return pending.map((item) => serializeShowroom(item));
}

/**
 * Fetches full details of a showroom application for PLATFORM_ADMIN review.
 */
export async function getShowroomApplicationDetails({ rawShowroomId }) {
  const showroomId = validateBigIntId(rawShowroomId, "showroomId");

  const showroom = await prisma.showrooms.findUnique({
    where: { id: showroomId },
    include: SHOWROOM_DETAIL_INCLUDE,
  });

  if (!showroom) {
    throw new AppError("Showroom application not found.", 404);
  }

  return serializeShowroom(showroom, {
    includeActivity: true,
    includeMembers: true,
  });
}

/**
 * Acquires a PostgreSQL FOR UPDATE row lock on a showroom and verifies it is PENDING.
 */
async function lockPendingShowroom(tx, showroomId, actionDescription) {
  const lockedRows = await tx.$queryRaw`
    SELECT id, status::text AS status
    FROM public.showrooms
    WHERE id = ${showroomId}
    FOR UPDATE
  `;

  if (lockedRows.length === 0) {
    throw new AppError("Showroom application not found.", 404);
  }

  if (lockedRows[0].status !== "PENDING") {
    throw new AppError(
      `Only PENDING showroom applications can ${actionDescription} (current status: ${lockedRows[0].status}).`,
      409
    );
  }
}

/**
 * Individually verifies a showroom document belonging to the specified PENDING showroom.
 */
export async function verifyShowroomDocument({
  rawShowroomId,
  rawDocumentId,
  adminUserId,
}) {
  const showroomId = validateBigIntId(rawShowroomId, "showroomId");
  const documentId = validateBigIntId(rawDocumentId, "documentId");
  const actorId = BigInt(adminUserId);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await lockPendingShowroom(tx, showroomId, "have documents verified");

    const document = await tx.showroom_documents.findUnique({
      where: { id: documentId },
    });

    if (!document) {
      throw new AppError("Showroom document not found.", 404);
    }

    if (document.showroom_id !== showroomId) {
      throw new AppError(
        "Document does not belong to the specified showroom.",
        404
      );
    }

    if (document.verified) {
      return {
        alreadyVerified: true,
        document: serializeShowroomDocument(document),
      };
    }

    const updatedDoc = await tx.showroom_documents.update({
      where: { id: documentId },
      data: {
        verified: true,
        verified_at: now,
      },
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "SHOWROOM_DOCUMENT_VERIFIED",
      entityType: "SHOWROOM_DOCUMENT",
      entityId: documentId,
      details: {
        showroomId: String(showroomId),
        documentId: String(documentId),
        documentType: updatedDoc.document_type,
        verifiedByAdminId: String(actorId),
      },
      createdAt: now,
    });

    return {
      alreadyVerified: false,
      document: serializeShowroomDocument(updatedDoc),
    };
  });
}

/**
 * Approves a PENDING showroom application in one atomic transaction:
 * - requires all REQUIRED_SHOWROOM_DOCUMENT_TYPES to exist and be individually verified
 * - sets showroom status to APPROVED, approved_at, reviewed_at
 * - converts applicant users.user_type from BUYER to STAFF
 * - creates showroom_members row (role OWNER, status ACTIVE)
 * - records admin action in activity_logs
 */
export async function approveShowroomApplication({ rawShowroomId, adminUserId }) {
  const showroomId = validateBigIntId(rawShowroomId, "showroomId");
  const actorId = BigInt(adminUserId);
  const now = new Date();

  try {
    const approved = await prisma.$transaction(async (tx) => {
      await lockPendingShowroom(tx, showroomId, "be approved");

      const showroom = await tx.showrooms.findUnique({
        where: { id: showroomId },
        include: {
          showroom_documents: {
            select: {
              id: true,
              document_type: true,
              verified: true,
            },
          },
          users: {
            select: {
              id: true,
              user_type: true,
              status: true,
              showroom_members: {
                select: { id: true, showroom_id: true },
              },
            },
          },
        },
      });

      if (!showroom) {
        throw new AppError("Showroom application not found.", 404);
      }

      const docs = showroom.showroom_documents || [];
      const missingTypes = REQUIRED_SHOWROOM_DOCUMENT_TYPES.filter(
        (requiredType) => !docs.some((doc) => doc.document_type === requiredType)
      );

      if (missingTypes.length > 0) {
        throw new AppError(
          `Cannot approve showroom: missing required document(s): ${missingTypes.join(", ")}.`,
          400
        );
      }

      const unverifiedTypes = REQUIRED_SHOWROOM_DOCUMENT_TYPES.filter(
        (requiredType) => {
          const matchingDocs = docs.filter(
            (doc) => doc.document_type === requiredType
          );
          return (
            matchingDocs.length === 0 ||
            matchingDocs.some((doc) => !doc.verified)
          );
        }
      );

      if (unverifiedTypes.length > 0) {
        throw new AppError(
          `Cannot approve showroom: required document(s) must be individually verified before approval: ${unverifiedTypes.join(", ")}.`,
          409
        );
      }

      if (!showroom.users || showroom.users.status !== "ACTIVE") {
        throw new AppError(
          "Applicant user account is missing or not active.",
          409
        );
      }

      if (showroom.users.showroom_members) {
        throw new AppError(
          "Applicant is already linked to another showroom via showroom_members.",
          409
        );
      }

      if (showroom.users.user_type !== "BUYER") {
        throw new AppError(
          `Applicant account must be BUYER to become showroom owner (found: ${showroom.users.user_type}).`,
          409
        );
      }

      const updated = await tx.showrooms.updateMany({
        where: { id: showroomId, status: "PENDING" },
        data: {
          status: "APPROVED",
          approved_at: now,
          reviewed_at: now,
          rejection_reason: null,
          rejected_at: null,
          updated_at: now,
        },
      });

      if (updated.count !== 1) {
        throw new AppError(
          "Showroom application has already been processed.",
          409
        );
      }

      await tx.users.update({
        where: { id: showroom.owner_user_id },
        data: {
          user_type: "STAFF",
          updated_at: now,
        },
      });

      await tx.showroom_members.create({
        data: {
          showroom_id: showroomId,
          user_id: showroom.owner_user_id,
          role: "OWNER",
          status: "ACTIVE",
          joined_at: now,
        },
      });

      await recordActivityLog(tx, {
        showroomId,
        actorUserId: actorId,
        action: "SHOWROOM_APPROVED",
        entityType: "SHOWROOM",
        entityId: showroomId,
        details: {
          showroomName: showroom.showroom_name,
          ownerUserId: String(showroom.owner_user_id),
          assignedRole: "OWNER",
          approvedByAdminId: String(actorId),
        },
        createdAt: now,
      });

      return tx.showrooms.findUnique({
        where: { id: showroomId },
        include: SHOWROOM_DETAIL_INCLUDE,
      });
    });

    return serializeShowroom(approved, {
      includeActivity: true,
      includeMembers: true,
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "Applicant is already linked to another showroom.",
        409
      );
    }
    throw error;
  }
}

/**
 * Rejects a PENDING showroom application with a reason while retaining records
 * and keeping the applicant as a BUYER.
 */
export async function rejectShowroomApplication({
  rawShowroomId,
  adminUserId,
  reason,
}) {
  const showroomId = validateBigIntId(rawShowroomId, "showroomId");
  const validReason = validateRejectionReason(reason);
  const actorId = BigInt(adminUserId);
  const now = new Date();

  const rejected = await prisma.$transaction(async (tx) => {
    await lockPendingShowroom(tx, showroomId, "be rejected");

    const showroom = await tx.showrooms.findUnique({
      where: { id: showroomId },
      select: {
        id: true,
        showroom_name: true,
        owner_user_id: true,
        status: true,
      },
    });

    if (!showroom) {
      throw new AppError("Showroom application not found.", 404);
    }

    const updated = await tx.showrooms.updateMany({
      where: { id: showroomId, status: "PENDING" },
      data: {
        status: "REJECTED",
        rejection_reason: validReason,
        rejected_at: now,
        reviewed_at: now,
        updated_at: now,
      },
    });

    if (updated.count !== 1) {
      throw new AppError(
        "Showroom application has already been processed.",
        409
      );
    }

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "SHOWROOM_REJECTED",
      entityType: "SHOWROOM",
      entityId: showroomId,
      details: {
        showroomName: showroom.showroom_name,
        ownerUserId: String(showroom.owner_user_id),
        reason: validReason,
        rejectedByAdminId: String(actorId),
      },
      createdAt: now,
    });

    return tx.showrooms.findUnique({
      where: { id: showroomId },
      include: SHOWROOM_DETAIL_INCLUDE,
    });
  });

  return serializeShowroom(rejected, { includeActivity: true });
}
