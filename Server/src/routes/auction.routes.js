import { Router } from "express";
import {
  assignAuctionVehiclesHandler,
  cancelAuctionHandler,
  createAuctionHandler,
  endAuctionHandler,
  getShowroomAuctionHandler,
  listAuctionVehiclesHandler,
  listShowroomAuctionsHandler,
  removeAuctionVehicleHandler,
  reorderAuctionVehiclesHandler,
  startAuctionHandler,
  updateAuctionHandler,
} from "../controllers/auction.controller.js";
import {
  authenticate,
  requireApprovedShowroom,
  requireShowroomManager,
  requireStaff,
} from "../middleware/auth.middleware.js";

const router = Router();

// All showroom auction routes require active STAFF of an APPROVED showroom
router.use(authenticate, requireStaff, requireApprovedShowroom);

// Read-only showroom auction access (any active showroom staff)
router.get("/", listShowroomAuctionsHandler);
router.get("/:auctionId", getShowroomAuctionHandler);
router.get("/:auctionId/vehicles", listAuctionVehiclesHandler);

// Auction management & lifecycle (OWNER, MANAGER, SUB_MANAGER only)
router.post("/", requireShowroomManager, createAuctionHandler);
router.patch("/:auctionId", requireShowroomManager, updateAuctionHandler);

router.post(
  "/:auctionId/vehicles",
  requireShowroomManager,
  assignAuctionVehiclesHandler
);
router.patch(
  "/:auctionId/vehicles/reorder",
  requireShowroomManager,
  reorderAuctionVehiclesHandler
);
router.delete(
  "/:auctionId/vehicles/:vehicleId",
  requireShowroomManager,
  removeAuctionVehicleHandler
);

router.post("/:auctionId/start", requireShowroomManager, startAuctionHandler);
router.post("/:auctionId/end", requireShowroomManager, endAuctionHandler);
router.post("/:auctionId/cancel", requireShowroomManager, cancelAuctionHandler);

export default router;
