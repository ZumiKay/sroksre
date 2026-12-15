"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";
import Prisma from "./prisma";
import { Usersessiontype } from "../types/user.type";
import { hashToken } from "./userlib";
import { UsersessionSelect } from "@/prisma/generated/prisma/models";
import { isActiveAdminSession } from "./adminGuard";
import { Allstatus } from "@/src/types/order.type";
import { CART_ITEM_EXPIRY_MS } from "@/src/app/checkout/constants";

/**
 * Returns the current session if the user is an admin right now, else null.
 * Call at the top of every admin-only server action and route handler:
 * server actions can be called directly, without going through the proxy.
 */
export async function requireAdmin(): Promise<Usersessiontype | null> {
  try {
    const session = (await getServerSession(
      authOptions,
    )) as unknown as Usersessiontype | null;

    if (!session?.sessionid) return null;
    return (await isActiveAdminSession(session.sessionid)) ? session : null;
  } catch (error) {
    console.log("requireAdmin error:", error);
    return null;
  }
}

/**
 * Verify if a session exists and is valid in the database
 * Returns true if session is valid, false otherwise
 */
export async function verifySessionInDB(
  session_id: string,
  select?: Partial<UsersessionSelect>,
) {
  try {
    const dbSession = (await Prisma.usersession.findUnique({
      where: { refresh_token_hash: hashToken(session_id) },
      select: {
        ...select,
        sessionid: true,
        expireAt: true,
        revoked: true,
      },
    })) as unknown as Usersessiontype;

    // Check if session exists
    if (!dbSession) {
      return { success: false };
    }

    // Check if session has been revoked
    if (dbSession.revoked) {
      // Cleanup revoked session
      await Prisma.usersession
        .delete({
          where: { sessionid: dbSession.sessionid },
        })
        .catch(() => {});
      return { success: false };
    }

    // Check if session has expired
    if (dbSession.expireAt && dbSession.expireAt <= new Date()) {
      // Session cleanup
      await Prisma.usersession
        .delete({
          where: { sessionid: dbSession.sessionid },
        })
        .catch(() => {});
      return { success: false };
    }

    return { success: true, user: dbSession?.user };
  } catch (error) {
    console.log("Error verifying session in DB:", error);
    return { success: false };
  }
}

/**
 * Get authenticated user from session with DB verification
 * Returns user object or null if not authenticated or session invalid
 * Verifies session against database on every call for auto-logout capability
 */
export async function getUser(
  selectUser?: Partial<UsersessionSelect>,
): Promise<Usersessiontype | null> {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return null;
    }

    const user = session as unknown as Usersessiontype;

    // Verify session in database
    if (user.sessionid) {
      const isValid = await verifySessionInDB(user.sessionid, selectUser);
      if (!isValid.success) {
        return null;
      }
      user.user = isValid.user as never;
    }

    return user;
  } catch (error) {
    console.log("Error fetching user session:", error);
    return null;
  }
}

export async function getSessionData() {
  const session = await getServerSession(authOptions);
  return session;
}

/**
 * Fetch cart count server-side directly from Prisma
 * Used for initial render to avoid loading states
 */
export async function getCartCount() {
  try {
    const user = await getUser();
    if (!user?.userId) return 0;

    const cartExpiryCutoff = new Date(Date.now() - CART_ITEM_EXPIRY_MS);
    return await Prisma.orderproduct.count({
      where: {
        user_id: user.userId,
        status: Allstatus.incart,
        createdAt: { gte: cartExpiryCutoff },
      },
    });
  } catch (error) {
    console.error("Failed to fetch cart count:", error);
    return 0;
  }
}

/**
 * Fetch unread notification count server-side directly from Prisma
 * Used for initial render to avoid loading states
 */
export async function getNotificationCount() {
  try {
    const user = await getUser();
    if (!user?.userId) return 0;

    return await Prisma.notification.count({
      where: {
        userid: user.userId,
        checked: false,
      },
    });
  } catch (error) {
    console.error("Failed to fetch notification count:", error);
    return 0;
  }
}
