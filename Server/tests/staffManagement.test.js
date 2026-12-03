import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/jwt.js";

describe("Step 3B: Showroom Staff Management", () => {
  // Unique per-run 7-digit seed prevents collisions with existing DB records (e.g. Showroom 5)
  const runSeed = `${String(Date.now()).slice(-4)}${String(
    Math.floor(100 + Math.random() * 900)
  )}`;
  let phoneCounter = 1;

  function allocatePhonePair() {
    const suffix = String(phoneCounter).padStart(2, "0");
    phoneCounter += 1;
    const raw10 = `9${runSeed}${suffix}`;
    const normalized = `+91${raw10}`;
    createdPhones.add(normalized);
    return { raw10, normalized };
  }

  const createdPhones = new Set();
  const createdUserIds = new Set();
  const createdShowroomIds = new Set();
  const showroomAMemberIds = new Set();

  const fixturePhones = {};
  let server;
  let baseUrl;
  let ownerAUser;
  let ownerBUser;
  let buyerUser;
  let pendingOwnerUser;
  let showroomA;
  let showroomB;
  let pendingShowroom;
  let ownerAMember;
  let otherStaffBMember;

  let ownerAToken;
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

  async function createStaffViaApi({ token, fullName, role, email, address }) {
    const { raw10, normalized } = allocatePhonePair();
    const res = await api("/api/showrooms/staff", {
      method: "POST",
      token,
      body: {
        fullName,
        phone: raw10,
        role,
        ...(email !== undefined ? { email } : {}),
        ...(address !== undefined ? { address } : {}),
      },
    });
    if (res.status === 201 && res.data?.member) {
      createdUserIds.add(BigInt(res.data.member.userId));
      if (String(res.data.member.showroomId) === String(showroomA.id)) {
        showroomAMemberIds.add(String(res.data.member.memberId));
      }
    }
    return { res, raw10, normalized };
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
    fixturePhones.ownerA = allocatePhonePair().normalized;
    fixturePhones.ownerB = allocatePhonePair().normalized;
    fixturePhones.buyer = allocatePhonePair().normalized;
    fixturePhones.pendingOwner = allocatePhonePair().normalized;
    fixturePhones.otherStaffB = allocatePhonePair().normalized;
    fixturePhones.showroomA = allocatePhonePair().normalized;
    fixturePhones.showroomB = allocatePhonePair().normalized;
    fixturePhones.pendingShowroom = allocatePhonePair().normalized;

    ownerAUser = await prisma.users.create({
      data: {
        full_name: "Owner Showroom A",
        phone: fixturePhones.ownerA,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(ownerAUser.id);

    ownerBUser = await prisma.users.create({
      data: {
        full_name: "Owner Showroom B",
        phone: fixturePhones.ownerB,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(ownerBUser.id);

    buyerUser = await prisma.users.create({
      data: {
        full_name: "Regular Buyer",
        phone: fixturePhones.buyer,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(buyerUser.id);

    pendingOwnerUser = await prisma.users.create({
      data: {
        full_name: "Pending Owner",
        phone: fixturePhones.pendingOwner,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(pendingOwnerUser.id);

    showroomA = await prisma.showrooms.create({
      data: {
        showroom_name: "Test Showroom Alpha",
        owner_user_id: ownerAUser.id,
        phone: fixturePhones.showroomA,
        address: "1 Alpha Road",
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
        showroom_name: "Test Showroom Beta",
        owner_user_id: ownerBUser.id,
        phone: fixturePhones.showroomB,
        address: "2 Beta Road",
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
        showroom_name: "Test Showroom Pending",
        owner_user_id: pendingOwnerUser.id,
        phone: fixturePhones.pendingShowroom,
        address: "3 Pending Road",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
        status: "PENDING",
        created_at: now,
        updated_at: now,
      },
    });
    createdShowroomIds.add(pendingShowroom.id);

    ownerAMember = await prisma.showroom_members.create({
      data: {
        showroom_id: showroomA.id,
        user_id: ownerAUser.id,
        role: "OWNER",
        status: "ACTIVE",
        joined_at: now,
      },
    });
    showroomAMemberIds.add(String(ownerAMember.id));

    await prisma.showroom_members.create({
      data: {
        showroom_id: showroomB.id,
        user_id: ownerBUser.id,
        role: "OWNER",
        status: "ACTIVE",
        joined_at: now,
      },
    });

    await prisma.showroom_members.create({
      data: {
        showroom_id: pendingShowroom.id,
        user_id: pendingOwnerUser.id,
        role: "OWNER",
        status: "ACTIVE",
        joined_at: now,
      },
    });

    const otherStaffBUser = await prisma.users.create({
      data: {
        full_name: "Staff Beta",
        phone: fixturePhones.otherStaffB,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    createdUserIds.add(otherStaffBUser.id);

    otherStaffBMember = await prisma.showroom_members.create({
      data: {
        showroom_id: showroomB.id,
        user_id: otherStaffBUser.id,
        role: "ACCOUNT_STAFF",
        status: "ACTIVE",
        joined_at: now,
      },
    });

    ownerAToken = signAccessToken({ id: String(ownerAUser.id) });
    ownerBToken = signAccessToken({ id: String(ownerBUser.id) });
    buyerToken = signAccessToken({ id: String(buyerUser.id) });
    pendingOwnerToken = signAccessToken({ id: String(pendingOwnerUser.id) });
  });

  after(async () => {
    try {
      const showroomIds = [...createdShowroomIds];
      const phonesList = [...createdPhones];

      if (phonesList.length > 0) {
        const usersFromPhones = await prisma.users.findMany({
          where: { phone: { in: phonesList } },
          select: { id: true },
        });
        for (const u of usersFromPhones) {
          createdUserIds.add(u.id);
        }
      }

      const userIds = [...createdUserIds];

      if (phonesList.length > 0) {
        await prisma.otp_codes.deleteMany({
          where: { phone: { in: phonesList } },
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
      }

      // Delete dependent showroom_members BEFORE showrooms and users (FK order)
      if (showroomIds.length > 0 || userIds.length > 0) {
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

  it("blocks buyers and unapproved PENDING showrooms from staff management", async () => {
    const blocked1 = allocatePhonePair().raw10;
    const buyerCreate = await api("/api/showrooms/staff", {
      method: "POST",
      token: buyerToken,
      body: {
        fullName: "Blocked Staff",
        phone: blocked1,
        role: "ACCOUNT_STAFF",
      },
    });
    assert.equal(buyerCreate.status, 403);

    const buyerList = await api("/api/showrooms/staff", {
      token: buyerToken,
    });
    assert.equal(buyerList.status, 403);

    const blocked2 = allocatePhonePair().raw10;
    const pendingCreate = await api("/api/showrooms/staff", {
      method: "POST",
      token: pendingOwnerToken,
      body: {
        fullName: "Blocked Pending Staff",
        phone: blocked2,
        role: "ACCOUNT_STAFF",
      },
    });
    assert.equal(pendingCreate.status, 403);
  });

  it("allows OWNER to appoint MANAGER and SUB_MANAGER and logs STAFF_CREATED", async () => {
    const { res: mgrRes, normalized: mgrNorm } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Meera Manager",
      role: "MANAGER",
      email: `meera.${runSeed}@alpha.in`,
    });
    assert.equal(mgrRes.status, 201);
    assert.equal(mgrRes.data.member.role, "MANAGER");
    assert.equal(mgrRes.data.member.status, "ACTIVE");
    assert.equal(mgrRes.data.member.phone, mgrNorm);

    const { res: subRes } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Kiran SubManager",
      role: "SUB_MANAGER",
    });
    assert.equal(subRes.status, 201);
    assert.equal(subRes.data.member.role, "SUB_MANAGER");

    const logs = await prisma.activity_logs.findMany({
      where: {
        showroom_id: showroomA.id,
        action: "STAFF_CREATED",
        entity_id: {
          in: [
            BigInt(mgrRes.data.member.memberId),
            BigInt(subRes.data.member.memberId),
          ],
        },
      },
    });
    assert.equal(logs.length, 2);
    assert.equal(logs[0].actor_user_id, ownerAUser.id);
  });

  it("allows MANAGER and SUB_MANAGER to create ordinary staff, but blocks appointing MANAGER/SUB_MANAGER/OWNER/PLATFORM_ADMIN", async () => {
    const { res: mgrSetup } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Showroom Manager",
      role: "MANAGER",
    });
    assert.equal(mgrSetup.status, 201);
    const managerToken = signAccessToken({ id: mgrSetup.data.member.userId });

    const { res: subSetup } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Showroom SubManager",
      role: "SUB_MANAGER",
    });
    assert.equal(subSetup.status, 201);
    const subManagerToken = signAccessToken({ id: subSetup.data.member.userId });

    // MANAGER creates ACCOUNT_STAFF
    const { res: acctRes } = await createStaffViaApi({
      token: managerToken,
      fullName: "Anil Accounts",
      role: "ACCOUNT_STAFF",
    });
    assert.equal(acctRes.status, 201);
    assert.equal(acctRes.data.member.role, "ACCOUNT_STAFF");
    const accountStaffToken = signAccessToken({ id: acctRes.data.member.userId });

    // SUB_MANAGER creates PRICING_STAFF
    const { res: priceRes } = await createStaffViaApi({
      token: subManagerToken,
      fullName: "Priya Pricing",
      role: "PRICING_STAFF",
    });
    assert.equal(priceRes.status, 201);
    assert.equal(priceRes.data.member.role, "PRICING_STAFF");

    // MANAGER cannot appoint another MANAGER or SUB_MANAGER
    assert.equal(
      (
        await createStaffViaApi({
          token: managerToken,
          fullName: "Blocked Manager",
          role: "MANAGER",
        })
      ).res.status,
      403
    );
    assert.equal(
      (
        await createStaffViaApi({
          token: managerToken,
          fullName: "Blocked SubManager",
          role: "SUB_MANAGER",
        })
      ).res.status,
      403
    );

    // Nobody can appoint OWNER or PLATFORM_ADMIN
    assert.equal(
      (
        await createStaffViaApi({
          token: ownerAToken,
          fullName: "Blocked Owner",
          role: "OWNER",
        })
      ).res.status,
      403
    );
    assert.equal(
      (
        await createStaffViaApi({
          token: ownerAToken,
          fullName: "Blocked Admin",
          role: "PLATFORM_ADMIN",
        })
      ).res.status,
      403
    );

    // Ordinary staff (ACCOUNT_STAFF) cannot create staff
    assert.equal(
      (
        await createStaffViaApi({
          token: accountStaffToken,
          fullName: "Blocked By Account Staff",
          role: "OTHER_STAFF",
        })
      ).res.status,
      403
    );
  });

  it("blocks duplicate phone numbers, existing BUYER conversion, and second showroom memberships", async () => {
    // Existing BUYER phone cannot be added as staff or converted
    const buyerConflict = await api("/api/showrooms/staff", {
      method: "POST",
      token: ownerAToken,
      body: {
        fullName: "Buyer Hijack",
        phone: fixturePhones.buyer,
        role: "OTHER_STAFF",
      },
    });
    assert.equal(buyerConflict.status, 409);

    const buyerCheck = await prisma.users.findUnique({
      where: { id: buyerUser.id },
    });
    assert.equal(buyerCheck.user_type, "BUYER");

    // Create a genuine staff member in Showroom A first
    const { res: staffARes, normalized: staffAPhone } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Single Showroom Staff",
      role: "ACCOUNT_STAFF",
    });
    assert.equal(staffARes.status, 201);

    // Existing staff in Showroom A cannot be added to Showroom B
    const secondShowroomConflict = await api("/api/showrooms/staff", {
      method: "POST",
      token: ownerBToken,
      body: {
        fullName: "Cross Showroom Staff",
        phone: staffAPhone,
        role: "ACCOUNT_STAFF",
      },
    });
    assert.equal(secondShowroomConflict.status, 409);
  });

  it("enforces cross-showroom isolation and lists only the caller's showroom members safely", async () => {
    const listRes = await api("/api/showrooms/staff", {
      token: ownerAToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.showroomId, String(showroomA.id));

    const returnedIds = listRes.data.members.map((m) => m.memberId).sort();
    const expectedIds = [...showroomAMemberIds].sort();
    assert.deepEqual(returnedIds, expectedIds);

    assert.ok(
      listRes.data.members.every((m) => m.showroomId === String(showroomA.id))
    );
    assert.equal(listRes.data.members[0].otp_codes, undefined);
    assert.equal(listRes.data.members[0].bank_accounts, undefined);

    // Passing Showroom B's showroomId in query or body is rejected with 403
    assert.equal(
      (
        await api(`/api/showrooms/staff?showroomId=${showroomB.id}`, {
          token: ownerAToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api("/api/showrooms/staff", {
          method: "POST",
          token: ownerAToken,
          body: {
            fullName: "Cross Body",
            phone: allocatePhonePair().raw10,
            role: "OTHER_STAFF",
            showroomId: String(showroomB.id),
          },
        })
      ).status,
      403
    );

    // Showroom A owner cannot update, change role, or deactivate Showroom B's member
    assert.equal(
      (
        await api(`/api/showrooms/staff/${otherStaffBMember.id}`, {
          method: "PATCH",
          token: ownerAToken,
          body: { fullName: "Tampered Name" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/staff/${otherStaffBMember.id}/deactivate`, {
          method: "PATCH",
          token: ownerAToken,
        })
      ).status,
      403
    );
  });

  it("protects OWNER and enforces role hierarchy on updates, role changes, deactivation, and reactivation", async () => {
    const { res: mgrSetup } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Hierarchy Manager",
      role: "MANAGER",
    });
    assert.equal(mgrSetup.status, 201);
    const managerToken = signAccessToken({ id: mgrSetup.data.member.userId });

    const { res: subSetup } = await createStaffViaApi({
      token: ownerAToken,
      fullName: "Hierarchy SubManager",
      role: "SUB_MANAGER",
    });
    assert.equal(subSetup.status, 201);
    const subMemberId = subSetup.data.member.memberId;

    const { res: acctSetup, normalized: acctPhone } = await createStaffViaApi({
      token: managerToken,
      fullName: "Hierarchy Accounts",
      role: "ACCOUNT_STAFF",
    });
    assert.equal(acctSetup.status, 201);
    const acctMemberId = acctSetup.data.member.memberId;

    const { res: pricingSetup } = await createStaffViaApi({
      token: managerToken,
      fullName: "Hierarchy Pricing",
      role: "PRICING_STAFF",
    });
    assert.equal(pricingSetup.status, 201);
    const pricingMemberId = pricingSetup.data.member.memberId;

    // Nobody can deactivate or change OWNER's role
    assert.equal(
      (
        await api(`/api/showrooms/staff/${ownerAMember.id}/deactivate`, {
          method: "PATCH",
          token: ownerAToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/staff/${ownerAMember.id}/role`, {
          method: "PATCH",
          token: managerToken,
          body: { role: "OTHER_STAFF" },
        })
      ).status,
      403
    );

    // MANAGER cannot promote ordinary staff to MANAGER or OWNER, nor modify SUB_MANAGER
    assert.equal(
      (
        await api(`/api/showrooms/staff/${acctMemberId}/role`, {
          method: "PATCH",
          token: managerToken,
          body: { role: "MANAGER" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/staff/${acctMemberId}/role`, {
          method: "PATCH",
          token: ownerAToken,
          body: { role: "OWNER" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/showrooms/staff/${subMemberId}/deactivate`, {
          method: "PATCH",
          token: managerToken,
        })
      ).status,
      403
    );

    // MANAGER updates ordinary staff details (STAFF_UPDATED)
    const updateDetails = await api(`/api/showrooms/staff/${pricingMemberId}`, {
      method: "PATCH",
      token: managerToken,
      body: {
        fullName: "Priya Pricing Updated",
        email: `priya.pricing.${runSeed}@alpha.in`,
        address: "22 MG Road, Bengaluru",
      },
    });
    assert.equal(updateDetails.status, 200);
    assert.equal(updateDetails.data.member.fullName, "Priya Pricing Updated");

    // OWNER promotes ACCOUNT_STAFF -> MANAGER (STAFF_ROLE_CHANGED)
    const roleChange = await api(`/api/showrooms/staff/${acctMemberId}/role`, {
      method: "PATCH",
      token: ownerAToken,
      body: { role: "MANAGER" },
    });
    assert.equal(roleChange.status, 200);
    assert.equal(roleChange.data.member.role, "MANAGER");

    // Staff can log in via OTP while ACTIVE and cannot access buyer routes
    const loginReq = await api("/api/auth/login", {
      method: "POST",
      body: { phone: acctPhone },
    });
    assert.equal(loginReq.status, 200);
    const loginVerify = await api("/api/auth/otp/verify", {
      method: "POST",
      body: {
        phone: acctPhone,
        otp: loginReq.data.devOtp,
        purpose: "LOGIN",
      },
    });
    assert.equal(loginVerify.status, 200);
    assert.equal(loginVerify.data.user.role, "MANAGER");
    const staffJwt = loginVerify.data.token;

    assert.equal((await api("/api/showrooms/me", { token: staffJwt })).status, 200);
    assert.equal(
      (await api("/api/auth/buyer/me", { token: staffJwt })).status,
      403
    );

    // OWNER deactivates staff (STAFF_DEACTIVATED) -> blocks both existing JWT and OTP login
    const deactivateRes = await api(
      `/api/showrooms/staff/${acctMemberId}/deactivate`,
      {
        method: "PATCH",
        token: ownerAToken,
      }
    );
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.member.status, "INACTIVE");
    assert.ok(deactivateRes.data.member.deactivatedAt);

    assert.equal(
      (await api("/api/showrooms/me", { token: staffJwt })).status,
      403
    );
    assert.equal(
      (await api("/api/showrooms/staff", { token: staffJwt })).status,
      403
    );
    assert.equal(
      (
        await api("/api/auth/login", {
          method: "POST",
          body: { phone: acctPhone },
        })
      ).status,
      403
    );

    // OWNER reactivates staff (STAFF_REACTIVATED) -> restores access
    const reactivateRes = await api(
      `/api/showrooms/staff/${acctMemberId}/reactivate`,
      {
        method: "PATCH",
        token: ownerAToken,
      }
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.data.member.status, "ACTIVE");
    assert.equal(reactivateRes.data.member.deactivatedAt, null);

    assert.equal(
      (await api("/api/showrooms/me", { token: staffJwt })).status,
      200
    );

    // Verify all 5 activity log actions were recorded for this showroom
    const logs = await prisma.activity_logs.findMany({
      where: { showroom_id: showroomA.id },
      select: { action: true },
    });
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has("STAFF_CREATED"));
    assert.ok(actions.has("STAFF_UPDATED"));
    assert.ok(actions.has("STAFF_ROLE_CHANGED"));
    assert.ok(actions.has("STAFF_DEACTIVATED"));
    assert.ok(actions.has("STAFF_REACTIVATED"));
  });

  it("handles concurrent duplicate staff creation safely so only one succeeds", async () => {
    const { raw10, normalized } = allocatePhonePair();

    const [resA, resB] = await Promise.all([
      api("/api/showrooms/staff", {
        method: "POST",
        token: ownerAToken,
        body: {
          fullName: "Concurrent Staff",
          phone: raw10,
          role: "OTHER_STAFF",
        },
      }),
      api("/api/showrooms/staff", {
        method: "POST",
        token: ownerAToken,
        body: {
          fullName: "Concurrent Staff",
          phone: normalized,
          role: "OTHER_STAFF",
        },
      }),
    ]);

    for (const r of [resA, resB]) {
      if (r.status === 201 && r.data?.member) {
        createdUserIds.add(BigInt(r.data.member.userId));
        showroomAMemberIds.add(String(r.data.member.memberId));
      }
    }

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const userCount = await prisma.users.count({
      where: { phone: normalized },
    });
    assert.equal(userCount, 1);
  });
});
