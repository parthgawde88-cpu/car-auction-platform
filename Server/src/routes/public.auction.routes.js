import { Router } from "express";
import {
  getPublicAuctionHandler,
  listPublicAuctionsHandler,
} from "../controllers/auction.controller.js";

const router = Router();

// Public read-only discovery routes for visitors and buyers
router.get("/", listPublicAuctionsHandler);
router.get("/:auctionId", getPublicAuctionHandler);

export default router;
