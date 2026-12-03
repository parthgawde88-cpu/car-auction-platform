import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import {
  bootstrapPlatformAdmin,
  parseCliArguments,
} from "../scripts/create-platform-admin.js";

const execFileAsync = promisify(execFile);

describe("PLATFORM_ADMIN bootstrap script & OTP login", () => {
  const testPhones = {
    buyer: "+919876533301",
    staff: "+919876533302",
    admin10: "9876533399",
    adminNormalized: "+919876533399",
    otherAdmin: "+919876533388",
  };

  let server;
  let baseUrl;
  let buyerUser;
  let staffUser;
  let staffShowroom;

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
    buyerUser = await prisma.users.create({
      data: {
        full_name: "Existing Buyer Conflict",
        phone: testPhones.buyer,
        user_type: "BUYER",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });

    staffUser = await prisma.users.create({
      data: {
        full_name: "Existing Staff Conflict",
        phone: testPhones.staff,
        user_type: "STAFF",
        status: "ACTIVE",
        created_at: now,
        updated_at: now,
      },
    });

    staffShowroom = await prisma.showrooms.create({
      data: {
        showroom_name: "Conflict Test Showroom",
        owner_user_id: staffUser.id,
        phone: "+919876533310",
        address: "1 Test Lane",
        city: "Mumbai",
        state: "Maharashtra",
        pin_code: "400001",
        status: "APPROVED",
        created_at: now,
        updated_at: now,
      },
    });

    await prisma.showroom_members.create({
      data: {
        showroom_id: staffShowroom.id,
        user_id: staffUser.id,
        role: "OWNER",
        status: "ACTIVE",
        joined_at: now,
      },
    });
  });

  after(async () => {
    await prisma.otp_codes.deleteMany({
      where: {
        phone: {
          in: [
            testPhones.buyer,
            testPhones.staff,
            testPhones.adminNormalized,
            testPhones.otherAdmin,
          ],
        },
      },
    });

    if (staffShowroom) {
      await prisma.showroom_members.deleteMany({
        where: { showroom_id: staffShowroom.id },
      });
      await prisma.showrooms.deleteMany({
        where: { id: staffShowroom.id },
      });
    }

    await prisma.users.deleteMany({
      where: {
        phone: {
          in: [
            testPhones.buyer,
            testPhones.staff,
            testPhones.adminNormalized,
            testPhones.otherAdmin,
          ],
        },
      },
    });

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  it("parses CLI flags, positional arguments, and environment variables", () => {
    assert.deepEqual(
      parseCliArguments(["--name", "Admin User", "--phone", "9876543210"], {}),
      { help: false, fullName: "Admin User", phone: "9876543210" }
    );
    assert.deepEqual(
      parseCliArguments(["Admin Two", "+919876543210"], {}),
      { help: false, fullName: "Admin Two", phone: "+919876543210" }
    );
    assert.deepEqual(
      parseCliArguments([], {
        PLATFORM_ADMIN_NAME: "Env Admin",
        PLATFORM_ADMIN_PHONE: "9876543210",
      }),
      { help: false, fullName: "Env Admin", phone: "9876543210" }
    );
  });

  it("rejects invalid Indian mobile numbers and invalid names", async () => {
    await assert.rejects(
      () =>
        bootstrapPlatformAdmin({
          fullName: "Admin One",
          phone: "5876543210",
        }),
      (err) => err.statusCode === 400
    );

    await assert.rejects(
      () =>
        bootstrapPlatformAdmin({
          fullName: "A",
          phone: testPhones.admin10,
        }),
      (err) => err.statusCode === 400
    );
  });

  it("refuses to promote an existing BUYER or STAFF account on phone conflict", async () => {
    await assert.rejects(
      () =>
        bootstrapPlatformAdmin({
          fullName: "Promote Buyer Attempt",
          phone: testPhones.buyer,
        }),
      (err) => err.statusCode === 409
    );

    await assert.rejects(
      () =>
        bootstrapPlatformAdmin({
          fullName: "Promote Staff Attempt",
          phone: testPhones.staff,
        }),
      (err) => err.statusCode === 409
    );

    const dbBuyer = await prisma.users.findUnique({ where: { id: buyerUser.id } });
    const dbStaff = await prisma.users.findUnique({ where: { id: staffUser.id } });
    assert.equal(dbBuyer.user_type, "BUYER");
    assert.equal(dbStaff.user_type, "STAFF");
  });

  it("handles CLI bootstrap idempotently without creating duplicates and supports PLATFORM_ADMIN OTP login", async () => {
    const preExistingAdmin = await prisma.users.findFirst({
      where: { user_type: "PLATFORM_ADMIN" },
      select: { id: true, phone: true },
    });

    if (!preExistingAdmin) {
      // Fresh DB: CLI script creates the first PLATFORM_ADMIN
      const firstRun = await execFileAsync(process.execPath, [
        "scripts/create-platform-admin.js",
        "--name",
        "Bootstrap Test Admin",
        "--phone",
        testPhones.admin10,
      ]);
      assert.match(firstRun.stdout, /PLATFORM_ADMIN created successfully\./);
      assert.match(firstRun.stdout, /\+919876533399/);

      const createdAdmin = await prisma.users.findUnique({
        where: { phone: testPhones.adminNormalized },
      });
      assert.ok(createdAdmin);
      assert.equal(createdAdmin.user_type, "PLATFORM_ADMIN");
      assert.equal(createdAdmin.status, "ACTIVE");
    }

    // Rerun with an unused phone -> refuses to create a duplicate PLATFORM_ADMIN
    const rerunResult = await execFileAsync(process.execPath, [
      "scripts/create-platform-admin.js",
      "--name",
      "Second Admin Attempt",
      "--phone",
      testPhones.otherAdmin,
    ]);
    assert.match(
      rerunResult.stdout,
      /PLATFORM_ADMIN already exists\. No changes were made\./
    );

    const adminCount = await prisma.users.count({
      where: { user_type: "PLATFORM_ADMIN" },
    });
    assert.equal(adminCount, 1);

    // Verify PLATFORM_ADMIN can log in via existing OTP flow and access admin endpoint
    const adminPhone = preExistingAdmin
      ? preExistingAdmin.phone
      : testPhones.adminNormalized;
    const loginTestStartedAt = new Date();

    const loginReq = await api("/api/auth/login", {
      method: "POST",
      body: { phone: adminPhone },
    });
    assert.equal(loginReq.status, 200);
    assert.ok(/^\d{6}$/.test(loginReq.data.devOtp));

    const verifyRes = await api("/api/auth/otp/verify", {
      method: "POST",
      body: {
        phone: adminPhone,
        otp: loginReq.data.devOtp,
        purpose: "LOGIN",
      },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.user.userType, "PLATFORM_ADMIN");
    assert.equal(verifyRes.data.user.role, "PLATFORM_ADMIN");
    assert.equal(verifyRes.data.user.permissions.isPlatformAdmin, true);
    assert.ok(verifyRes.data.token);

    // Clean up only the OTP generated during this test login if using pre-existing admin
    if (preExistingAdmin) {
      await prisma.otp_codes.deleteMany({
        where: {
          phone: adminPhone,
          purpose: "LOGIN",
          created_at: { gte: loginTestStartedAt },
        },
      });
    }

    const pendingRes = await api("/api/admin/showrooms/pending", {
      token: verifyRes.data.token,
    });
    assert.equal(pendingRes.status, 200);
  });
});
