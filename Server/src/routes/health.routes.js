import { Router } from "express";
import prisma from "../config/prisma.js";
import { env } from "../config/env.js";

const router = Router();

/**
 * GET /api/health
 * Verifies that the Express server is running and PostgreSQL is reachable via Prisma.
 */
router.get("/", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return res.status(200).json({
      status: "ok",
      message: "Server and database are healthy",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      environment: env.nodeEnv,
      database: "connected",
    });
  } catch (error) {
    console.error("[Health Check] Database connection failed:", error.message);

    return res.status(503).json({
      status: "error",
      message: "Server is running, but database connection failed",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      environment: env.nodeEnv,
      database: "disconnected",
    });
  }
});

export default router;
