import { AppError } from "./errors.js";
import { validateBigIntId, validateRequiredText } from "./showroomValidators.js";

export const VEHICLE_CONDITIONS = ["EXCELLENT", "GOOD", "FAIR", "POOR"];
export const VEHICLE_IMAGE_TYPES = [
  "FRONT",
  "ENGINE",
  "BACK",
  "SIDE",
  "PAPERWORK_DETAILS",
];

const REGISTRATION_REGEX = /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{4,20}$/;
const MAX_IMAGES_PER_VEHICLE = 20;

/**
 * Normalizes and validates a vehicle registration number (e.g., KA01AB1234).
 */
export function validateRegistrationNumber(rawReg) {
  if (typeof rawReg !== "string" || rawReg.trim() === "") {
    throw new AppError("Registration number is required.", 400);
  }

  const normalized = rawReg.trim().toUpperCase().replace(/[\s-]+/g, "");
  if (!REGISTRATION_REGEX.test(normalized) || normalized.length > 50) {
    throw new AppError(
      "Invalid registration number. Provide 4 to 20 alphanumeric characters containing letters and digits.",
      400
    );
  }

  return normalized;
}

/**
 * Validates optional manufacturing year (1950 .. next calendar year).
 */
export function validateManufacturingYear(rawYear) {
  if (rawYear === undefined) {
    return undefined;
  }
  if (rawYear === null || rawYear === "") {
    return null;
  }

  const parsed = Number(rawYear);
  const maxYear = new Date().getFullYear() + 1;
  if (!Number.isInteger(parsed) || parsed < 1950 || parsed > maxYear) {
    throw new AppError(
      `Invalid manufacturingYear. Expected an integer between 1950 and ${maxYear}.`,
      400
    );
  }

  return parsed;
}

/**
 * Validates optional ownership number (1..20).
 */
export function validateOwnerNumber(rawOwnerNumber) {
  if (rawOwnerNumber === undefined) {
    return undefined;
  }
  if (rawOwnerNumber === null || rawOwnerNumber === "") {
    return null;
  }

  const parsed = Number(rawOwnerNumber);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 20) {
    throw new AppError(
      "Invalid ownerNumber. Expected an integer between 1 and 20.",
      400
    );
  }

  return parsed;
}

/**
 * Validates optional vehicle_condition enum value.
 */
export function validateVehicleCondition(rawCondition) {
  if (rawCondition === undefined) {
    return undefined;
  }
  if (rawCondition === null || rawCondition === "") {
    return null;
  }
  if (typeof rawCondition !== "string") {
    throw new AppError("Invalid condition value.", 400);
  }

  const normalized = rawCondition.trim().toUpperCase();
  if (!VEHICLE_CONDITIONS.includes(normalized)) {
    throw new AppError(
      `Invalid condition. Allowed values: ${VEHICLE_CONDITIONS.join(", ")}.`,
      400
    );
  }

  return normalized;
}

function validateOptionalShortText(rawVal, fieldLabel, maxLen) {
  if (rawVal === undefined) {
    return undefined;
  }
  if (rawVal === null || rawVal === "") {
    return null;
  }
  return validateRequiredText(rawVal, fieldLabel, 1, maxLen);
}

/**
 * Validates vehicle_image_type enum value.
 */
export function validateImageType(rawType) {
  if (typeof rawType !== "string" || rawType.trim() === "") {
    throw new AppError("imageType is required.", 400);
  }

  const normalized = rawType.trim().toUpperCase();
  if (!VEHICLE_IMAGE_TYPES.includes(normalized)) {
    throw new AppError(
      `Invalid imageType. Allowed values: ${VEHICLE_IMAGE_TYPES.join(", ")}.`,
      400
    );
  }

  return normalized;
}

/**
 * Validates an image URL (http or https).
 */
export function validateImageUrl(rawUrl, fieldLabel = "imageUrl") {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new AppError(`${fieldLabel} is required.`, 400);
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 2000) {
    throw new AppError(`${fieldLabel} must not exceed 2000 characters.`, 400);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(`${fieldLabel} must be a valid http or https URL.`, 400);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(`${fieldLabel} must use http or https.`, 400);
  }

  return trimmed;
}

