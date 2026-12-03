import prisma from "../config/prisma.js";
import { AppError } from "../utils/errors.js";
import {
  assertCanAssignRole,
  assertCanManageTargetMember,
  validateAssignableStaffRole,
  validateBigIntId,
  validateCreateStaffInput,
  validateUpdateStaffDetailsInput,
} from "../utils/staffValidators.js";

const STAFF_MEMBER_SELECT = {
  id: true,
  showroom_id: true,
  user_id: true,
  role: true,
  status: true,
  joined_at: true,
  deactivated_at: true,
  users: {
    select: {
      id: true,
      full_name: true,
      phone: true,
      email: true,
      address: true,
      user_type: true,
      status: true,
    },
  },
};

function serializeStaffMember(member) {
  return {
    memberId: String(member.id),
    userId: String(member.user_id),
    showroomId: String(member.showroom_id),
    fullName: member.users.full_name,
    phone: member.users.phone,
    email: member.users.email,
    address: member.users.address,
    role: member.role,
    status: member.status,
    joinedAt: member.joined_at,
    deactivatedAt: member.deactivated_at,
  };
}

function assertSameShowroomTarget(requestedShowroomId, actorShowroomId) {
  if (
    requestedShowroomId !== undefined &&
    requestedShowroomId !== null &&
    String(requestedShowroomId).trim() !== ""
  ) {
    if (String(requestedShowroomId).trim() !== String(actorShowroomId)) {
      throw new AppError(
        "Access denied. You cannot access or manage another showroom's staff.",
        403
      );
    }
  }
}

async function lockTargetMember(tx, memberId, actorShowroomId) {
  const rows = await tx.$queryRaw`
    SELECT id, showroom_id, user_id, role::text AS role, status::text AS status
    FROM public.showroom_members
    WHERE id = ${memberId}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new AppError("Staff member not found.", 404);
  }

  const row = rows[0];
  if (BigInt(row.showroom_id) !== actorShowroomId) {
    throw new AppError(
      "Access denied. You cannot access or manage staff belonging to another showroom.",
      403
    );
  }

  return {
    id: BigInt(row.id),
    showroomId: BigInt(row.showroom_id),
    userId: BigInt(row.user_id),
    role: row.role,
    status: row.status,
  };
}

/**
 * Lists all members belonging to the authenticated staff user's approved showroom.
 */
export async function listShowroomStaff({
  actorShowroomId,
  requestedShowroomId,
}) {
  assertSameShowroomTarget(requestedShowroomId, actorShowroomId);
  const showroomId = BigInt(actorShowroomId);

  const members = await prisma.showroom_members.findMany({
    where: { showroom_id: showroomId },
    orderBy: [{ joined_at: "asc" }, { id: "asc" }],
    select: STAFF_MEMBER_SELECT,
  });

  return members.map(serializeStaffMember);
}

/**
 * Creates a new STAFF user and ACTIVE showroom_members record atomically.
 * Blocks duplicate phones, existing BUYER/STAFF accounts, and role escalation.
 */
export async function createShowroomStaff({
  actorUserId,
  actorRole,
  actorShowroomId,
  payload,
}) {
  const input = validateCreateStaffInput(payload, actorRole);
  assertSameShowroomTarget(input.requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  try {
    const createdMember = await prisma.$transaction(async (tx) => {
      const showroomRows = await tx.$queryRaw`
        SELECT id, status::text AS status
        FROM public.showrooms
        WHERE id = ${showroomId}
        FOR UPDATE
      `;

      if (showroomRows.length === 0) {
        throw new AppError("Showroom not found.", 404);
      }

      if (showroomRows[0].status !== "APPROVED") {
        throw new AppError(
          "Only approved showrooms can manage staff members.",
          403
        );
      }

      // Serialize concurrent staff creation requests using the normalized phone number
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtext(${input.phone}))
      `;

      const existingUser = await tx.users.findUnique({
        where: { phone: input.phone },
        select: {
          id: true,
          user_type: true,
          showroom_members: {
            select: { id: true, showroom_id: true },
          },
        },
      });

      if (existingUser) {
        if (existingUser.showroom_members) {
          throw new AppError(
            "Conflict: this phone number is already linked to a showroom membership.",
            409
          );
        }

        throw new AppError(
          `Conflict: phone number ${input.phone} already belongs to an existing ${existingUser.user_type} account and cannot be added as staff.`,
          409
        );
      }

      if (input.email) {
        const existingEmail = await tx.users.findUnique({
          where: { email: input.email },
          select: { id: true },
        });
        if (existingEmail) {
          throw new AppError(
            "Conflict: an account with this email already exists.",
            409
          );
        }
      }

      const newUser = await tx.users.create({
        data: {
          full_name: input.fullName,
          phone: input.phone,
          email: input.email,
          address: input.address,
          user_type: "STAFF",
          status: "ACTIVE",
          created_at: now,
          updated_at: now,
        },
      });

      const member = await tx.showroom_members.create({
        data: {
          showroom_id: showroomId,
          user_id: newUser.id,
          role: input.role,
          status: "ACTIVE",
          joined_at: now,
        },
        select: STAFF_MEMBER_SELECT,
      });

      await tx.activity_logs.create({
        data: {
          showroom_id: showroomId,
          actor_user_id: actorId,
          action: "STAFF_CREATED",
          entity_type: "SHOWROOM_MEMBER",
          entity_id: member.id,
          details: {
            memberId: String(member.id),
            staffUserId: String(newUser.id),
            fullName: newUser.full_name,
            phone: newUser.phone,
            role: member.role,
            status: member.status,
            actorRole,
          },
          created_at: now,
        },
      });

      return member;
    });

    return serializeStaffMember(createdMember);
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "Conflict: user phone, email, or showroom membership already exists.",
        409
      );
    }
    throw error;
  }
}

