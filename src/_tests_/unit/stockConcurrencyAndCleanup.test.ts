jest.mock("@/src/lib/prisma", () => ({
  __esModule: true,
  default: {
    orders: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    orderproduct: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    products: {
      updateMany: jest.fn(),
    },
    stockvalue: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

import type { NextRequest } from "next/server";
import Prisma from "@/src/lib/prisma";
import { Allstatus } from "@/src/types/order.type";
import { StockTypeEnum } from "@/src/types/product.type";
import {
  abandonUnpaidOrderAndReleaseStock,
  holdStock,
  InsufficientStockError,
  releaseExpiredCheckoutsIfDue,
  releaseExpiredUnpaidOrders,
  releaseHeldStock,
  resetExpiredCheckoutCheck,
  type StockableItem,
} from "@/src/app/checkout/stock";
import { purgeExpiredUnpaidOrders } from "@/src/app/dashboard/order/data";
import { GET as cleanupCheckoutsGET } from "@/src/app/api/cron/cleanup-checkouts/route";
import { VerifyApiRoute } from "@/src/lib/middlewareaction";

const db = Prisma as unknown as {
  orders: { findMany: jest.Mock; updateMany: jest.Mock };
  orderproduct: {
    findMany: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  products: { updateMany: jest.Mock };
  stockvalue: { findMany: jest.Mock; updateMany: jest.Mock };
  $transaction: jest.Mock;
};

beforeEach(() => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(
    (fn: (tx: typeof db) => Promise<unknown>) => fn(db),
  );
});

describe("holdStock fail-fast & phantom-stock prevention", () => {
  it("throws InsufficientStockError when normal stock updateMany affects 0 rows", async () => {
    db.products.updateMany.mockResolvedValue({ count: 0 });

    const item: StockableItem = {
      id: 11,
      quantity: 2,
      product: { id: 101, stocktype: StockTypeEnum.normal, stock: 1, Stock: [] },
    };

    await expect(holdStock([item])).rejects.toThrow(InsufficientStockError);
    expect(db.orderproduct.update).not.toHaveBeenCalled();
  });

  it("records normal-stock allocation and makes repeated releaseHeldStock idempotent", async () => {
    db.products.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.update.mockResolvedValue({});

    const item: StockableItem = {
      id: 12,
      quantity: 3,
      product: { id: 102, stocktype: StockTypeEnum.normal, stock: 5, Stock: [] },
    };

    await holdStock([item]);

    expect(db.orderproduct.update).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { stockAllocation: [{ id: 102, qty: 3 }] },
    });

    // First release increments by 3 and clears stockAllocation to []
    jest.clearAllMocks();
    db.$transaction.mockImplementation(
      (fn: (tx: typeof db) => Promise<unknown>) => fn(db),
    );
    await releaseHeldStock([{ ...item, stockAllocation: [{ id: 102, qty: 3 }] }]);
    expect(db.products.updateMany).toHaveBeenCalledWith({
      where: { id: 102 },
      data: { stock: { increment: 3 } },
    });
    expect(db.orderproduct.update).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { stockAllocation: [] },
    });

    // Second release with cleared stockAllocation: [] does NOT increment stock again
    jest.clearAllMocks();
    db.$transaction.mockImplementation(
      (fn: (tx: typeof db) => Promise<unknown>) => fn(db),
    );
    await releaseHeldStock([{ ...item, stockAllocation: [] }]);
    expect(db.products.updateMany).not.toHaveBeenCalled();
  });

  it("throws InsufficientStockError when variant stock cannot satisfy requested quantity", async () => {
    db.stockvalue.findMany.mockResolvedValue([
      { id: 1, qty: 1, variant_val: ["Red", "M"] },
    ]);

    const item: StockableItem = {
      id: 13,
      quantity: 3,
      details: [{ variant_id: 10, value: "Red" }],
      product: {
        id: 201,
        stocktype: StockTypeEnum.variants,
        Stock: [{ Stockvalue: [{ id: 1 }] }],
        Variant: [{ id: 10, optional: false }],
      },
    };

    await expect(holdStock([item])).rejects.toThrow(InsufficientStockError);
    expect(db.stockvalue.updateMany).not.toHaveBeenCalled();
    expect(db.orderproduct.update).not.toHaveBeenCalled();
  });

  it("throws InsufficientStockError when concurrent buyer consumes variant stock before decrement", async () => {
    db.stockvalue.findMany.mockResolvedValue([
      { id: 1, qty: 2, variant_val: ["Red"] },
    ]);
    db.stockvalue.updateMany.mockResolvedValue({ count: 0 });

    const item: StockableItem = {
      id: 14,
      quantity: 2,
      details: [{ variant_id: 10, value: "Red" }],
      product: {
        id: 202,
        stocktype: StockTypeEnum.variants,
        Stock: [{ Stockvalue: [{ id: 1 }] }],
        Variant: [{ id: 10, optional: false }],
      },
    };

    await expect(holdStock([item])).rejects.toThrow(InsufficientStockError);
    expect(db.orderproduct.update).not.toHaveBeenCalled();
  });
});

