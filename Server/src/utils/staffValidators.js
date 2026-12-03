import { AppError } from "./errors.js";
import { validateFullName, validatePhone } from "./validators.js";
import {
  validateBigIntId,
  validateOptionalEmail,
  validateRequiredText,
} from "./showroomValidators.js";
import { STAFF_ROLES } from "./userProfile.js";

export const ORDINARY_STAFF_ROLES = [
  "ACCOUNT_STAFF",
  "PRICING_STAFF",
  "OTHER_STAFF",
];

export const MANAGEMENT_STAFF_ROLES = ["MANAGER", "SUB_MANAGER"];

export const ASSIGNABLE_STAFF_ROLES = [
  ...MANAGEMENT_STAFF_ROLES,
  ...ORDINARY_STAFF_ROLES,
];

/**
 * Validates that a requested role is a valid showroom member_role.
 * Rejects PLATFORM_ADMIN and non-enum values; blocks assigning OWNER.
 */
export function validateAssignableStaffRole(rawRole) {
  if (typeof rawRole !== "string" || rawRole.trim() === "") {
    throw new AppError("Staff role is required.", 400);
  }

  const normalized = rawRole.trim().toUpperCase();

  if (normalized === "PLATFORM_ADMIN" || normalized === "BUYER") {
    throw new AppError(
      `Invalid staff role "${normalized}". Cannot assign non-showroom roles.`,
      403
    );
  }

  if (normalized === "OWNER") {
    throw new AppError(
      "Cannot assign the OWNER role through staff management.",
      403
    );
  }

  if (!STAFF_ROLES.includes(normalized)) {
    throw new AppError(
      `Invalid staff role. Allowed roles: ${ASSIGNABLE_STAFF_ROLES.join(", ")}.`,
      400
    );
  }

  return normalized;
}

/**
 * Enforces role-based authority for assigning/changing a staff role.
 * - Only OWNER can appoint or change MANAGER / SUB_MANAGER.
 * - OWNER, MANAGER, and SUB_MANAGER can manage ordinary showroom staff.
 */
export function assertCanAssignRole(actorRole, targetRole) {
  if (!["OWNER", "MANAGER", "SUB_MANAGER"].includes(actorRole)) {
    throw new AppError(
      "Access denied. Only showroom management can manage staff.",
      403
    );
  }

  if (
    MANAGEMENT_STAFF_ROLES.includes(targetRole) &&
    actorRole !== "OWNER"
  ) {
    throw new AppError(
      `Only the showroom OWNER can appoint or assign the ${targetRole} role.`,
      403
    );
  }
}

/**
 * Enforces role-based authority over an existing showroom member.
 * - Nobody can modify or deactivate the OWNER.
 * - Only OWNER can manage MANAGER or SUB_MANAGER members.
 */
export function assertCanManageTargetMember(actorRole, targetCurrentRole) {
  if (!["OWNER", "MANAGER", "SUB_MANAGER"].includes(actorRole)) {
    throw new AppError(
      "Access denied. Only showroom management can manage staff.",
      403
    );
  }

  if (targetCurrentRole === "OWNER") {
    throw new AppError(
      "The showroom OWNER cannot be modified, demoted, or deactivated through staff management.",
      403
    );
  }

  if (
    MANAGEMENT_STAFF_ROLES.includes(targetCurrentRole) &&
    actorRole !== "OWNER"
  ) {
    throw new AppError(
      `Only the showroom OWNER can manage ${targetCurrentRole} members.`,
      403
    );
  }
}

/**
 * Validates optional employee address field.
 */
function validateOptionalAddress(rawAddress) {
  if (rawAddress === undefined) {
    return undefined;
  }
  if (rawAddress === null || rawAddress === "") {
    return null;
  }
  return validateRequiredText(rawAddress, "address", 3, 500);
}

/**
 * Validates POST /api/showrooms/staff payload.
 */
export function validateCreateStaffInput(payload, actorRole) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const fullName = validateFullName(payload.fullName);
  const phone = validatePhone(payload.phone);
  const role = validateAssignableStaffRole(payload.role);
  assertCanAssignRole(actorRole, role);

  const email =
    payload.email !== undefined ? validateOptionalEmail(payload.email) : null;
  const address =
    payload.address !== undefined ? validateOptionalAddress(payload.address) : null;

  return {
    fullName,
    phone,
    role,
    email,
    address,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates PATCH /api/showrooms/staff/:memberId payload for permitted details.
 */
export function validateUpdateStaffDetailsInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const updates = {};

  if (payload.fullName !== undefined) {
    updates.full_name = validateFullName(payload.fullName);
  }

  if (payload.email !== undefined) {
    updates.email = validateOptionalEmail(payload.email);
  }

  if (payload.address !== undefined) {
    updates.address = validateOptionalAddress(payload.address);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      "Provide at least one permitted field to update: fullName, email, or address.",
      400
    );
  }

  return {
    updates,
    requestedShowroomId: payload.showroomId,
  };
}

export { validateBigIntId };
