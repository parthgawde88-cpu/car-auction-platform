import "dotenv/config";

const requiredEnvVars = [
  "DATABASE_URL",
  "JWT_SECRET",
  "OTP_SECRET",
  "DATA_ENCRYPTION_KEY",
];

for (const key of requiredEnvVars) {
  if (!process.env[key] || process.env[key].trim() === "") {
    throw new Error(
      `Missing required environment variable: ${key}. Check your Server/.env file.`
    );
  }
}

function parsePositiveInt(value, fallback, name) {
  const raw = value ?? String(fallback);
  const parsed = Number.parseInt(raw, 10);

  if (Number.isNaN(parsed) || parsed <= 0) {
    throw new Error(
      `Invalid ${name} environment variable. Expected a positive integer.`
    );
  }

  return parsed;
}

const parsedPort = parsePositiveInt(process.env.PORT, 5000, "PORT");
if (parsedPort > 65535) {
  throw new Error(
    `Invalid PORT environment variable. Expected a number between 1 and 65535.`
  );
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: parsedPort,
  databaseUrl: process.env.DATABASE_URL,
  clientUrl: process.env.CLIENT_URL || "http://localhost:5173",
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  otpSecret: process.env.OTP_SECRET,
  otpExpiresMinutes: parsePositiveInt(
    process.env.OTP_EXPIRES_MINUTES,
    5,
    "OTP_EXPIRES_MINUTES"
  ),
  otpMaxAttempts: parsePositiveInt(
    process.env.OTP_MAX_ATTEMPTS,
    5,
    "OTP_MAX_ATTEMPTS"
  ),
  otpResendCooldownSeconds: parsePositiveInt(
    process.env.OTP_RESEND_COOLDOWN_SECONDS,
    60,
    "OTP_RESEND_COOLDOWN_SECONDS"
  ),
  dataEncryptionKey: process.env.DATA_ENCRYPTION_KEY,
};
