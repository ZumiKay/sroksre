import Prisma from "@/src/lib/prisma";
import bcrypt from "bcryptjs";

/**
 * Create the admin user from ADMIN_* env vars, unless a user with that email
 * already exists. Safe to re-run.
 */
export async function seedAdmin() {
  console.log("👤 Seeding Admin User...");

  const adminEmail = process.env.ADMIN_EMAIL || "admin@sroksre.com";
  const adminPassword = process.env.ADMIN_PASSWORD || "Admin@123456";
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
  console.log("🔑 Password:", adminPassword);
  console.log("👤 Name:", `${admin.firstname} ${admin.lastname}`);
  console.log("📱 Phone:", admin.phonenumber);
  console.log("⚠️  Please change the password after first login!");
}
