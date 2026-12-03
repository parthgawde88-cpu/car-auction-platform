import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";
import {
  generateOtpCode,
  hashOtpCode,
  verifyOtpCode,
} from "../utils/otp.js";

const MAX_OTPS_PER_WINDOW = 5;
const OTP_WINDOW_MS = 15 * 60 * 1000;

/**
 * Generates, hashes, stores, and simulates sending a 6-digit OTP.
 * Enforces resend cooldown and per-phone request caps.
 */
export async function issueOtp({ phone, purpose, userId = null }) {
  const now = new Date();
  const cooldownMs = env.otpResendCooldownSeconds * 1000;

  const latestOtp = await prisma.otp_codes.findFirst({
    where: { phone, purpose },
    orderBy: { created_at: "desc" },
    select: { id: true, created_at: true },
  });

  if (latestOtp) {
    const elapsedMs = now.getTime() - latestOtp.created_at.getTime();
    if (elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.ceil((cooldownMs - elapsedMs) / 1000);
      throw new AppError(
        `Please wait ${retryAfterSeconds} second(s) before requesting another OTP.`,
        429,
        { retryAfterSeconds }
      );
    }
  }

  const windowStart = new Date(now.getTime() - OTP_WINDOW_MS);
  const recentCount = await prisma.otp_codes.count({
    where: {
      phone,
      purpose,
      created_at: { gte: windowStart },
    },
  });

  if (recentCount >= MAX_OTPS_PER_WINDOW) {
    throw new AppError(
      "Too many OTP requests for this phone number. Please try again later.",
      429
    );
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode({ code, phone, purpose });
  const expiresInSeconds = env.otpExpiresMinutes * 60;
  const expiresAt = new Date(now.getTime() + expiresInSeconds * 1000);

  await prisma.$transaction(async (tx) => {
    // Invalidate previous unused OTPs for this phone and purpose
    await tx.otp_codes.updateMany({
      where: {
        phone,
        purpose,
        used_at: null,
      },
      data: {
        used_at: now,
      },
    });

    await tx.otp_codes.create({
      data: {
        user_id: userId,
        phone,
        code_hash: codeHash,
        purpose,
        expires_at: expiresAt,
        attempts: 0,
        created_at: now,
      },
    });
  });

  if (env.nodeEnv === "development") {
    console.log(
      `[OTP Simulation] Purpose: ${purpose} | Phone: ${phone} | Code: ${code} (expires in ${env.otpExpiresMinutes}m)`
    );
  }

  const response = {
    expiresInSeconds,
    resendAvailableInSeconds: env.otpResendCooldownSeconds,
  };

  // Only expose simulated OTP in development mode; never in production
  if (env.nodeEnv === "development") {
    response.devOtp = code;
  }

  return response;
}

/**
 * Verifies an active OTP for a given phone and purpose.
 * Enforces expiration, attempt limits, constant-time hash comparison, and single-use.
 */
export async function verifyOtp({ phone, purpose, code }) {
  const otpRecord = await prisma.otp_codes.findFirst({
    where: {
      phone,
      purpose,
      used_at: null,
    },
    orderBy: { created_at: "desc" },
  });

  if (!otpRecord) {
    throw new AppError(
      "No active OTP found for this phone number. Please request a new OTP.",
      400
    );
  }

  const now = new Date();
  if (otpRecord.expires_at.getTime() <= now.getTime()) {
    throw new AppError("OTP has expired. Please request a new OTP.", 400);
  }

  if (otpRecord.attempts >= env.otpMaxAttempts) {
    throw new AppError(
      "Maximum OTP verification attempts exceeded. Please request a new OTP.",
      429
    );
  }

  const isMatch = verifyOtpCode({
    code,
    phone,
    purpose,
    storedHash: otpRecord.code_hash,
  });

  if (!isMatch) {
    const updated = await prisma.otp_codes.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });

    const remainingAttempts = Math.max(
      0,
      env.otpMaxAttempts - updated.attempts
    );

    if (remainingAttempts === 0) {
      throw new AppError(
        "Invalid OTP code. Maximum verification attempts reached. Please request a new OTP.",
        429
      );
    }

    throw new AppError(
      `Invalid OTP code. ${remainingAttempts} attempt(s) remaining.`,
      400
    );
  }

  // Atomically mark OTP as used to prevent concurrent reuse
  const marked = await prisma.otp_codes.updateMany({
    where: {
      id: otpRecord.id,
      used_at: null,
    },
    data: {
      used_at: now,
    },
  });

  if (marked.count !== 1) {
    throw new AppError(
      "This OTP has already been used. Please request a new OTP.",
      409
    );
  }

  return otpRecord;
}
