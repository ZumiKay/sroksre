import {
  Allstatus,
  Orderpricetype,
  Productorderdetailtype,
  Productordertype,
  totalpricetype,
  VariantOptionsType,
} from "@/src/types/order.type";
import { getUser } from "@/src/lib/session";
import Prisma from "@/src/lib/prisma";
import { CART_ITEM_EXPIRY_MS } from "@/src/app/checkout/constants";
import {
  calculateCartTotalPrice,
  calculateDiscountProductPrice,
  getmaxqtybaseStockType,
} from "@/src/lib/utilities";
import { NextRequest } from "next/server";
import { extractQueryParams } from "../../banner/route";
import { JsonObject } from "@/prisma/generated/prisma/internal/prismaNamespace";
import {
  ProductState,
  Varianttype,
} from "@/src/types/product.type";
import { getVariantDetail } from "@/src/app/checkout/helper";
import {
  releaseHeldStockInTx,
  type StockableItem,
} from "@/src/app/checkout/stock";
import {
  availableStockQuantity,
  splitSelectedValues,
  type StockEntry,
} from "@/src/lib/stockMatch";
import { syncExpiredPromotions } from "@/src/lib/promotion";

const buildFinalCartPrice = (
  basePrice: Productordertype["price"],
  variantExtra: number,
): Orderpricetype => {
  if (variantExtra <= 0) {
    return basePrice;
  }
  const originalPrice = parseFloat(basePrice.price.toFixed(2));
  if (basePrice.discount) {
    const discountedBase = basePrice.discount.newprice ?? basePrice.price;
    const finalDiscounted = parseFloat(
      (discountedBase + variantExtra).toFixed(2),
    );

    return {
      price: originalPrice,
      extra: variantExtra,
      discount: {
        ...basePrice.discount,
        newprice: finalDiscounted,
      },
    };
  }

  return {
    price: originalPrice,
    extra: variantExtra,
  };
};

const roundCurrency = (amount: number) => parseFloat(amount.toFixed(2));

