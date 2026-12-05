import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/jwt.js";

describe("Step 3D: Showroom Auction Management & Public Discovery", () => {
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
    return `+917${runSeed}${suffix}`;
  }

  function nextReg() {
    regCounter += 1;
    return `MH12A${runSeed.slice(-3)}${regCounter}`;
  }

  function futureIso(hoursFromNow = 24) {
    return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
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

  let vehicleA1;
  let vehicleA2;
  let vehicleA3;
  let vehicleB1;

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
        full_name: "Auction Owner A",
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
        full_name: "Auction Manager A",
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
        full_name: "Auction SubManager A",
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
        full_name: "Auction Account Staff A",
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
        full_name: "Auction Owner B",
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
        full_name: "Auction Public Buyer",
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
        full_name: "Auction Pending Owner",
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
        showroom_name: `Auction Showroom A ${runSeed}`,
        owner_user_id: ownerAUser.id,
        phone: nextPhone(),
        address: "100 Auction Ave",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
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
        showroom_name: `Auction Showroom B ${runSeed}`,
        owner_user_id: ownerBUser.id,
        phone: nextPhone(),
        address: "200 Auction Ave",
        city: "Chennai",
        state: "Tamil Nadu",
        pin_code: "600001",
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
        showroom_name: `Auction Showroom Pending ${runSeed}`,
        owner_user_id: pendingOwnerUser.id,
        phone: nextPhone(),
        address: "300 Pending Ave",
        city: "Jaipur",
        state: "Rajasthan",
        pin_code: "302001",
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

    vehicleA1 = await prisma.vehicles.create({
      data: {
        showroom_id: showroomA.id,
        registration_number: nextReg(),
        make: "Maruti Suzuki",
        model: "Brezza",
        manufacturing_year: 2022,
        colour: "Red",
        owner_number: 1,
        condition: "EXCELLENT",
        description: "Showroom A Vehicle 1",
        created_at: now,
        updated_at: now,
      },
    });
    createdVehicleIds.add(vehicleA1.id);

    await prisma.vehicle_images.createMany({
      data: [
        {
          vehicle_id: vehicleA1.id,
          image_type: "FRONT",
          image_url: "https://example.com/public/brezza-front.jpg",
          created_at: now,
        },
        {
          vehicle_id: vehicleA1.id,
          image_type: "PAPERWORK_DETAILS",
          image_url: "https://example.com/private/brezza-rc.pdf",
          created_at: now,
        },
      ],
    });

    vehicleA2 = await prisma.vehicles.create({
      data: {
        showroom_id: showroomA.id,
        registration_number: nextReg(),
        make: "Hyundai",
        model: "Venue",
        manufacturing_year: 2021,
        colour: "Blue",
        owner_number: 1,
        condition: "GOOD",
        created_at: now,
        updated_at: now,
      },
    });
    createdVehicleIds.add(vehicleA2.id);

    vehicleA3 = await prisma.vehicles.create({
      data: {
        showroom_id: showroomA.id,
        registration_number: nextReg(),
        make: "Tata",
        model: "Punch",
        manufacturing_year: 2023,
        colour: "White",
        owner_number: 1,
        condition: "EXCELLENT",
        created_at: now,
        updated_at: now,
      },
    });
    createdVehicleIds.add(vehicleA3.id);

    vehicleB1 = await prisma.vehicles.create({
      data: {
        showroom_id: showroomB.id,
        registration_number: nextReg(),
        make: "Honda",
        model: "Elevate",
        manufacturing_year: 2024,
        colour: "Silver",
        owner_number: 1,
        condition: "EXCELLENT",
        created_at: now,
        updated_at: now,
      },
    });
    createdVehicleIds.add(vehicleB1.id);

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
      const vehicleIds = [...createdVehicleIds];

      if (showroomIds.length > 0) {
        const auctionsInShowrooms = await prisma.auctions.findMany({
          where: { showroom_id: { in: showroomIds } },
          select: { id: true },
        });
        for (const a of auctionsInShowrooms) {
          createdAuctionIds.add(a.id);
        }
      }
      const auctionIds = [...createdAuctionIds];

      // Delete in strict FK order: auction_vehicles -> auctions -> vehicle_images -> vehicles -> activity_logs -> showroom_members -> showrooms -> users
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

  it("enforces role permissions, unapproved showroom blocking, and cross-showroom isolation", async () => {
    // Unauthenticated, BUYER, and PENDING showroom cannot access showroom auction APIs
    assert.equal((await api("/api/showrooms/auctions")).status, 401);
    assert.equal(
      (await api("/api/showrooms/auctions", { token: buyerToken })).status,
      403
    );
    assert.equal(
      (
        await api("/api/showrooms/auctions", {
          method: "POST",
          token: pendingOwnerToken,
          body: {
            auctionName: "Pending Showroom Auction",
            scheduledStart: futureIso(5),
          },
        })
      ).status,
      403
    );

    // OWNER, MANAGER, and SUB_MANAGER can create auctions
    const ownerCreate = await api("/api/showrooms/auctions", {
      method: "POST",
      token: ownerAToken,
      body: {
        auctionName: `Owner Sunday Auction ${runSeed}`,
        scheduledStart: futureIso(24),
        depositAmount: 10000,
      },
    });
    assert.equal(ownerCreate.status, 201);
    assert.equal(ownerCreate.data.auction.status, "SCHEDULED");
    assert.equal(ownerCreate.data.auction.showroomId, String(showroomA.id));
    createdAuctionIds.add(BigInt(ownerCreate.data.auction.id));

    const mgrCreate = await api("/api/showrooms/auctions", {
      method: "POST",
      token: managerAToken,
      body: {
        auctionName: `Manager Draft Auction ${runSeed}`,
        scheduledStart: futureIso(48),
        depositAmount: 5000,
        status: "DRAFT",
      },
    });
    assert.equal(mgrCreate.status, 201);
    assert.equal(mgrCreate.data.auction.status, "DRAFT");
    const draftAuctionId = mgrCreate.data.auction.id;
    createdAuctionIds.add(BigInt(draftAuctionId));

    const subCreate = await api("/api/showrooms/auctions", {
      method: "POST",
      token: subManagerAToken,
      body: {
        auctionName: `SubManager Auction ${runSeed}`,
        scheduledStart: futureIso(72),
      },
    });
    assert.equal(subCreate.status, 201);
    createdAuctionIds.add(BigInt(subCreate.data.auction.id));

    // Ordinary staff (ACCOUNT_STAFF) can read showroom auctions, but cannot create/modify/start/end/cancel
    const staffList = await api("/api/showrooms/auctions", {
      token: accountStaffAToken,
    });
    assert.equal(staffList.status, 200);
    assert.ok(staffList.data.auctions.length >= 3);

    const staffDetail = await api(
      `/api/showrooms/auctions/${ownerCreate.data.auction.id}`,
      { token: accountStaffAToken }
    );
    assert.equal(staffDetail.status, 200);

    assert.equal(
      (
        await api("/api/showrooms/auctions", {
          method: "POST",
          token: accountStaffAToken,
          body: {
            auctionName: "Blocked Staff Auction",
            scheduledStart: futureIso(10),
          },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${ownerCreate.data.auction.id}/start`, {
          method: "POST",
          token: accountStaffAToken,
        })
      ).status,
      403
    );

    // Cross-showroom isolation: Showroom B cannot access or mutate Showroom A's auction
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${ownerCreate.data.auction.id}`, {
          token: ownerBToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${ownerCreate.data.auction.id}/cancel`, {
          method: "POST",
          token: ownerBToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/auctions?showroomId=${showroomB.id}`, {
          token: ownerAToken,
        })
      ).status,
      403
    );

    // Cancel the DRAFT auction cleanly
    const cancelDraft = await api(
      `/api/showrooms/auctions/${draftAuctionId}/cancel`,
      {
        method: "POST",
        token: ownerAToken,
        body: { reason: "Postponed to next month." },
      }
    );
    assert.equal(cancelDraft.status, 200);
    assert.equal(cancelDraft.data.auction.status, "CANCELLED");

    // Clean up extra scheduled auctions from this test so later tests have clean state
    await api(`/api/showrooms/auctions/${ownerCreate.data.auction.id}/cancel`, {
      method: "POST",
      token: ownerAToken,
    });
    await api(`/api/showrooms/auctions/${subCreate.data.auction.id}/cancel`, {
      method: "POST",
      token: ownerAToken,
    });
  });

  it("assigns, removes, and reorders vehicles safely, blocks cross-showroom/duplicate/concurrent conflicts, and hides DRAFT/private data from public APIs", async () => {
    const auction1Res = await api("/api/showrooms/auctions", {
      method: "POST",
      token: ownerAToken,
      body: {
        auctionName: `Showroom A Mega Auction ${runSeed}`,
        scheduledStart: futureIso(12),
        depositAmount: 15000,
      },
    });
    assert.equal(auction1Res.status, 201);
    const auction1Id = auction1Res.data.auction.id;
    createdAuctionIds.add(BigInt(auction1Id));

    const auction2Res = await api("/api/showrooms/auctions", {
      method: "POST",
      token: managerAToken,
      body: {
        auctionName: `Showroom A Second Auction ${runSeed}`,
        scheduledStart: futureIso(36),
        status: "DRAFT",
      },
    });
    assert.equal(auction2Res.status, 201);
    const auction2Id = auction2Res.data.auction.id;
    createdAuctionIds.add(BigInt(auction2Id));

    // Public list exposes SCHEDULED auction1, hides DRAFT auction2
    const publicList = await api("/api/auctions");
    assert.equal(publicList.status, 200);
    assert.ok(publicList.data.auctions.some((a) => a.id === auction1Id));
    assert.ok(!publicList.data.auctions.some((a) => a.id === auction2Id));

    const publicDraftDetail = await api(`/api/auctions/${auction2Id}`);
    assert.equal(publicDraftDetail.status, 404);

    // Reject vehicle from Showroom B
    const crossVehicle = await api(
      `/api/showrooms/auctions/${auction1Id}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: {
          vehicleId: String(vehicleB1.id),
          startingPrice: 900000,
        },
      }
    );
    assert.equal(crossVehicle.status, 403);

    // Reject starting auction with 0 vehicles
    const emptyStart = await api(`/api/showrooms/auctions/${auction1Id}/start`, {
      method: "POST",
      token: ownerAToken,
    });
    assert.equal(emptyStart.status, 400);

    // Assign vehicleA1 and vehicleA2 to auction1
    const assignBatch = await api(
      `/api/showrooms/auctions/${auction1Id}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: {
          vehicles: [
            {
              vehicleId: String(vehicleA1.id),
              startingPrice: 750000,
              minimumIncrement: 10000,
            },
            {
              vehicleId: String(vehicleA2.id),
              startingPrice: 650000,
            },
          ],
        },
      }
    );
    assert.equal(assignBatch.status, 201);
    assert.equal(assignBatch.data.auction.vehicles.length, 2);
    assert.equal(assignBatch.data.auction.vehicles[0].lotNumber, 1);
    assert.equal(assignBatch.data.auction.vehicles[1].lotNumber, 2);

    // Duplicate assignment to same auction blocked (409)
    const dupSame = await api(
      `/api/showrooms/auctions/${auction1Id}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: {
          vehicleId: String(vehicleA1.id),
          startingPrice: 750000,
        },
      }
    );
    assert.equal(dupSame.status, 409);

    // Vehicle already assigned to SCHEDULED auction1 cannot be assigned to auction2 (409)
    const conflictOtherAuction = await api(
      `/api/showrooms/auctions/${auction2Id}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: {
          vehicleId: String(vehicleA1.id),
          startingPrice: 750000,
        },
      }
    );
    assert.equal(conflictOtherAuction.status, 409);

    // Reorder vehicles (swap lot 1 and lot 2 without unique lot_number collision)
    const reorderRes = await api(
      `/api/showrooms/auctions/${auction1Id}/vehicles/reorder`,
      {
        method: "PATCH",
        token: subManagerAToken,
        body: {
          orderedVehicleIds: [String(vehicleA2.id), String(vehicleA1.id)],
        },
      }
    );
    assert.equal(reorderRes.status, 200);
    assert.equal(
      reorderRes.data.auction.vehicles[0].vehicleId,
      String(vehicleA2.id)
    );
    assert.equal(reorderRes.data.auction.vehicles[0].lotNumber, 1);
    assert.equal(
      reorderRes.data.auction.vehicles[1].vehicleId,
      String(vehicleA1.id)
    );
    assert.equal(reorderRes.data.auction.vehicles[1].lotNumber, 2);

    // Remove vehicleA2 before start
    const removeRes = await api(
      `/api/showrooms/auctions/${auction1Id}/vehicles/${vehicleA2.id}`,
      {
        method: "DELETE",
        token: managerAToken,
      }
    );
    assert.equal(removeRes.status, 200);

    // Public detail endpoint (BUYER or unauthenticated) exposes public info, hides private PAPERWORK_DETAILS
    const publicDetail = await api(`/api/auctions/${auction1Id}`, {
      token: buyerToken,
    });
    assert.equal(publicDetail.status, 200);
    assert.equal(publicDetail.data.auction.showroom.name, showroomA.showroom_name);
    assert.equal(publicDetail.data.auction.vehicles.length, 1);
    const pubImgs = publicDetail.data.auction.vehicles[0].vehicle.images;
    assert.equal(pubImgs.length, 1);
    assert.equal(pubImgs[0].imageType, "FRONT");

    // DRAFT auction2 cannot be started until scheduled
    const draftStartFail = await api(
      `/api/showrooms/auctions/${auction2Id}/start`,
      { method: "POST", token: ownerAToken }
    );
    assert.equal(draftStartFail.status, 409);

    // Schedule auction2 and assign vehicleA2 (which was removed from auction1)
    const schedule2 = await api(`/api/showrooms/auctions/${auction2Id}`, {
      method: "PATCH",
      token: ownerAToken,
      body: { status: "SCHEDULED" },
    });
    assert.equal(schedule2.status, 200);
    assert.equal(schedule2.data.auction.status, "SCHEDULED");

    const assignA2ToAuction2 = await api(
      `/api/showrooms/auctions/${auction2Id}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: { vehicleId: String(vehicleA2.id), startingPrice: 650000 },
      }
    );
    assert.equal(assignA2ToAuction2.status, 201);

    // Concurrent start of auction1 and auction2 in Showroom A -> exactly ONE succeeds (200) and one fails (409)
    const [start1, start2] = await Promise.all([
      api(`/api/showrooms/auctions/${auction1Id}/start`, {
        method: "POST",
        token: ownerAToken,
      }),
      api(`/api/showrooms/auctions/${auction2Id}/start`, {
        method: "POST",
        token: managerAToken,
      }),
    ]);

    const startStatuses = [start1.status, start2.status].sort((a, b) => a - b);
    assert.deepEqual(startStatuses, [200, 409]);

    const liveAuctionId = start1.status === 200 ? auction1Id : auction2Id;
    const waitingAuctionId = start1.status === 200 ? auction2Id : auction1Id;

    const liveCount = await prisma.auctions.count({
      where: { showroom_id: showroomA.id, status: "LIVE" },
    });
    assert.equal(liveCount, 1);

    // After start: cannot add, remove, reorder vehicles, update auction, or cancel LIVE auction
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${liveAuctionId}/vehicles`, {
          method: "POST",
          token: ownerAToken,
          body: { vehicleId: String(vehicleA3.id), startingPrice: 500000 },
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(
          `/api/showrooms/auctions/${liveAuctionId}/vehicles/${
            liveAuctionId === auction1Id ? vehicleA1.id : vehicleA2.id
          }`,
          { method: "DELETE", token: ownerAToken }
        )
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${liveAuctionId}/vehicles/reorder`, {
          method: "PATCH",
          token: ownerAToken,
          body: {
            orderedVehicleIds: [
              String(liveAuctionId === auction1Id ? vehicleA1.id : vehicleA2.id),
            ],
          },
        })
      ).status,
      409
    );
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${liveAuctionId}/cancel`, {
          method: "POST",
          token: ownerAToken,
        })
      ).status,
      409
    );

    // Different showroom (Showroom B) CAN run a LIVE auction simultaneously!
    const auctionBRes = await api("/api/showrooms/auctions", {
      method: "POST",
      token: ownerBToken,
      body: {
        auctionName: `Showroom B Live Auction ${runSeed}`,
        scheduledStart: futureIso(2),
      },
    });
    assert.equal(auctionBRes.status, 201);
    const auctionBId = auctionBRes.data.auction.id;
    createdAuctionIds.add(BigInt(auctionBId));

    await api(`/api/showrooms/auctions/${auctionBId}/vehicles`, {
      method: "POST",
      token: ownerBToken,
      body: { vehicleId: String(vehicleB1.id), startingPrice: 1200000 },
    });

    const startB = await api(`/api/showrooms/auctions/${auctionBId}/start`, {
      method: "POST",
      token: ownerBToken,
    });
    assert.equal(startB.status, 200);
    assert.equal(startB.data.auction.status, "LIVE");

    // End Showroom A's LIVE auction with reason -> records actual endedAt & endReason
    const endA = await api(`/api/showrooms/auctions/${liveAuctionId}/end`, {
      method: "POST",
      token: ownerAToken,
      body: {
        endReason: "MANUAL_END",
        endReasonDetails: "Concluded Step 3D test auction early.",
      },
    });
    assert.equal(endA.status, 200);
    assert.equal(endA.data.auction.status, "ENDED");
    assert.ok(endA.data.auction.endedAt);
    assert.equal(endA.data.auction.endReason, "MANUAL_END");

    // Ended auction cannot be restarted
    assert.equal(
      (
        await api(`/api/showrooms/auctions/${liveAuctionId}/start`, {
          method: "POST",
          token: ownerAToken,
        })
      ).status,
      409
    );

    // Vehicle from ENDED auction CAN now be offered in a later auction!
    const endedVehicleId =
      liveAuctionId === auction1Id ? vehicleA1.id : vehicleA2.id;
    const reuseRes = await api(
      `/api/showrooms/auctions/${waitingAuctionId}/vehicles`,
      {
        method: "POST",
        token: ownerAToken,
        body: { vehicleId: String(endedVehicleId), startingPrice: 700000 },
      }
    );
    assert.equal(reuseRes.status, 201);

    // Clean up Showroom B live auction & remaining scheduled auction
    await api(`/api/showrooms/auctions/${auctionBId}/end`, {
      method: "POST",
      token: ownerBToken,
      body: { endReason: "COMPLETED" },
    });
    await api(`/api/showrooms/auctions/${waitingAuctionId}/cancel`, {
      method: "POST",
      token: ownerAToken,
    });

    // Verify all expected activity log actions were recorded
    const logs = await prisma.activity_logs.findMany({
      where: { showroom_id: showroomA.id },
      select: { action: true },
    });
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has("AUCTION_CREATED"));
    assert.ok(actions.has("AUCTION_UPDATED"));
    assert.ok(actions.has("AUCTION_VEHICLE_ADDED"));
    assert.ok(actions.has("AUCTION_VEHICLE_REMOVED"));
    assert.ok(actions.has("AUCTION_VEHICLE_REORDERED"));
    assert.ok(actions.has("AUCTION_STARTED"));
    assert.ok(actions.has("AUCTION_ENDED"));
    assert.ok(actions.has("AUCTION_CANCELLED"));
  });

  it("prevents concurrent vehicle assignment across two scheduled auctions", async () => {
    const a1 = await api("/api/showrooms/auctions", {
      method: "POST",
      token: ownerAToken,
      body: {
        auctionName: `Concurrent Vehicle Race 1 ${runSeed}`,
        scheduledStart: futureIso(10),
      },
    });
    const a2 = await api("/api/showrooms/auctions", {
      method: "POST",
      token: ownerAToken,
      body: {
        auctionName: `Concurrent Vehicle Race 2 ${runSeed}`,
        scheduledStart: futureIso(20),
      },
    });
    assert.equal(a1.status, 201);
    assert.equal(a2.status, 201);
    createdAuctionIds.add(BigInt(a1.data.auction.id));
    createdAuctionIds.add(BigInt(a2.data.auction.id));

    const [assign1, assign2] = await Promise.all([
      api(`/api/showrooms/auctions/${a1.data.auction.id}/vehicles`, {
        method: "POST",
        token: ownerAToken,
        body: { vehicleId: String(vehicleA3.id), startingPrice: 550000 },
      }),
      api(`/api/showrooms/auctions/${a2.data.auction.id}/vehicles`, {
        method: "POST",
        token: managerAToken,
        body: { vehicleId: String(vehicleA3.id), startingPrice: 560000 },
      }),
    ]);

    const statuses = [assign1.status, assign2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const activeAssignments = await prisma.auction_vehicles.count({
      where: {
        vehicle_id: vehicleA3.id,
        auctions: { status: { in: ["DRAFT", "SCHEDULED", "LIVE"] } },
      },
    });
    assert.equal(activeAssignments, 1);
  });
});
