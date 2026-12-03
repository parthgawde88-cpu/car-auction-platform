import { Router } from "express";
import {
  applyForShowroom,
  getMyApplication,
  getMyApprovedShowroom,
} from "../controllers/showroom.controller.js";
import {
  authenticate,
  requireApprovedShowroom,
  requireBuyer,
  requireStaff,
} from "../middleware/auth.middleware.js";

const router = Router();

// Applicant routes
router.post("/apply", authenticate, requireBuyer, applyForShowroom);
router.get("/my-application", authenticate, getMyApplication);

// Approved showroom operational route (blocks PENDING / REJECTED / SUSPENDED showrooms)
router.get("/me", authenticate, requireStaff, requireApprovedShowroom, getMyApprovedShowroom);

export default router;
