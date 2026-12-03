import app from "./app.js";
import { env } from "./config/env.js";
import { disconnectDatabase } from "./config/prisma.js";

const server = app.listen(env.port, () => {
  console.log(
    `Server running in ${env.nodeEnv} mode on http://localhost:${env.port}`
  );
  console.log(`Health check available at http://localhost:${env.port}/api/health`);
});

let isShuttingDown = false;

/**
 * Gracefully stops accepting new HTTP requests, disconnects Prisma,
 * closes the PostgreSQL connection pool, and exits cleanly.
 */
async function gracefulShutdown(signal, exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`\n[${signal}] Shutting down server gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (serverError) => {
    if (serverError) {
      console.error("Error closing HTTP server:", serverError.message);
      exitCode = 1;
    } else {
      console.log("HTTP server closed.");
    }

    try {
      await disconnectDatabase();
      console.log("Prisma disconnected and PostgreSQL pool closed.");
    } catch (dbError) {
      console.error("Error disconnecting database:", dbError.message);
      exitCode = 1;
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(exitCode);
    }
  });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT", 0));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM", 0));

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Promise Rejection:", reason);
  gracefulShutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  gracefulShutdown("uncaughtException", 1);
});