/**
 * Validates a single vehicle image input payload.
 */
export function validateVehicleImageInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Image payload must be a JSON object.", 400);
  }

  return {
    imageType: validateImageType(payload.imageType),
    imageUrl: validateImageUrl(payload.imageUrl),
  };
}

/**
 * Validates an image update payload (at least one of imageType or imageUrl).
 */
export function validateUpdateVehicleImageInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const updates = {};
  if (payload.imageType !== undefined) {
    updates.image_type = validateImageType(payload.imageType);
  }
  if (payload.imageUrl !== undefined) {
    updates.image_url = validateImageUrl(payload.imageUrl);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      "Provide at least one field to update: imageType or imageUrl.",
      400
    );
  }

  return {
    updates,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates POST /api/showrooms/vehicles payload using existing vehicles schema columns.
 */
export function validateCreateVehicleInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const registrationNumber = validateRegistrationNumber(
    payload.registrationNumber
  );
  const make = validateRequiredText(payload.make, "make", 1, 100);
  const model = validateRequiredText(payload.model, "model", 1, 100);
  const manufacturingYear =
    payload.manufacturingYear !== undefined
      ? validateManufacturingYear(payload.manufacturingYear)
      : null;
  const colour =
    payload.colour !== undefined
      ? validateOptionalShortText(payload.colour, "colour", 60)
      : null;
  const ownerNumber =
    payload.ownerNumber !== undefined
      ? validateOwnerNumber(payload.ownerNumber)
      : null;
  const condition =
    payload.condition !== undefined
      ? validateVehicleCondition(payload.condition)
      : null;
  const description =
    payload.description !== undefined
      ? validateOptionalShortText(payload.description, "description", 2000)
      : null;

  let images = [];
  if (payload.images !== undefined) {
    if (!Array.isArray(payload.images)) {
      throw new AppError("images must be an array.", 400);
    }
    if (payload.images.length > MAX_IMAGES_PER_VEHICLE) {
      throw new AppError(
        `A vehicle can have at most ${MAX_IMAGES_PER_VEHICLE} images.`,
        400
      );
    }
    images = payload.images.map((item, idx) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new AppError(`images[${idx}] must be an object.`, 400);
      }
      return {
        imageType: validateImageType(item.imageType),
        imageUrl: validateImageUrl(item.imageUrl, `images[${idx}].imageUrl`),
      };
    });
  }

  return {
    registrationNumber,
    make,
    model,
    manufacturingYear,
    colour,
    ownerNumber,
    condition,
    description,
    images,
    requestedShowroomId: payload.showroomId,
  };
}

/**
 * Validates PATCH /api/showrooms/vehicles/:vehicleId payload.
 */
export function validateUpdateVehicleInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const updates = {};

  if (payload.registrationNumber !== undefined) {
    updates.registration_number = validateRegistrationNumber(
      payload.registrationNumber
    );
  }
  if (payload.make !== undefined) {
    updates.make = validateRequiredText(payload.make, "make", 1, 100);
  }
  if (payload.model !== undefined) {
    updates.model = validateRequiredText(payload.model, "model", 1, 100);
  }
  if (payload.manufacturingYear !== undefined) {
    updates.manufacturing_year = validateManufacturingYear(
      payload.manufacturingYear
    );
  }
  if (payload.colour !== undefined) {
    updates.colour = validateOptionalShortText(payload.colour, "colour", 60);
  }
  if (payload.ownerNumber !== undefined) {
    updates.owner_number = validateOwnerNumber(payload.ownerNumber);
  }
  if (payload.condition !== undefined) {
    updates.condition = validateVehicleCondition(payload.condition);
  }
  if (payload.description !== undefined) {
    updates.description = validateOptionalShortText(
      payload.description,
      "description",
      2000
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      "Provide at least one vehicle field to update.",
      400
    );
  }

  return {
    updates,
    requestedShowroomId: payload.showroomId,
  };
}

export { validateBigIntId };
