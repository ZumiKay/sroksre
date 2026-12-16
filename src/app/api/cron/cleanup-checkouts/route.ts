import { NextRequest, NextResponse } from "next/server";
import Prisma from "@/src/lib/prisma";
import { Allstatus } from "@/src/types/order.type";
import { CART_ITEM_EXPIRY_MS } from "@/src/app/checkout/constants";
import { releaseExpiredUnpaidOrders } from "@/src/app/checkout/stock";
import { timingSafeEquals } from "../cleanup-sessions/helper";

/**
 * Cron endpoint to expire abandoned Unpaid checkout sessions and release their
 * held stock back into inventory, plus retire stale standalone cart items.
 *
 * Schedule every 5–15 minutes via Vercel Pro Cron or an external scheduler
 * sending `Authorization: Bearer <CRON_SECRET>`.
 */
export async function PUT(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token || !cronSecret || !timingSafeEquals(token, cronSecret)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 },
      );
    }

    const cartCutoff = new Date(Date.now() - CART_ITEM_EXPIRY_MS);
    const [releasedOrders, abandonedCart] = await Promise.all([
      releaseExpiredUnpaidOrders(),
      Prisma.orderproduct.updateMany({
        where: {
          orderId: null,
          status: Allstatus.incart,
          createdAt: { lt: cartCutoff },
        },
        data: { status: Allstatus.abandoned },
      }),
    ]);

    return NextResponse.json({
      success: true,
      releasedOrders,
      abandonedCartItems: abandonedCart.count,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[CRON] Error cleaning up checkouts:", error);
    return NextResponse.json(
      { success: false, message: "Internal server error" },
      { status: 500 },
    );
  }
}

export const GET = PUT;
