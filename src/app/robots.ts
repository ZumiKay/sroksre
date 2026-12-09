import type { MetadataRoute } from "next";

const baseUrl = (
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"
).replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Private, per-user or non-page routes.
      disallow: ["/api/", "/dashboard", "/account", "/checkout"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
