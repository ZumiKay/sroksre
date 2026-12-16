import Prisma from "@/src/lib/prisma";
import { Allstatus } from "@/src/types/order.type";
import { StockTypeEnum } from "@/src/types/product.type";
import {
  BatchPayload,
  PrismaPromise,
} from "@/prisma/generated/prisma/internal/prismaNamespace";
import type { InputJsonValue } from "@/prisma/generated/prisma/internal/prismaNamespace";
import { CHECKOUT_SESSION_LIMIT_MS } from "./constants";
import {
  allocateStock,
  parseStockAllocation,
  splitSelectedValues,
  type StockAllocation,
  type StockEntry,
} from "@/src/lib/stockMatch";

export class InsufficientStockError extends Error {
  productId: number;

  constructor(
    productId: number,
    message = "Some items in your cart are out of stock",
  ) {
    super(message);
    this.name = "InsufficientStockError";
    this.productId = productId;
  }
}

type PrismaTx = Parameters<Parameters<typeof Prisma.$transaction>[0]>[0];

const ORDER_ID_PATTERN = /^[A-Za-z0-9_-]{6,64}$/;

export const isValidOrderId = (id?: string) =>
  !!id && ORDER_ID_PATTERN.test(id);

export const isCheckoutSessionExpired = (
  createdAt: Date,
  renewedAt?: Date | null,
  now = Date.now(),
) => {
  const base = renewedAt ?? createdAt;
  return now - base.getTime() >= CHECKOUT_SESSION_LIMIT_MS;
};

// ─── Stock hold / release helpers ────────────────────────────────────────────

export type StockableItem = {
  id?: number;
  quantity: number;
  details?: unknown;
  stockAllocation?: unknown;
  product: {
    id: number;
    stocktype: string;
    stock?: number | null;
    Stock: Array<{ Stockvalue: Array<{ id: number }> }>;
    Variant?: Array<{ id: number; optional?: boolean | null }>;
  };
};

export function buildStockAdjustments(
  items: StockableItem[],
  direction: "decrement" | "increment",
): PrismaPromise<BatchPayload>[] {
  const ops: PrismaPromise<BatchPayload>[] = [];

  for (const item of items) {
    const { id, stocktype, Stock } = item.product;
    const qty = item.quantity;

    if (stocktype === StockTypeEnum.normal) {
      if (direction === "decrement") {
        ops.push(
          Prisma.products.updateMany({
            where: { AND: [{ id }, { stock: { gte: qty } }] },
            data: { stock: { decrement: qty } },
          }),
        );
      } else {
        ops.push(
          Prisma.products.updateMany({
            where: { id },
            data: { stock: { increment: qty } },
          }),
        );
      }
    } else if (Stock && Stock.length > 0) {
      const svIds = Stock.flatMap((sk) => sk.Stockvalue.map((sv) => sv.id));
      if (svIds.length > 0) {
        if (direction === "decrement") {
          ops.push(
            Prisma.stockvalue.updateMany({
              where: { AND: [{ id: { in: svIds } }, { qty: { gte: qty } }] },
              data: { qty: { decrement: qty } },
            }),
          );
        } else {
          ops.push(
            Prisma.stockvalue.updateMany({
              where: { id: { in: svIds } },
              data: { qty: { increment: qty } },
            }),
          );
        }
      }
    }
  }

  return ops;
}

/**
 * Holds stock inside an existing Prisma transaction.
 * Throws InsufficientStockError so the caller's transaction rolls back cleanly
 * whenever normal or variant stock is insufficient.
 */
