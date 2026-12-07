"use server";

import { getUser } from "@/src/lib/session";
import { Metadata } from "next";
import { Role } from "@/prisma/generated/prisma/enums";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";
import Prisma from "@/src/lib/prisma";
import { isAdminMfaRequired } from "@/src/lib/mfa";
import { Usersessiontype } from "@/src/types/user.type";
import MfaReminder from "./MfaReminder";

/** Admins without two-factor login get a reminder on every dashboard page. */
async function getMfaReminder(): Promise<"required" | "recommended" | null> {
  try {
    const session = (await getServerSession(
      authOptions,
    )) as unknown as Usersessiontype | null;
    if (session?.role !== Role.ADMIN || !session.userId) return null;

    const admin = await Prisma.user.findUnique({
      where: { id: session.userId },
      select: { totpEnabledAt: true },
    });
    if (!admin || admin.totpEnabledAt) return null;

    return isAdminMfaRequired() ? "required" : "recommended";
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const user = await getUser({
    user: {
      select: {
        id: true,
        role: true,
        firstname: true,
        lastname: true,
      },
    },
  });

  if (!user || !user.user || !user.userId || !user.sessionid) {
    return { title: "", description: "" };
  }

  let title = "";
  if (user.user) {
    title =
      user.user.role === Role.ADMIN
        ? `Admin Dashboard | SrokSre`
        : `${user.user.firstname} ${user.user.lastname ?? ""} Dashboard | SrokSre`;
  }
  return {
    title: title,
    description:
      "Change and View User Email , Firstname , Lastname, Wishlist Products, and Delete Account",
  };
}

const DashboardLayout = async ({ children }: { children: React.ReactNode }) => {
  const mfaReminder = await getMfaReminder();

  return (
    <section className="min-h-screen w-full h-full bg-linear-to-br from-gray-50 via-white to-indigo-50 relative">
      {/* Decorative Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-linear-to-br from-indigo-200/30 to-purple-200/30 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-linear-to-tr from-blue-200/30 to-cyan-200/30 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2" />
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full h-full">
        {mfaReminder && <MfaReminder mode={mfaReminder} />}
        {children}
      </div>
    </section>
  );
};

export default DashboardLayout;
