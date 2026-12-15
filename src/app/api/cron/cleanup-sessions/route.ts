import { NextRequest, NextResponse } from "next/server";
import { cleanupExpiredSessions } from "@/src/lib/sessionCleanup";
import { releaseExpiredUnpaidOrders } from "@/src/app/checkout/stock";
import { timingSafeEquals } from "./helper";

/**
 * Cron job endpoint to clean up expired sessions
 * Configure your hosting platform (Vercel, etc.) to hit this endpoint periodically
 *
 * Example Vercel cron config (vercel.json):
 * {
 *   "crons": [{
 *     "path": "/api/cron/cleanup-sessions",
 *     "schedule": "0 0 * * *"
 *   }]
 * }
 *
 * This runs daily at midnight (UTC). Vercel Cron sends a GET with
 * "Authorization: Bearer <CRON_SECRET>"; PUT is kept for manual calls.
 *
 * For security, verify the request comes from your cron service
 */

export async function PUT(req: NextRequest) {
  try {
    // Verify the request is authorized (check cron secret or similar)
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;

    //Authentication
    if (!token || !cronSecret || !timingSafeEquals(token, cronSecret)) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    // Clean up expired sessions and release stock held by expired checkouts
    const [count, releasedOrders] = await Promise.all([
      cleanupExpiredSessions(),
      releaseExpiredUnpaidOrders(),
    ]);

    return NextResponse.json({
      success: true,
      message: `Cleaned up ${count} expired sessions and released ${releasedOrders} expired checkout orders`,
      count,
      releasedOrders,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[CRON] Error cleaning up sessions:", error);
    return NextResponse.json({ success: false, message: "Internal server error" }, { status: 500 });
  }
}

// Vercel Cron calls the path with GET.
export const GET = PUT;
