import crypto from "node:crypto";
import { env } from "../config/env.js";

function getAesKey() {
  return crypto.createHash("sha256").update(env.dataEncryptionKey).digest();
}

/**
 * Encrypts sensitive plaintext using AES-256-GCM.
 * Format: "<ivHex>:<authTagHex>:<cipherHex>"
 */
export function encryptSensitiveValue(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted value.
 */
export function decryptSensitiveValue(payload) {
  const [ivHex, authTagHex, cipherHex] = String(payload).split(":");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getAesKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Returns a masked display string showing only the last 4 digits.
 */
export function maskAccountNumber(rawNumber) {
  const digits = String(rawNumber);
  if (digits.length <= 4) {
    return "****";
  }
  return `${"*".repeat(digits.length - 4)}${digits.slice(-4)}`;
}
