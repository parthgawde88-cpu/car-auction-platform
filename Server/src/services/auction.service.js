import prisma from "../config/prisma.js";
import { AppError } from "../utils/errors.js";
import {
  validateAssignVehiclesInput,
  validateBigIntId,
  validateCancelAuctionInput,
  validateCreateAuctionInput,
  validateEndAuctionInput,
  validateReorderVehiclesInput,
  validateUpdateAuctionInput,
} from "../utils/auctionValidators.js";
import { recordActivityLog } from "./activityLog.service.js";

const MANAGEMENT_ROLES = new Set(["OWNER", "MANAGER", "SUB_MANAGER"]);

const SHOWROOM_AUCTION_INCLUDE = {
  auction_vehicles: {
    orderBy: [{ lot_number: "asc" }, { id: "asc" }],
    include: {
      vehicles: {
        include: {
          vehicle_images: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              image_type: true,
              image_url: true,
            },
          },
        },
      },
    },
  },
};

const PUBLIC_AUCTION_INCLUDE = {
  showrooms: {
    select: {
      id: true,
      showroom_name: true,
      city: true,
      state: true,
      status: true,
    },
  },
  auction_vehicles: {
    orderBy: [{ lot_number: "asc" }, { id: "asc" }],
    include: {
      vehicles: {
        select: {
          id: true,
          make: true,
          model: true,
          manufacturing_year: true,
          colour: true,
          owner_number: true,
          condition: true,
          description: true,
          vehicle_images: {
            where: { image_type: { not: "PAPERWORK_DETAILS" } },
            orderBy: { id: "asc" },
            select: {
              id: true,
              image_type: true,
              image_url: true,
            },
          },
        },
      },
    },
  },
};

function assertSameShowroom(requestedShowroomId, actorShowroomId) {
  if (
    requestedShowroomId !== undefined &&
    requestedShowroomId !== null &&
    String(requestedShowroomId).trim() !== ""
  ) {
    if (String(requestedShowroomId).trim() !== String(actorShowroomId)) {
      throw new AppError(
        "Access denied. You cannot access or manage another showroom's auctions.",
        403
      );
    }
  }
}

function serializeShowroomAuctionVehicle(av, { includePrivateUrls = false } = {}) {
  return {
    id: String(av.id),
    auctionId: String(av.auction_id),
    vehicleId: String(av.vehicle_id),
    lotNumber: av.lot_number,
    startingPrice: Number(av.starting_price),
    currentPrice: Number(av.current_price),
    minimumIncrement: Number(av.minimum_increment),
    status: av.status,
    offerCount: av.offer_count,
    createdAt: av.created_at,
    vehicle: av.vehicles
      ? {
          id: String(av.vehicles.id),
          registrationNumber: av.vehicles.registration_number,
          make: av.vehicles.make,
          model: av.vehicles.model,
          manufacturingYear: av.vehicles.manufacturing_year,
          colour: av.vehicles.colour,
          ownerNumber: av.vehicles.owner_number,
          condition: av.vehicles.condition,
          description: av.vehicles.description,
          images: (av.vehicles.vehicle_images || []).map((img) => {
            const isPrivate = img.image_type === "PAPERWORK_DETAILS";
            return {
              id: String(img.id),
              imageType: img.image_type,
              isPrivateDocument: isPrivate,
              imageUrl: !isPrivate || includePrivateUrls ? img.image_url : null,
            };
          }),
        }
      : null,
  };
}

function serializeShowroomAuction(
  auction,
  { includeVehicles = true, includePrivateUrls = false } = {}
) {
  const vehicles = auction.auction_vehicles || [];
  const result = {
    id: String(auction.id),
    showroomId: String(auction.showroom_id),
    auctionName: auction.auction_name,
    scheduledStart: auction.scheduled_start,
    startedAt: auction.started_at,
    endedAt: auction.ended_at,
    endReason: auction.end_reason,
    endReasonDetails: auction.end_reason_details,
    depositAmount: Number(auction.deposit_amount),
    status: auction.status,
    activeControllerId: auction.active_controller_id
      ? String(auction.active_controller_id)
      : null,
    vehicleCount: vehicles.length,
    createdAt: auction.created_at,
    updatedAt: auction.updated_at,
  };

  if (includeVehicles) {
    result.vehicles = vehicles.map((av) =>
      serializeShowroomAuctionVehicle(av, { includePrivateUrls })
    );
  }

  return result;
}

