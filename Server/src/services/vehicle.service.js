import prisma from "../config/prisma.js";
import { AppError } from "../utils/errors.js";
import {
  validateBigIntId,
  validateCreateVehicleInput,
  validateUpdateVehicleImageInput,
  validateUpdateVehicleInput,
  validateVehicleCondition,
  validateVehicleImageInput,
} from "../utils/vehicleValidators.js";
import { recordActivityLog } from "./activityLog.service.js";

const MANAGEMENT_ROLES = new Set(["OWNER", "MANAGER", "SUB_MANAGER"]);
const MAX_IMAGES_PER_VEHICLE = 20;

const VEHICLE_DETAIL_INCLUDE = {
  vehicle_images: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      vehicle_id: true,
      image_type: true,
      image_url: true,
      created_at: true,
    },
  },
  auction_vehicles: {
    select: {
      id: true,
      auction_id: true,
      status: true,
      auctions: {
        select: {
          id: true,
          status: true,
          started_at: true,
          ended_at: true,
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
        "Access denied. You cannot access or manage another showroom's vehicles.",
        403
      );
    }
  }
}

function serializeVehicleImage(image, { includePrivateUrls = false } = {}) {
  const isPrivateDocument = image.image_type === "PAPERWORK_DETAILS";
  return {
    id: String(image.id),
    vehicleId: String(image.vehicle_id),
    imageType: image.image_type,
    isPrivateDocument,
    imageUrl: !isPrivateDocument || includePrivateUrls ? image.image_url : null,
    createdAt: image.created_at,
  };
}

function isAuctionLinkActive(link) {
  if (link.status === "CURRENT") {
    return true;
  }
  const auction = link.auctions;
  if (!auction) {
    return false;
  }
  if (auction.status === "LIVE") {
    return true;
  }
  return (
    auction.started_at !== null &&
    auction.ended_at === null &&
    auction.status !== "ENDED" &&
    auction.status !== "CANCELLED"
  );
}

function serializeVehicle(
  vehicle,
  { includeImages = true, includePrivateUrls = false } = {}
) {
  const auctionLinks = vehicle.auction_vehicles || [];
  const hasAuctionHistory = auctionLinks.length > 0;
  const isInActiveAuction = auctionLinks.some(isAuctionLinkActive);
  const allImages = vehicle.vehicle_images || [];

  const result = {
    id: String(vehicle.id),
    showroomId: String(vehicle.showroom_id),
    registrationNumber: vehicle.registration_number,
    make: vehicle.make,
    model: vehicle.model,
    manufacturingYear: vehicle.manufacturing_year,
    colour: vehicle.colour,
    ownerNumber: vehicle.owner_number,
    condition: vehicle.condition,
    description: vehicle.description,
    imageCount: vehicle._count?.vehicle_images ?? allImages.length,
    hasAuctionHistory,
    isInActiveAuction,
    createdAt: vehicle.created_at,
    updatedAt: vehicle.updated_at,
  };

  if (includeImages) {
    result.images = allImages.map((img) =>
      serializeVehicleImage(img, { includePrivateUrls })
    );
  }

  return result;
}

