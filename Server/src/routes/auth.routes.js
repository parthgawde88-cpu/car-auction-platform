import { Router } from "express";
import {
  getBuyerMe,
  getMe,
  getStaffMe,
  handleOtpRequest,
  handleOtpVerify,
  login,
  registerBuyer,
} from "../controllers/auth.controller.js";
import {
  authenticate,
  requireBuyer,
  requireStaff,
} from "../middleware/auth.middleware.js";
import { authRateLimiter, otpRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();

// Apply general rate limiting across all /api/auth routes
router.use(authRateLimiter);

// Public authentication & OTP routes (with stricter OTP rate limiting)
router.post("/register", otpRateLimiter, registerBuyer);
router.post("/login", otpRateLimiter, login);
router.post("/otp/request", otpRateLimiter, handleOtpRequest);
router.post("/otp/verify", otpRateLimiter, handleOtpVerify);

// Protected routes verifying JWT and database-resolved roles
router.get("/me", authenticate, getMe);
router.get("/buyer/me", authenticate, requireBuyer, getBuyerMe);
router.get("/staff/me", authenticate, requireStaff, getStaffMe);

export default router;
