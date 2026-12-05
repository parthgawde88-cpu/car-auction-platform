import {
  assignVehiclesToAuction,
  cancelShowroomAuction,
  createShowroomAuction,
  endShowroomAuction,
  getPublicAuctionById,
  getShowroomAuctionById,
  listAuctionVehicles,
  listPublicAuctions,
  listShowroomAuctions,
  removeVehicleFromAuction,
  reorderAuctionVehicles,
  startShowroomAuction,
  updateShowroomAuction,
} from "../services/auction.service.js";

/**
 * POST /api/showrooms/auctions
 * OWNER, MANAGER, or SUB_MANAGER creates a DRAFT or SCHEDULED auction.
 */
export async function createAuctionHandler(req, res, next) {
  try {
    const auction = await createShowroomAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message: "Auction created successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/auctions
 * Lists auctions belonging to the authenticated staff member's showroom.
 */
export async function listShowroomAuctionsHandler(req, res, next) {
  try {
    const auctions = await listShowroomAuctions({
      actorShowroomId: req.user.showroom.id,
      query: req.query,
    });

    return res.status(200).json({
      status: "ok",
      showroomId: req.user.showroom.id,
      count: auctions.length,
      auctions,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/auctions/:auctionId
 * Gets full details of a showroom auction including assigned vehicles.
 */
export async function getShowroomAuctionHandler(req, res, next) {
  try {
    const auction = await getShowroomAuctionById({
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      query: req.query,
    });

    return res.status(200).json({
      status: "ok",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/auctions/:auctionId
 * Updates auction configuration before the auction starts.
 */
export async function updateAuctionHandler(req, res, next) {
  try {
    const auction = await updateShowroomAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Auction updated successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/auctions/:auctionId/vehicles
 * Assigns one or more showroom vehicles to a pre-start auction.
 */
export async function assignAuctionVehiclesHandler(req, res, next) {
  try {
    const auction = await assignVehiclesToAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(201).json({
      status: "ok",
      message: "Vehicle(s) assigned to auction successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/showrooms/auctions/:auctionId/vehicles
 * Lists assigned vehicles for a showroom auction in display order.
 */
export async function listAuctionVehiclesHandler(req, res, next) {
  try {
    const vehicles = await listAuctionVehicles({
      actorRole: req.user.role,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      query: req.query,
    });

    return res.status(200).json({
      status: "ok",
      auctionId: req.params.auctionId,
      count: vehicles.length,
      vehicles,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/showrooms/auctions/:auctionId/vehicles/:vehicleId
 * Removes a vehicle from a pre-start auction.
 */
export async function removeAuctionVehicleHandler(req, res, next) {
  try {
    const result = await removeVehicleFromAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      rawVehicleId: req.params.vehicleId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Vehicle removed from auction successfully.",
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/showrooms/auctions/:auctionId/vehicles/reorder
 * Reorders assigned vehicles in a pre-start auction.
 */
export async function reorderAuctionVehiclesHandler(req, res, next) {
  try {
    const auction = await reorderAuctionVehicles({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Auction vehicles reordered successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/auctions/:auctionId/start
 * Explicitly starts a SCHEDULED auction.
 */
export async function startAuctionHandler(req, res, next) {
  try {
    const auction = await startShowroomAuction({
      actorUserId: req.user.id,
      actorMemberId: req.user.showroom.memberId,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Auction started and is now LIVE.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/auctions/:auctionId/end
 * Ends a LIVE auction and records actual end time and reason.
 */
export async function endAuctionHandler(req, res, next) {
  try {
    const auction = await endShowroomAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Auction ended successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/showrooms/auctions/:auctionId/cancel
 * Cancels a DRAFT or SCHEDULED auction before it starts.
 */
export async function cancelAuctionHandler(req, res, next) {
  try {
    const auction = await cancelShowroomAuction({
      actorUserId: req.user.id,
      actorShowroomId: req.user.showroom.id,
      rawAuctionId: req.params.auctionId,
      payload: req.body,
    });

    return res.status(200).json({
      status: "ok",
      message: "Auction cancelled successfully.",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auctions
 * Public read-only listing of upcoming (SCHEDULED) and LIVE auctions of APPROVED showrooms.
 */
export async function listPublicAuctionsHandler(req, res, next) {
  try {
    const auctions = await listPublicAuctions({ query: req.query });

    return res.status(200).json({
      status: "ok",
      count: auctions.length,
      auctions,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/auctions/:auctionId
 * Public read-only details for an upcoming (SCHEDULED) or LIVE auction.
 */
export async function getPublicAuctionHandler(req, res, next) {
  try {
    const auction = await getPublicAuctionById({
      rawAuctionId: req.params.auctionId,
    });

    return res.status(200).json({
      status: "ok",
      auction,
    });
  } catch (error) {
    return next(error);
  }
}
