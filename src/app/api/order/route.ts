import type { InputJsonValue } from "@/prisma/generated/prisma/internal/prismaNamespace";
import {
  Allstatus,
  OrderInfoParamTyType,
  ShippingTypeEnum,
  totalpricetype,
} from "@/src/types/order.type";
import { VariantValueObjType } from "@/src/types/product.type";
import Prisma from "@/src/lib/prisma";
import { calculateDiscountProductPrice } from "@/src/lib/utilities";
import { NextRequest } from "next/server";
import { getUser } from "@/src/lib/session";

const roundCurrency = (amount: number) => parseFloat(amount.toFixed(2));

const computeVariantExtra = (
  details: unknown,
  variants:
    | Array<{
        id: number;
        price: number | null;
        option_value: unknown;
      }>
    | undefined,
): number => {
  const detail = (Array.isArray(details) ? details : []) as Array<{
    variant_id: number;
    value: string;
  }>;
  let extra = 0;

  for (const d of detail) {
    const variant = variants?.find((v) => v.id === d.variant_id);
    if (!variant) continue;
    const variantPrice = variant.price
      ? parseFloat(variant.price.toString())
      : 0;
    if (variantPrice > 0) {
      extra += variantPrice;
      continue;
    }
    const opts = (variant.option_value ?? []) as Array<
      string | VariantValueObjType
    >;
    const opt = opts.find((o) =>
      typeof o === "string" ? o === d.value : o.val === d.value,
    );
    if (opt && typeof opt !== "string" && opt.price) {
      extra += parseFloat(opt.price.toString());
    }
  }

  return extra;
};

export async function GET(req: NextRequest) {
  const ty = req.nextUrl.searchParams.get("ty") as OrderInfoParamTyType | null;

  if (!ty) return Response.json({}, { status: 400 });

  try {
    const isUser = await getUser({
      user: {
        select: {
          buyer_id: true,
        },
      },
    });
    if (!isUser?.userId || !isUser.user?.buyer_id)
      return Response.json({ message: "Unauthenticated" }, { status: 401 });

    if (ty === "shipping") {
      const orderid = req.nextUrl.searchParams.get("q");

      const [addresses, order] = await Promise.all([
        Prisma.address.findMany({ where: { userId: isUser.userId } }),
        orderid
          ? Prisma.orders.findUnique({
              where: { id: orderid, buyer_id: isUser.user.buyer_id },
              select: { shipping: true },
            })
          : Promise.resolve(null),
      ]);

      return Response.json(
        {
          data: { addresses, shipping: order?.shipping ?? null },
          success: true,
        },
        { status: 200 },
      );
    }

    return Response.json({}, { status: 400 });
  } catch (error) {
    console.log("Get Order Info", error);
    return Response.json({ message: "Error occured" }, { status: 500 });
  }
}

//Edit Created Order Information

export async function PUT(req: NextRequest) {
  try {
    const isUser = await getUser({ user: { select: { buyer_id: true } } });
    if (!isUser?.userId || !isUser.user?.buyer_id) {
      return Response.json({ message: "Unauthenticated" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const { id, ty, addressId } = body ?? {};
    if (typeof id !== "string" || !id.trim()) {
      return Response.json({ message: "Invalid order ID" }, { status: 400 });
    }
    if (ty !== "setShipping" && ty !== "removeAddress") {
      return Response.json({ message: "Invalid update type" }, { status: 400 });
    }

    const order = await Prisma.orders.findUnique({
      where: { id, buyer_id: isUser.user.buyer_id },
      select: {
        status: true,
        price: true,
        Orderproduct: {
          select: {
            quantity: true,
            details: true,
            product: {
              select: {
                price: true,
                discount: true,
                Variant: {
                  select: {
                    id: true,
                    price: true,
                    option_value: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      return Response.json({}, { status: 404 });
    }

    if (order.status !== Allstatus.unpaid) {
      return Response.json(
        { message: "Order cannot be modified" },
        { status: 409 },
      );
    }

    if (ty === "setShipping") {
      if (
        typeof addressId !== "number" ||
        !Number.isInteger(addressId) ||
        addressId <= 0
      ) {
        return Response.json({ message: "Invalid addressId" }, { status: 400 });
      }

      const address = await Prisma.address.findUnique({
        where: { id: addressId },
        select: { id: true, userId: true },
      });

      if (!address || address.userId !== isUser.userId) {
        return Response.json(
          { message: "Invalid shipping address" },
          { status: 403 },
        );
      }

      const updated = await Prisma.orders.updateMany({
        where: {
          id,
          buyer_id: isUser.user.buyer_id,
          status: Allstatus.unpaid,
        },
        data: { shipping_id: addressId },
      });

      if (updated.count === 0) {
        return Response.json(
          { message: "Order cannot be modified" },
          { status: 409 },
        );
      }

      return Response.json({}, { status: 200 });
    }

    let rawExtra = 0;
    const rawSubtotal = order.Orderproduct.reduce((total, item) => {
      const { price, discount } = item.product;

      const calculatedPrice = calculateDiscountProductPrice({
        price,
        discount: discount ? discount : undefined,
      });

      const estimatedprice = calculatedPrice.discount
        ? calculatedPrice.discount.newprice
        : calculatedPrice.price;

      rawExtra +=
        computeVariantExtra(item.details, item.product.Variant) * item.quantity;

      return total + (estimatedprice ?? 0) * item.quantity;
    }, 0);

    const subtotal = roundCurrency(rawSubtotal);
    const extra = rawExtra > 0 ? roundCurrency(rawExtra) : 0;
    const updateprice: totalpricetype = {
      subtotal,
      ...(extra > 0 ? { extra } : {}),
      shipping: 0,
      total: roundCurrency(subtotal + extra),
    };

    const updated = await Prisma.orders.updateMany({
      where: {
        id,
        buyer_id: isUser.user.buyer_id,
        status: Allstatus.unpaid,
      },
      data: {
        price: updateprice as unknown as InputJsonValue,
        shippingtype: ShippingTypeEnum.pickup,
        shipping_id: null,
        paypalOrderId: null,
      },
    });

    if (updated.count === 0) {
      return Response.json(
        { message: "Order cannot be modified" },
        { status: 409 },
      );
    }

    return Response.json({}, { status: 200 });
  } catch (error) {
    console.log("Update Order", error);
    return Response.json({ message: "Error Occured" }, { status: 500 });
  }
}
