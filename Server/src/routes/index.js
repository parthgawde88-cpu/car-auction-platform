import { Router } from "express";
import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";
import showroomRoutes from "./showroom.routes.js";
import adminShowroomRoutes from "./admin.showroom.routes.js";
import publicAuctionRoutes from "./public.auction.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/showrooms", showroomRoutes);
router.use("/admin/showrooms", adminShowroomRoutes);
router.use("/auctions", publicAuctionRoutes);

export default router;