export async function PUT(req: NextRequest) {
  try {
    const user = await getUser();
    if (!user?.userId) {
      return Response.json({}, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const { id, qty } = body ?? {};
    if (
      typeof id !== "number" ||
      !Number.isInteger(id) ||
      id <= 0 ||
      typeof qty !== "number" ||
      !Number.isInteger(qty) ||
      qty <= 0
    ) {
      return Response.json(
        { message: "Invalid cart item or quantity" },
        { status: 400 },
      );
    }

    const cartItem = await Prisma.orderproduct.findFirst({
      where: {
        id,
        user_id: user.userId,
        status: Allstatus.incart,
      },
      select: {
        id: true,
        orderId: true,
        details: true,
        order: {
          select: {
            id: true,
            status: true,
            price: true,
          },
        },
        product: {
          select: {
            stocktype: true,
            stock: true,
            Stock: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                Stockvalue: {
                  select: {
                    variant_val: true,
                    qty: true,
                  },
                },
              },
            },
            Variant: {
              orderBy: { id: "asc" },
            },
          },
        },
      },
    });

    if (!cartItem) {
      return Response.json({}, { status: 404 });
    }

    if (cartItem.order && cartItem.order.status !== Allstatus.unpaid) {
      return Response.json(
        { message: "Cart item cannot be modified" },
        { status: 409 },
      );
    }

    const detail = (
      Array.isArray(cartItem.details) ? cartItem.details : []
    ) as Productorderdetailtype[];

    let maxqty =
      cartItem.product.stocktype === "variant"
        ? availableStockQuantity(
            cartItem.product.Stock.flatMap(
              (s) => s.Stockvalue as unknown as StockEntry[],
            ),
            splitSelectedValues(detail, cartItem.product.Variant).required,
          )
        : getmaxqtybaseStockType(
            cartItem.product as unknown as ProductState,
            detail.map((i) => i.value),
          );

    if (
      maxqty === 0 &&
      cartItem.product.stock === null &&
      !cartItem.product.Stock?.length
    ) {
      maxqty = 1;
    }

    if (qty > maxqty) {
      return Response.json(
        { message: "Requested quantity exceeds available stock" },
        { status: 400 },
      );
    }

    const updated = await Prisma.orderproduct.updateMany({
      where: {
        id,
        user_id: user.userId,
        status: Allstatus.incart,
      },
      data: { quantity: qty },
    });

    if (updated.count === 0) {
      return Response.json({}, { status: 404 });
    }

    // Update linked unpaid Order price while preserving shipping and variant extras
    if (cartItem.orderId && cartItem.order?.status === Allstatus.unpaid) {
      const orderItems = await Prisma.orders.findUnique({
        where: { id: cartItem.orderId },
        select: {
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
                    orderBy: { id: "asc" },
                  },
                },
              },
            },
          },
        },
      });

      if (!orderItems) {
        return Response.json({}, { status: 404 });
      }

      let rawExtra = 0;
      const rawSubtotal = orderItems.Orderproduct.reduce((total, item) => {
        const { quantity, product } = item;
        const { price, discount } = product;

        const productPrice = calculateDiscountProductPrice({
          price,
          discount: discount ? discount : undefined,
        });

        const unitPrice = discount
          ? (productPrice.discount?.newprice ?? 0)
          : price;

        const itemDetail = (
          Array.isArray(item.details) ? item.details : []
        ) as Productorderdetailtype[];
        const itemExtra = itemDetail.reduce((sum, d) => {
          const variant = product.Variant?.find((v) => v.id === d.variant_id);
          if (!variant) return sum;
          const variantDetail = getVariantDetail({
            val: d.value,
            productvariant: variant as Varianttype,
          });
          return sum + (variantDetail?.price ?? 0);
        }, 0);

        rawExtra += itemExtra * quantity;
        return total + unitPrice * quantity;
      }, 0);

      const existingPrice = orderItems.price as Partial<totalpricetype> | null;
      const shipping = existingPrice?.shipping ?? 0;
      const subtotal = roundCurrency(rawSubtotal);
      const extra = rawExtra > 0 ? roundCurrency(rawExtra) : 0;
      const orderPrice: totalpricetype = {
        subtotal,
        ...(extra > 0 ? { extra } : {}),
        ...(existingPrice?.shipping !== undefined ? { shipping } : {}),
        total: roundCurrency(subtotal + extra + shipping),
      };

      await Prisma.orders.updateMany({
        where: { id: cartItem.orderId, status: Allstatus.unpaid },
        data: {
          price: orderPrice as unknown as JsonObject,
          paypalOrderId: null,
        },
      });
    }

    return Response.json({ message: "Update Successfully" }, { status: 200 });
  } catch (error) {
    console.log("Edit Cart", error);
    return Response.json({ message: "Error Occured" }, { status: 500 });
  }
}
export async function GET(req: NextRequest) {
  await syncExpiredPromotions();
  try {
    const url = req.nextUrl.toString();
    const { count } = extractQueryParams(url);
    const user = await getUser();
    if (!user) {
      return Response.json({}, { status: 200 });
    }

    if (count) {
      if (count !== 1) {
        return Response.json({}, { status: 404 });
      }
      const cartExpiryCutoff = new Date(Date.now() - CART_ITEM_EXPIRY_MS);
      const countCartIems = await Prisma.orderproduct.count({
        where: {
          AND: [
            { user_id: user.userId },
            { status: Allstatus.incart },
            { createdAt: { gte: cartExpiryCutoff } },
          ],
        },
      });

      return Response.json({ data: countCartIems }, { status: 200 });
    }

    const cartExpiryCutoff = new Date(Date.now() - CART_ITEM_EXPIRY_MS);

    const orderproduct = await Prisma.orderproduct.findMany({
      where: {
        AND: [
          { user_id: user.userId },
          { status: Allstatus.incart },
          { createdAt: { gte: cartExpiryCutoff } },
        ],
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        quantity: true,
        details: true,
        product: {
          select: {
            name: true,
            covers: true,
            price: true,
            discount: true,
            stocktype: true,
            stock: true,
            Stock: {
              orderBy: {
                id: "asc",
              },
              select: {
                id: true,
                Stockvalue: {
                  select: {
                    variant_val: true,
                    qty: true,
                  },
                },
              },
            },
            Variant: {
              orderBy: {
                id: "asc",
              },
            },
          },
        },
      },
    });

    const cartItems = orderproduct.map((item) => {
      const discount = calculateDiscountProductPrice({
        price: item.product.price,
        discount: item.product.discount ? item.product.discount : undefined,
      });
      const detail = item.details as Productorderdetailtype[];
      const selectedvariant = item.product.Variant?.filter(
        (variant, idx) => variant.id === detail[idx].variant_id,
      );
      const selectedvariantForDisplay: Array<VariantOptionsType | null> =
        selectedvariant.map((variant) => {
          const selectedVal = detail.find(
            (i) => i.variant_id === variant.id,
          )?.value;
          if (!selectedVal) return null;
          return getVariantDetail({
            val: selectedVal,
            productvariant: variant as Varianttype,
          });
        });

      const variantExtraPrice = selectedvariantForDisplay
        .filter((v): v is VariantOptionsType => v !== null)
        .reduce((sum, v) => sum + (v.price ?? 0), 0);
      const finalCartPrice = buildFinalCartPrice(discount, variantExtraPrice);

      // Same rule as the product page: required selections decide the
      // matching stock entries, optional picks don't narrow them
      let maxqty =
        item.product.stocktype === "variant"
          ? availableStockQuantity(
              item.product.Stock.flatMap(
                (s) => s.Stockvalue as unknown as StockEntry[],
              ),
              splitSelectedValues(detail, item.product.Variant).required,
            )
          : getmaxqtybaseStockType(
              item.product as unknown as ProductState,
              detail.map((i) => i.value),
            );

      // Products without stock records aren't stock-tracked: allow one
      if (maxqty === 0 && !item.product.Stock?.length) {
        maxqty = 1;
      }
      return {
        id: item.id,
        price: finalCartPrice,
        quantity: item.quantity,
        maxqty,
        product: item.product,
        selectedvariant: selectedvariantForDisplay,
      };
    });

    const totalPrice = calculateCartTotalPrice(
      cartItems as unknown as Productordertype[],
    );

    // Subtotal includes only product price (discount-aware), without variant-option extra.
    const subtotalPrice = parseFloat(
      orderproduct
        .reduce((sum, item) => {
          const discountedPrice = calculateDiscountProductPrice({
            price: item.product.price,
            discount: item.product.discount ?? undefined,
          });
          const unitProductPrice =
            discountedPrice.discount?.newprice ?? discountedPrice.price;

          return sum + unitProductPrice * item.quantity;
        }, 0)
        .toFixed(2),
    );
    const extraPrice = parseFloat((totalPrice - subtotalPrice).toFixed(2));

    return Response.json(
      {
        data: cartItems,
        subtotal: subtotalPrice,
        extra: extraPrice,
        total: totalPrice,
      },
      { status: 200 },
    );
  } catch (error) {
    console.log("Get Cart", error);
    return Response.json({ message: "Error Occured" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getUser();

    if (!user?.userId) {
      return Response.json({}, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const { id } = body ?? {};
    if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) {
      return Response.json({ message: "Invalid cart item" }, { status: 400 });
    }

    const cartItem = await Prisma.orderproduct.findFirst({
      where: {
        id,
        user_id: user.userId,
        status: Allstatus.incart,
      },
      select: {
        id: true,
        quantity: true,
        stockAllocation: true,
        order: { select: { id: true, status: true } },
        product: {
          select: {
            id: true,
            stocktype: true,
            stock: true,
            Stock: { select: { Stockvalue: { select: { id: true } } } },
          },
        },
      },
    });

    if (!cartItem) {
      return Response.json({}, { status: 404 });
    }

    if (cartItem.order && cartItem.order.status !== Allstatus.unpaid) {
      return Response.json(
        { message: "Cannot delete item from a finalized order" },
        { status: 409 },
      );
    }

    const deleted = await Prisma.$transaction(async (tx) => {
      const removed = await tx.orderproduct.deleteMany({
        where: {
          id,
          user_id: user.userId,
          status: Allstatus.incart,
        },
      });

      if (removed.count === 0) {
        return false;
      }

      if (cartItem.order?.status === Allstatus.unpaid) {
        // Release any stock held for this item on the unpaid checkout order.
        // Omit `id` because the orderproduct row was already deleted above.
        await releaseHeldStockInTx(tx, [
          {
            quantity: cartItem.quantity,
            stockAllocation: cartItem.stockAllocation,
            product: cartItem.product,
          } as StockableItem,
        ]);

        const remaining = await tx.orderproduct.count({
          where: {
            orderId: cartItem.order.id,
          },
        });
        if (remaining === 0) {
          await tx.orders.deleteMany({
            where: { id: cartItem.order.id, status: Allstatus.unpaid },
          });
        }
      }

      return true;
    });

    if (!deleted) {
      return Response.json({}, { status: 404 });
    }

    return Response.json({ message: "Delete Successfully" }, { status: 200 });
  } catch (error) {
    console.log("Delete Cart", error);
    return Response.json({ message: "Error Occured" }, { status: 500 });
  }
}
