import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { validatePhone } from "../src/utils/validators.js";

describe("validatePhone (Indian mobile validation & normalization)", () => {
  const validCases = [
    ["6000000000", "+916000000000"],
    ["7123456789", "+917123456789"],
    ["8123456789", "+918123456789"],
    ["9876543210", "+919876543210"],
    ["+916000000000", "+916000000000"],
    ["+917123456789", "+917123456789"],
    ["+918123456789", "+918123456789"],
    ["+919876543210", "+919876543210"],
    ["  9876543210  ", "+919876543210"],
    ["  +919876543210  ", "+919876543210"],
  ];

  for (const [input, expected] of validCases) {
    it(`accepts "${input}" and normalizes to "${expected}"`, () => {
      assert.equal(validatePhone(input), expected);
    });
  }

  const invalidCases = [
    // Invalid starting digits
    "0876543210",
    "1876543210",
    "2876543210",
    "3876543210",
    "4876543210",
    "5876543210",
    "+915876543210",
    "+910123456789",
    // Fewer than 10 mobile digits
    "987654321",
    "+91987654321",
    "98765",
    // More than 10 mobile digits
    "98765432101",
    "+9198765432101",
    "919876543210",
    "09876543210",
    // Invalid country codes / prefixes
    "+19876543210",
    "+449876543210",
    "++919876543210",
    // Non-numeric characters
    "98765-43210",
    "98765 43210",
    "+91-9876543210",
    "+91 9876543210",
    "(987)6543210",
    "98765abc10",
    // Empty / missing / non-string
    "",
    "   ",
    null,
    undefined,
    9876543210,
  ];

  for (const input of invalidCases) {
    it(`rejects invalid phone value: ${JSON.stringify(input)}`, () => {
      assert.throws(
        () => validatePhone(input),
        (err) => err.statusCode === 400
      );
    });
  }
});

describe("Auth endpoints phone validation & +91 normalization", () => {
  const testMobile10 = "9876501234";
  const testMobileNormalized = "+919876501234";
  let server;
  let baseUrl;

  async function postJson(path, body) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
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
  });

  after(async () => {
    await prisma.otp_codes.deleteMany({
      where: {
        phone: {
          in: [
            testMobile10,
            testMobileNormalized,
            "5876543210",
            "+915876543210",
            "98765-43210",
            "+19876543210",
          ],
        },
      },
    });
    await prisma.users.deleteMany({
      where: { phone: { in: [testMobile10, testMobileNormalized] } },
    });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDatabase();
  });

  it("rejects invalid phone on POST /api/auth/register with 400 and stores no OTP", async () => {
    const res = await postJson("/api/auth/register", {
      fullName: "Invalid Phone User",
      phone: "5876543210",
    });

    assert.equal(res.status, 400);
    assert.equal(res.data.status, "error");

    const otpCount = await prisma.otp_codes.count({
      where: { phone: { in: ["5876543210", "+915876543210"] } },
    });
    assert.equal(otpCount, 0);
  });

  it("rejects invalid phone on POST /api/auth/login with 400 and stores no OTP", async () => {
    const res = await postJson("/api/auth/login", {
      phone: "98765-43210",
    });

    assert.equal(res.status, 400);
    assert.equal(res.data.status, "error");

    const otpCount = await prisma.otp_codes.count({
      where: { phone: "98765-43210" },
    });
    assert.equal(otpCount, 0);
  });

  it("rejects invalid phone on POST /api/auth/otp/request with 400 and stores no OTP", async () => {
    const res = await postJson("/api/auth/otp/request", {
      phone: "+19876543210",
      purpose: "LOGIN",
    });

    assert.equal(res.status, 400);
    assert.equal(res.data.status, "error");

    const otpCount = await prisma.otp_codes.count({
      where: { phone: "+19876543210" },
    });
    assert.equal(otpCount, 0);
  });

  it("rejects invalid phone on POST /api/auth/otp/verify with 400", async () => {
    const res = await postJson("/api/auth/otp/verify", {
      phone: "987654321",
      otp: "123456",
      purpose: "LOGIN",
    });

    assert.equal(res.status, 400);
    assert.equal(res.data.status, "error");
  });

  it("normalizes 10-digit phone to +91XXXXXXXXXX across registration and login", async () => {
    // Register with 10-digit format
    const reg = await postJson("/api/auth/register", {
      fullName: "Rohan Verma",
      phone: testMobile10,
    });
    assert.equal(reg.status, 200);
    assert.equal(reg.data.phone, testMobileNormalized);

    // Verify OTP was stored under normalized +91 format
    const storedRegOtp = await prisma.otp_codes.findFirst({
      where: { phone: testMobileNormalized, purpose: "BUYER_REGISTER", used_at: null },
    });
    assert.ok(storedRegOtp);

    // Complete registration using +91 format
    const regVerify = await postJson("/api/auth/otp/verify", {
      fullName: "Rohan Verma",
      phone: testMobileNormalized,
      otp: reg.data.devOtp,
      purpose: "BUYER_REGISTER",
    });
    assert.equal(regVerify.status, 201);
    assert.equal(regVerify.data.user.phone, testMobileNormalized);

    // Login using 10-digit format (must match stored +91 user)
    const loginReq = await postJson("/api/auth/login", {
      phone: testMobile10,
    });
    assert.equal(loginReq.status, 200);
    assert.equal(loginReq.data.phone, testMobileNormalized);

    // Verify login OTP using 10-digit format
    const loginVerify = await postJson("/api/auth/otp/verify", {
      phone: testMobile10,
      otp: loginReq.data.devOtp,
      purpose: "LOGIN",
    });
    assert.equal(loginVerify.status, 200);
    assert.equal(loginVerify.data.user.phone, testMobileNormalized);
    assert.ok(loginVerify.data.token);
  });
});
