import {
  approveShowroomApplication,
  getApprovedShowroomForMember,
  getMyShowroomApplications,
  getShowroomApplicationDetails,
  listPendingShowroomApplications,
  rejectShowroomApplication,
  submitShowroomApplication,
  verifyShowroomDocument,
} from "../services/showroom.service.js";

/**
 * POST /api/showrooms/apply
 * Authenticated BUYER submits a showroom registration application.
 */
export async function applyForShowroom(req, res, next) {
  try {
    const showroom = await submitShowroomApplication({
      userId: req.user.id,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message:
        "Showroom application submitted successfully and is pending admin review.",
      showroom,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/my-application
 * Authenticated applicant views their showroom application status and history.
 */
export async function getMyApplication(req, res, next) {
  try {
    const data = await getMyShowroomApplications({ userId: req.user.id });

    return res.status(200).json({
      status: "ok",
      ...data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/me
 * Authorized members of an APPROVED showroom retrieve their showroom details.
 */
export async function getMyApprovedShowroom(req, res, next) {
  try {
    const showroom = await getApprovedShowroomForMember({
      showroomId: req.user.showroom.id,
    });

    return res.status(200).json({
      status: "ok",
      showroom,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/showrooms/pending
 * PLATFORM_ADMIN lists all PENDING showroom applications.
 */
export async function getPendingShowrooms(_req, res, next) {
  try {
    const applications = await listPendingShowroomApplications();

    return res.status(200).json({
      status: "ok",
      count: applications.length,
      applications,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/admin/showrooms/:showroomId
 * PLATFORM_ADMIN inspects full details of a showroom application.
 */
export async function getShowroomByIdAdmin(req, res, next) {
  try {
    const showroom = await getShowroomApplicationDetails({
      rawShowroomId: req.params.showroomId,
    });

    return res.status(200).json({
      status: "ok",
      showroom,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/admin/showrooms/:showroomId/documents/:documentId/verify
 * PLATFORM_ADMIN individually verifies a showroom application document.
 */
export async function verifyShowroomDocumentAdmin(req, res, next) {
  try {
    const result = await verifyShowroomDocument({
      rawShowroomId: req.params.showroomId,
      rawDocumentId: req.params.documentId,
      adminUserId: req.user.id,
    });

    return res.status(200).json({
      status: "ok",
      message: result.alreadyVerified
        ? "Showroom document was already verified."
        : "Showroom document verified successfully.",
      document: result.document,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/admin/showrooms/:showroomId/approve
 * PLATFORM_ADMIN approves a PENDING showroom application.
 */
export async function approveShowroomAdmin(req, res, next) {
  try {
    const showroom = await approveShowroomApplication({
      rawShowroomId: req.params.showroomId,
      adminUserId: req.user.id,
    });

    return res.status(200).json({
      status: "ok",
      message:
        "Showroom application approved. Applicant has been assigned as showroom OWNER.",
      showroom,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/admin/showrooms/:showroomId/reject
 * PLATFORM_ADMIN rejects a PENDING showroom application with a reason.
 */
export async function rejectShowroomAdmin(req, res, next) {
  try {
    const { reason } = req.body || {};
    const showroom = await rejectShowroomApplication({
      rawShowroomId: req.params.showroomId,
      adminUserId: req.user.id,
      reason,
    });

    return res.status(200).json({
      status: "ok",
      message: "Showroom application rejected.",
      showroom,
    });
  } catch (error) {
    return next(error);
  }
}
