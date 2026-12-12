//Middleware
//

import { NextRequest, NextResponse } from "next/server";
import {
  VerifyApiRoute,
  isAdminOnlyRoute,
  methodtype,
} from "./lib/middlewareaction";
import { getAdminSessionStatus } from "./lib/adminGuard";

import { getToken } from "next-auth/jwt";
import { Role } from "@/prisma/generated/prisma/enums";

// Refused API calls get a real status instead of NextResponse.error(), which
// the browser reports as a 500 server error.
const unauthorized = () =>
  NextResponse.json({ message: "Unauthorized" }, { status: 401 });
const forbidden = (message = "Forbidden") =>
  NextResponse.json({ message }, { status: 403 });

const normalizePath = (pathname: string): string => {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
};

const matchesPrefix = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export default async function proxy(req: NextRequest) {
  const normalizedPath = normalizePath(req.nextUrl.pathname);

  const rawToken = await getToken({ req });
  // Treat NextAuth tokens marked expired/revoked as unauthenticated.
  const token = rawToken && !rawToken.isExpired ? rawToken : null;

  if (matchesPrefix(normalizedPath, "/dashboard")) {
    if (token) {
      if (matchesPrefix(normalizedPath, "/dashboard/order")) {
        return NextResponse.next();
      }
      if (
        matchesPrefix(normalizedPath, "/dashboard/products") ||
        matchesPrefix(normalizedPath, "/dashboard/usermanagement") ||
        matchesPrefix(normalizedPath, "/dashboard/inventory")
      ) {
        // The cookie's role can be days old; confirm with the database.
        const status =
          token.role === Role.ADMIN
            ? await getAdminSessionStatus(token.sessionid)
            : "denied";

        if (status === "mfa_required") {
          return NextResponse.redirect(new URL("/dashboard/security", req.url));
        }
        if (
          status === "ok" &&
          matchesPrefix(normalizedPath, "/dashboard/inventory")
        ) {
          return NextResponse.next();
        }
        if (status === "ok") {
          const nextUrl = req.nextUrl.clone();
          const searchparam = nextUrl.searchParams;

          if (!searchparam.has("page")) {
            searchparam.append("page", "1");
          }
          if (!searchparam.has("show")) {
            searchparam.append("show", "1");
          }

          return NextResponse.rewrite(nextUrl);
        }
        return NextResponse.redirect(new URL("/", req.url));
      } else {
        return NextResponse.next();
      }
    } else {
      return NextResponse.redirect(new URL("/account", req.url));
    }
  }

  if (normalizedPath === "/account") {
    if (!token) {
      return NextResponse.next();
    } else {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }
  }

  // API ROUTES
  if (matchesPrefix(normalizedPath, "/api")) {
    // Let NextAuth handle its own endpoints under /api/auth/*, while still
    // applying route checks to custom handlers (/api/auth/register, /api/auth/sessions).
    if (
      matchesPrefix(normalizedPath, "/api/auth") &&
      normalizedPath !== "/api/auth/register" &&
      normalizedPath !== "/api/auth/sessions"
    ) {
      return NextResponse.next();
    }

    const method: methodtype = req.method as methodtype;
    const role = (token?.role as Role) ?? null;
    const route = normalizedPath.slice("/api".length) || "/";

    const verifyroute = VerifyApiRoute(route, method, role);
    if (!verifyroute.success) {
      return token ? forbidden() : unauthorized();
    }

    // Admin routes: the cookie's role can be days old, so confirm the
    // session is still live, the user is still an admin and, when
    // ADMIN_MFA_REQUIRED=true, the session passed two-factor.
    if (isAdminOnlyRoute(route, method)) {
      const status = await getAdminSessionStatus(token?.sessionid);
      if (status === "mfa_required") {
        return forbidden("Two-factor login required");
      }
      if (status !== "ok") {
        return forbidden();
      }
    }

    return NextResponse.next();
  }
}
export const config = {
  matcher: ["/dashboard/:path*", "/account", "/api/:path*"],
};
