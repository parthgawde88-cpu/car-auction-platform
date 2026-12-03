import {
  initiateBuyerRegistration,
  initiateLogin,
  requestOtp,
  verifyOtpAndAuthenticate,
} from "../services/auth.service.js";

/**
 * POST /api/auth/register
 * Initiates buyer self-registration and sends a simulated OTP.
 */
export async function registerBuyer(req, res, next) {
  try {
    const { fullName, phone } = req.body || {};
    const result = await initiateBuyerRegistration({ fullName, phone });

    return res.status(200).json({
      status: "ok",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/login
 * Initiates login for existing buyers or showroom staff and sends a simulated OTP.
 */
export async function login(req, res, next) {
  try {
    const { phone } = req.body || {};
    const result = await initiateLogin({ phone });

    return res.status(200).json({
      status: "ok",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/otp/request
 * Requests or resends an OTP for LOGIN or BUYER_REGISTER.
 */
export async function handleOtpRequest(req, res, next) {
  try {
    const { phone, purpose, fullName } = req.body || {};
    const result = await requestOtp({ phone, purpose, fullName });

    return res.status(200).json({
      status: "ok",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/auth/otp/verify
 * Verifies an OTP and returns a JWT access token + DB-resolved user profile.
 */
export async function handleOtpVerify(req, res, next) {
  try {
    const { phone, otp, purpose, fullName } = req.body || {};
    const result = await verifyOtpAndAuthenticate({
      phone,
      otp,
      purpose,
      fullName,
    });

    const statusCode = result.isNewUser ? 201 : 200;
    return res.status(statusCode).json({
      status: "ok",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auth/me
 * Returns the authenticated user's DB-resolved profile and role.
 */
export function getMe(req, res) {
  return res.status(200).json({
    status: "ok",
    user: req.user,
  });
}

/**
 * GET /api/auth/buyer/me
 * Verifies buyer-only access (staff are rejected with 403).
 */
export function getBuyerMe(req, res) {
  return res.status(200).json({
    status: "ok",
    message: "Buyer access verified.",
    user: req.user,
  });
}

/**
 * GET /api/auth/staff/me
 * Verifies showroom staff-only access (buyers are rejected with 403).
 */
export function getStaffMe(req, res) {
  return res.status(200).json({
    status: "ok",
    message: "Showroom staff access verified.",
    user: req.user,
  });
}
