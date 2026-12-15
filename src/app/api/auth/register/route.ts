import Prisma from "@/src/lib/prisma";
import { Role, VerificationPurpose } from "@/prisma/generated/prisma/enums";
import { registerUser, type RegisterUser } from "@/src/lib/userlib";
import { requireAdmin } from "@/src/lib/session";
import { verifyTurnstile } from "@/src/lib/turnstile";
import {
  CHECK_FAILURE_MESSAGE,
  checkCode,
  deleteVerification,
} from "@/src/lib/emailVerification";
import { NextRequest } from "next/server";
import { consumeRateLimit, getClientIp } from "@/src/lib/rateLimit";

export async function POST(req: NextRequest) {
  const userdata: RegisterUser & { recapcha?: string; cid?: string } =
    await req.json();

  // Public sign-ups must pass Turnstile and prove they own the email with
  // the code from /api/users/vfy. Verified admins creating users from the
  // dashboard have neither, so they skip both.
  let verificationId: number | null = null;
  const admin = await requireAdmin();
  if (!admin) {
    const rl = await consumeRateLimit("register", getClientIp(req.headers), {
      maxAttempts: 10,
      windowMinutes: 15,
    });
    if (!rl.allowed) {
      return Response.json(
        {
          message: `Too many registration attempts. Try again in ${rl.retryAfterMinutes ?? 15} minute(s).`,
        },
        { status: 429 },
      );
    }
    const captcha = await verifyTurnstile(userdata?.recapcha);
    if (!captcha.success) {
      return Response.json(
        { message: "Captcha verification failed, please try again" },
        { status: 400 },
      );
    }

    const verification = await checkCode({
      purpose: VerificationPurpose.SIGNUP,
      email: typeof userdata?.email === "string" ? userdata.email : "",
      code: userdata?.cid,
    });
    if (!verification.ok) {
      return Response.json(
        { message: CHECK_FAILURE_MESSAGE[verification.reason] },
        { status: 400 },
      );
    }
    verificationId = verification.id;
  }

  const user = await registerUser(userdata);
  if (!user.success) {
    return Response.json({ message: user.message }, { status: 500 });
  }

  if (verificationId) await deleteVerification(verificationId);
  return Response.json({ message: "Registered" }, { status: 200 });
}
// Fields an admin may edit from the user management modal.
const EDITABLE_TEXT_FIELDS = [
  "firstname",
  "lastname",
  "email",
  "phonenumber",
] as const;
const NULLABLE_FIELDS = new Set(["lastname", "phonenumber"]);

export async function PUT(request: NextRequest) {
  // Enforce live DB admin role and 2FA (when ADMIN_MFA_REQUIRED=true).
  if (!(await requireAdmin())) {
    return Response.json({ message: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return Response.json({ message: "Invalid user" }, { status: 400 });
    }

    const target = await Prisma.user.findUnique({
      where: { id },
      select: { role: true },
    });
    if (!target) {
      return Response.json({ message: "User not found" }, { status: 404 });
    }

    const data: Record<string, string | null> = {};
    for (const field of EDITABLE_TEXT_FIELDS) {
      const value = body[field];
      if (typeof value !== "string") continue;
      // "" would collide on the unique phonenumber column; store null instead.
      data[field] = value === "" && NULLABLE_FIELDS.has(field) ? null : value;
    }

    // Matches the modal: an existing admin's role cannot be changed.
    if (
      target.role !== Role.ADMIN &&
      Object.values(Role).includes(body.role as Role)
    ) {
      data.role = body.role;
    }

    await Prisma.user.update({ where: { id }, data });
    return Response.json({ message: "User Updated" }, { status: 200 });
  } catch (error) {
    console.log("Edit User", error);
    return Response.json({ message: "Failed To Update User" }, { status: 500 });
  }
}
