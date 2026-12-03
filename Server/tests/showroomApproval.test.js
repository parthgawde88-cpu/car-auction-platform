import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { serializeActivityLog } from "../src/services/activityLog.service.js";

describe("Step 3A: Showroom Registration, Document Verification, Approval & Concurrency", () => {
  const phones = {
    buyer1: "+919876511101",
    buyer2: "+919876511102",
    buyer3: "+919876511105",
    buyer4: "+919876511106",
    admin: "+919876511103",
    pendingStaff: "+919876511104",
    showroomContact1: "9876522201",
    showroomContact1Normalized: "+919876522201",
    showroomContact2: "+919876522202",
    showroomContact3: "+919876522203",
    showroomContact4: "+919876522204",
  };

  let server;
  let baseUrl;
  let buyer1User;
  let buyer2User;
  let buyer3User;
  let buyer4User;
  let adminUser;
  let pendingStaffUser;
  let pendingShowroomId;
  let buyer1Token;
  let buyer2Token;
  let buyer3Token;
  let buyer4Token;
  let adminToken;
  let pendingStaffToken;
  let buyer1ShowroomId;
  let buyer1DocIds = [];

  const createdShowroomIds = [];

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
    buyer1User = await prisma.users.create({
      data: {
        full_name: "Test Buyer One",
        phone: phones.buyer1,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    buyer2User = await prisma.users.create({
      data: {
        full_name: "Test Buyer Two",
        phone: phones.buyer2,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    buyer3User = await prisma.users.create({
      data: {
        full_name: "Test Buyer Three",
        phone: phones.buyer3,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    buyer4User = await prisma.users.create({
      data: {
        full_name: "Test Buyer Four",
        phone: phones.buyer4,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    adminUser = await prisma.users.create({
      data: {
        full_name: "Platform Admin Test",
        phone: phones.admin,
        user_type: "PLATFORM_ADMIN",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });

    // Staff attached to a PENDING showroom to test operational access block
    pendingStaffUser = await prisma.users.create({
      data: {
        full_name: "Pending Showroom Staff",
        phone: phones.pendingStaff,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });
    const pendingShowroom = await prisma.showrooms.create({
      data: {
        showroom_name: "Unapproved Pending Showroom",
        owner_user_id: pendingStaffUser.id,
        phone: "+919876522299",
        address: "10 Test Road",
        city: "Pune",
        state: "Maharashtra",
        pin_code: "411001",
        status: "PENDING",
        created_at: now,
        updated_at: now,
      },
    });
    pendingShowroomId = pendingShowroom.id;
    createdShowroomIds.push(pendingShowroomId);

    await prisma.showroom_members.create({
      data: {
        showroom_id: pendingShowroomId,
        user_id: pendingStaffUser.id,
        role: "MANAGER",
        status: "ACTIVE",
        joined_at: now,
      },
    });

    buyer1Token = signAccessToken({ id: String(buyer1User.id) });
    buyer2Token = signAccessToken({ id: String(buyer2User.id) });
    buyer3Token = signAccessToken({ id: String(buyer3User.id) });
    buyer4Token = signAccessToken({ id: String(buyer4User.id) });
    adminToken = signAccessToken({ id: String(adminUser.id) });
    pendingStaffToken = signAccessToken({ id: String(pendingStaffUser.id) });
  });

  after(async () => {
    const allUserIds = [
      buyer1User?.id,
      buyer2User?.id,
      buyer3User?.id,
      buyer4User?.id,
      adminUser?.id,
      pendingStaffUser?.id,
    ].filter(Boolean);

    const ownedShowrooms = await prisma.showrooms.findMany({
      where: { owner_user_id: { in: allUserIds } },
      select: { id: true },
    });
    const showroomIds = [
      ...new Set([...createdShowroomIds, ...ownedShowrooms.map((s) => s.id)]),
    ];

    if (showroomIds.length > 0) {
      await prisma.activity_logs.deleteMany({
        where: { showroom_id: { in: showroomIds } },
      });
      await prisma.bank_accounts.deleteMany({
        where: { showroom_id: { in: showroomIds } },
      });
      await prisma.showroom_documents.deleteMany({
        where: { showroom_id: { in: showroomIds } },
      });
      await prisma.showroom_members.deleteMany({
        where: { showroom_id: { in: showroomIds } },
      });
      await prisma.showrooms.deleteMany({
        where: { id: { in: showroomIds } },
      });
    }

    if (allUserIds.length > 0) {
      await prisma.users.deleteMany({
        where: { id: { in: allUserIds } },
      });
    }

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  it("blocks unauthenticated requests across showroom and admin routes with 401", async () => {
    const r1 = await api("/api/showrooms/apply", { method: "POST", body: {} });
    const r2 = await api("/api/showrooms/my-application");
    const r3 = await api("/api/showrooms/me");
    const r4 = await api("/api/admin/showrooms/pending");
    const r5 = await api("/api/admin/showrooms/1/documents/1/verify", {
      method: "PATCH",
    });

    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 401);
    assert.equal(r4.status, 401);
    assert.equal(r5.status, 401);
  });

  it("validates PIN code, phone, and required documents on application submission", async () => {
    const badPin = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer1Token,
      body: {
        showroomName: "Royal Motors",
        phone: phones.showroomContact1,
        address: "123 MG Road, Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pinCode: "056001",
        documents: [
          {
            documentType: "GST_CERTIFICATE",
            documentUrl: "https://example.com/docs/gst.pdf",
          },
        ],
      },
    });
    assert.equal(badPin.status, 400);

    const missingDocs = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer1Token,
      body: {
        showroomName: "Royal Motors",
        phone: phones.showroomContact1,
        address: "123 MG Road, Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pinCode: "560038",
        documents: [],
      },
    });
    assert.equal(missingDocs.status, 400);
  });

  it("allows BUYER to submit a PENDING showroom application and prevents non-admin actions", async () => {
    const applyRes = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer1Token,
      body: {
        showroomName: "Royal Motors Bengaluru",
        phone: phones.showroomContact1,
        email: "contact@royalmotors.in",
        address: "123 MG Road, Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pinCode: "560038",
        documents: [
          {
            documentType: "GST_CERTIFICATE",
            documentUrl: "https://example.com/docs/royal-gst.pdf",
          },
          {
            documentType: "TRADE_LICENSE",
            documentUrl: "https://example.com/docs/royal-trade.pdf",
          },
        ],
        bankAccount: {
          accountHolderName: "Royal Motors Pvt Ltd",
          bankName: "HDFC Bank",
          accountNumber: "50200012345678",
          ifscCode: "HDFC0001234",
        },
      },
    });

    assert.equal(applyRes.status, 201);
    assert.equal(applyRes.data.showroom.status, "PENDING");
    assert.equal(applyRes.data.showroom.phone, phones.showroomContact1Normalized);
    assert.equal(applyRes.data.showroom.pinCode, "560038");
    assert.equal(applyRes.data.showroom.documents.length, 2);
    assert.equal(applyRes.data.showroom.documents[0].verified, false);
    assert.equal(applyRes.data.showroom.documents[1].verified, false);
    assert.equal(
      applyRes.data.showroom.bankAccount.accountNumberMasked,
      "**********5678"
    );
    assert.equal(
      applyRes.data.showroom.bankAccount.account_number_encrypted,
      undefined
    );

    buyer1ShowroomId = applyRes.data.showroom.id;
    buyer1DocIds = applyRes.data.showroom.documents.map((d) => d.id);
    createdShowroomIds.push(BigInt(buyer1ShowroomId));

    // Applicant remains BUYER while PENDING and cannot access operational or admin routes
    const me = await api("/api/auth/me", { token: buyer1Token });
    assert.equal(me.data.user.userType, "BUYER");

    assert.equal(
      (await api("/api/showrooms/me", { token: buyer1Token })).status,
      403
    );
    assert.equal(
      (await api("/api/admin/showrooms/pending", { token: buyer1Token })).status,
      403
    );
    assert.equal(
      (
        await api(
          `/api/admin/showrooms/${buyer1ShowroomId}/documents/${buyer1DocIds[0]}/verify`,
          { method: "PATCH", token: buyer1Token }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await api(`/api/admin/showrooms/${buyer1ShowroomId}/approve`, {
          method: "POST",
          token: buyer1Token,
        })
      ).status,
      403
    );
  });

  it("blocks staff of a PENDING showroom from operational routes and admin routes", async () => {
    assert.equal(
      (await api("/api/showrooms/me", { token: pendingStaffToken })).status,
      403
    );
    assert.equal(
      (await api("/api/admin/showrooms/pending", { token: pendingStaffToken }))
        .status,
      403
    );
    assert.equal(
      (
        await api("/api/showrooms/apply", {
          method: "POST",
          token: pendingStaffToken,
          body: {},
        })
      ).status,
      403
    );
  });

  it("blocks approval when required documents are missing and leaves no partial changes", async () => {
    const applyMissing = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer2Token,
      body: {
        showroomName: "Deccan Auto Hub",
        phone: phones.showroomContact2,
        address: "78 Banjara Hills",
        city: "Hyderabad",
        state: "Telangana",
        pinCode: "500034",
        // Missing GST_CERTIFICATE
        documents: [
          {
            documentType: "TRADE_LICENSE",
            documentUrl: "https://example.com/docs/deccan-trade.pdf",
          },
        ],
      },
    });
    assert.equal(applyMissing.status, 201);
    const missingShowroomId = applyMissing.data.showroom.id;
    const tradeDocId = applyMissing.data.showroom.documents[0].id;
    createdShowroomIds.push(BigInt(missingShowroomId));

    // Even if TRADE_LICENSE is verified, approval must fail because GST_CERTIFICATE is missing
    const verifyTrade = await api(
      `/api/admin/showrooms/${missingShowroomId}/documents/${tradeDocId}/verify`,
      { method: "PATCH", token: adminToken }
    );
    assert.equal(verifyTrade.status, 200);
    assert.equal(verifyTrade.data.document.verified, true);

    const approveMissing = await api(
      `/api/admin/showrooms/${missingShowroomId}/approve`,
      { method: "POST", token: adminToken }
    );
    assert.equal(approveMissing.status, 400);

    // Ensure no partial DB changes occurred
    const dbShowroom = await prisma.showrooms.findUnique({
      where: { id: BigInt(missingShowroomId) },
    });
    const dbUser = await prisma.users.findUnique({
      where: { id: buyer2User.id },
      include: { showroom_members: true },
    });
    assert.equal(dbShowroom.status, "PENDING");
    assert.equal(dbUser.user_type, "BUYER");
    assert.equal(dbUser.showroom_members, null);

    // Reject with reason succeeds, retains records, and allows reapplication
    const rejectRes = await api(
      `/api/admin/showrooms/${missingShowroomId}/reject`,
      {
        method: "POST",
        token: adminToken,
        body: { reason: "GST certificate is missing from application." },
      }
    );
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.data.showroom.status, "REJECTED");

    const reapplyRes = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer2Token,
      body: {
        showroomName: "Deccan Auto Hub Reapplied",
        phone: phones.showroomContact2,
        address: "78 Banjara Hills",
        city: "Hyderabad",
        state: "Telangana",
        pinCode: "500034",
        documents: [
          {
            documentType: "GST_CERTIFICATE",
            documentUrl: "https://example.com/docs/deccan-gst.pdf",
          },
          {
            documentType: "TRADE_LICENSE",
            documentUrl: "https://example.com/docs/deccan-trade-2.pdf",
          },
        ],
      },
    });
    assert.equal(reapplyRes.status, 201);
    createdShowroomIds.push(BigInt(reapplyRes.data.showroom.id));

    // Old rejected record is still retained
    const myApps = await api("/api/showrooms/my-application", {
      token: buyer2Token,
    });
    assert.equal(myApps.status, 200);
    assert.equal(myApps.data.applications.length, 2);
    assert.equal(myApps.data.latestApplication.status, "PENDING");
  });

  it("rejects verifying a document belonging to another showroom and blocks approval while any required document is unverified", async () => {
    // Reject cross-showroom document verification
    const crossVerify = await api(
      `/api/admin/showrooms/${pendingShowroomId}/documents/${buyer1DocIds[0]}/verify`,
      { method: "PATCH", token: adminToken }
    );
    assert.equal(crossVerify.status, 404);

    // Confirm document remained unverified
    const docStillUnverified = await prisma.showroom_documents.findUnique({
      where: { id: BigInt(buyer1DocIds[0]) },
    });
    assert.equal(docStillUnverified.verified, false);

    // Block approval when neither document is verified
    const unverifiedFail1 = await api(
      `/api/admin/showrooms/${buyer1ShowroomId}/approve`,
      { method: "POST", token: adminToken }
    );
    assert.equal(unverifiedFail1.status, 409);

    // Verify only the first required document (GST_CERTIFICATE)
    const verifyDoc1 = await api(
      `/api/admin/showrooms/${buyer1ShowroomId}/documents/${buyer1DocIds[0]}/verify`,
      { method: "PATCH", token: adminToken }
    );
    assert.equal(verifyDoc1.status, 200);
    assert.equal(verifyDoc1.data.document.verified, true);
    assert.ok(verifyDoc1.data.document.verifiedAt);

    // Approval must still fail because TRADE_LICENSE is unverified
    const unverifiedFail2 = await api(
      `/api/admin/showrooms/${buyer1ShowroomId}/approve`,
      { method: "POST", token: adminToken }
    );
    assert.equal(unverifiedFail2.status, 409);

    // Verify no partial user conversion occurred
    const dbBuyer1 = await prisma.users.findUnique({
      where: { id: buyer1User.id },
      include: { showroom_members: true },
    });
    assert.equal(dbBuyer1.user_type, "BUYER");
    assert.equal(dbBuyer1.showroom_members, null);

    // Verify the second required document (TRADE_LICENSE)
    const verifyDoc2 = await api(
      `/api/admin/showrooms/${buyer1ShowroomId}/documents/${buyer1DocIds[1]}/verify`,
      { method: "PATCH", token: adminToken }
    );
    assert.equal(verifyDoc2.status, 200);
    assert.equal(verifyDoc2.data.document.verified, true);

    // Verify activity logs recorded individual document verifications
    const docLogs = await prisma.activity_logs.findMany({
      where: {
        showroom_id: BigInt(buyer1ShowroomId),
        action: "SHOWROOM_DOCUMENT_VERIFIED",
      },
    });
    assert.equal(docLogs.length, 2);
    assert.equal(docLogs[0].actor_user_id, adminUser.id);
  });

  it("handles concurrent approve + approve requests safely so exactly one succeeds", async () => {
    const [resA, resB] = await Promise.all([
      api(`/api/admin/showrooms/${buyer1ShowroomId}/approve`, {
        method: "POST",
        token: adminToken,
      }),
      api(`/api/admin/showrooms/${buyer1ShowroomId}/approve`, {
        method: "POST",
        token: adminToken,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    const successRes = resA.status === 200 ? resA : resB;
    assert.equal(successRes.data.showroom.status, "APPROVED");
    assert.equal(successRes.data.showroom.members.length, 1);
    assert.equal(successRes.data.showroom.members[0].role, "OWNER");

    // Verify exactly 1 membership and 1 SHOWROOM_APPROVED log exist
    const membersCount = await prisma.showroom_members.count({
      where: { showroom_id: BigInt(buyer1ShowroomId) },
    });
    const approveLogCount = await prisma.activity_logs.count({
      where: {
        showroom_id: BigInt(buyer1ShowroomId),
        action: "SHOWROOM_APPROVED",
      },
    });
    assert.equal(membersCount, 1);
    assert.equal(approveLogCount, 1);

    // Approved owner now has STAFF/OWNER permissions and access to /api/showrooms/me
    const ownerMe = await api("/api/auth/me", { token: buyer1Token });
    assert.equal(ownerMe.data.user.userType, "STAFF");
    assert.equal(ownerMe.data.user.role, "OWNER");
    assert.equal(ownerMe.data.user.permissions.isShowroomApproved, true);

    const approvedShowroomRes = await api("/api/showrooms/me", {
      token: buyer1Token,
    });
    assert.equal(approvedShowroomRes.status, 200);
    assert.equal(approvedShowroomRes.data.showroom.status, "APPROVED");

    // Fetch admin details and verify historical actor roles were preserved
    const adminDetailRes = await api(
      `/api/admin/showrooms/${buyer1ShowroomId}`,
      { token: adminToken }
    );
    assert.equal(adminDetailRes.status, 200);
    assert.equal(adminDetailRes.data.showroom.applicant.userType, "STAFF");

    const submittedLog = adminDetailRes.data.showroom.activityLogs.find(
      (log) => log.action === "SHOWROOM_APPLICATION_SUBMITTED"
    );
    assert.ok(submittedLog);
    assert.equal(submittedLog.actor.id, String(buyer1User.id));
    assert.equal(submittedLog.actor.userType, "BUYER");
    assert.equal(submittedLog.actor.role, "BUYER");

    const verifiedDocLogs = adminDetailRes.data.showroom.activityLogs.filter(
      (log) => log.action === "SHOWROOM_DOCUMENT_VERIFIED"
    );
    assert.equal(verifiedDocLogs.length, 2);
    for (const log of verifiedDocLogs) {
      assert.equal(log.actor.userType, "PLATFORM_ADMIN");
      assert.equal(log.actor.role, "PLATFORM_ADMIN");
    }

    const approvedLog = adminDetailRes.data.showroom.activityLogs.find(
      (log) => log.action === "SHOWROOM_APPROVED"
    );
    assert.ok(approvedLog);
    assert.equal(approvedLog.actor.userType, "PLATFORM_ADMIN");
    assert.equal(approvedLog.actor.role, "PLATFORM_ADMIN");
  });

  it("preserves historical actor roles for legacy logs without actorSnapshot and snapshotted logs after user role changes", () => {
    const legacySubmittedLog = serializeActivityLog({
      id: 901n,
      actor_user_id: 12n,
      action: "SHOWROOM_APPLICATION_SUBMITTED",
      entity_type: "SHOWROOM",
      entity_id: 5n,
      details: { showroomName: "Royal Motors Bengaluru" },
      created_at: new Date(),
      users: {
        id: 12n,
        full_name: "Aarav Sharma",
        user_type: "STAFF",
      },
    });
    assert.equal(legacySubmittedLog.actor.userType, "BUYER");
    assert.equal(legacySubmittedLog.actor.role, "BUYER");

    const snapshottedAdminLog = serializeActivityLog({
      id: 902n,
      actor_user_id: 51n,
      action: "SHOWROOM_APPROVED",
      entity_type: "SHOWROOM",
      entity_id: 5n,
      details: {
        actorSnapshot: {
          fullName: "Parth",
          userType: "PLATFORM_ADMIN",
          role: "PLATFORM_ADMIN",
        },
      },
      created_at: new Date(),
      users: {
        id: 51n,
        full_name: "Parth Renamed",
        user_type: "BUYER",
      },
    });
    assert.equal(snapshottedAdminLog.actor.fullName, "Parth");
    assert.equal(snapshottedAdminLog.actor.userType, "PLATFORM_ADMIN");
    assert.equal(snapshottedAdminLog.actor.role, "PLATFORM_ADMIN");
  });

  it("prevents concurrent duplicate applications from the same buyer", async () => {
    const payload = {
      showroomName: "Concurrent Auto Hub",
      phone: phones.showroomContact3,
      address: "99 Park Street",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700016",
      documents: [
        {
          documentType: "GST_CERTIFICATE",
          documentUrl: "https://example.com/docs/concurrent-gst.pdf",
        },
        {
          documentType: "TRADE_LICENSE",
          documentUrl: "https://example.com/docs/concurrent-trade.pdf",
        },
      ],
    };

    const [applyA, applyB] = await Promise.all([
      api("/api/showrooms/apply", {
        method: "POST",
        token: buyer3Token,
        body: payload,
      }),
      api("/api/showrooms/apply", {
        method: "POST",
        token: buyer3Token,
        body: payload,
      }),
    ]);

    const statuses = [applyA.status, applyB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const countInDb = await prisma.showrooms.count({
      where: { owner_user_id: buyer3User.id },
    });
    assert.equal(countInDb, 1);
  });

  it("handles concurrent approve + reject requests safely so exactly one succeeds with consistent DB state", async () => {
    const applyRes = await api("/api/showrooms/apply", {
      method: "POST",
      token: buyer4Token,
      body: {
        showroomName: "Race Guard Motors",
        phone: phones.showroomContact4,
        address: "42 Ring Road",
        city: "Ahmedabad",
        state: "Gujarat",
        pinCode: "380015",
        documents: [
          {
            documentType: "GST_CERTIFICATE",
            documentUrl: "https://example.com/docs/race-gst.pdf",
          },
          {
            documentType: "TRADE_LICENSE",
            documentUrl: "https://example.com/docs/race-trade.pdf",
          },
        ],
      },
    });
    assert.equal(applyRes.status, 201);
    const raceShowroomId = applyRes.data.showroom.id;
    createdShowroomIds.push(BigInt(raceShowroomId));

    // Individually verify both required documents first
    for (const doc of applyRes.data.showroom.documents) {
      const vRes = await api(
        `/api/admin/showrooms/${raceShowroomId}/documents/${doc.id}/verify`,
        { method: "PATCH", token: adminToken }
      );
      assert.equal(vRes.status, 200);
    }

    // Fire approve and reject simultaneously
    const [approveRes, rejectRes] = await Promise.all([
      api(`/api/admin/showrooms/${raceShowroomId}/approve`, {
        method: "POST",
        token: adminToken,
      }),
      api(`/api/admin/showrooms/${raceShowroomId}/reject`, {
        method: "POST",
        token: adminToken,
        body: { reason: "Concurrent rejection check." },
      }),
    ]);

    const statuses = [approveRes.status, rejectRes.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    // Verify DB consistency matches whichever won
    const dbShowroom = await prisma.showrooms.findUnique({
      where: { id: BigInt(raceShowroomId) },
    });
    const dbUser = await prisma.users.findUnique({
      where: { id: buyer4User.id },
      include: { showroom_members: true },
    });
    const logs = await prisma.activity_logs.findMany({
      where: {
        showroom_id: BigInt(raceShowroomId),
        action: { in: ["SHOWROOM_APPROVED", "SHOWROOM_REJECTED"] },
      },
    });

    assert.equal(logs.length, 1);

    if (approveRes.status === 200) {
      assert.equal(dbShowroom.status, "APPROVED");
      assert.equal(dbUser.user_type, "STAFF");
      assert.equal(dbUser.showroom_members?.role, "OWNER");
      assert.equal(logs[0].action, "SHOWROOM_APPROVED");
    } else {
      assert.equal(dbShowroom.status, "REJECTED");
      assert.equal(dbUser.user_type, "BUYER");
      assert.equal(dbUser.showroom_members, null);
      assert.equal(logs[0].action, "SHOWROOM_REJECTED");
    }
  });
});