async function lockVehicleForShowroom(tx, vehicleId, actorShowroomId) {
  const rows = await tx.$queryRaw`
    SELECT id, showroom_id
    FROM public.vehicles
    WHERE id = ${vehicleId}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new AppError("Vehicle not found.", 404);
  }

  if (BigInt(rows[0].showroom_id) !== actorShowroomId) {
    throw new AppError(
      "Access denied. Vehicle belongs to another showroom.",
      403
    );
  }

  return BigInt(rows[0].id);
}

async function assertVehicleNotInActiveAuction(tx, vehicleId) {
  const activeLink = await tx.auction_vehicles.findFirst({
    where: {
      vehicle_id: vehicleId,
      OR: [
        { status: "CURRENT" },
        {
          auctions: {
            status: "LIVE",
          },
        },
        {
          auctions: {
            started_at: { not: null },
            ended_at: null,
            status: { notIn: ["ENDED", "CANCELLED"] },
          },
        },
      ],
    },
    select: {
      id: true,
      auction_id: true,
    },
  });

  if (activeLink) {
    throw new AppError(
      "Vehicle cannot be modified while an auction containing it has started and is still active.",
      409
    );
  }
}

/**
 * Creates a vehicle (and optional image records) for the authenticated staff member's APPROVED showroom.
 */
export async function createVehicle({
  actorUserId,
  actorRole,
  actorShowroomId,
  payload,
}) {
  const input = validateCreateVehicleInput(payload);
  assertSameShowroom(input.requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();
  const includePrivateUrls = MANAGEMENT_ROLES.has(actorRole);

  try {
    const createdVehicle = await prisma.$transaction(async (tx) => {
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
        throw new AppError(
          "Only approved showrooms can manage vehicles.",
          403
        );
      }

      // Serialize concurrent creations of the same registration number in the same showroom
      const lockKey = `${showroomId}:${input.registrationNumber}`;
      await tx.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtext(${lockKey}))
      `;

      const existing = await tx.vehicles.findUnique({
        where: {
          showroom_id_registration_number: {
            showroom_id: showroomId,
            registration_number: input.registrationNumber,
          },
        },
        select: { id: true },
      });

      if (existing) {
        throw new AppError(
          `A vehicle with registration number ${input.registrationNumber} already exists in this showroom.`,
          409
        );
      }

      const vehicle = await tx.vehicles.create({
        data: {
          showroom_id: showroomId,
          registration_number: input.registrationNumber,
          make: input.make,
          model: input.model,
          manufacturing_year: input.manufacturingYear,
          colour: input.colour,
          owner_number: input.ownerNumber,
          condition: input.condition,
          description: input.description,
          created_at: now,
          updated_at: now,
        },
      });

      if (input.images.length > 0) {
        await tx.vehicle_images.createMany({
          data: input.images.map((img) => ({
            vehicle_id: vehicle.id,
            image_type: img.imageType,
            image_url: img.imageUrl,
            created_at: now,
          })),
        });
      }

      await recordActivityLog(tx, {
        showroomId,
        actorUserId: actorId,
        action: "VEHICLE_CREATED",
        entityType: "VEHICLE",
        entityId: vehicle.id,
        details: {
          vehicleId: String(vehicle.id),
          registrationNumber: vehicle.registration_number,
          make: vehicle.make,
          model: vehicle.model,
          imageCount: input.images.length,
        },
        createdAt: now,
      });

      return tx.vehicles.findUnique({
        where: { id: vehicle.id },
        include: VEHICLE_DETAIL_INCLUDE,
      });
    });

    return serializeVehicle(createdVehicle, {
      includeImages: true,
      includePrivateUrls,
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        `A vehicle with registration number ${input.registrationNumber} already exists in this showroom.`,
        409
      );
    }
    throw error;
  }
}

/**
 * Lists vehicles belonging strictly to the authenticated user's approved showroom.
 */
export async function listShowroomVehicles({ actorShowroomId, query = {} }) {
  assertSameShowroom(query.showroomId, actorShowroomId);
  const showroomId = BigInt(actorShowroomId);

  const where = { showroom_id: showroomId };

  if (query.condition) {
    where.condition = validateVehicleCondition(query.condition);
  }

  if (typeof query.search === "string" && query.search.trim() !== "") {
    const term = query.search.trim();
    where.OR = [
      { registration_number: { contains: term.toUpperCase(), mode: "insensitive" } },
      { make: { contains: term, mode: "insensitive" } },
      { model: { contains: term, mode: "insensitive" } },
    ];
  }

  const vehicles = await prisma.vehicles.findMany({
    where,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    include: {
      _count: {
        select: { vehicle_images: true },
      },
      vehicle_images: {
        where: { image_type: { not: "PAPERWORK_DETAILS" } },
        orderBy: { id: "asc" },
        select: {
          id: true,
          vehicle_id: true,
          image_type: true,
          image_url: true,
          created_at: true,
        },
      },
      auction_vehicles: VEHICLE_DETAIL_INCLUDE.auction_vehicles,
    },
  });

  // Never expose PAPERWORK_DETAILS URLs in list view
  return vehicles.map((v) =>
    serializeVehicle(v, { includeImages: true, includePrivateUrls: false })
  );
}

/**
 * Retrieves detailed information for a single vehicle in the caller's showroom.
 */
