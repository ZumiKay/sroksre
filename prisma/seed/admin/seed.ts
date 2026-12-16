import Prisma from "@/src/lib/prisma";
import bcrypt from "bcryptjs";

// Passwords that were once printed in this repo's docs and examples.
const PUBLISHED_PASSWORDS = new Set(["Admin@123456", "YourSecurePassword123!"]);
const MIN_ADMIN_PASSWORD_LENGTH = 12;

/**
 * Create the admin user from ADMIN_* env vars, unless a user with that email
 * already exists. Safe to re-run. ADMIN_PASSWORD is required: there is no
 * default, so an admin account can never be created with a known password.
 */
export async function seedAdmin() {
  console.log("👤 Seeding Admin User...");

  const adminEmail = process.env.ADMIN_EMAIL || "admin@sroksre.com";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";
  if (
    adminPassword.length < MIN_ADMIN_PASSWORD_LENGTH ||
    PUBLISHED_PASSWORDS.has(adminPassword)
  ) {
    throw new Error(
      `Set ADMIN_PASSWORD to a new password of at least ${MIN_ADMIN_PASSWORD_LENGTH} characters ` +
        "(the example passwords from the docs are refused).",
    );
  }
  const adminFirstname = process.env.ADMIN_FIRSTNAME || "Admin";
  const adminLastname = process.env.ADMIN_LASTNAME || "User";
  const adminPhone = process.env.ADMIN_PHONE || "+85512345678";

  const existingAdmin = await Prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (existingAdmin) {
    console.log("✅ Admin user already exists:", adminEmail);
    return;
  }

  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const admin = await Prisma.user.create({
    data: {
      email: adminEmail,
      password: hashedPassword,
      firstname: adminFirstname,
      lastname: adminLastname,
      phonenumber: adminPhone,
      role: "ADMIN",
    },
  });

  console.log("✅ Admin user created successfully!");
  console.log("📧 Email:", admin.email);
  console.log("👤 Name:", `${admin.firstname} ${admin.lastname}`);
  console.log("📱 Phone:", admin.phonenumber);
  console.log("⚠️  Please change the password after first login!");
}