/**
 * Updates permitted employee details (fullName, email, address) for a staff member.
 */
export async function updateShowroomStaffDetails({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawMemberId,
  payload,
}) {
  const memberId = validateBigIntId(rawMemberId, "memberId");
  const { updates, requestedShowroomId } =
    validateUpdateStaffDetailsInput(payload);
  assertSameShowroomTarget(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  try {
    const updatedMember = await prisma.$transaction(async (tx) => {
      const target = await lockTargetMember(tx, memberId, showroomId);
      assertCanManageTargetMember(actorRole, target.role);

      const previousUser = await tx.users.findUnique({
        where: { id: target.userId },
        select: {
          id: true,
          full_name: true,
          email: true,
          address: true,
        },
      });

      if (!previousUser) {
        throw new AppError("Associated user record not found.", 404);
      }

      if (updates.email) {
        const emailConflict = await tx.users.findFirst({
          where: {
            email: updates.email,
            id: { not: target.userId },
          },
          select: { id: true },
        });
        if (emailConflict) {
          throw new AppError(
            "Conflict: email address is already in use by another account.",
            409
          );
        }
      }

      await tx.users.update({
        where: { id: target.userId },
        data: {
          ...updates,
          updated_at: now,
        },
      });

      const member = await tx.showroom_members.findUnique({
        where: { id: memberId },
        select: STAFF_MEMBER_SELECT,
      });

      await tx.activity_logs.create({
        data: {
          showroom_id: showroomId,
          actor_user_id: actorId,
          action: "STAFF_UPDATED",
          entity_type: "SHOWROOM_MEMBER",
          entity_id: memberId,
          details: {
            memberId: String(memberId),
            staffUserId: String(target.userId),
            actorRole,
            changes: {
              ...(updates.full_name !== undefined && {
                fullName: {
                  from: previousUser.full_name,
                  to: updates.full_name,
                },
              }),
              ...(updates.email !== undefined && {
                email: { from: previousUser.email, to: updates.email },
              }),
              ...(updates.address !== undefined && {
                address: { from: previousUser.address, to: updates.address },
              }),
            },
          },
          created_at: now,
        },
      });

      return member;
    });

    return serializeStaffMember(updatedMember);
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "Conflict: email address is already in use by another account.",
        409
      );
    }
    throw error;
  }
}

/**
 * Changes a showroom staff member's role within the caller's authority.
 */