describe("abandonUnpaidOrderAndReleaseStock (double-release race protection)", () => {
  it("does NOT release stock if another concurrent caller already claimed or paid the order", async () => {
    db.orders.updateMany.mockResolvedValue({ count: 0 });

    const released = await abandonUnpaidOrderAndReleaseStock("SSC12345678");

    expect(released).toBe(false);
    expect(db.orderproduct.findMany).not.toHaveBeenCalled();
    expect(db.products.updateMany).not.toHaveBeenCalled();
    expect(db.stockvalue.updateMany).not.toHaveBeenCalled();
  });

  it("claims Unpaid -> Abandoned first, then releases stock and marks items abandoned", async () => {
    db.orders.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.findMany.mockResolvedValue([
      {
        id: 21,
        quantity: 2,
        stockAllocation: [{ id: 50, qty: 2 }],
        product: {
          id: 50,
          stocktype: StockTypeEnum.normal,
          stock: 0,
          Stock: [],
        },
      },
    ]);
    db.products.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.update.mockResolvedValue({});
    db.orderproduct.updateMany.mockResolvedValue({ count: 1 });

    const released = await abandonUnpaidOrderAndReleaseStock("SSC12345678");

    expect(released).toBe(true);
    expect(db.orders.updateMany).toHaveBeenCalledWith({
      where: { id: "SSC12345678", status: Allstatus.unpaid },
      data: { status: Allstatus.abandoned },
    });
    expect(db.products.updateMany).toHaveBeenCalledWith({
      where: { id: 50 },
      data: { stock: { increment: 2 } },
    });
    expect(db.orderproduct.updateMany).toHaveBeenCalledWith({
      where: {
        orderId: "SSC12345678",
        status: { in: [Allstatus.incart, Allstatus.unpaid] },
      },
      data: { status: Allstatus.abandoned },
    });
  });
});

