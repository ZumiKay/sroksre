import { createHmac } from "node:crypto";

/**
 * Server-only link to the real-time socket server (sroksre_socket).
 *
 * - Admin browsers connect with a short-lived token signed here; the socket
 *   server checks the signature with the same SOCKET_SECRET and puts the
 *   connection in its "admins" room. Anyone else is turned away.
 * - New admin notifications are pushed server-to-server (never from a
 *   browser), so only the store can raise a "New Order" alert.
 *
 * Token format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 */

const TOKEN_TTL_SECONDS = 5 * 60;
const PUSH_TIMEOUT_MS = 3000;

const socketSecret = () => process.env.SOCKET_SECRET;
const socketServerUrl = () =>
  process.env.SOCKET_SERVER_URL ?? process.env.NEXT_PUBLIC_SOCKET_URL;

export interface SocketTokenPayload {
  sub: number;
  role: "ADMIN";
  exp: number; // seconds since epoch
}

/** Sign a socket token for an admin. Returns null when SOCKET_SECRET is unset. */
export function signSocketToken(userId: number): string | null {
  const secret = socketSecret();
  if (!secret) return null;

  const payload: SocketTokenPayload = {
    sub: userId,
    role: "ADMIN",
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(body)
    .digest("base64url");
  return `${body}.${signature}`;
}

/**
 * Show a notification live to every connected admin. Never throws: the
 * notification is already saved, and admins still see it on their next poll.
 */
export async function pushAdminNotification(data: {
  type: string;
  content: string;
  link?: string;
}): Promise<void> {
  const secret = socketSecret();
  const url = socketServerUrl();
  if (!secret || !url) return;

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/notify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify({
        type: data.type,
        content: data.content,
        link: data.link,
      }),
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.log("pushAdminNotification: socket server replied", res.status);
    }
  } catch (error) {
    console.log("pushAdminNotification", error);
  }
}
