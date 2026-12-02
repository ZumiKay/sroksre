import { requireAdmin } from "@/src/lib/session";
import { signSocketToken } from "@/src/lib/socketAuth";

/**
 * Short-lived token an admin's browser presents to the socket server.
 * The socket client asks for a fresh one on every (re)connect.
 */
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return Response.json({ message: "Unauthorized" }, { status: 401 });
  }

  const token = signSocketToken(admin.userId);
  if (!token) {
    return Response.json(
      { message: "Real-time notifications are not configured" },
      { status: 503 },
    );
  }

  return Response.json(
    { token },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
