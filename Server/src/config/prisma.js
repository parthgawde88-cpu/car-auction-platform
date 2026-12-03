import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env } from "./env.js";

const globalForPrisma = globalThis;

const pool =
  globalForPrisma.__pgPool ??
  new Pool({
    connectionString: env.databaseUrl,
  });

const adapter = new PrismaPg(pool);

const prisma =
  globalForPrisma.__prismaClient ??
  new PrismaClient({
    adapter,
    log: env.nodeEnv === "development" ? ["warn", "error"] : ["error"],
  });

if (env.nodeEnv !== "production") {
  globalForPrisma.__pgPool = pool;
  globalForPrisma.__prismaClient = prisma;
}

/**
 * Cleanly disconnects Prisma and closes the underlying PostgreSQL pool.
 */
export async function disconnectDatabase() {
  await prisma.$disconnect();
  await pool.end();
}

export { prisma, pool };
export default prisma;
