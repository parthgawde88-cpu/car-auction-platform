
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
    try {
        // 1. Insert a temporary test user
        const testPhone = `999${Date.now().toString().slice(-7)}`;

        const user = await prisma.users.create({
            data: {
                full_name: "Prisma Test User",
                phone: testPhone,
                user_type: "BUYER",
            },
        });

        console.log("1. USER CREATED:", user);

        // 2. Retrieve the user
        const foundUser = await prisma.users.findUnique({
            where: {
                id: user.id,
            },
        });

        console.log("2. USER RETRIEVED:", foundUser);

        // 3. Delete the temporary test user
        await prisma.users.delete({
            where: {
                id: user.id,
            },
        });

        console.log("3. TEST USER DELETED SUCCESSFULLY");

    } catch (error) {
        console.error("DATABASE TEST FAILED:", error);
    } finally {
        await prisma.$disconnect();
        await pool.end();
    }
}

main();
