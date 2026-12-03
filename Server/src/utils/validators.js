import { AppError } from "./errors.js";

export const OTP_PURPOSES = {
  BUYER_REGISTER: "BUYER_REGISTER",
  LOGIN: "LOGIN",
};

const VALID_PURPOSES = new Set(Object.values(OTP_PURPOSES));

const INDIAN_MOBILE_REGEX = /^(?:\+91)?([6-9]\d{9})$/;

/**
 * Validates and normalizes an Indian mobile number.
 * Accepts 10 digits starting with 6, 7, 8, or 9, with an optional +91 prefix.
 * Always returns the normalized +91XXXXXXXXXX format.
 */
export function validatePhone(rawPhone) {
  if (rawPhone === undefined || rawPhone === null || rawPhone === "") {
    throw new AppError("Phone number is required.", 400);
  }

  if (typeof rawPhone !== "string") {
    throw new AppError("Phone number must be a string.", 400);
  }

  const trimmed = rawPhone.trim();
  const match = INDIAN_MOBILE_REGEX.exec(trimmed);

  if (!match) {
    throw new AppError(
      "Invalid Indian mobile number. Enter a 10-digit number starting with 6, 7, 8, or 9 (optionally prefixed with +91).",
      400
    );
  }

  return `+91${match[1]}`;
}

/**
 * Validates and cleans a buyer's full name.
 */
export function validateFullName(rawName) {
  if (typeof rawName !== "string") {
    throw new AppError("Full name is required.", 400);
  }

  const cleaned = rawName.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2 || cleaned.length > 150) {
    throw new AppError(
      "Full name must be between 2 and 150 characters.",
      400
    );
  }

  return cleaned;
}

/**
 * Validates a 6-digit OTP code.
 */
export function validateOtpCode(rawOtp) {
  if (typeof rawOtp !== "string" && typeof rawOtp !== "number") {
    throw new AppError("OTP code is required.", 400);
  }

  const cleaned = String(rawOtp).trim();
  if (!/^\d{6}$/.test(cleaned)) {
    throw new AppError("OTP code must be a 6-digit number.", 400);
  }

  return cleaned;
}

/**
 * Validates the OTP purpose.
 */
export function validateOtpPurpose(rawPurpose) {
  if (typeof rawPurpose !== "string") {
    throw new AppError(
      "OTP purpose is required (BUYER_REGISTER or LOGIN).",
      400
    );
  }

  const normalized = rawPurpose.trim().toUpperCase();
  if (!VALID_PURPOSES.has(normalized)) {
    throw new AppError(
      "Invalid OTP purpose. Allowed values: BUYER_REGISTER, LOGIN.",
      400
    );
  }

  return normalized;
}
