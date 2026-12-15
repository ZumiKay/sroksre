import { Role } from "@/prisma/generated/prisma/enums";

export type methodtype = "POST" | "PUT" | "GET" | "DELETE";

const allAdminRoute: Map<string, methodtype[]> = new Map([
  ["/auth/register", ["PUT"]],
  ["/products/crud", ["GET", "POST", "PUT", "DELETE"]],
  ["/banner", ["GET", "POST", "PUT", "DELETE"]],
  ["/image", ["DELETE"]],
  ["/categories", ["POST", "PUT", "DELETE"]],
  ["/users", ["GET", "DELETE", "POST", "PUT"]],
  ["/products", ["POST", "PUT", "DELETE"]],
  ["/products/cover", ["POST", "PUT", "DELETE", "GET"]],
  ["/products/variant", ["POST", "PUT", "DELETE"]],
  ["/products/variant/template", ["POST", "PUT", "GET", "DELETE"]],
  ["/promotion", ["POST", "PUT", "DELETE", "GET"]],
  ["/promotion/check", ["PUT"]],
  ["/policy", ["POST", "PUT", "DELETE"]],
  ["/users/notification", ["POST"]],
  ["/home/product", ["GET"]],
  ["/home/banner", ["GET"]],
  ["/home", ["POST", "PUT", "DELETE", "GET"]],
  ["/socket/token", ["GET"]],
]);

const allPublicRoute: Map<string, methodtype[]> = new Map([
  ["/products", ["GET"]],
  ["/products/relatedproduct", ["GET"]],
  ["/products/stock/available", ["POST"]],
  ["/categories", ["GET"]],
  ["/categories/select", ["GET"]],
  ["/auth/register", ["POST"]],
  ["/order/cart/check", ["POST"]],
  ["/users/vfy", ["POST"]],
  ["/users/vfy/check", ["POST"]],
  // Called by PayPal, not a user; the handler verifies PayPal's signature.
  ["/paypal/webhook", ["POST"]],
  // Called by Vercel Cron, not a user; the handler checks CRON_SECRET.
  ["/cron/cleanup-sessions", ["GET", "PUT"]],
  ["/cron/cleanup-checkouts", ["GET", "PUT"]],
]);

const userRoute: Map<string, methodtype[]> = new Map([
  ["/auth/sessions", ["GET", "DELETE"]],
  ["/policy", ["GET"]],
  ["/order", ["POST", "PUT", "GET", "DELETE"]],
  ["/order/cart", ["POST", "PUT", "GET", "DELETE"]],
  ["/users/info", ["GET", "DELETE"]],
  ["/users/notification", ["GET", "DELETE"]],
  ["/users/mfa", ["GET", "POST"]],
  ["/users/confirm", ["GET", "POST"]],
  ["/users/logout", ["DELETE"]],
]);

const normalizeApiPath = (url: string): string => {
  const trimmed = url.toLowerCase().replace(/\/+$/, "");
  return trimmed || "/";
};

export const VerifyApiRoute = (
  url: string,
  method: methodtype,
  role: Role | null,
): { success: boolean } => {
  const normalizedUrl = normalizeApiPath(url);

  // Check public routes first (no auth required)
  const isPublicRoute = allPublicRoute.get(normalizedUrl)?.includes(method);
  if (isPublicRoute) {
    return { success: true };
  }

  // Require authentication for protected routes
  if (!role) {
    return { success: false };
  }

  // Check user routes before admin routes so shared routes allow both roles
  const isUserRoute = userRoute.get(normalizedUrl)?.includes(method);
  if (isUserRoute) {
    return { success: role === Role.ADMIN || role === Role.USER };
  }

  // Check admin-only routes (only reached when not in userRoute)
  const isAdminRoute = allAdminRoute.get(normalizedUrl)?.includes(method);
  if (isAdminRoute) {
    return { success: role === Role.ADMIN };
  }

  // Default: fail closed for unlisted routes or methods
  return { success: false };
};

export const isAdminOnlyRoute = (url: string, method: methodtype): boolean => {
  const normalizedUrl = normalizeApiPath(url);
  if (allPublicRoute.get(normalizedUrl)?.includes(method)) return false;
  if (userRoute.get(normalizedUrl)?.includes(method)) return false;
  return !!allAdminRoute.get(normalizedUrl)?.includes(method);
};
