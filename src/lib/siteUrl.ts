/**
 * Build URL for use in navigation
 
 */
export const siteUrl = (path = "/"): string => {
  const base = (process.env.NEXT_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
};

/** Path of the customer's order page  */
export const orderPagePath = (orderId: string): string =>
  `/dashboard/order?q=${encodeURIComponent(orderId)}`;