function serializePublicAuction(auction, { includeVehicles = false } = {}) {
  const vehicles = auction.auction_vehicles || [];
  const result = {
    id: String(auction.id),
    auctionName: auction.auction_name,
    scheduledStart: auction.scheduled_start,
    startedAt: auction.started_at,
    depositAmount: Number(auction.deposit_amount),
    status: auction.status,
    vehicleCount: auction._count?.auction_vehicles ?? vehicles.length,
    showroom: auction.showrooms
      ? {
          id: String(auction.showrooms.id),
          name: auction.showrooms.showroom_name,
          city: auction.showrooms.city,
          state: auction.showrooms.state,
        }
      : null,
  };

  if (includeVehicles) {
    result.vehicles = vehicles.map((av) => ({
      id: String(av.id),
      vehicleId: String(av.vehicle_id),
      lotNumber: av.lot_number,
      startingPrice: Number(av.starting_price),
      currentPrice: Number(av.current_price),
      minimumIncrement: Number(av.minimum_increment),
      status: av.status,
      vehicle: av.vehicles
        ? {
            id: String(av.vehicles.id),
            make: av.vehicles.make,
            model: av.vehicles.model,
            manufacturingYear: av.vehicles.manufacturing_year,
            colour: av.vehicles.colour,
            ownerNumber: av.vehicles.owner_number,
            condition: av.vehicles.condition,
            description: av.vehicles.description,
            images: (av.vehicles.vehicle_images || []).map((img) => ({
              id: String(img.id),
              imageType: img.image_type,
              imageUrl: img.image_url,
            })),
          }
        : null,
    }));
  }

  return result;
}

