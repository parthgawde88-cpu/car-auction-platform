import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/jwt.js";

describe("Step 3C: Showroom Vehicle Management", () => {
  const runSeed = `${String(Date.now()).slice(-4)}${String(
    Math.floor(100 + Math.random() * 900)
  )}`;
  let phoneCounter = 1;
  let regCounter = 1000;

  const createdUserIds = new Set();
  const createdShowroomIds = new Set();
  const createdVehicleIds = new Set();
  const createdAuctionIds = new Set();

  function nextPhone() {
    const suffix = String(phoneCounter).padStart(2, "0");
    phoneCounter += 1;
    return `+918${runSeed}${suffix}`;
  }

  function nextReg() {
    regCounter += 1;
    return `KA01V${runSeed.slice(-3)}${regCounter}`;
  }

  let server;
  let baseUrl;
  let showroomA;
  let showroomB;
  let pendingShowroom;
  let ownerAUser;
  let managerAUser;
  let subManagerAUser;
  let accountStaffAUser;
  let ownerBUser;
  let buyerUser;
  let pendingOwnerUser;

  let ownerAToken;
  let managerAToken;
  let subManagerAToken;
  let accountStaffAToken;
  let ownerBToken;
  let buyerToken;
  let pendingOwnerToken;

  async function api(path, { method = "GET", body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  }

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const now = new Date();

    ownerAUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Owner A",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(ownerAUser.id);

    managerAUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Manager A",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(managerAUser.id);

    subManagerAUser = await prisma.users.create({
      data: {
        full_name: "Vehicle SubManager A",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(subManagerAUser.id);

    accountStaffAUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Account Staff A",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(accountStaffAUser.id);

    ownerBUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Owner B",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(ownerBUser.id);

    buyerUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Test Buyer",
        phone: nextPhone(),
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(buyerUser.id);

    pendingOwnerUser = await prisma.users.create({
      data: {
        full_name: "Vehicle Pending Owner",
        phone: nextPhone(),
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(pendingOwnerUser.id);

    showroomA = await prisma.showrooms.create({
      data: {
        showroom_name: `Vehicle Showroom A ${runSeed}`,
        owner_user_id: ownerAUser.id,
        phone: nextPhone(),
        address: "10 Vehicle Road",
        city: "Bengaluru",
        state: "Karnataka",
        pin_code: "560001",
        status: "APPROVED",
        approved_at: now,
        reviewed_at: now,
        created_at: now,
        updated_at: now,
      },
    });
    createdShowroomIds.add(showroomA.id);

    showroomB = await prisma.showrooms.create({
      data: {
        showroom_name: `Vehicle Showroom B ${runSeed}`,
        owner_user_id: ownerBUser.id,
        phone: nextPhone(),
        address: "20 Vehicle Road",
        city: "Mumbai",
        state: "Maharashtra",
        pin_code: "400001",
        status: "APPROVED",
        approved_at: now,
        reviewed_at: now,
        created_at: now,
        updated_at: now,
      },
    });
    createdShowroomIds.add(showroomB.id);

    pendingShowroom = await prisma.showrooms.create({
      data: {
        showroom_name: `Vehicle Showroom Pending ${runSeed}`,
        owner_user_id: pendingOwnerUser.id,
        phone: nextPhone(),
        address: "30 Pending Road",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
        status: "PENDING",
        created_at: now,
        updated_at: now,
      },
    });
    createdShowroomIds.add(pendingShowroom.id);

    await prisma.showroom_members.createMany({
      data: [
        {
          showroom_id: showroomA.id,
          user_id: ownerAUser.id,
          role: "OWNER",
          status: "ACTIVE",
          joined_at: now,
        },
        {
          showroom_id: showroomA.id,
          user_id: managerAUser.id,
          role: "MANAGER",
          status: "ACTIVE",
          joined_at: now,
        },
        {
          showroom_id: showroomA.id,
          user_id: subManagerAUser.id,
          role: "SUB_MANAGER",
          status: "ACTIVE",
          joined_at: now,
        },
        {
          showroom_id: showroomA.id,
          user_id: accountStaffAUser.id,
          role: "ACCOUNT_STAFF",
          status: "ACTIVE",
          joined_at: now,
        },
        {
          showroom_id: showroomB.id,
          user_id: ownerBUser.id,
          role: "OWNER",
          status: "ACTIVE",
          joined_at: now,
        },
        {
          showroom_id: pendingShowroom.id,
          user_id: pendingOwnerUser.id,
          role: "OWNER",
          status: "ACTIVE",
          joined_at: now,
        },
      ],
    });

    ownerAToken = signAccessToken({ id: String(ownerAUser.id) });
    managerAToken = signAccessToken({ id: String(managerAUser.id) });
    subManagerAToken = signAccessToken({ id: String(subManagerAUser.id) });
    accountStaffAToken = signAccessToken({ id: String(accountStaffAUser.id) });
    ownerBToken = signAccessToken({ id: String(ownerBUser.id) });
    buyerToken = signAccessToken({ id: String(buyerUser.id) });
    pendingOwnerToken = signAccessToken({ id: String(pendingOwnerUser.id) });
  });

  after(async () => {
    try {
      const showroomIds = [...createdShowroomIds];
      const userIds = [...createdUserIds];
      const auctionIds = [...createdAuctionIds];

      if (showroomIds.length > 0) {
        const showroomVehicles = await prisma.vehicles.findMany({
          where: { showroom_id: { in: showroomIds } },
          select: { id: true },
        });
        for (const v of showroomVehicles) {
          createdVehicleIds.add(v.id);
        }
      }
      const vehicleIds = [...createdVehicleIds];

      if (auctionIds.length > 0 || vehicleIds.length > 0) {
        await prisma.auction_vehicles.deleteMany({
          where: {
            OR: [
              ...(auctionIds.length > 0
                ? [{ auction_id: { in: auctionIds } }]
                : []),
              ...(vehicleIds.length > 0
                ? [{ vehicle_id: { in: vehicleIds } }]
                : []),
            ],
          },
        });
      }

      if (auctionIds.length > 0 || showroomIds.length > 0) {
        await prisma.auctions.deleteMany({
          where: {
            OR: [
              ...(auctionIds.length > 0 ? [{ id: { in: auctionIds } }] : []),
              ...(showroomIds.length > 0
                ? [{ showroom_id: { in: showroomIds } }]
                : []),
            ],
          },
        });
      }

      if (vehicleIds.length > 0) {
        await prisma.vehicle_images.deleteMany({
          where: { vehicle_id: { in: vehicleIds } },
        });
        await prisma.vehicles.deleteMany({
          where: { id: { in: vehicleIds } },
        });
      }

      if (showroomIds.length > 0 || userIds.length > 0) {
        await prisma.activity_logs.deleteMany({
          where: {
            OR: [
              ...(showroomIds.length > 0
                ? [{ showroom_id: { in: showroomIds } }]
                : []),
              ...(userIds.length > 0
                ? [{ actor_user_id: { in: userIds } }]
                : []),
            ],
          },
        });
        await prisma.showroom_members.deleteMany({
          where: {
            OR: [
              ...(showroomIds.length > 0
                ? [{ showroom_id: { in: showroomIds } }]
                : []),
              ...(userIds.length > 0 ? [{ user_id: { in: userIds } }] : []),
            ],
          },
        });
      }

      if (showroomIds.length > 0) {
        await prisma.showrooms.deleteMany({
          where: { id: { in: showroomIds } },
        });
      }

      if (userIds.length > 0) {
        await prisma.users.deleteMany({
          where: { id: { in: userIds } },
        });
      }
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await disconnectDatabase();
    }
  });

  it("denies unauthenticated users, buyers, and unapproved PENDING showrooms", async () => {
    assert.equal((await api("/api/showrooms/vehicles")).status, 401);
    assert.equal(
      (await api("/api/showrooms/vehicles", { token: buyerToken })).status,
      403
    );
    assert.equal(
      (
        await api("/api/showrooms/vehicles", {
          method: "POST",
          token: buyerToken,
          body: {},
        })
      ).status,
      403
    );
    assert.equal(
      (await api("/api/showrooms/vehicles", { token: pendingOwnerToken }))
        .status,
      403
    );
  });

  it("rejects invalid vehicle data and invalid image records", async () => {
    const badReg = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: "123",
        make: "Maruti Suzuki",
        model: "Swift",
      },
    });
    assert.equal(badReg.status, 400);

    const badYear = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Hyundai",
        model: "i20",
        manufacturingYear: 1800,
      },
    });
    assert.equal(badYear.status, 400);

    const badCondition = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Tata",
        model: "Nexon",
        condition: "BRAND_NEW",
      },
    });
    assert.equal(badCondition.status, 400);

    const badImageType = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Honda",
        model: "City",
        images: [
          {
            imageType: "ROOF",
            imageUrl: "https://example.com/car.jpg",
          },
        ],
      },
    });
    assert.equal(badImageType.status, 400);

    const badImageUrl = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Honda",
        model: "City",
        images: [
          {
            imageType: "FRONT",
            imageUrl: "ftp://example.com/car.jpg",
          },
        ],
      },
    });
    assert.equal(badImageUrl.status, 400);
  });

  it("allows OWNER, MANAGER, and SUB_MANAGER to create and update vehicles; allows ordinary staff to view with private document URLs redacted", async () => {
    // 1. OWNER creates vehicle with images including PAPERWORK_DETAILS
    const reg1 = nextReg();
    const createOwner = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: reg1.toLowerCase(),
        make: "Toyota",
        model: "Fortuner",
        manufacturingYear: 2022,
        colour: "White",
        ownerNumber: 1,
        condition: "EXCELLENT",
        description: "Single owner SUV with full service history",
        images: [
          {
            imageType: "FRONT",
            imageUrl: "https://example.com/cars/fortuner-front.jpg",
          },
          {
            imageType: "PAPERWORK_DETAILS",
            imageUrl: "https://example.com/private/fortuner-rc.pdf",
          },
        ],
      },
    });
    assert.equal(createOwner.status, 201);
    assert.equal(createOwner.data.vehicle.registrationNumber, reg1);
    assert.equal(createOwner.data.vehicle.images.length, 2);
    assert.equal(
      createOwner.data.vehicle.images[1].imageUrl,
      "https://example.com/private/fortuner-rc.pdf"
    );
    const v1Id = createOwner.data.vehicle.id;
    createdVehicleIds.add(BigInt(v1Id));

    // 2. MANAGER creates and updates a vehicle
    const createMgr = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: managerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Hyundai",
        model: "Creta",
        manufacturingYear: 2021,
        condition: "GOOD",
      },
    });
    assert.equal(createMgr.status, 201);
    const v2Id = createMgr.data.vehicle.id;
    createdVehicleIds.add(BigInt(v2Id));

    const updateMgr = await api(`/api/showrooms/vehicles/${v2Id}`, {
      method: "PATCH",
      token: managerAToken,
      body: { colour: "Phantom Black", ownerNumber: 2 },
    });
    assert.equal(updateMgr.status, 200);
    assert.equal(updateMgr.data.vehicle.colour, "Phantom Black");
    assert.equal(updateMgr.data.vehicle.ownerNumber, 2);

    // 3. SUB_MANAGER creates and updates a vehicle
    const createSub = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: subManagerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Mahindra",
        model: "XUV700",
        manufacturingYear: 2023,
        condition: "EXCELLENT",
      },
    });
    assert.equal(createSub.status, 201);
    const v3Id = createSub.data.vehicle.id;
    createdVehicleIds.add(BigInt(v3Id));

    const updateSub = await api(`/api/showrooms/vehicles/${v3Id}`, {
      method: "PATCH",
      token: subManagerAToken,
      body: { description: "Verified by sub-manager" },
    });
    assert.equal(updateSub.status, 200);
    assert.equal(
      updateSub.data.vehicle.description,
      "Verified by sub-manager"
    );

    // 4. Ordinary staff (ACCOUNT_STAFF) can list & view, with PAPERWORK_DETAILS URL redacted
    const listStaff = await api("/api/showrooms/vehicles", {
      token: accountStaffAToken,
    });
    assert.equal(listStaff.status, 200);
    assert.equal(listStaff.data.showroomId, String(showroomA.id));
    const listedV1 = listStaff.data.vehicles.find((v) => v.id === v1Id);
    assert.ok(listedV1);
    assert.equal(listedV1.imageCount, 2);
    assert.ok(
      listedV1.images.every((img) => img.imageType !== "PAPERWORK_DETAILS")
    );

    const detailStaff = await api(`/api/showrooms/vehicles/${v1Id}`, {
      token: accountStaffAToken,
    });
    assert.equal(detailStaff.status, 200);
    const privateDoc = detailStaff.data.vehicle.images.find(
      (img) => img.imageType === "PAPERWORK_DETAILS"
    );
    assert.ok(privateDoc);
    assert.equal(privateDoc.isPrivateDocument, true);
    assert.equal(privateDoc.imageUrl, null);

    // 5. Ordinary staff cannot create, update, delete vehicles or manage images
    assert.equal(
      (
        await api("/api/showrooms/vehicles", {
          method: "POST",
          token: accountStaffAToken,
          body: {
            registrationNumber: nextReg(),
            make: "Kia",
            model: "Seltos",
          },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${v1Id}`, {
          method: "PATCH",
          token: accountStaffAToken,
          body: { colour: "Red" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${v1Id}/images`, {
          method: "POST",
          token: accountStaffAToken,
          body: {
            imageType: "BACK",
            imageUrl: "https://example.com/back.jpg",
          },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${v3Id}`, {
          method: "DELETE",
          token: accountStaffAToken,
        })
      ).status,
      403
    );
  });

  it("enforces cross-showroom isolation and per-showroom registration uniqueness", async () => {
    const sharedReg = nextReg();

    // Showroom A creates vehicle with formatted registration number
    const resA = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: `${sharedReg.slice(0, 2)}-${sharedReg.slice(2, 4)}-${sharedReg.slice(4)}`,
        make: "Tata",
        model: "Harrier",
      },
    });
    assert.equal(resA.status, 201);
    const vehicleAId = resA.data.vehicle.id;
    createdVehicleIds.add(BigInt(vehicleAId));

    // Duplicate registration inside Showroom A is rejected with 409
    const dupA = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: sharedReg,
        make: "Tata",
        model: "Safari",
      },
    });
    assert.equal(dupA.status, 409);

    // Another showroom (Showroom B) CAN have the same registration number
    const resB = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerBToken,
      body: {
        registrationNumber: sharedReg,
        make: "Tata",
        model: "Harrier",
      },
    });
    assert.equal(resB.status, 201);
    createdVehicleIds.add(BigInt(resB.data.vehicle.id));

    // Showroom B cannot view, update, add image, or delete Showroom A's vehicle
    assert.equal(
      (await api(`/api/showrooms/vehicles/${vehicleAId}`, { token: ownerBToken }))
        .status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleAId}`, {
          method: "PATCH",
          token: ownerBToken,
          body: { colour: "Blue" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleAId}/images`, {
          method: "POST",
          token: ownerBToken,
          body: {
            imageType: "FRONT",
            imageUrl: "https://example.com/x.jpg",
          },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleAId}`, {
          method: "DELETE",
          token: ownerBToken,
        })
      ).status,
      403
    );

    // Client-supplied showroomId override in query or body is rejected
    assert.equal(
      (
        await api(`/api/showrooms/vehicles?showroomId=${showroomB.id}`, {
          token: ownerAToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api("/api/showrooms/vehicles", {
          method: "POST",
          token: ownerAToken,
          body: {
            registrationNumber: nextReg(),
            make: "Skoda",
            model: "Kushaq",
            showroomId: String(showroomB.id),
          },
        })
      ).status,
      403
    );
  });

  it("manages vehicle images and logs activity events accurately", async () => {
    const createRes = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "Volkswagen",
        model: "Virtus",
      },
    });
    assert.equal(createRes.status, 201);
    const vehicleId = createRes.data.vehicle.id;
    createdVehicleIds.add(BigInt(vehicleId));

    // Add image
    const addImg = await api(`/api/showrooms/vehicles/${vehicleId}/images`, {
      method: "POST",
      token: managerAToken,
      body: {
        imageType: "ENGINE",
        imageUrl: "https://example.com/virtus-engine.jpg",
      },
    });
    assert.equal(addImg.status, 201);
    assert.equal(addImg.data.image.imageType, "ENGINE");
    const imageId = addImg.data.image.id;

    // Update image
    const updateImg = await api(
      `/api/showrooms/vehicles/${vehicleId}/images/${imageId}`,
      {
        method: "PATCH",
        token: subManagerAToken,
        body: {
          imageType: "SIDE",
          imageUrl: "https://example.com/virtus-side.jpg",
        },
      }
    );
    assert.equal(updateImg.status, 200);
    assert.equal(updateImg.data.image.imageType, "SIDE");

    // Remove image
    const delImg = await api(
      `/api/showrooms/vehicles/${vehicleId}/images/${imageId}`,
      {
        method: "DELETE",
        token: ownerAToken,
      }
    );
    assert.equal(delImg.status, 200);

    // Delete unreferenced vehicle succeeds
    const delVehicle = await api(`/api/showrooms/vehicles/${vehicleId}`, {
      method: "DELETE",
      token: ownerAToken,
    });
    assert.equal(delVehicle.status, 200);

    const logs = await prisma.activity_logs.findMany({
      where: { showroom_id: showroomA.id },
      select: { action: true, details: true },
    });
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has("VEHICLE_CREATED"));
    assert.ok(actions.has("VEHICLE_UPDATED"));
    assert.ok(actions.has("VEHICLE_IMAGE_ADDED"));
    assert.ok(actions.has("VEHICLE_IMAGE_UPDATED"));
    assert.ok(actions.has("VEHICLE_IMAGE_REMOVED"));
    assert.ok(actions.has("VEHICLE_DELETED"));
  });

  it("blocks modifications during active auctions and blocks deletion of auction-referenced vehicles", async () => {
    const createRes = await api("/api/showrooms/vehicles", {
      method: "POST",
      token: ownerAToken,
      body: {
        registrationNumber: nextReg(),
        make: "BMW",
        model: "3 Series",
        manufacturingYear: 2020,
        condition: "GOOD",
        images: [
          {
            imageType: "FRONT",
            imageUrl: "https://example.com/bmw-front.jpg",
          },
        ],
      },
    });
    assert.equal(createRes.status, 201);
    const vehicleId = createRes.data.vehicle.id;
    const imageId = createRes.data.vehicle.images[0].id;
    createdVehicleIds.add(BigInt(vehicleId));

    // Create a LIVE (started) auction and attach this vehicle in DB
    const now = new Date();
    const liveAuction = await prisma.auctions.create({
      data: {
        showroom_id: showroomA.id,
        auction_name: `Live Test Auction ${runSeed}`,
        scheduled_start: now,
        started_at: now,
        status: "LIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdAuctionIds.add(liveAuction.id);

    const auctionVehicle = await prisma.auction_vehicles.create({
      data: {
        auction_id: liveAuction.id,
        vehicle_id: BigInt(vehicleId),
        lot_number: 1,
        starting_price: 2500000,
        current_price: 2500000,
        minimum_increment: 25000,
        status: "CURRENT",
        created_at: now,
      },
    });

    // While LIVE auction is active, info update, image add/update/remove, and delete are blocked (409)
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleId}`, {
          method: "PATCH",
          token: ownerAToken,
          body: { colour: "Mineral Grey" },
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleId}/images`, {
          method: "POST",
          token: ownerAToken,
          body: {
            imageType: "BACK",
            imageUrl: "https://example.com/bmw-back.jpg",
          },
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleId}/images/${imageId}`, {
          method: "PATCH",
          token: ownerAToken,
          body: { imageType: "SIDE" },
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleId}/images/${imageId}`, {
          method: "DELETE",
          token: ownerAToken,
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/vehicles/${vehicleId}`, {
          method: "DELETE",
          token: ownerAToken,
        })
      ).status,
      409
    );

    // End the auction -> updates are allowed again, but deletion MUST STILL be blocked because of auction history!
    await prisma.auction_vehicles.update({
      where: { id: auctionVehicle.id },
      data: { status: "UNSOLD" },
    });
    await prisma.auctions.update({
      where: { id: liveAuction.id },
      data: { status: "ENDED", ended_at: new Date() },
    });

    const updateAfterEnd = await api(`/api/showrooms/vehicles/${vehicleId}`, {
      method: "PATCH",
      token: ownerAToken,
      body: { colour: "Mineral Grey" },
    });
    assert.equal(updateAfterEnd.status, 200);
    assert.equal(updateAfterEnd.data.vehicle.hasAuctionHistory, true);
    assert.equal(updateAfterEnd.data.vehicle.isInActiveAuction, false);

    // Still cannot delete vehicle referenced by past auction history!
    const deleteAfterEnd = await api(`/api/showrooms/vehicles/${vehicleId}`, {
      method: "DELETE",
      token: ownerAToken,
    });
    assert.equal(deleteAfterEnd.status, 409);
  });

  it("handles concurrent duplicate vehicle creation safely so only one succeeds", async () => {
    const reg = nextReg();
    const formattedReg = `${reg.slice(0, 2)} ${reg.slice(2, 4)}-${reg.slice(4)}`;

    const [res1, res2] = await Promise.all([
      api("/api/showrooms/vehicles", {
        method: "POST",
        token: ownerAToken,
        body: {
          registrationNumber: reg,
          make: "Kia",
          model: "Carens",
        },
      }),
      api("/api/showrooms/vehicles", {
        method: "POST",
        token: managerAToken,
        body: {
          registrationNumber: formattedReg,
          make: "Kia",
          model: "Carens",
        },
      }),
    ]);

    for (const r of [res1, res2]) {
      if (r.status === 201 && r.data?.vehicle) {
        createdVehicleIds.add(BigInt(r.data.vehicle.id));
      }
    }

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const countInDb = await prisma.vehicles.count({
      where: {
        showroom_id: showroomA.id,
        registration_number: reg,
      },
    });
    assert.equal(countInDb, 1);
  });
});
