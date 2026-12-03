import crypto from "node:crypto";
import { env } from "../config/env.js";

/**
 * Generates a cryptographically random 6-digit OTP string.
 */
export function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Hashes an OTP with a random per-OTP salt and server OTP secret using HMAC-SHA256.
 * Format: "<saltHex>:<hmacHex>"
 */
export function hashOtpCode({ code, phone, purpose }) {
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto
    .createHmac("sha256", env.otpSecret)
    .update(`${salt}:${phone}:${purpose}:${code}`)
    .digest("hex");

  return `${salt}:${digest}`;
}

/**
 * Verifies a plaintext OTP against a stored "<saltHex>:<hmacHex>" hash in constant time.
 */
export function verifyOtpCode({ code, phone, purpose, storedHash }) {
  if (typeof storedHash !== "string" || !storedHash.includes(":")) {
    return false;
  }

  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) {
    return false;
  }

  const actualBuffer = crypto
    .createHmac("sha256", env.otpSecret)
    .update(`${salt}:${phone}:${purpose}:${code}`)
    .digest();

  const expectedBuffer = Buffer.from(expectedHex, "hex");
  if (actualBuffer.length !== expectedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}
