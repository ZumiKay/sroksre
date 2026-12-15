import { NextRequest } from "next/server";
import { extractQueryParams } from "../../banner/route";
import Prisma from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/session";
import { removeSpaceAndToLowerCase } from "@/src/lib/utilities";
import { ContainerType } from "@/src/app/severactions/containeraction";

interface paramsType {
  q?: string;
  ty?: ContainerType;
  take?: string;
}
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) {
    return Response.json(
      { success: false, message: "Unauthorized" },
      { status: 403 },
    );
  }

  try {
    const url = req.url.toString();
    const param = extractQueryParams(url);
    const { q, take, ty } = param as paramsType;
    const parsedTake = parseInt(take ?? "5", 10);
    const takeInt =
      Number.isFinite(parsedTake) && parsedTake > 0
        ? Math.min(parsedTake, 100)
        : 5;
    const banner = await Prisma.banner.findMany({
      where: {
        name: q
          ? {
              contains: removeSpaceAndToLowerCase(q),
              mode: "insensitive",
            }
          : {},
        // Slideshows and banner sections are 16:9, so only offer 16:9
        // ("normal") banners
        ...(ty === "slide" || ty === "banner" ? { size: "normal" } : {}),
        // Category sections only show banners that link to a category
        ...(ty === "category" ? { type: "category" } : {}),
      },
      take: takeInt,
      select: {
        id: true,
        name: true,
        type: true,
        image: true,
        size: true,
        Containeritems: { orderBy: { id: "asc" }, select: { id: true } },
      },
    });
    const sortedBanners = banner.sort((a, b) => {
      const aHasContainerItem = a.Containeritems?.length > 0 ? 1 : 0;
      const bHasContainerItem = b.Containeritems?.length > 0 ? 1 : 0;
      return bHasContainerItem - aHasContainerItem;
    });

    return Response.json(
      {
        success: true,
        data: sortedBanners
          .map((i) => ({ ...i, type: i.size, size: undefined }))
          .filter((i) => i),
        isLimit: banner.length < takeInt,
      },
      { status: 200 },
    );
  } catch {
    return Response.json(
      { success: false, message: "Error Occured" },
      { status: 500 },
    );
  }
}
