import prisma from "../config/prisma.js";
import { AppError } from "../utils/errors.js";
import { verifyAccessToken } from "../utils/jwt.js";
import {
  STAFF_ROLES,
  USER_AUTH_SELECT,
  resolveUserAuthContext,
} from "../utils/userProfile.js";

/**
 * Verifies the Bearer JWT and loads the authoritative user and role from PostgreSQL.
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError("Authentication token is missing.", 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError("Authentication token is missing.", 401);
    }

    const payload = verifyAccessToken(token);
    if (!payload?.sub || !/^\d+$/.test(String(payload.sub))) {
      throw new AppError("Invalid authentication token subject.", 401);
    }

    const userId = BigInt(payload.sub);
    const userRecord = await prisma.users.findUnique({
      where: { id: userId },
      select: USER_AUTH_SELECT,
    });

    if (!userRecord) {
      throw new AppError("Authenticated user no longer exists.", 401);
    }

    // Always resolve role and showroom linkage fresh from the database
    req.user = resolveUserAuthContext(userRecord);
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Restricts route access to users whose database-resolved role matches one of allowedRoles.
 * Example: authorize("OWNER", "MANAGER") or authorize("BUYER")
 */
export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication is required.", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError("Access denied. Insufficient permissions.", 403)
      );
    }

    return next();
  };
}

/**
 * Restricts route access strictly to buyers (staff cannot access buyer routes).
 */
export const requireBuyer = authorize("BUYER");

/**
 * Restricts route access strictly to active showroom staff.
 */
export function requireStaff(req, _res, next) {
  if (!req.user) {
    return next(new AppError("Authentication is required.", 401));
  }

  if (
    req.user.userType !== "STAFF" ||
    !STAFF_ROLES.includes(req.user.role) ||
    !req.user.showroom
  ) {
    return next(
      new AppError("Access denied. Showroom staff permissions required.", 403)
    );
  }

  return next();
}

/**
 * Restricts route access strictly to PLATFORM_ADMIN users.
 */
export const requirePlatformAdmin = authorize("PLATFORM_ADMIN");

/**
 * Restricts operational showroom routes to staff belonging to an APPROVED showroom.
 * Prevents PENDING, REJECTED, or SUSPENDED showrooms from accessing operational features.
 */
export function requireApprovedShowroom(req, _res, next) {
  if (!req.user) {
    return next(new AppError("Authentication is required.", 401));
  }

  if (req.user.userType !== "STAFF" || !req.user.showroom) {
    return next(
      new AppError("Access denied. Showroom membership is required.", 403)
    );
  }

  if (req.user.showroom.status !== "APPROVED") {
    return next(
      new AppError(
        "Showroom is not approved. Only approved showrooms can access operational features.",
        403
      )
    );
  }

  return next();
}

/**
 * Restricts showroom management routes to OWNER, MANAGER, or SUB_MANAGER.
 */
export const requireShowroomManager = authorize(
  "OWNER",
  "MANAGER",
  "SUB_MANAGER"
);
