import { Router } from "express";
import {
  addStaff,
  deactivateStaff,
  getStaffList,
  reactivateStaff,
  updateStaffDetails,
  updateStaffRole,
} from "../controllers/staff.controller.js";
import {
  authenticate,
  requireApprovedShowroom,
  requireShowroomManager,
  requireStaff,
} from "../middleware/auth.middleware.js";

const router = Router();

// All showroom staff routes require an active STAFF user of an APPROVED showroom
router.use(authenticate, requireStaff, requireApprovedShowroom);

router.get("/", getStaffList);

// Management mutations require OWNER, MANAGER, or SUB_MANAGER
router.post("/", requireShowroomManager, addStaff);
router.patch("/:memberId", requireShowroomManager, updateStaffDetails);
router.patch("/:memberId/role", requireShowroomManager, updateStaffRole);
router.patch("/:memberId/deactivate", requireShowroomManager, deactivateStaff);
router.patch("/:memberId/reactivate", requireShowroomManager, reactivateStaff);

export default router;
