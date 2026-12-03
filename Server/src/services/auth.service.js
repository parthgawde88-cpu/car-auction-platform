import prisma from "../config/prisma.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";
import { signAccessToken } from "../utils/jwt.js";
import {
  OTP_PURPOSES,
  validateFullName,
  validateOtpCode,
  validateOtpPurpose,
  validatePhone,
} from "../utils/validators.js";
import {
  USER_AUTH_SELECT,
  resolveUserAuthContext,
} from "../utils/userProfile.js";
import { issueOtp, verifyOtp } from "./otp.service.js";

/**
 * Starts buyer self-registration by validating inputs, ensuring phone uniqueness,
 * and sending a simulated BUYER_REGISTER OTP.
 */
export async function initiateBuyerRegistration({ fullName, phone }) {
  const validName = validateFullName(fullName);
  const validPhone = validatePhone(phone);

  const existingUser = await prisma.users.findUnique({
    where: { phone: validPhone },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(
      "An account with this phone number already exists. Please log in instead.",
      409
    );
  }

  const otpMeta = await issueOtp({
    phone: validPhone,
    purpose: OTP_PURPOSES.BUYER_REGISTER,
    userId: null,
  });

  return {
    message: "Registration OTP sent. Verify the OTP to complete buyer registration.",
    purpose: OTP_PURPOSES.BUYER_REGISTER,
    phone: validPhone,
    fullName: validName,
    ...otpMeta,
  };
}

/**
 * Starts login for an existing BUYER or showroom STAFF user by checking database
 * status and membership before issuing a LOGIN OTP.
 */
export async function initiateLogin({ phone }) {
  const validPhone = validatePhone(phone);

  const user = await prisma.users.findUnique({
    where: { phone: validPhone },
    select: USER_AUTH_SELECT,
  });

  if (!user) {
    throw new AppError(
      "No registered account found for this phone number.",
      404
    );
  }

  // Validate account status and staff showroom linkage before issuing OTP
  resolveUserAuthContext(user);

  const otpMeta = await issueOtp({
    phone: validPhone,
    purpose: OTP_PURPOSES.LOGIN,
    userId: user.id,
  });

  return {
    message: "Login OTP sent. Verify the OTP to receive an access token.",
    purpose: OTP_PURPOSES.LOGIN,
    phone: validPhone,
    ...otpMeta,
  };
}

/**
 * Unified OTP request/resend handler for LOGIN and BUYER_REGISTER.
 */
export async function requestOtp({ phone, purpose, fullName }) {
  const validPhone = validatePhone(phone);
  const validPurpose = validateOtpPurpose(purpose);

  if (validPurpose === OTP_PURPOSES.BUYER_REGISTER) {
    return initiateBuyerRegistration({ fullName, phone: validPhone });
  }

  return initiateLogin({ phone: validPhone });
}

/**
 * Verifies an OTP and issues a JWT access token.
 * - For BUYER_REGISTER: creates a BUYER user in PostgreSQL (ignoring any client role).
 * - For LOGIN: authenticates the existing buyer or staff user and resolves DB role.
 */
export async function verifyOtpAndAuthenticate({ phone, otp, purpose, fullName }) {
  const validPhone = validatePhone(phone);
  const validOtp = validateOtpCode(otp);
  const validPurpose = validateOtpPurpose(purpose);

  if (validPurpose === OTP_PURPOSES.BUYER_REGISTER) {
    const validName = validateFullName(fullName);

    const existingUser = await prisma.users.findUnique({
      where: { phone: validPhone },
      select: { id: true },
    });

    if (existingUser) {
      throw new AppError(
        "An account with this phone number already exists. Please log in instead.",
        409
      );
    }

    await verifyOtp({
      phone: validPhone,
      purpose: OTP_PURPOSES.BUYER_REGISTER,
      code: validOtp,
    });

    let createdUser;
    try {
      createdUser = await prisma.users.create({
        data: {
          full_name: validName,
          phone: validPhone,
          user_type: "BUYER",
          status: "ACTIVE",
        },
        select: USER_AUTH_SELECT,
      });
    } catch (error) {
      if (error.code === "P2002") {
        throw new AppError(
          "An account with this phone number already exists.",
          409
        );
      }
      throw error;
    }

    const authContext = resolveUserAuthContext(createdUser);
    const token = signAccessToken(authContext);

    return {
      message: "Buyer registration completed successfully.",
      isNewUser: true,
      token,
      tokenType: "Bearer",
      expiresIn: env.jwtExpiresIn,
      user: authContext,
    };
  }

  // LOGIN flow for existing buyers and showroom staff
  const user = await prisma.users.findUnique({
    where: { phone: validPhone },
    select: USER_AUTH_SELECT,
  });

  if (!user) {
    throw new AppError(
      "No registered account found for this phone number.",
      404
    );
  }

  const authContext = resolveUserAuthContext(user);

  await verifyOtp({
    phone: validPhone,
    purpose: OTP_PURPOSES.LOGIN,
    code: validOtp,
  });

  const token = signAccessToken(authContext);

  return {
    message: "Login successful.",
    isNewUser: false,
    token,
    tokenType: "Bearer",
    expiresIn: env.jwtExpiresIn,
    user: authContext,
  };
}