export async function holdStockInTx(tx: PrismaTx, items: StockableItem[]) {
  if (items.length === 0) return;

  for (const item of items) {
    const { id: productId, stocktype, stock, Variant } = item.product;

    if (stocktype === StockTypeEnum.normal) {
      // Untracked normal products (stock === null) have no inventory to deduct.
      if (stock === null) {
        if (item.id) {
          await tx.orderproduct.update({
            where: { id: item.id },
            data: { stockAllocation: [] as unknown as InputJsonValue },
          });
        }
        continue;
      }

      const res = await tx.products.updateMany({
        where: {
          AND: [{ id: productId }, { stock: { gte: item.quantity } }],
        },
        data: { stock: { decrement: item.quantity } },
      });

      if (res.count === 0) {
        throw new InsufficientStockError(productId);
      }

      if (item.id) {
        const heldNormal: StockAllocation[] = [
          { id: productId, qty: item.quantity },
        ];
        await tx.orderproduct.update({
          where: { id: item.id },
          data: { stockAllocation: heldNormal as unknown as InputJsonValue },
        });
      }
      continue;
    }

    if (!item.id) continue;

    // Read current quantities inside the transaction
    const entries = await tx.stockvalue.findMany({
      where: { stock: { product_id: productId } },
      select: { id: true, qty: true, variant_val: true },
      orderBy: { id: "asc" },
    });
    if (entries.length === 0) continue;

    const { required, optional } = splitSelectedValues(
      item.details,
      Variant ?? [],
    );
    const plan = allocateStock(
      entries as Array<StockEntry & { id: number }>,
      required.length > 0 ? required : optional,
      item.quantity,
      optional,
    );

    if (!plan || plan.length === 0) {
      throw new InsufficientStockError(productId);
    }

    const held: StockAllocation[] = [];
    for (const part of plan) {
      const res = await tx.stockvalue.updateMany({
        where: { id: part.id, qty: { gte: part.qty } },
        data: { qty: { decrement: part.qty } },
      });
      if (res.count === 0) {
        throw new InsufficientStockError(productId);
      }
      held.push(part);
    }

    await tx.orderproduct.update({
      where: { id: item.id },
      data: { stockAllocation: held as unknown as InputJsonValue },
    });
  }
}

/**
 * Holds stock for cart items entering checkout. Variant products take the
 * quantity only from the stock entries matching the customer's selection
 * (same rule as the product page) and record what was taken on the line.
 */
export async function holdStock(items: StockableItem[]) {
  if (items.length === 0) return;

  await Prisma.$transaction(async (tx) => {
    await holdStockInTx(tx, items);
  });
}

/**
 * Releases held stock inside an existing Prisma transaction.
 * Released lines are marked with an empty allocation so a repeated release
 * cannot add stock twice (for both normal and variant products).
 */
export async function releaseHeldStockInTx(
  tx: PrismaTx,
  items: StockableItem[],
) {
  if (items.length === 0) return;

  for (const item of items) {
    const { id: productId, stocktype, Stock } = item.product;
    const allocation = parseStockAllocation(item.stockAllocation);

    if (stocktype === StockTypeEnum.normal) {
      if (allocation === null) {
        // Legacy hold before normal allocations were recorded
        await tx.products.updateMany({
          where: { id: productId },
          data: { stock: { increment: item.quantity } },
        });
      } else if (allocation.length > 0) {
        const heldQty = allocation.reduce((sum, part) => sum + part.qty, 0);
        if (heldQty > 0) {
          await tx.products.updateMany({
            where: { id: productId },
            data: { stock: { increment: heldQty } },
          });
        }
      }

      if (item.id && (allocation === null || allocation.length > 0)) {
        await tx.orderproduct.update({
          where: { id: item.id },
          data: { stockAllocation: [] },
        });
      }
      continue;
    }

    if (!allocation) {
      // Held before allocations were recorded: that hold took the quantity
      // from every combination, so restore every combination
      const svIds = Stock.flatMap((sk) => sk.Stockvalue.map((sv) => sv.id));
      if (svIds.length > 0) {
        await tx.stockvalue.updateMany({
          where: { id: { in: svIds } },
          data: { qty: { increment: item.quantity } },
        });
      }
      if (item.id) {
        await tx.orderproduct.update({
          where: { id: item.id },
          data: { stockAllocation: [] },
        });
      }
      continue;
    }

    for (const part of allocation) {
      await tx.stockvalue.updateMany({
        where: { id: part.id },
        data: { qty: { increment: part.qty } },
      });
    }
    if (item.id && allocation.length > 0) {
      await tx.orderproduct.update({
        where: { id: item.id },
        data: { stockAllocation: [] },
      });
    }
  }
}

