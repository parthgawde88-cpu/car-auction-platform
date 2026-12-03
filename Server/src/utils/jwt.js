import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";

const JWT_ISSUER = "car-auction-platform";

/**
 * Signs a short/standard access token containing only the user ID subject.
 * Authoritative roles and permissions are always resolved from PostgreSQL.
 */
export function signAccessToken(userAuthContext) {
  return jwt.sign(
    {
      sub: userAuthContext.id,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
      issuer: JWT_ISSUER,
    }
  );
}

/**
 * Verifies a JWT access token and returns its decoded payload.
 */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret, {
      issuer: JWT_ISSUER,
    });
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw new AppError("Authentication token has expired.", 401);
    }
    throw new AppError("Invalid authentication token.", 401);
  }
}
