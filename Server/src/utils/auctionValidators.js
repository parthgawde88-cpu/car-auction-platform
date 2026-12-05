import { AppError } from "./errors.js";
import { validateBigIntId, validateRequiredText } from "./showroomValidators.js";

export const AUCTION_CREATE_STATUSES = ["DRAFT", "SCHEDULED"];
export const AUCTION_END_REASONS = [
  "COMPLETED",
  "MANUAL_END",
  "EMERGENCY",
  "OTHER",
];

/**
 * Validates scheduledStart as a valid ISO/date timestamp.
 * Requires future time on creation/rescheduling unless explicitly flagged otherwise.
 */
export function validateScheduledStart(rawDate, { requireFuture = true } = {}) {
  if (rawDate === undefined || rawDate === null || rawDate === "") {
    throw new AppError("scheduledStart is required.", 400);
  }

  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(
      "Invalid scheduledStart. Provide a valid ISO-8601 date-time string.",
      400
    );
  }

  if (requireFuture && parsed.getTime() <= Date.now() - 60 * 1000) {
    throw new AppError(
      "scheduledStart must be a current or future date-time.",
      400
    );
  }

  return parsed;
}

/**
 * Validates non-negative decimal monetary amount (e.g. depositAmount, startingPrice).
 */
export function validateNonNegativeAmount(rawAmount, fieldLabel, defaultVal = undefined) {
  if (rawAmount === undefined || rawAmount === null || rawAmount === "") {
    if (defaultVal !== undefined) {
      return defaultVal;
    }
    throw new AppError(`${fieldLabel} is required.`, 400);
  }

  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(
      `${fieldLabel} must be a non-negative number.`,
      400
    );
  }

  return Number(num.toFixed(2));
}

/**
 * Validates strictly positive monetary increment (minimumIncrement > 0).
 */
export function validatePositiveAmount(rawAmount, fieldLabel, defaultVal = undefined) {
  if (rawAmount === undefined || rawAmount === null || rawAmount === "") {
    if (defaultVal !== undefined) {
      return defaultVal;
    }
    throw new AppError(`${fieldLabel} is required.`, 400);
  }

  const num = Number(rawAmount);
  if (!Number.isFinite(num) || num <= 0) {
    throw new AppError(
      `${fieldLabel} must be greater than 0.`,
      400
    );
  }

  return Number(num.toFixed(2));
}

function validateInitialAuctionStatus(rawStatus) {
  if (rawStatus === undefined || rawStatus === null || rawStatus === "") {
    return "SCHEDULED";
  }

  if (typeof rawStatus !== "string") {
    throw new AppError("Invalid auction status.", 400);
  }

  const normalized = rawStatus.trim().toUpperCase();
  if (!AUCTION_CREATE_STATUSES.includes(normalized)) {
    throw new AppError(
      `Invalid initial auction status. Allowed values: ${AUCTION_CREATE_STATUSES.join(", ")}.`,
      400
    );
  }

  return normalized;
}

/**
 * Validates POST /api/showrooms/auctions payload.
 */
