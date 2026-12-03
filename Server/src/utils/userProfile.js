import { AppError } from "./errors.js";

export const STAFF_ROLES = [
  "OWNER",
  "MANAGER",
  "SUB_MANAGER",
  "ACCOUNT_STAFF",
  "PRICING_STAFF",
  "OTHER_STAFF",
];

/**
 * Safe Prisma field selection for user authentication queries.
 * Deliberately excludes sensitive tables/fields like bank_accounts or otp_codes.
 */
export const USER_AUTH_SELECT = {
  id: true,
  full_name: true,
  phone: true,
  user_type: true,
  status: true,
  created_at: true,
  showroom_members: {
    select: {
      id: true,
      showroom_id: true,
      role: true,
      status: true,
      joined_at: true,
      showrooms: {
        select: {
          id: true,
          showroom_name: true,
          status: true,
        },
      },
    },
  },
};

/**
 * Resolves the authoritative user role, showroom linkage, and permissions
 * directly from database records (never from frontend input or JWT claims).
 */
export function resolveUserAuthContext(userRecord) {
  if (!userRecord) {
    throw new AppError("User account not found.", 404);
  }

  if (userRecord.status !== "ACTIVE") {
    throw new AppError(
      `Your account is ${userRecord.status.toLowerCase()}. Please contact support.`,
      403
    );
  }

  const baseUser = {
    id: String(userRecord.id),
    fullName: userRecord.full_name,
    phone: userRecord.phone,
    userType: userRecord.user_type,
    status: userRecord.status,
    createdAt: userRecord.created_at,
  };

  if (userRecord.user_type === "BUYER") {
    return {
      ...baseUser,
      role: "BUYER",
      showroom: null,
      permissions: {
        isBuyer: true,
        isStaff: false,
        isShowroomOwner: false,
        isShowroomManager: false,
      },
    };
  }

  if (userRecord.user_type === "STAFF") {
    const membership = userRecord.showroom_members;
    if (!membership || membership.status !== "ACTIVE") {
      throw new AppError(
        "Staff account is not actively linked to a showroom.",
        403
      );
    }

    const showroom = membership.showrooms;
    if (!showroom) {
      throw new AppError("Assigned showroom could not be found.", 403);
    }

    if (showroom.status === "REJECTED" || showroom.status === "SUSPENDED") {
      throw new AppError(
        `Assigned showroom is currently ${showroom.status.toLowerCase()}.`,
        403
      );
    }

    return {
      ...baseUser,
      role: membership.role,
      showroom: {
        id: String(showroom.id),
        name: showroom.showroom_name,
        status: showroom.status,
        memberId: String(membership.id),
        memberStatus: membership.status,
      },
      permissions: {
        isBuyer: false,
        isStaff: true,
        isShowroomApproved: showroom.status === "APPROVED",
        isShowroomOwner: membership.role === "OWNER",
        isShowroomManager: ["OWNER", "MANAGER", "SUB_MANAGER"].includes(
          membership.role
        ),
      },
    };
  }

  if (userRecord.user_type === "PLATFORM_ADMIN") {
    return {
      ...baseUser,
      role: "PLATFORM_ADMIN",
      showroom: null,
      permissions: {
        isBuyer: false,
        isStaff: false,
        isPlatformAdmin: true,
      },
    };
  }

  throw new AppError("Unsupported user account type.", 403);
}
