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
import staffRoutes from "./staff.routes.js";
import vehicleRoutes from "./vehicle.routes.js";
import auctionRoutes from "./auction.routes.js";

const router = Router();

// Applicant routes
router.post("/apply", authenticate, requireBuyer, applyForShowroom);
router.get("/my-application", authenticate, getMyApplication);

// Approved showroom operational route (blocks PENDING / REJECTED / SUSPENDED showrooms)
router.get("/me", authenticate, requireStaff, requireApprovedShowroom, getMyApprovedShowroom);

// Showroom staff management routes (/api/showrooms/staff/...)
router.use("/staff", staffRoutes);

// Showroom vehicle management routes (/api/showrooms/vehicles/...)
router.use("/vehicles", vehicleRoutes);

// Showroom auction management routes (/api/showrooms/auctions/...)
router.use("/auctions", auctionRoutes);

export default router;
