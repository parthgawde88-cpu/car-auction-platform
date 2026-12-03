import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Enable CORS for the configured frontend origin
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
  })
);

// Parse incoming JSON and URL-encoded request bodies
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Root endpoint for quick server check
app.get("/", (_req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Car Auction Platform API is running",
    healthCheck: "/api/health",
  });
});

// Mount API routes under /api
app.use("/api", apiRoutes);

// Handle unknown routes and errors
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
