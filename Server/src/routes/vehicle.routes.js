import { Router } from "express";
import {
  addVehicleImageHandler,
  createShowroomVehicleHandler,
  deleteShowroomVehicleHandler,
  getShowroomVehicleHandler,
  listShowroomVehiclesHandler,
  removeVehicleImageHandler,
  updateShowroomVehicleHandler,
  updateVehicleImageHandler,
} from "../controllers/vehicle.controller.js";
import {
  authenticate,
  requireApprovedShowroom,
  requireShowroomManager,
  requireStaff,
} from "../middleware/auth.middleware.js";

const router = Router();

// All showroom vehicle routes require active STAFF belonging to an APPROVED showroom
router.use(authenticate, requireStaff, requireApprovedShowroom);

// View / list routes (any active showroom staff)
router.get("/", listShowroomVehiclesHandler);
router.get("/:vehicleId", getShowroomVehicleHandler);

// Create / update / delete routes (OWNER, MANAGER, SUB_MANAGER only)
router.post("/", requireShowroomManager, createShowroomVehicleHandler);
router.patch("/:vehicleId", requireShowroomManager, updateShowroomVehicleHandler);
router.delete("/:vehicleId", requireShowroomManager, deleteShowroomVehicleHandler);

// Vehicle image management routes (OWNER, MANAGER, SUB_MANAGER only)
router.post("/:vehicleId/images", requireShowroomManager, addVehicleImageHandler);
router.patch(
  "/:vehicleId/images/:imageId",
  requireShowroomManager,
  updateVehicleImageHandler
);
router.delete(
  "/:vehicleId/images/:imageId",
  requireShowroomManager,
  removeVehicleImageHandler
);

export default router;