export async function getShowroomVehicleById({
  actorRole,
  actorShowroomId,
  rawVehicleId,
  query = {},
}) {
  assertSameShowroom(query.showroomId, actorShowroomId);
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  const showroomId = BigInt(actorShowroomId);

  const vehicle = await prisma.vehicles.findUnique({
    where: { id: vehicleId },
    include: VEHICLE_DETAIL_INCLUDE,
  });

  if (!vehicle) {
    throw new AppError("Vehicle not found.", 404);
  }

  if (vehicle.showroom_id !== showroomId) {
    throw new AppError(
      "Access denied. Vehicle belongs to another showroom.",
      403
    );
  }

  return serializeVehicle(vehicle, {
    includeImages: true,
    includePrivateUrls: MANAGEMENT_ROLES.has(actorRole),
  });
}

/**
 * Updates vehicle specifications (blocked if in an active/started auction).
 */
export async function updateShowroomVehicle({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawVehicleId,
  payload,
}) {
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  const { updates, requestedShowroomId } = validateUpdateVehicleInput(payload);
  assertSameShowroom(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  try {
    const updatedVehicle = await prisma.$transaction(async (tx) => {
      await lockVehicleForShowroom(tx, vehicleId, showroomId);
      await assertVehicleNotInActiveAuction(tx, vehicleId);

      if (updates.registration_number) {
        const lockKey = `${showroomId}:${updates.registration_number}`;
        await tx.$executeRaw`
          SELECT pg_advisory_xact_lock(hashtext(${lockKey}))
        `;

        const duplicate = await tx.vehicles.findFirst({
          where: {
            showroom_id: showroomId,
            registration_number: updates.registration_number,
            id: { not: vehicleId },
          },
          select: { id: true },
        });

        if (duplicate) {
          throw new AppError(
            `A vehicle with registration number ${updates.registration_number} already exists in this showroom.`,
            409
          );
        }
      }

      const existing = await tx.vehicles.findUnique({
        where: { id: vehicleId },
      });

      await tx.vehicles.update({
        where: { id: vehicleId },
        data: {
          ...updates,
          updated_at: now,
        },
      });

      const changedFields = {};
      for (const [col, newVal] of Object.entries(updates)) {
        if (existing[col] !== newVal) {
          changedFields[col] = { from: existing[col], to: newVal };
        }
      }

      await recordActivityLog(tx, {
        showroomId,
        actorUserId: actorId,
        action: "VEHICLE_UPDATED",
        entityType: "VEHICLE",
        entityId: vehicleId,
        details: {
          vehicleId: String(vehicleId),
          registrationNumber:
            updates.registration_number ?? existing.registration_number,
          changes: changedFields,
        },
        createdAt: now,
      });

      return tx.vehicles.findUnique({
        where: { id: vehicleId },
        include: VEHICLE_DETAIL_INCLUDE,
      });
    });

    return serializeVehicle(updatedVehicle, {
      includeImages: true,
      includePrivateUrls: MANAGEMENT_ROLES.has(actorRole),
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "A vehicle with this registration number already exists in this showroom.",
        409
      );
    }
    throw error;
  }
}

/**
 * Deletes an unreferenced vehicle (blocked if referenced by any auction history).
 */
export async function deleteShowroomVehicle({
  actorUserId,
  actorShowroomId,
  rawVehicleId,
  payload = {},
}) {
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  assertSameShowroom(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await lockVehicleForShowroom(tx, vehicleId, showroomId);

    const auctionRef = await tx.auction_vehicles.findFirst({
      where: { vehicle_id: vehicleId },
      select: { id: true, auction_id: true },
    });

    if (auctionRef) {
      throw new AppError(
        "Vehicle is referenced by auction history and cannot be deleted.",
        409
      );
    }

    const existing = await tx.vehicles.findUnique({
      where: { id: vehicleId },
      select: {
        id: true,
        registration_number: true,
        make: true,
        model: true,
      },
    });

    await tx.vehicle_images.deleteMany({
      where: { vehicle_id: vehicleId },
    });

    await tx.vehicles.delete({
      where: { id: vehicleId },
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "VEHICLE_DELETED",
      entityType: "VEHICLE",
      entityId: vehicleId,
      details: {
        vehicleId: String(vehicleId),
        registrationNumber: existing.registration_number,
        make: existing.make,
        model: existing.model,
      },
      createdAt: now,
    });

    return {
      deletedVehicleId: String(vehicleId),
      registrationNumber: existing.registration_number,
    };
  });
}

/**
 * Adds a validated image URL record to a showroom vehicle (blocked during active auctions).
 */
