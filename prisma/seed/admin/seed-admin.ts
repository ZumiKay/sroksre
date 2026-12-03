/**
 * Seed only the admin user (no products, no promotions).
 *
 * Usage:
 *   npm run seed:admin
 *
 * Credentials come from ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRSTNAME,
 * ADMIN_LASTNAME and ADMIN_PHONE. Skips if that email already exists.
 */

// Must come first: src/lib/prisma reads the database URL when it is imported.
import "dotenv/config";
import Prisma from "@/src/lib/prisma";
import { seedAdmin } from "./seed";

seedAdmin()
  .then(() => Prisma.$disconnect())
  .catch(async (e) => {
    console.error("❌ Error seeding admin:", e);
    await Prisma.$disconnect();
    process.exit(1);
  });
