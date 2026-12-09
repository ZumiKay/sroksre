import type { MetadataRoute } from "next";
import Prisma from "@/src/lib/prisma";

// Rebuilt at most once an hour, so new products show up without a deploy.
export const revalidate = 3600;

const baseUrl = (
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"
).replace(/\/$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/product?all=1`, changeFrequency: "daily", priority: 0.8 },
    { url: `${baseUrl}/contact`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/privacyandpolicy`, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const products = await Prisma.products.findMany({
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    });
    return [
      ...pages,
      ...products.map((product) => ({
        url: `${baseUrl}/product/detail/${product.id}`,
        lastModified: product.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ];
  } catch (error) {
    // A database hiccup shouldn't break the sitemap; list the fixed pages.
    console.error("[sitemap] Could not load products:", error);
    return pages;
  }
}