async function lockAuctionForShowroom(tx, auctionId, actorShowroomId) {
  const rows = await tx.$queryRaw`
    SELECT id, showroom_id, status::text AS status, started_at
    FROM public.auctions
    WHERE id = ${auctionId}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new AppError("Auction not found.", 404);
  }

  const row = rows[0];
  if (BigInt(row.showroom_id) !== actorShowroomId) {
    throw new AppError(
      "Access denied. Auction belongs to another showroom.",
      403
    );
  }

  return {
    id: BigInt(row.id),
    showroomId: BigInt(row.showroom_id),
    status: row.status,
    startedAt: row.started_at,
  };
}

/**
 * Creates a new DRAFT or SCHEDULED auction for the caller's APPROVED showroom.
 */
export async function createShowroomAuction({
  actorUserId,
  actorShowroomId,
  payload,
}) {
  const input = validateCreateAuctionInput(payload);
  assertSameShowroom(input.requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const created = await prisma.$transaction(async (tx) => {
    const showroomRows = await tx.$queryRaw`
      SELECT id, status::text AS status
      FROM public.showrooms
      WHERE id = ${showroomId}
      FOR UPDATE
    `;

    if (showroomRows.length === 0) {
      throw new AppError("Showroom not found.", 404);
    }
    if (showroomRows[0].status !== "APPROVED") {
      throw new AppError("Only approved showrooms can create auctions.", 403);
    }

    const auction = await tx.auctions.create({
      data: {
        showroom_id: showroomId,
        auction_name: input.auctionName,
        scheduled_start: input.scheduledStart,
        deposit_amount: input.depositAmount,
        status: input.status,
        created_at: now,
        updated_at: now,
      },
      include: SHOWROOM_AUCTION_INCLUDE,
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_CREATED",
      entityType: "AUCTION",
      entityId: auction.id,
      details: {
        auctionId: String(auction.id),
        auctionName: auction.auction_name,
        scheduledStart: auction.scheduled_start,
        depositAmount: Number(auction.deposit_amount),
        status: auction.status,
      },
      createdAt: now,
    });

    return auction;
  });

  return serializeShowroomAuction(created, {
    includeVehicles: true,
    includePrivateUrls: true,
  });
}

/**
 * Lists all auctions belonging strictly to the authenticated staff member's showroom.
 */
export async function listShowroomAuctions({ actorShowroomId, query = {} }) {
  assertSameShowroom(query.showroomId, actorShowroomId);
  const showroomId = BigInt(actorShowroomId);

  const auctions = await prisma.auctions.findMany({
    where: { showroom_id: showroomId },
    orderBy: [{ scheduled_start: "desc" }, { id: "desc" }],
    include: SHOWROOM_AUCTION_INCLUDE,
  });

  return auctions.map((a) =>
    serializeShowroomAuction(a, {
      includeVehicles: false,
      includePrivateUrls: false,
    })
  );
}

/**
 * Gets full showroom auction details including assigned vehicles ordered by lotNumber.
 */
export async function getShowroomAuctionById({
  actorRole,
  actorShowroomId,
  rawAuctionId,
  query = {},
}) {
  assertSameShowroom(query.showroomId, actorShowroomId);
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const showroomId = BigInt(actorShowroomId);

  const auction = await prisma.auctions.findUnique({
    where: { id: auctionId },
    include: SHOWROOM_AUCTION_INCLUDE,
  });

  if (!auction) {
    throw new AppError("Auction not found.", 404);
  }

  if (auction.showroom_id !== showroomId) {
    throw new AppError(
      "Access denied. Auction belongs to another showroom.",
      403
    );
  }

  return serializeShowroomAuction(auction, {
    includeVehicles: true,
    includePrivateUrls: MANAGEMENT_ROLES.has(actorRole),
  });
}

/**
 * Updates editable auction configuration (title, scheduledStart, depositAmount, DRAFT->SCHEDULED)
 * strictly before the auction starts.
 */
export async function updateShowroomAuction({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  payload,
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const { updates, requestedShowroomId } = validateUpdateAuctionInput(payload);
  assertSameShowroom(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await lockAuctionForShowroom(tx, auctionId, showroomId);
    if (!["DRAFT", "SCHEDULED"].includes(locked.status)) {
      throw new AppError(
        `Cannot update an auction with status ${locked.status}.`,
        409
      );
    }

    const saved = await tx.auctions.update({
      where: { id: auctionId },
      data: {
        ...updates,
        updated_at: now,
      },
      include: SHOWROOM_AUCTION_INCLUDE,
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_UPDATED",
      entityType: "AUCTION",
      entityId: auctionId,
      details: {
        auctionId: String(auctionId),
        previousStatus: locked.status,
        newStatus: saved.status,
        updatedFields: Object.keys(updates),
      },
      createdAt: now,
    });

    return saved;
  });

  return serializeShowroomAuction(updated, {
    includeVehicles: true,
    includePrivateUrls: true,
  });
}

/**
 * Assigns one or more existing showroom vehicles to a DRAFT/SCHEDULED auction atomically.
 * Locks the auction and all target vehicles FOR UPDATE to prevent concurrent double-booking.
 */
export async function assignVehiclesToAuction({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  payload,
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const { items, requestedShowroomId } = validateAssignVehiclesInput(payload);
  assertSameShowroom(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  try {
    const assigned = await prisma.$transaction(async (tx) => {
      const lockedAuction = await lockAuctionForShowroom(
        tx,
        auctionId,
        showroomId
      );

      if (!["DRAFT", "SCHEDULED"].includes(lockedAuction.status)) {
        throw new AppError(
          `Cannot add vehicles after auction status is ${lockedAuction.status}.`,
          409
        );
      }

      // Lock vehicles in deterministic ID order to prevent deadlocks
      const sortedVehicleIds = [...items.map((i) => i.vehicleId)].sort((a, b) =>
        a < b ? -1 : a > b ? 1 : 0
      );

      const lockedVehicles = await tx.$queryRaw`
        SELECT id, showroom_id
        FROM public.vehicles
        WHERE id = ANY(${sortedVehicleIds}::bigint[])
        ORDER BY id
        FOR UPDATE
      `;

      const vehicleMap = new Map(
        lockedVehicles.map((v) => [String(v.id), BigInt(v.showroom_id)])
      );

      for (const item of items) {
        const key = String(item.vehicleId);
        if (!vehicleMap.has(key)) {
          throw new AppError(`Vehicle ${key} not found.`, 404);
        }
        if (vehicleMap.get(key) !== showroomId) {
          throw new AppError(
            `Access denied. Vehicle ${key} belongs to another showroom.`,
            403
          );
        }
      }

      // Check for duplicate assignment in this auction or active/scheduled conflict in another auction
      const conflictingAssignments = await tx.auction_vehicles.findMany({
        where: {
          vehicle_id: { in: sortedVehicleIds },
          OR: [
            { auction_id: auctionId },
            { status: "SOLD" },
            {
              auctions: {
                status: { in: ["DRAFT", "SCHEDULED", "LIVE"] },
              },
            },
          ],
        },
        select: {
          vehicle_id: true,
          auction_id: true,
          status: true,
          auctions: {
            select: { status: true },
          },
        },
      });

      if (conflictingAssignments.length > 0) {
        const conflict = conflictingAssignments[0];
        if (conflict.auction_id === auctionId) {
          throw new AppError(
            `Vehicle ${conflict.vehicle_id} is already assigned to this auction.`,
            409
          );
        }
        if (conflict.status === "SOLD") {
          throw new AppError(
            `Vehicle ${conflict.vehicle_id} was already sold in a previous auction.`,
            409
          );
        }
        throw new AppError(
          `Vehicle ${conflict.vehicle_id} is already assigned to another ${conflict.auctions.status} auction (${conflict.auction_id}).`,
          409
        );
      }

      const existingVehiclesInAuction = await tx.auction_vehicles.findMany({
        where: { auction_id: auctionId },
        select: { lot_number: true },
      });

      const usedLots = new Set(
        existingVehiclesInAuction.map((ev) => ev.lot_number)
      );
      let nextAutoLot =
        existingVehiclesInAuction.reduce(
          (max, ev) => Math.max(max, ev.lot_number),
          0
        ) + 1;

      const recordsToCreate = items.map((item) => {
        let lotNumber = item.lotNumber;
        if (lotNumber !== null) {
          if (usedLots.has(lotNumber)) {
            throw new AppError(
              `Lot number ${lotNumber} is already assigned in this auction.`,
              409
            );
          }
          usedLots.add(lotNumber);
        } else {
          while (usedLots.has(nextAutoLot)) {
            nextAutoLot += 1;
          }
          lotNumber = nextAutoLot;
          usedLots.add(lotNumber);
          nextAutoLot += 1;
        }

        return {
          auction_id: auctionId,
          vehicle_id: item.vehicleId,
          lot_number: lotNumber,
          starting_price: item.startingPrice,
          current_price: item.startingPrice,
          minimum_increment: item.minimumIncrement,
          status: "WAITING",
          offer_count: 0,
          created_at: now,
        };
      });

      await tx.auction_vehicles.createMany({
        data: recordsToCreate,
      });

      await recordActivityLog(tx, {
        showroomId,
        actorUserId: actorId,
        action: "AUCTION_VEHICLE_ADDED",
        entityType: "AUCTION",
        entityId: auctionId,
        details: {
          auctionId: String(auctionId),
          addedVehicles: recordsToCreate.map((r) => ({
            vehicleId: String(r.vehicle_id),
            lotNumber: r.lot_number,
            startingPrice: r.starting_price,
          })),
        },
        createdAt: now,
      });

      return tx.auctions.findUnique({
        where: { id: auctionId },
        include: SHOWROOM_AUCTION_INCLUDE,
      });
    });

    return serializeShowroomAuction(assigned, {
      includeVehicles: true,
      includePrivateUrls: true,
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "Conflict: duplicate vehicle or lot number in this auction.",
        409
      );
    }
    throw error;
  }
}

/**
 * Lists assigned vehicles for a showroom auction ordered by lotNumber.
 */
export async function listAuctionVehicles({
  actorRole,
  actorShowroomId,
  rawAuctionId,
  query = {},
}) {
  const auction = await getShowroomAuctionById({
    actorRole,
    actorShowroomId,
    rawAuctionId,
    query,
  });

  return auction.vehicles;
}

/**
 * Removes a vehicle from a DRAFT/SCHEDULED auction before it starts.
 */
export async function removeVehicleFromAuction({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  rawVehicleId,
  payload = {},
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  assertSameShowroom(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const lockedAuction = await lockAuctionForShowroom(
      tx,
      auctionId,
      showroomId
    );

    if (!["DRAFT", "SCHEDULED"].includes(lockedAuction.status)) {
      throw new AppError(
        `Cannot remove vehicles after auction status is ${lockedAuction.status}.`,
        409
      );
    }

    const assignment = await tx.auction_vehicles.findUnique({
      where: {
        auction_id_vehicle_id: {
          auction_id: auctionId,
          vehicle_id: vehicleId,
        },
      },
    });

    if (!assignment) {
      throw new AppError(
        "Vehicle is not assigned to this auction.",
        404
      );
    }

    await tx.auction_vehicles.delete({
      where: { id: assignment.id },
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_VEHICLE_REMOVED",
      entityType: "AUCTION",
      entityId: auctionId,
      details: {
        auctionId: String(auctionId),
        vehicleId: String(vehicleId),
        removedLotNumber: assignment.lot_number,
      },
      createdAt: now,
    });

    return {
      auctionId: String(auctionId),
      removedVehicleId: String(vehicleId),
    };
  });
}

/**
 * Reorders assigned vehicles in a DRAFT/SCHEDULED auction using a two-phase lot_number update.
 */
export async function reorderAuctionVehicles({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  payload,
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const { orderedVehicleIds, requestedShowroomId } =
    validateReorderVehiclesInput(payload);
  assertSameShowroom(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const lockedAuction = await lockAuctionForShowroom(
      tx,
      auctionId,
      showroomId
    );

    if (!["DRAFT", "SCHEDULED"].includes(lockedAuction.status)) {
      throw new AppError(
        `Cannot reorder vehicles after auction status is ${lockedAuction.status}.`,
        409
      );
    }

    const currentAssignments = await tx.auction_vehicles.findMany({
      where: { auction_id: auctionId },
      orderBy: [{ lot_number: "asc" }, { id: "asc" }],
      select: { id: true, vehicle_id: true, lot_number: true },
    });

    if (currentAssignments.length !== orderedVehicleIds.length) {
      throw new AppError(
        `orderedVehicleIds must include all ${currentAssignments.length} assigned vehicle(s).`,
        400
      );
    }

    const assignmentByVehicleId = new Map(
      currentAssignments.map((a) => [String(a.vehicle_id), a])
    );

    for (const vId of orderedVehicleIds) {
      if (!assignmentByVehicleId.has(String(vId))) {
        throw new AppError(
          `Vehicle ${vId} is not assigned to this auction.`,
          400
        );
      }
    }

    // Phase 1: move lot_number to temporary non-conflicting range (+1,000,000)
    for (let i = 0; i < currentAssignments.length; i += 1) {
      await tx.auction_vehicles.update({
        where: { id: currentAssignments[i].id },
        data: { lot_number: 1000000 + i + 1 },
      });
    }

    // Phase 2: apply exact new display order (1..N)
    for (let i = 0; i < orderedVehicleIds.length; i += 1) {
      const assignment = assignmentByVehicleId.get(String(orderedVehicleIds[i]));
      await tx.auction_vehicles.update({
        where: { id: assignment.id },
        data: { lot_number: i + 1 },
      });
    }

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_VEHICLE_REORDERED",
      entityType: "AUCTION",
      entityId: auctionId,
      details: {
        auctionId: String(auctionId),
        orderedVehicleIds: orderedVehicleIds.map((id) => String(id)),
      },
      createdAt: now,
    });

    return tx.auctions.findUnique({
      where: { id: auctionId },
      include: SHOWROOM_AUCTION_INCLUDE,
    });
  });

  return serializeShowroomAuction(updated, {
    includeVehicles: true,
    includePrivateUrls: true,
  });
}

/**
 * Explicitly starts a SCHEDULED auction.
 * Enforces one-live-auction-per-showroom via showroom row lock, conditional update, and DB partial index.
 */
export async function startShowroomAuction({
  actorUserId,
  actorMemberId,
  actorShowroomId,
  rawAuctionId,
  payload = {},
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  assertSameShowroom(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const memberId = BigInt(actorMemberId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  try {
    const started = await prisma.$transaction(async (tx) => {
      // Lock the showroom row to serialize concurrent start requests across different auctions in the same showroom
      const showroomRows = await tx.$queryRaw`
        SELECT id, status::text AS status
        FROM public.showrooms
        WHERE id = ${showroomId}
        FOR UPDATE
      `;

      if (showroomRows.length === 0) {
        throw new AppError("Showroom not found.", 404);
      }
      if (showroomRows[0].status !== "APPROVED") {
        throw new AppError("Only approved showrooms can start auctions.", 403);
      }

      const lockedAuction = await lockAuctionForShowroom(
        tx,
        auctionId,
        showroomId
      );

      if (lockedAuction.status !== "SCHEDULED") {
        throw new AppError(
          `Only a SCHEDULED auction can be started (current status: ${lockedAuction.status}).`,
          409
        );
      }

      const existingLive = await tx.auctions.findFirst({
        where: {
          showroom_id: showroomId,
          status: "LIVE",
        },
        select: { id: true },
      });

      if (existingLive) {
        throw new AppError(
          "This showroom already has an active LIVE auction.",
          409
        );
      }

      const vehicleCount = await tx.auction_vehicles.count({
        where: { auction_id: auctionId },
      });

      if (vehicleCount === 0) {
        throw new AppError(
          "Cannot start an auction without at least one assigned vehicle.",
          400
        );
      }

      const updateResult = await tx.auctions.updateMany({
        where: { id: auctionId, status: "SCHEDULED" },
        data: {
          status: "LIVE",
          started_at: now,
          active_controller_id: memberId,
          updated_at: now,
        },
      });

      if (updateResult.count !== 1) {
        throw new AppError(
          "Auction could not be started because its status changed.",
          409
        );
      }

      await recordActivityLog(tx, {
        showroomId,
        actorUserId: actorId,
        action: "AUCTION_STARTED",
        entityType: "AUCTION",
        entityId: auctionId,
        details: {
          auctionId: String(auctionId),
          startedAt: now,
          vehicleCount,
          controllerMemberId: String(memberId),
        },
        createdAt: now,
      });

      return tx.auctions.findUnique({
        where: { id: auctionId },
        include: SHOWROOM_AUCTION_INCLUDE,
      });
    });

    return serializeShowroomAuction(started, {
      includeVehicles: true,
      includePrivateUrls: true,
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "This showroom already has an active LIVE auction.",
        409
      );
    }
    throw error;
  }
}

/**
 * Ends a LIVE auction and records actual end time and end reason.
 */
export async function endShowroomAuction({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  payload,
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const input = validateEndAuctionInput(payload);
  assertSameShowroom(input.requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const ended = await prisma.$transaction(async (tx) => {
    const lockedAuction = await lockAuctionForShowroom(
      tx,
      auctionId,
      showroomId
    );

    if (lockedAuction.status !== "LIVE") {
      throw new AppError(
        `Only a LIVE auction can be ended (current status: ${lockedAuction.status}).`,
        409
      );
    }

    const updateResult = await tx.auctions.updateMany({
      where: { id: auctionId, status: "LIVE" },
      data: {
        status: "ENDED",
        ended_at: now,
        end_reason: input.endReason,
        end_reason_details: input.endReasonDetails,
        updated_at: now,
      },
    });

    if (updateResult.count !== 1) {
      throw new AppError("Auction has already been ended.", 409);
    }

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_ENDED",
      entityType: "AUCTION",
      entityId: auctionId,
      details: {
        auctionId: String(auctionId),
        endedAt: now,
        endReason: input.endReason,
        endReasonDetails: input.endReasonDetails,
      },
      createdAt: now,
    });

    return tx.auctions.findUnique({
      where: { id: auctionId },
      include: SHOWROOM_AUCTION_INCLUDE,
    });
  });

  return serializeShowroomAuction(ended, {
    includeVehicles: true,
    includePrivateUrls: true,
  });
}

/**
 * Cancels a DRAFT or SCHEDULED auction before it starts.
 * LIVE auctions cannot be cancelled and must use endShowroomAuction.
 */
export async function cancelShowroomAuction({
  actorUserId,
  actorShowroomId,
  rawAuctionId,
  payload,
}) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");
  const input = validateCancelAuctionInput(payload);
  assertSameShowroom(input.requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const cancelled = await prisma.$transaction(async (tx) => {
    const lockedAuction = await lockAuctionForShowroom(
      tx,
      auctionId,
      showroomId
    );

    if (lockedAuction.status === "LIVE") {
      throw new AppError(
        "A LIVE auction cannot be cancelled. End the auction instead.",
        409
      );
    }

    if (!["DRAFT", "SCHEDULED"].includes(lockedAuction.status)) {
      throw new AppError(
        `Cannot cancel an auction with status ${lockedAuction.status}.`,
        409
      );
    }

    const updateResult = await tx.auctions.updateMany({
      where: {
        id: auctionId,
        status: { in: ["DRAFT", "SCHEDULED"] },
      },
      data: {
        status: "CANCELLED",
        end_reason_details: input.reason,
        updated_at: now,
      },
    });

    if (updateResult.count !== 1) {
      throw new AppError(
        "Auction status changed and could not be cancelled.",
        409
      );
    }

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "AUCTION_CANCELLED",
      entityType: "AUCTION",
      entityId: auctionId,
      details: {
        auctionId: String(auctionId),
        previousStatus: lockedAuction.status,
        reason: input.reason,
      },
      createdAt: now,
    });

    return tx.auctions.findUnique({
      where: { id: auctionId },
      include: SHOWROOM_AUCTION_INCLUDE,
    });
  });

  return serializeShowroomAuction(cancelled, {
    includeVehicles: true,
    includePrivateUrls: true,
  });
}

/**
 * Public read-only discovery: lists upcoming (SCHEDULED) and LIVE auctions of APPROVED showrooms.
 */
export async function listPublicAuctions({ query = {} } = {}) {
  const where = {
    status: { in: ["SCHEDULED", "LIVE"] },
    showrooms: {
      status: "APPROVED",
    },
  };

  if (typeof query.status === "string" && query.status.trim() !== "") {
    const requested = query.status.trim().toUpperCase();
    if (!["SCHEDULED", "LIVE"].includes(requested)) {
      throw new AppError(
        "Invalid public auction status filter. Allowed values: SCHEDULED, LIVE.",
        400
      );
    }
    where.status = requested;
  }

  const auctions = await prisma.auctions.findMany({
    where,
    orderBy: [{ status: "desc" }, { scheduled_start: "asc" }, { id: "asc" }],
    include: {
      showrooms: PUBLIC_AUCTION_INCLUDE.showrooms,
      _count: {
        select: { auction_vehicles: true },
      },
    },
  });

  return auctions.map((a) =>
    serializePublicAuction(a, { includeVehicles: false })
  );
}

/**
 * Public read-only auction details for SCHEDULED or LIVE auctions of APPROVED showrooms.
 */
export async function getPublicAuctionById({ rawAuctionId }) {
  const auctionId = validateBigIntId(rawAuctionId, "auctionId");

  const auction = await prisma.auctions.findFirst({
    where: {
      id: auctionId,
      status: { in: ["SCHEDULED", "LIVE"] },
      showrooms: {
        status: "APPROVED",
      },
    },
    include: PUBLIC_AUCTION_INCLUDE,
  });

  if (!auction) {
    throw new AppError("Auction not found.", 404);
  }

  return serializePublicAuction(auction, { includeVehicles: true });
}
