import { AppError } from "./errors.js";
import { validatePhone } from "./validators.js";

const INDIAN_PIN_REGEX = /^[1-9]\d{5}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const REQUIRED_SHOWROOM_DOCUMENT_TYPES = [
  "GST_CERTIFICATE",
  "TRADE_LICENSE",
];

/**
 * Validates a required trimmed text field within length bounds.
 */
export function validateRequiredText(rawValue, fieldLabel, minLen, maxLen) {
  if (typeof rawValue !== "string") {
    throw new AppError(`${fieldLabel} is required.`, 400);
  }

  const cleaned = rawValue.trim().replace(/\s+/g, " ");
  if (cleaned.length < minLen || cleaned.length > maxLen) {
    throw new AppError(
      `${fieldLabel} must be between ${minLen} and ${maxLen} characters.`,
      400
    );
  }

  return cleaned;
}

/**
 * Validates a 6-digit Indian PIN code (first digit 1-9).
 */
export function validatePinCode(rawPinCode) {
  if (rawPinCode === undefined || rawPinCode === null || rawPinCode === "") {
    throw new AppError("PIN code is required.", 400);
  }

  if (typeof rawPinCode !== "string") {
    throw new AppError("PIN code must be a string.", 400);
  }

  const cleaned = rawPinCode.trim();
  if (!INDIAN_PIN_REGEX.test(cleaned)) {
    throw new AppError(
      "Invalid Indian PIN code. Enter a 6-digit PIN code (cannot start with 0).",
      400
    );
  }

  return cleaned;
}

/**
 * Validates an optional email address.
 */
export function validateOptionalEmail(rawEmail) {
  if (rawEmail === undefined || rawEmail === null || rawEmail === "") {
    return null;
  }

  if (typeof rawEmail !== "string") {
    throw new AppError("Email must be a string.", 400);
  }

  const cleaned = rawEmail.trim().toLowerCase();
  if (cleaned.length > 150 || !EMAIL_REGEX.test(cleaned)) {
    throw new AppError("Invalid email address.", 400);
  }

  return cleaned;
}

/**
 * Validates required showroom business documents supported by showroom_documents.
 */
export function validateShowroomDocuments(rawDocuments) {
  if (!Array.isArray(rawDocuments) || rawDocuments.length === 0) {
    throw new AppError(
      "At least one business document is required.",
      400
    );
  }

  if (rawDocuments.length > 10) {
    throw new AppError(
      "A maximum of 10 business documents can be submitted per application.",
      400
    );
  }

  return rawDocuments.map((doc, index) => {
    if (!doc || typeof doc !== "object") {
      throw new AppError(
        `Document at index ${index} must be an object.`,
        400
      );
    }

    const documentType = validateRequiredText(
      doc.documentType,
      `documents[${index}].documentType`,
      2,
      100
    ).toUpperCase();

    if (typeof doc.documentUrl !== "string" || doc.documentUrl.trim() === "") {
      throw new AppError(
        `documents[${index}].documentUrl is required.`,
        400
      );
    }

    const documentUrl = doc.documentUrl.trim();
    let parsedUrl;
    try {
      parsedUrl = new URL(documentUrl);
    } catch {
      throw new AppError(
        `documents[${index}].documentUrl must be a valid http/https URL.`,
        400
      );
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new AppError(
        `documents[${index}].documentUrl must use http or https.`,
        400
      );
    }

    return {
      documentType,
      documentUrl,
    };
  });
}

/**
 * Validates optional bank account details supported by bank_accounts.
 */
export function validateOptionalBankAccount(rawBank) {
  if (rawBank === undefined || rawBank === null) {
    return null;
  }

  if (typeof rawBank !== "object" || Array.isArray(rawBank)) {
    throw new AppError("bankAccount must be an object.", 400);
  }

  const accountHolderName = validateRequiredText(
    rawBank.accountHolderName,
    "bankAccount.accountHolderName",
    2,
    150
  );

  if (typeof rawBank.accountNumber !== "string") {
    throw new AppError("bankAccount.accountNumber is required.", 400);
  }

  const accountNumber = rawBank.accountNumber.trim();
  if (!/^\d{6,20}$/.test(accountNumber)) {
    throw new AppError(
      "bankAccount.accountNumber must contain 6 to 20 digits.",
      400
    );
  }

  let bankName = null;
  if (rawBank.bankName !== undefined && rawBank.bankName !== null && rawBank.bankName !== "") {
    bankName = validateRequiredText(
      rawBank.bankName,
      "bankAccount.bankName",
      2,
      150
    );
  }

  let ifscCode = null;
  if (rawBank.ifscCode !== undefined && rawBank.ifscCode !== null && rawBank.ifscCode !== "") {
    if (typeof rawBank.ifscCode !== "string") {
      throw new AppError("bankAccount.ifscCode must be a string.", 400);
    }
    ifscCode = rawBank.ifscCode.trim().toUpperCase();
    if (!IFSC_REGEX.test(ifscCode)) {
      throw new AppError(
        "Invalid bankAccount.ifscCode format (e.g. HDFC0001234).",
        400
      );
    }
  }

  let upiId = null;
  if (rawBank.upiId !== undefined && rawBank.upiId !== null && rawBank.upiId !== "") {
    if (typeof rawBank.upiId !== "string") {
      throw new AppError("bankAccount.upiId must be a string.", 400);
    }
    upiId = rawBank.upiId.trim();
    if (upiId.length > 150 || !/^[\w.-]+@[\w.-]+$/.test(upiId)) {
      throw new AppError("Invalid bankAccount.upiId format.", 400);
    }
  }

  return {
    accountHolderName,
    bankName,
    accountNumber,
    ifscCode,
    upiId,
  };
}

/**
 * Validates the complete showroom application payload.
 * Reuses validatePhone for Indian mobile validation and normalization.
 */
export function validateShowroomApplicationInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  return {
    showroomName: validateRequiredText(payload.showroomName, "showroomName", 2, 200),
    phone: validatePhone(payload.phone),
    email: validateOptionalEmail(payload.email),
    address: validateRequiredText(payload.address, "address", 5, 500),
    city: validateRequiredText(payload.city, "city", 2, 100),
    state: validateRequiredText(payload.state, "state", 2, 100),
    pinCode: validatePinCode(payload.pinCode),
    documents: validateShowroomDocuments(payload.documents),
    bankAccount: validateOptionalBankAccount(payload.bankAccount),
  };
}

/**
 * Validates a positive BigInt route parameter ID.
 */
export function validateBigIntId(rawId, label = "ID") {
  const cleaned = String(rawId ?? "").trim();
  if (!/^[1-9]\d*$/.test(cleaned)) {
    throw new AppError(`Invalid ${label}. Must be a positive integer.`, 400);
  }

  return BigInt(cleaned);
}

/**
 * Validates an admin rejection reason.
 */
export function validateRejectionReason(rawReason) {
  return validateRequiredText(rawReason, "reason", 5, 1000);
}
