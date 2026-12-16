import Prisma from "@/src/lib/prisma";
import { requireAdmin } from "@/src/lib/session";
import { removeSpaceAndToLowerCase } from "@/src/lib/utilities";
import { NextRequest } from "next/server";
import { extractQueryParams } from "../../banner/route";
import { syncExpiredPromotions } from "@/src/lib/promotion";

interface paramsType {
  q?: string;
  limit?: string;
  ty?: string;
  pid?: string;
  cid?: string;
  conId?: string;
}

export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) {
    return Response.json({ message: "Unauthorized" }, { status: 403 });
  }

  await syncExpiredPromotions();
  try {
    const {
      q,
      limit = "5",
      pid,
      cid,
      conId,
    } = extractQueryParams(req.nextUrl.toString()) as paramsType;
    const parsedLt = parseInt(limit, 10);
    const lt =
      Number.isFinite(parsedLt) && parsedLt > 0 ? Math.min(parsedLt, 100) : 5;

    const product = await Prisma.products.findMany({
      where: {
        ...(conId && {
          Containeritems: { some: { homecontainerId: parseInt(conId, 10) } },
        }),
        ...(pid && {
          OR: [
            { parentcategory_id: parseInt(pid, 10) },
            { Autocategory: { some: { autocategory_id: parseInt(pid, 10) } } },
          ],
        }),
        ...(q && {
          name: {
            contains: removeSpaceAndToLowerCase(q),
            mode: "insensitive",
          },
        }),
      },
      take: lt,
      select: {
        id: true,
        name: true,
        promotion_id: true,
        childcategories: true,
        covers: {
          select: {
            type: true,
            name: true,
            url: true,
          },
        },
      },
    });

    let filteredproduct = product;

    if (product.length < lt && conId) {
      const remainproduct = await Prisma.products.findMany({
        where: {
          Containeritems: {
            every: { homecontainerId: { not: parseInt(conId, 10) } },
          },
          ...(pid && {
            OR: [
              { parentcategory_id: parseInt(pid, 10) },
              {
                Autocategory: { some: { autocategory_id: parseInt(pid, 10) } },
              },
            ],
          }),
          ...(q && {
            name: {
              contains: removeSpaceAndToLowerCase(q),
              mode: "insensitive",
            },
          }),
        },

        select: {
          id: true,
          name: true,
          promotion_id: true,
          childcategories: true,
          covers: {
            select: {
              type: true,
              name: true,
              url: true,
            },
          },
        },

        take: lt - filteredproduct.length,
      });

      filteredproduct = [...product, ...remainproduct];
    }

    const filteredProduct = cid
      ? filteredproduct.filter((i) => {
          if (i.promotion_id) {
            return parseInt(cid, 10) === i.promotion_id;
          } else {
            return i.childcategories?.id === parseInt(cid, 10);
          }
        })
      : filteredproduct;

    return Response.json(
      {
        data: filteredProduct.map(({ id, name, covers }) => ({
          id,
          name,
          image: covers[0],
        })),
        isLimit: filteredProduct.length < lt,
      },
      { status: 200 },
    );
  } catch (error) {
    console.log("Error fetching products:", error);
    return Response.json({ message: "Error Occurred" }, { status: 500 });
  }
}