/**
 * Gives back stock held by `holdStock`. Released lines are marked with an
 * empty allocation so a repeated release can't add stock twice.
 */
export async function releaseHeldStock(items: StockableItem[]) {
  if (items.length === 0) return;

  await Prisma.$transaction(async (tx) => {
    await releaseHeldStockInTx(tx, items);
  });
}

/**
 * Atomically transitions an Unpaid order to Abandoned and releases its held
 * stock inside one transaction. Claiming Unpaid -> Abandoned first ensures
 * concurrent expiry/cancel/cron calls can never double-release stock.
 */
export async function abandonUnpaidOrderAndReleaseStock(
  orderId: string,
  options: {
    buyerId?: string;
    unlinkToCart?: boolean;
  } = {},
): Promise<boolean> {
  return Prisma.$transaction(async (tx) => {
    const claimed = await tx.orders.updateMany({
      where: {
        id: orderId,
        status: Allstatus.unpaid,
        ...(options.buyerId ? { buyer_id: options.buyerId } : {}),
      },
      data: { status: Allstatus.abandoned },
    });

    if (claimed.count === 0) {
      return false;
    }

    const orderProducts = await tx.orderproduct.findMany({
      where: { orderId },
      select: {
        id: true,
        quantity: true,
        stockAllocation: true,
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

    await releaseHeldStockInTx(tx, orderProducts as StockableItem[]);

    if (options.unlinkToCart) {
      await tx.orderproduct.updateMany({
        where: { orderId },
        data: { orderId: null },
      });
    } else {
      await tx.orderproduct.updateMany({
        where: {
          orderId,
          status: { in: [Allstatus.incart, Allstatus.unpaid] },
        },
        data: { status: Allstatus.abandoned },
      });
    }

    return true;
  });
}

/**
 * Finds all Unpaid checkout orders past the session limit (respecting
 * renewedAt) and atomically abandons them + releases their held stock.
 */
export async function releaseExpiredUnpaidOrders(
  limitMs = CHECKOUT_SESSION_LIMIT_MS,
  now = Date.now(),
): Promise<number> {
  const cutoff = new Date(now - limitMs);
  const expiredOrders = await Prisma.orders.findMany({
    where: {
      status: Allstatus.unpaid,
      OR: [
        { renewedAt: { lte: cutoff } },
        { AND: [{ renewedAt: null }, { createdAt: { lte: cutoff } }] },
      ],
    },
    select: { id: true },
  });

  let releasedCount = 0;
  for (const order of expiredOrders) {
    const released = await abandonUnpaidOrderAndReleaseStock(order.id, {
      unlinkToCart: false,
    });
    if (released) releasedCount++;
  }
  return releasedCount;
}

/** How often the storefront itself looks for expired checkouts. */
const EXPIRED_CHECKOUT_CHECK_INTERVAL_MS = 60 * 1000;
let nextExpiredCheckoutCheckAt = 0;
let expiredCheckoutCheck: Promise<void> | null = null;

/**
 * Releases stock held by expired checkouts, at most once a minute per server
 * instance. Called where customers see or reserve stock, so an abandoned
 * checkout doesn't keep products out of stock until the daily cron runs.
 * Never throws: a failure here must not block browsing or checkout.
 */
export function releaseExpiredCheckoutsIfDue(): Promise<void> {
  if (Date.now() < nextExpiredCheckoutCheckAt) return Promise.resolve();

  expiredCheckoutCheck ??= (async () => {
    try {
      await releaseExpiredUnpaidOrders();
    } catch (error) {
      console.error("[Stock] releasing expired checkouts failed:", error);
    } finally {
      nextExpiredCheckoutCheckAt =
        Date.now() + EXPIRED_CHECKOUT_CHECK_INTERVAL_MS;
      expiredCheckoutCheck = null;
    }
  })();

  return expiredCheckoutCheck;
}

/** Forces the next releaseExpiredCheckoutsIfDue() call to check the database. */
export function resetExpiredCheckoutCheck() {
  nextExpiredCheckoutCheckAt = 0;
}
