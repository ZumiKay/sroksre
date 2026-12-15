import { GetAllProduct } from "@/src/lib/adminlib";

import { NextRequest } from "next/server";

import {
  calculateDiscountProductPrice,
  removeSpaceAndToLowerCase,
} from "@/src/lib/utilities";
import { extractQueryParams } from "../banner/route";
import Prisma from "@/src/lib/prisma";
import { Stocktype, VariantValueObjType } from "@/src/types/product.type";
import { syncExpiredPromotions } from "@/src/lib/promotion";

interface paramsType {
  ty: string;
  limit: number;
  q?: string;
  pc?: number;
  cc?: number;
  sk?: string;
  p?: number;
  pid?: string; //Promotion id
  pids?: string; //Promotion Ids
  po?: number;
  dc?: string;
  ds?: string;
  dt?: string;
  vr?: number; //variant id
  vs?: number; //variant stock
  sp?: number; //select promotion
}

const convertStockData = (stock: Array<Stocktype>) => {
  const lowstock = parseInt(process.env.NEXT_PUBLIC_LOWSTOCK ?? "3");

  const Stock = stock.map((i) => {
    const isLowStock = i.Stockvalue.some((sub) => sub.qty <= lowstock);

    return {
      id: i.id,
      Stockvalue: i.Stockvalue,
      isLowStock,
    };
  });

  return Stock;
};
export async function GET(request: NextRequest) {
  await syncExpiredPromotions();
  try {
    const url = request.nextUrl.toString();
    const {
      ty,
      limit,
      q,
      pc: parent_cate,
      sk: stock,
      cc: child_cate,
      p: page,
      pid: promotionid,
      po: priceOrder,
      dc: detailColor,
      dt: detailText,
      sp: selectPromotion,
      pids: promotionIds,
    } = extractQueryParams(url) as unknown as paramsType;

    const safeLimit =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0
        ? Math.min(Math.floor(limit), 100)
        : 10;
    const productId = promotionid ? parseInt(promotionid, 10) : undefined;
    // Picked promotion products to list first ("sel=1,2,3")
    const selectedIds = new URL(request.url).searchParams
      .get("sel")
      ?.split(",")
      .map((id) => parseInt(id, 10))
      .filter((id) => Number.isInteger(id) && id > 0);

    let response;
    if (ty === "all" || ty === "filter" || ty === "detail") {
      const allProduct = await GetAllProduct(
        safeLimit,
        ty,
        page as number,
        q,
        parent_cate,
        stock,
        child_cate,
        productId,
        priceOrder,
        detailColor,
        detailText,
        selectPromotion,
        promotionIds?.toString(),
        selectedIds,
      );

      const total = await Prisma.products.count();

      if (allProduct.success) {
        response = Response.json(
          {
            data: allProduct.data,
            total: total,
            totalpage: allProduct.total,
            lowstock: allProduct.lowstock,
            totalfilter: allProduct.totalfilter,
          },
          { status: 200 },
        );
      } else {
        response = Response.json(
          { message: "Error Occurred" },
          { status: 500 },
        );
      }
    } else if (ty === "getfilval") {
      const allfilter = await Prisma.products.findMany({
        where: {
          parentcategory_id: parent_cate,
          childcategory_id: child_cate,
        },
        select: {
          Variant: true,
        },
      });
      const allval = {
        size: new Set<string>(),
        color: new Set<string>(),
        text: new Set<string>(),
      };

      allfilter.forEach((filval) => {
        filval.Variant.forEach((variant) => {
          if (variant.option_type === "COLOR") {
            const opt_val = variant.option_value as Array<VariantValueObjType>;
            opt_val.map((i) => allval.color.add(i.val));
          } else if (variant.option_type === "TEXT") {
            const opt_val = variant.option_value as string[];
            opt_val.map((i) => allval.text.add(i));
          }
        });
      });
      const allvalarr = {
        text: Array.from(allval.text),
        size: Array.from(allval.size),
        color: Array.from(allval.color).filter((i) => i !== ""),
      };

      response = Response.json({ data: allvalarr }, { status: 200 });
    } else if (ty === "info") {
      const product = await Prisma.products.findUnique({
        where: { id: productId },
        select: {
          id: true,
          name: true,
          price: true,
          discount: true,
          stock: true,
          stocktype: true,
          Variant: {
            orderBy: { id: "asc" },
          },
          Stock: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              Stockvalue: {
                select: {
                  id: true,
                  qty: true,
                  variant_val: true,
                },
              },
            },
          },
          Variantsection: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              name: true,
              Variants: {
                select: { id: true },
              },
            },
          },
          description: true,
          parentcategory_id: true,
          childcategory_id: true,
          relatedproductId: true,
          promotion_id: true,
          details: true,
          relatedproduct: {
            select: {
              id: true,
              productId: true,
            },
          },
          covers: {
            select: {
              id: true,
              url: true,
              type: true,
            },
          },
        },
      });

      if (!product) {
        return new Response(null, { status: 404 });
      }

      const otherProduct =
        product.relatedproductId && product.relatedproduct
          ? await Prisma.products.findMany({
              where: {
                id: { in: product.relatedproduct.productId as number[] },
              },
              select: {
                id: true,
                name: true,
                parentcategory_id: true,
                childcategory_id: true,
                covers: {
                  select: {
                    id: true,
                    url: true,
                  },
                },
              },
            })
          : [];

      //Prepare data for get request
      const result = {
        ...product,
        discount: product.promotion_id
          ? product.discount
            ? calculateDiscountProductPrice({
                price: product.price,
                discount: product.discount,
              }).discount
            : undefined
          : undefined,
        category: {
          parent_id: product.parentcategory_id,
          child_id: product.childcategory_id,
        },
        Stock: convertStockData(product.Stock as Stocktype[]),

        relatedproduct: otherProduct.filter((i) => i.id !== product.id),
        // Remove properties that are no longer needed
        parentcategory_id: undefined,
        childcategory_id: undefined,
      };

      return Response.json({ data: result }, { status: 200 });
    } else if (ty === "stock") {
      const variant = await Prisma.variant.findMany({
        where: {
          product_id: productId,
        },
        orderBy: {
          id: "desc",
        },
        select: {
          id: true,
          option_title: true,
          option_type: true,
          option_value: true,
          optional: true,
        },
      });
      const stock = await Prisma.stock.findMany({
        where: {
          product_id: productId,
        },
        orderBy: { id: "asc" },
        select: {
          id: true,
          Stockvalue: {
            select: {
              id: true,
              qty: true,
              variant_val: true,
            },
          },
        },
      });

      response = Response.json(
        {
          data: {
            Stock: convertStockData(stock as unknown as Stocktype[]),
            Variant: variant,
          },
        },
        { status: 200 },
      );
    } else if (ty === "search") {
      if (!q) {
        return Response.json({ data: [] }, { status: 200 });
      }

      const searchproduct = await Prisma.products.findMany({
        where: {
          name: {
            contains: removeSpaceAndToLowerCase(q),
            mode: "insensitive",
          },
        },
        select: {
          id: true,
          name: true,
          covers: { select: { name: true, url: true } },
          parentcategory_id: true,
          childcategory_id: true,
          price: true,
          discount: true,
        },
      });
      const result = searchproduct.map((i) => ({
        ...i,
        price: calculateDiscountProductPrice({
          price: i.price,
          discount: i.discount ?? undefined,
        }),
        covers: i.covers[0],
      }));

      response = Response.json({ data: result }, { status: 200 });
    } else {
      response = new Response(null, { status: 404 });
    }
    return response;
  } catch (error) {
    console.log("Fetch Product", error);
    return Response.json({ message: "Error Occured" }, { status: 500 });
  }
}
