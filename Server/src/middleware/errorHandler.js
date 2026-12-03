import { env } from "../config/env.js";

/**
 * Handles requests that do not match any defined route.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Global Express error-handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  // Handle malformed JSON payloads sent by clients
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      status: "error",
      message: "Invalid JSON payload in request body.",
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message =
    statusCode >= 500 && env.nodeEnv === "production"
      ? "Internal server error"
      : err.message || "Internal server error";

  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err.message);
  }

  return res.status(statusCode).json({
    status: "error",
    message,
    ...(err.details ? { details: err.details } : {}),
    ...(env.nodeEnv === "development" && statusCode >= 500 && err.stack
      ? { stack: err.stack }
      : {}),
  });
}