export async function changeShowroomStaffRole({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawMemberId,
  payload,
}) {
  const memberId = validateBigIntId(rawMemberId, "memberId");
  assertSameShowroomTarget(payload?.showroomId, actorShowroomId);

  const newRole = validateAssignableStaffRole(payload?.role);
  assertCanAssignRole(actorRole, newRole);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updatedMember = await prisma.$transaction(async (tx) => {
    const target = await lockTargetMember(tx, memberId, showroomId);
    assertCanManageTargetMember(actorRole, target.role);

    if (target.role === newRole) {
      throw new AppError(
        `Staff member already holds the ${newRole} role.`,
        409
      );
    }

    const member = await tx.showroom_members.update({
      where: { id: memberId },
      data: { role: newRole },
      select: STAFF_MEMBER_SELECT,
    });

    await tx.activity_logs.create({
      data: {
        showroom_id: showroomId,
        actor_user_id: actorId,
        action: "STAFF_ROLE_CHANGED",
        entity_type: "SHOWROOM_MEMBER",
        entity_id: memberId,
        details: {
          memberId: String(memberId),
          staffUserId: String(target.userId),
          oldRole: target.role,
          newRole,
          actorRole,
        },
        created_at: now,
      },
    });

    return member;
  });

  return serializeStaffMember(updatedMember);
}

/**
 * Deactivates a showroom staff membership without deleting historical records.
 */
export async function deactivateShowroomStaff({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawMemberId,
  payload,
}) {
  const memberId = validateBigIntId(rawMemberId, "memberId");
  assertSameShowroomTarget(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updatedMember = await prisma.$transaction(async (tx) => {
    const target = await lockTargetMember(tx, memberId, showroomId);
    assertCanManageTargetMember(actorRole, target.role);

    if (target.status === "INACTIVE") {
      throw new AppError("Staff member is already inactive.", 409);
    }

    const member = await tx.showroom_members.update({
      where: { id: memberId },
      data: {
        status: "INACTIVE",
        deactivated_at: now,
      },
      select: STAFF_MEMBER_SELECT,
    });

    await tx.activity_logs.create({
      data: {
        showroom_id: showroomId,
        actor_user_id: actorId,
        action: "STAFF_DEACTIVATED",
        entity_type: "SHOWROOM_MEMBER",
        entity_id: memberId,
        details: {
          memberId: String(memberId),
          staffUserId: String(target.userId),
          role: target.role,
          previousStatus: "ACTIVE",
          newStatus: "INACTIVE",
          actorRole,
        },
        created_at: now,
      },
    });

    return member;
  });

  return serializeStaffMember(updatedMember);
}

/**
 * Reactivates an INACTIVE showroom staff membership after verifying single-showroom rules.
 */
export async function reactivateShowroomStaff({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawMemberId,
  payload,
}) {
  const memberId = validateBigIntId(rawMemberId, "memberId");
  assertSameShowroomTarget(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updatedMember = await prisma.$transaction(async (tx) => {
    const target = await lockTargetMember(tx, memberId, showroomId);
    assertCanManageTargetMember(actorRole, target.role);

    if (target.status === "ACTIVE") {
      throw new AppError("Staff member is already active.", 409);
    }

    const user = await tx.users.findUnique({
      where: { id: target.userId },
      select: { id: true, user_type: true, status: true },
    });

    if (!user || user.status !== "ACTIVE" || user.user_type !== "STAFF") {
      throw new AppError(
        "Cannot reactivate staff member: linked user account is not an active STAFF account.",
        409
      );
    }

    const otherMembership = await tx.showroom_members.findFirst({
      where: {
        user_id: target.userId,
        id: { not: memberId },
      },
      select: { id: true, showroom_id: true },
    });

    if (otherMembership) {
      throw new AppError(
        "Conflict: user already belongs to another showroom membership.",
        409
      );
    }

    const member = await tx.showroom_members.update({
      where: { id: memberId },
      data: {
        status: "ACTIVE",
        deactivated_at: null,
      },
      select: STAFF_MEMBER_SELECT,
    });

    await tx.activity_logs.create({
      data: {
        showroom_id: showroomId,
        actor_user_id: actorId,
        action: "STAFF_REACTIVATED",
        entity_type: "SHOWROOM_MEMBER",
        entity_id: memberId,
        details: {
          memberId: String(memberId),
          staffUserId: String(target.userId),
          role: target.role,
          previousStatus: "INACTIVE",
          newStatus: "ACTIVE",
          actorRole,
        },
        created_at: now,
      },
    });

    return member;
  });

  return serializeStaffMember(updatedMember);
}