export function validateCreateAuctionInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  return {
    auctionName: validateRequiredText(
      payload.auctionName,
      "auctionName",
      3,
      200
    ),
    scheduledStart: validateScheduledStart(payload.scheduledStart, {
      requireFuture: true,
    }),
    depositAmount: validateNonNegativeAmount(
      payload.depositAmount,
      "depositAmount",
      0
    ),
    status: validateInitialAuctionStatus(payload.status),
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates PATCH /api/showrooms/auctions/:auctionId payload.
 */
export function validateUpdateAuctionInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const updates = {};

  if (payload.auctionName !== undefined) {
    updates.auction_name = validateRequiredText(
      payload.auctionName,
      "auctionName",
      3,
      200
    );
  }

  if (payload.scheduledStart !== undefined) {
    updates.scheduled_start = validateScheduledStart(payload.scheduledStart, {
      requireFuture: true,
    });
  }

  if (payload.depositAmount !== undefined) {
    updates.deposit_amount = validateNonNegativeAmount(
      payload.depositAmount,
      "depositAmount"
    );
  }

  if (payload.status !== undefined) {
    updates.status = validateInitialAuctionStatus(payload.status);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      "Provide at least one field to update: auctionName, scheduledStart, depositAmount, or status.",
      400
    );
  }

  return {
    updates,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates POST /api/showrooms/auctions/:auctionId/vehicles payload.
 * Accepts either { vehicles: [...] } or single-item { vehicleId, startingPrice, minimumIncrement?, lotNumber? }.
 */
export function validateAssignVehiclesInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const rawItems = Array.isArray(payload.vehicles)
    ? payload.vehicles
    : [payload];

  if (rawItems.length === 0) {
    throw new AppError("Provide at least one vehicle to assign.", 400);
  }

  if (rawItems.length > 100) {
    throw new AppError(
      "Cannot assign more than 100 vehicles in a single request.",
      400
    );
  }

  const seenVehicleIds = new Set();
  const seenLotNumbers = new Set();

  const items = rawItems.map((item, idx) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new AppError(`vehicles[${idx}] must be an object.`, 400);
    }

    const vehicleId = validateBigIntId(
      item.vehicleId,
      `vehicles[${idx}].vehicleId`
    );

    if (seenVehicleIds.has(String(vehicleId))) {
      throw new AppError(
        `Duplicate vehicleId ${vehicleId} in request payload.`,
        400
      );
    }
    seenVehicleIds.add(String(vehicleId));

    const startingPrice = validateNonNegativeAmount(
      item.startingPrice,
      `vehicles[${idx}].startingPrice`
    );
    const minimumIncrement = validatePositiveAmount(
      item.minimumIncrement,
      `vehicles[${idx}].minimumIncrement`,
      100
    );

    let lotNumber = null;
    if (
      item.lotNumber !== undefined &&
      item.lotNumber !== null &&
      item.lotNumber !== ""
    ) {
      const parsedLot = Number(item.lotNumber);
      if (!Number.isInteger(parsedLot) || parsedLot < 1) {
        throw new AppError(
          `vehicles[${idx}].lotNumber must be a positive integer.`,
          400
        );
      }
      if (seenLotNumbers.has(parsedLot)) {
        throw new AppError(
          `Duplicate lotNumber ${parsedLot} in request payload.`,
          400
        );
      }
      seenLotNumbers.add(parsedLot);
      lotNumber = parsedLot;
    }

    return {
      vehicleId,
      startingPrice,
      minimumIncrement,
      lotNumber,
    };
  });

  return {
    items,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates PATCH /api/showrooms/auctions/:auctionId/vehicles/reorder payload.
 * Accepts { orderedVehicleIds: [...] }.
 */
export function validateReorderVehiclesInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  if (
    !Array.isArray(payload.orderedVehicleIds) ||
    payload.orderedVehicleIds.length === 0
  ) {
    throw new AppError(
      "orderedVehicleIds must be a non-empty array of vehicle IDs.",
      400
    );
  }

  const seen = new Set();
  const orderedVehicleIds = payload.orderedVehicleIds.map((rawId, idx) => {
    const id = validateBigIntId(rawId, `orderedVehicleIds[${idx}]`);
    const key = String(id);
    if (seen.has(key)) {
      throw new AppError(
        `Duplicate vehicleId ${key} in orderedVehicleIds.`,
        400
      );
    }
    seen.add(key);
    return id;
  });

  return {
    orderedVehicleIds,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates POST /api/showrooms/auctions/:auctionId/end payload.
 */
export function validateEndAuctionInput(payload = {}) {
  if (payload !== null && (typeof payload !== "object" || Array.isArray(payload))) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const safePayload = payload || {};
  let endReason = "MANUAL_END";

  if (
    safePayload.endReason !== undefined &&
    safePayload.endReason !== null &&
    safePayload.endReason !== ""
  ) {
    if (typeof safePayload.endReason !== "string") {
      throw new AppError("Invalid endReason.", 400);
    }
    const normalized = safePayload.endReason.trim().toUpperCase();
    if (!AUCTION_END_REASONS.includes(normalized)) {
      throw new AppError(
        `Invalid endReason. Allowed values: ${AUCTION_END_REASONS.join(", ")}.`,
        400
      );
    }
    endReason = normalized;
  }

  let endReasonDetails = null;
  if (
    safePayload.endReasonDetails !== undefined &&
    safePayload.endReasonDetails !== null &&
    safePayload.endReasonDetails !== ""
  ) {
    endReasonDetails = validateRequiredText(
      safePayload.endReasonDetails,
      "endReasonDetails",
      3,
      1000
    );
  }

  return {
    endReason,
    endReasonDetails,
    requestedShowroomId: safePayload.showroomId,
  };
}

/**
 * Validates optional cancellation note for POST /api/showrooms/auctions/:auctionId/cancel.
 */
export function validateCancelAuctionInput(payload = {}) {
  if (payload !== null && (typeof payload !== "object" || Array.isArray(payload))) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const safePayload = payload || {};
  let reason = null;
  if (
    safePayload.reason !== undefined &&
    safePayload.reason !== null &&
    safePayload.reason !== ""
  ) {
    reason = validateRequiredText(safePayload.reason, "reason", 3, 1000);
  }

  return {
    reason,
    requestedShowroomId: safePayload.showroomId,
  };
}

export { validateBigIntId };
