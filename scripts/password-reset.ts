/**
 * Sets a new password for one account, clears its login lockout and signs it
 * out everywhere. For an admin whose password is unknown or doesn't match.
 *
 *   npm run password:reset -- admin@example.com
 *
 * The new password is read from NEW_PASSWORD, or ADMIN_PASSWORD from .env if
 * NEW_PASSWORD isn't set, so it doesn't end up in your shell history.
 *
 * Needs database access (uses the same connection as the app: src/lib/prisma).
 * */
import "dotenv/config";
import bcrypt from "bcryptjs";
import Prisma from "@/src/lib/prisma";
import { checkpassword } from "@/src/lib/utilities";

async function main() {
  const email = process.argv[2]?.trim();
  if (!email) {
    console.error("Usage: npm run password:reset -- <email>");
    process.exit(1);
  }

  const password = process.env.NEW_PASSWORD || process.env.ADMIN_PASSWORD;
  if (!password) {
    console.error("Set NEW_PASSWORD (or ADMIN_PASSWORD in .env) to the new password.");
    process.exit(1);
  }
  const { isValid, error } = checkpassword(password);
  if (!isValid) {
    console.error(`Password rejected: ${error}`);
    process.exit(1);
  }

  const user = await Prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) {
    console.error(`No account with email ${email}`);
    process.exit(1);
  }

  const hashed = await bcrypt.hash(password, 10);
  await Prisma.$transaction([
    Prisma.user.update({ where: { id: user.id }, data: { password: hashed } }),
    Prisma.loginAttempt.deleteMany({ where: { identifier: email } }),
    Prisma.usersession.deleteMany({ where: { userId: user.id } }),
  ]);

  console.log(
    `Password updated for ${email}. Login lockout cleared and all of its sessions were signed out.`,
  );
  process.exit(0);
}

main().catch((error) => {
  console.error("Reset failed:", error);
  process.exit(1);
});
