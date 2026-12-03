import {
  changeShowroomStaffRole,
  createShowroomStaff,
  deactivateShowroomStaff,
  listShowroomStaff,
  reactivateShowroomStaff,
  updateShowroomStaffDetails,
} from "../services/staff.service.js";

/**
 * GET /api/showrooms/staff
 * Lists all members of the authenticated user's approved showroom.
 */
export async function getStaffList(req, res, next) {
  try {
    const members = await listShowroomStaff({
      actorShowroomId: req.user.showroom.id,
      requestedShowroomId: req.query?.showroomId,
    });

    return res.status(200).json({
      status: "ok",
      showroomId: req.user.showroom.id,
      count: members.length,
      members,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/staff
 * Creates a new staff user and ACTIVE showroom_members entry for this showroom.
 */
export async function addStaff(req, res, next) {
  try {
    const member = await createShowroomStaff({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message: "Showroom staff member created successfully.",
      member,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/staff/:memberId
 * Updates permitted employee details (fullName, email, address).
 */
export async function updateStaffDetails(req, res, next) {
  try {
    const member = await updateShowroomStaffDetails({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawMemberId: req.params.memberId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Staff member details updated successfully.",
      member,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/staff/:memberId/role
 * Changes a staff member's role within the caller's role authority.
 */
export async function updateStaffRole(req, res, next) {
  try {
    const member = await changeShowroomStaffRole({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawMemberId: req.params.memberId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Staff member role updated successfully.",
      member,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/staff/:memberId/deactivate
 * Deactivates a showroom staff membership.
 */
export async function deactivateStaff(req, res, next) {
  try {
    const member = await deactivateShowroomStaff({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawMemberId: req.params.memberId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Staff member deactivated successfully.",
      member,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/staff/:memberId/reactivate
 * Reactivates an inactive showroom staff membership.
 */
export async function reactivateStaff(req, res, next) {
  try {
    const member = await reactivateShowroomStaff({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawMemberId: req.params.memberId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Staff member reactivated successfully.",
      member,
    });
  } catch (error) {
    return next(error);
  }
}
