import { Router } from "express";
import {
  approveShowroomAdmin,
  getPendingShowrooms,
  getShowroomByIdAdmin,
  rejectShowroomAdmin,
  verifyShowroomDocumentAdmin,
} from "../controllers/showroom.controller.js";
import {
  authenticate,
  requirePlatformAdmin,
} from "../middleware/auth.middleware.js";

const router = Router();

// All routes under /api/admin/showrooms require an authenticated PLATFORM_ADMIN
router.use(authenticate, requirePlatformAdmin);

router.get("/pending", getPendingShowrooms);
router.get("/:showroomId", getShowroomByIdAdmin);
router.patch(
  "/:showroomId/documents/:documentId/verify",
  verifyShowroomDocumentAdmin
);
router.post("/:showroomId/approve", approveShowroomAdmin);
router.post("/:showroomId/reject", rejectShowroomAdmin);

export default router;