export async function addVehicleImage({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawVehicleId,
  payload,
}) {
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  assertSameShowroom(payload?.showroomId, actorShowroomId);
  const input = validateVehicleImageInput(payload);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const image = await prisma.$transaction(async (tx) => {
    await lockVehicleForShowroom(tx, vehicleId, showroomId);
    await assertVehicleNotInActiveAuction(tx, vehicleId);

    const existingCount = await tx.vehicle_images.count({
      where: { vehicle_id: vehicleId },
    });

    if (existingCount >= MAX_IMAGES_PER_VEHICLE) {
      throw new AppError(
        `A vehicle can have at most ${MAX_IMAGES_PER_VEHICLE} images.`,
        400
      );
    }

    const created = await tx.vehicle_images.create({
      data: {
        vehicle_id: vehicleId,
        image_type: input.imageType,
        image_url: input.imageUrl,
        created_at: now,
      },
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "VEHICLE_IMAGE_ADDED",
      entityType: "VEHICLE_IMAGE",
      entityId: created.id,
      details: {
        vehicleId: String(vehicleId),
        imageId: String(created.id),
        imageType: created.image_type,
      },
      createdAt: now,
    });

    return created;
  });

  return serializeVehicleImage(image, {
    includePrivateUrls: MANAGEMENT_ROLES.has(actorRole),
  });
}

/**
 * Updates an existing vehicle image record (blocked during active auctions).
 */
export async function updateVehicleImage({
  actorUserId,
  actorRole,
  actorShowroomId,
  rawVehicleId,
  rawImageId,
  payload,
}) {
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  const imageId = validateBigIntId(rawImageId, "imageId");
  const { updates, requestedShowroomId } =
    validateUpdateVehicleImageInput(payload);
  assertSameShowroom(requestedShowroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    await lockVehicleForShowroom(tx, vehicleId, showroomId);
    await assertVehicleNotInActiveAuction(tx, vehicleId);

    const existing = await tx.vehicle_images.findUnique({
      where: { id: imageId },
    });

    if (!existing) {
      throw new AppError("Vehicle image not found.", 404);
    }

    if (existing.vehicle_id !== vehicleId) {
      throw new AppError(
        "Image does not belong to the specified vehicle.",
        404
      );
    }

    const saved = await tx.vehicle_images.update({
      where: { id: imageId },
      data: updates,
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "VEHICLE_IMAGE_UPDATED",
      entityType: "VEHICLE_IMAGE",
      entityId: imageId,
      details: {
        vehicleId: String(vehicleId),
        imageId: String(imageId),
        previousImageType: existing.image_type,
        newImageType: saved.image_type,
      },
      createdAt: now,
    });

    return saved;
  });

  return serializeVehicleImage(updated, {
    includePrivateUrls: MANAGEMENT_ROLES.has(actorRole),
  });
}

/**
 * Removes a vehicle image record (blocked during active auctions).
 */
export async function removeVehicleImage({
  actorUserId,
  actorShowroomId,
  rawVehicleId,
  rawImageId,
  payload = {},
}) {
  const vehicleId = validateBigIntId(rawVehicleId, "vehicleId");
  const imageId = validateBigIntId(rawImageId, "imageId");
  assertSameShowroom(payload?.showroomId, actorShowroomId);

  const actorId = BigInt(actorUserId);
  const showroomId = BigInt(actorShowroomId);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await lockVehicleForShowroom(tx, vehicleId, showroomId);
    await assertVehicleNotInActiveAuction(tx, vehicleId);

    const existing = await tx.vehicle_images.findUnique({
      where: { id: imageId },
    });

    if (!existing) {
      throw new AppError("Vehicle image not found.", 404);
    }

    if (existing.vehicle_id !== vehicleId) {
      throw new AppError(
        "Image does not belong to the specified vehicle.",
        404
      );
    }

    await tx.vehicle_images.delete({
      where: { id: imageId },
    });

    await recordActivityLog(tx, {
      showroomId,
      actorUserId: actorId,
      action: "VEHICLE_IMAGE_REMOVED",
      entityType: "VEHICLE_IMAGE",
      entityId: imageId,
      details: {
        vehicleId: String(vehicleId),
        imageId: String(imageId),
        imageType: existing.image_type,
      },
      createdAt: now,
    });

    return {
      removedImageId: String(imageId),
      vehicleId: String(vehicleId),
    };
  });
}
