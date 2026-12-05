import {
  addVehicleImage,
  createVehicle,
  deleteShowroomVehicle,
  getShowroomVehicleById,
  listShowroomVehicles,
  removeVehicleImage,
  updateShowroomVehicle,
  updateVehicleImage,
} from "../services/vehicle.service.js";

/**
 * POST /api/showrooms/vehicles
 * OWNER, MANAGER, or SUB_MANAGER creates a vehicle for their approved showroom.
 */
export async function createShowroomVehicleHandler(req, res, next) {
  try {
    const vehicle = await createVehicle({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message: "Vehicle created successfully.",
      vehicle,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/vehicles
 * Lists vehicles belonging to the authenticated staff member's approved showroom.
 */
export async function listShowroomVehiclesHandler(req, res, next) {
  try {
    const vehicles = await listShowroomVehicles({
      actorShowroomId: req.user.showroom.id,
      query: req.query,
    });

    return res.status(200).json({
      status: "ok",
      showroomId: req.user.showroom.id,
      count: vehicles.length,
      vehicles,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/vehicles/:vehicleId
 * Returns details for a single vehicle in the caller's approved showroom.
 */
export async function getShowroomVehicleHandler(req, res, next) {
  try {
    const vehicle = await getShowroomVehicleById({
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      query: req.query,
    });

    return res.status(200).json({
      status: "ok",
      vehicle,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/vehicles/:vehicleId
 * Updates vehicle details (blocked if the vehicle is in an active auction).
 */
export async function updateShowroomVehicleHandler(req, res, next) {
  try {
    const vehicle = await updateShowroomVehicle({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Vehicle updated successfully.",
      vehicle,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/showrooms/vehicles/:vehicleId
 * Deletes a vehicle only if it is not referenced by auction history.
 */
export async function deleteShowroomVehicleHandler(req, res, next) {
  try {
    const result = await deleteShowroomVehicle({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Vehicle deleted successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/vehicles/:vehicleId/images
 * Adds an image URL record to a vehicle.
 */
export async function addVehicleImageHandler(req, res, next) {
  try {
    const image = await addVehicleImage({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message: "Vehicle image added successfully.",
      image,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/vehicles/:vehicleId/images/:imageId
 * Updates a vehicle image record.
 */
export async function updateVehicleImageHandler(req, res, next) {
  try {
    const image = await updateVehicleImage({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      rawImageId: req.params.imageId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Vehicle image updated successfully.",
      image,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/showrooms/vehicles/:vehicleId/images/:imageId
 * Removes a vehicle image record.
 */
export async function removeVehicleImageHandler(req, res, next) {
  try {
    const result = await removeVehicleImage({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawVehicleId: req.params.vehicleId,
      rawImageId: req.params.imageId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Vehicle image removed successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
