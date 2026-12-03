import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { pathToFileURL } from "node:url";
import prisma, { disconnectDatabase } from "../src/config/prisma.js";
import { AppError } from "../src/utils/errors.js";
import { validateFullName, validatePhone } from "../src/utils/validators.js";

const ADMIN_BOOTSTRAP_LOCK_ID = 900001;

/**
 * Parses --name / --phone CLI flags or positional arguments, falling back to
 * PLATFORM_ADMIN_NAME and PLATFORM_ADMIN_PHONE environment variables.
 */
export function parseCliArguments(argv = process.argv.slice(2), envVars = process.env) {
  let fullName = envVars.PLATFORM_ADMIN_NAME || "";
  let phone = envVars.PLATFORM_ADMIN_PHONE || "";
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--name" && argv[i + 1] !== undefined) {
      fullName = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--name=")) {
      fullName = arg.slice("--name=".length);
    } else if (arg === "--phone" && argv[i + 1] !== undefined) {
      phone = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--phone=")) {
      phone = arg.slice("--phone=".length);
    } else if (arg === "--help" || arg === "-h") {
      return { help: true };
    } else if (!arg.startsWith("-")) {
      positional.push(arg);
    }
  }

  if (positional.length >= 1 && !argv.some((a) => a.startsWith("--name"))) {
    fullName = positional[0];
  }
  if (positional.length >= 2 && !argv.some((a) => a.startsWith("--phone"))) {
    phone = positional[1];
  }

  return { help: false, fullName, phone };
}

/**
 * Safely creates the initial PLATFORM_ADMIN account inside a locked transaction.
 * - Refuses to create a duplicate PLATFORM_ADMIN if one already exists.
 * - Refuses to promote or overwrite an existing BUYER or STAFF account.
 */
export async function bootstrapPlatformAdmin({ fullName, phone }) {
  const validName = validateFullName(fullName);
  const validPhone = validatePhone(phone);
  const now = new Date();

  await prisma.$connect();

  return prisma.$transaction(
    async (tx) => {
      // Serialize concurrent bootstrap executions
      await tx.$executeRawUnsafe(
        `SELECT pg_advisory_xact_lock(${ADMIN_BOOTSTRAP_LOCK_ID})`
      );

      const existingUserByPhone = await tx.users.findUnique({
        where: { phone: validPhone },
        select: {
          id: true,
          user_type: true,
          status: true,
        },
      });

      if (existingUserByPhone && existingUserByPhone.user_type !== "PLATFORM_ADMIN") {
        throw new AppError(
          `Conflict: phone number ${validPhone} already belongs to an existing ${existingUserByPhone.user_type} account (id: ${existingUserByPhone.id}). Existing accounts cannot be promoted.`,
          409
        );
      }

      const existingAdmin = await tx.users.findFirst({
        where: { user_type: "PLATFORM_ADMIN" },
        select: {
          id: true,
          full_name: true,
          phone: true,
          user_type: true,
          status: true,
          created_at: true,
        },
      });

      if (existingAdmin) {
        return {
          created: false,
          reason: "ADMIN_ALREADY_EXISTS",
          samePhone: existingAdmin.phone === validPhone,
          admin: {
            id: String(existingAdmin.id),
            fullName: existingAdmin.full_name,
            phone: existingAdmin.phone,
            userType: existingAdmin.user_type,
            status: existingAdmin.status,
            createdAt: existingAdmin.created_at,
          },
        };
      }

      const createdAdmin = await tx.users.create({
        data: {
          full_name: validName,
          phone: validPhone,
          user_type: "PLATFORM_ADMIN",
          status: "ACTIVE",
          created_at: now,
          updated_at: now,
        },
        select: {
          id: true,
          full_name: true,
          phone: true,
          user_type: true,
          status: true,
          created_at: true,
        },
      });

      return {
        created: true,
        admin: {
          id: String(createdAdmin.id),
          fullName: createdAdmin.full_name,
          phone: createdAdmin.phone,
          userType: createdAdmin.user_type,
          status: createdAdmin.status,
          createdAt: createdAdmin.created_at,
        },
      };
    },
    { maxWait: 15000, timeout: 15000 }
  );
}

function printUsage() {
  console.log(`
Usage:
  npm run bootstrap:admin -- --name "Full Name" --phone "+919876543210"
  or set PLATFORM_ADMIN_NAME and PLATFORM_ADMIN_PHONE in environment variables.
`);
}

async function promptMissingInputs({ fullName, phone }) {
  if (!input.isTTY) {
    return { fullName, phone };
  }

  const rl = readline.createInterface({ input, output });
  try {
    const resolvedName =
      fullName && fullName.trim() !== ""
        ? fullName
        : await rl.question("Enter PLATFORM_ADMIN full name: ");
    const resolvedPhone =
      phone && phone.trim() !== ""
        ? phone
        : await rl.question("Enter PLATFORM_ADMIN Indian mobile number (10 digits or +91XXXXXXXXXX): ");

    return { fullName: resolvedName, phone: resolvedPhone };
  } finally {
    rl.close();
  }
}

async function main() {
  try {
    const parsed = parseCliArguments();
    if (parsed.help) {
      printUsage();
      return;
    }

    const { fullName, phone } = await promptMissingInputs(parsed);
    if (!fullName || !phone) {
      printUsage();
      throw new AppError(
        "Both full name and Indian mobile number are required.",
        400
      );
    }

    const result = await bootstrapPlatformAdmin({ fullName, phone });

    if (!result.created) {
      console.log("PLATFORM_ADMIN already exists. No changes were made.");
      console.log({
        id: result.admin.id,
        fullName: result.admin.fullName,
        phone: result.admin.phone,
        userType: result.admin.userType,
        status: result.admin.status,
      });
      return;
    }

    console.log("PLATFORM_ADMIN created successfully.");
    console.log({
      id: result.admin.id,
      fullName: result.admin.fullName,
      phone: result.admin.phone,
      userType: result.admin.userType,
      status: result.admin.status,
    });
    console.log(
      "You can now log in via POST /api/auth/login and POST /api/auth/otp/verify using this phone number."
    );
  } catch (error) {
    console.error(`Bootstrap failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