describe("releaseExpiredUnpaidOrders, purgeExpiredUnpaidOrders & /api/cron/cleanup-checkouts", () => {
  it("finds expired unpaid orders respecting renewedAt and releases their held stock", async () => {
    db.orders.findMany.mockResolvedValue([{ id: "SSC00000001" }, { id: "SSC00000002" }]);
    db.orders.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 }); // already claimed concurrently
    db.orderproduct.findMany.mockResolvedValue([
      {
        id: 30,
        quantity: 1,
        stockAllocation: [{ id: 77, qty: 1 }],
        product: { id: 77, stocktype: StockTypeEnum.normal, stock: 0, Stock: [] },
      },
    ]);
    db.products.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.update.mockResolvedValue({});
    db.orderproduct.updateMany.mockResolvedValue({ count: 1 });

    const count = await releaseExpiredUnpaidOrders(60 * 60 * 1000, 1_700_000_000_000);

    expect(count).toBe(1);
    expect(db.orders.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: Allstatus.unpaid,
          OR: expect.any(Array),
        }),
      }),
    );
    expect(db.products.updateMany).toHaveBeenCalledTimes(1);
  });

  it("purgeExpiredUnpaidOrders releases stock instead of leaking it", async () => {
    db.orders.findMany.mockResolvedValue([{ id: "SSC00000099" }]);
    db.orders.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.findMany.mockResolvedValue([
      {
        id: 40,
        quantity: 4,
        stockAllocation: [{ id: 88, qty: 4 }],
        product: { id: 88, stocktype: StockTypeEnum.normal, stock: 0, Stock: [] },
      },
    ]);
    db.products.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.update.mockResolvedValue({});
    db.orderproduct.updateMany.mockResolvedValue({ count: 1 });

    await purgeExpiredUnpaidOrders();

    expect(db.products.updateMany).toHaveBeenCalledWith({
      where: { id: 88 },
      data: { stock: { increment: 4 } },
    });
  });

  it("/api/cron/cleanup-checkouts enforces CRON_SECRET and releases expired orders", async () => {
    const originalSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = "cron_secret_test_value";

    try {
      expect(VerifyApiRoute("/cron/cleanup-checkouts", "GET", null).success).toBe(true);

      const unauthReq = {
        headers: new Headers({ authorization: "Bearer wrong" }),
      } as unknown as NextRequest;
      const unauthRes = await cleanupCheckoutsGET(unauthReq);
      expect(unauthRes.status).toBe(401);

      db.orders.findMany.mockResolvedValue([{ id: "SSC00000100" }]);
      db.orders.updateMany.mockResolvedValue({ count: 1 });
      db.orderproduct.findMany.mockResolvedValue([]);
      db.orderproduct.updateMany.mockResolvedValue({ count: 2 });

      const authReq = {
        headers: new Headers({ authorization: "Bearer cron_secret_test_value" }),
      } as unknown as NextRequest;
      const authRes = await cleanupCheckoutsGET(authReq);
      const body = await authRes.json();

      expect(authRes.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.releasedOrders).toBe(1);
      expect(body.abandonedCartItems).toBe(2);
    } finally {
      process.env.CRON_SECRET = originalSecret;
    }
  });
});

describe("releaseExpiredCheckoutsIfDue", () => {
  beforeEach(() => resetExpiredCheckoutCheck());

  it("checks the database at most once a minute", async () => {
    db.orders.findMany.mockResolvedValue([]);

    await releaseExpiredCheckoutsIfDue();
    await releaseExpiredCheckoutsIfDue();

    expect(db.orders.findMany).toHaveBeenCalledTimes(1);
  });

  it("shares one database check between simultaneous calls", async () => {
    db.orders.findMany.mockResolvedValue([]);

    await Promise.all([
      releaseExpiredCheckoutsIfDue(),
      releaseExpiredCheckoutsIfDue(),
    ]);

    expect(db.orders.findMany).toHaveBeenCalledTimes(1);
  });

  it("releases expired checkouts it finds", async () => {
    db.orders.findMany.mockResolvedValue([{ id: "ORDER-EXPIRED" }]);
    db.orders.updateMany.mockResolvedValue({ count: 1 });
    db.orderproduct.findMany.mockResolvedValue([]);
    db.orderproduct.updateMany.mockResolvedValue({ count: 0 });

    await releaseExpiredCheckoutsIfDue();

    expect(db.orders.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "ORDER-EXPIRED",
          status: Allstatus.unpaid,
        }),
        data: { status: Allstatus.abandoned },
      }),
    );
  });

  it("never throws when the database fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    db.orders.findMany.mockRejectedValue(new Error("db down"));

    await expect(releaseExpiredCheckoutsIfDue()).resolves.toBeUndefined();
    errorSpy.mockRestore();
  });
});
