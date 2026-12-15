jest.mock("@/src/lib/session", () => ({
  getUser: jest.fn(),
  requireAdmin: jest.fn(),
}));

jest.mock("@/src/lib/prisma", () => ({
  __esModule: true,
  default: {
    address: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
    },
    orders: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    orderproduct: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
    products: {
      updateMany: jest.fn(),
    },
    stockvalue: {
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("next/cache", () => ({
  revalidatePath: jest.fn(),
}));

jest.mock("@/src/lib/promotion", () => ({
  syncExpiredPromotions: jest.fn(),
}));

import type { NextRequest } from "next/server";
import Prisma from "@/src/lib/prisma";
import { getUser } from "@/src/lib/session";
import { Allstatus } from "@/src/types/order.type";
import {
  getAddress,
  getOrderAddress,
  getOrderProduct,
  terminateCheckoutSession,
} from "@/src/app/checkout/action";
import { Deleteaddress } from "@/src/app/dashboard/action";
import { GET as orderGET, PUT as orderPUT } from "@/src/app/api/order/route";
import {
  PUT as cartPUT,
  DELETE as cartDELETE,
} from "@/src/app/api/order/cart/route";

const mockGetUser = getUser as jest.Mock;
const db = Prisma as unknown as {
  address: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
    deleteMany: jest.Mock;
  };
  orders: {
    findUnique: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    deleteMany: jest.Mock;
  };
  orderproduct: {
    findFirst: jest.Mock;
    findMany: jest.Mock;
    updateMany: jest.Mock;
    deleteMany: jest.Mock;
    count: jest.Mock;
  };
};

const makeReq = (body: unknown, url = "https://store.example/api/order") =>
  ({
    url,
    nextUrl: new URL(url),
    json: async () => body,
  }) as unknown as NextRequest;

const alice = { userId: 10, user: { buyer_id: "BUYER_ALICE" } };

beforeEach(() => {
  jest.resetAllMocks();
  (Prisma.$transaction as jest.Mock).mockImplementation(
    (fn: (tx: typeof Prisma) => Promise<unknown>) => fn(Prisma),
  );
});

describe("Checkout & Dashboard Server Action Ownership Guards", () => {
  describe("getAddress", () => {
    it("returns empty data without querying DB when unauthenticated", async () => {
      mockGetUser.mockResolvedValue(null);

      const res = await getAddress("SSC12345678");

      expect(res).toEqual({ address: [], selectedaddress: null });
      expect(db.address.findMany).not.toHaveBeenCalled();
      expect(db.orders.findUnique).not.toHaveBeenCalled();
    });

    it("scopes address and order lookup to the authenticated user", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.address.findMany.mockResolvedValue([{ id: 1, userId: 10 }]);
      db.orders.findUnique.mockResolvedValue({ shipping_id: 1, shipping: {} });

      const res = await getAddress("SSC12345678");

      expect(db.address.findMany).toHaveBeenCalledWith({
        where: { userId: 10 },
      });
      expect(db.orders.findUnique).toHaveBeenCalledWith({
        where: { id: "SSC12345678", buyer_id: "BUYER_ALICE" },
        select: { shipping_id: true, shipping: true },
      });
      expect(res.address).toHaveLength(1);
    });
  });

  describe("getOrderAddress", () => {
    it("returns null without querying DB when unauthenticated", async () => {
      mockGetUser.mockResolvedValue(null);
      expect(await getOrderAddress("SSC12345678")).toBeNull();
      expect(db.orders.findUnique).not.toHaveBeenCalled();
    });

    it("scopes order lookup by buyer_id", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.orders.findUnique.mockResolvedValue(null);

      await getOrderAddress("SSC12345678");

      expect(db.orders.findUnique).toHaveBeenCalledWith({
        where: { id: "SSC12345678", buyer_id: "BUYER_ALICE" },
        select: { shipping_id: true, shipping: true },
      });
    });
  });

  describe("terminateCheckoutSession", () => {
    it("rejects unauthenticated callers without touching the database", async () => {
      mockGetUser.mockResolvedValue(null);

      const res = await terminateCheckoutSession("SSC12345678");

      expect(res).toEqual({ success: false, message: "Unauthorized" });
      expect(db.orders.findUnique).not.toHaveBeenCalled();
    });

    it("scopes order claim to the authenticated buyer_id", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.orders.updateMany.mockResolvedValue({ count: 0 });

      const res = await terminateCheckoutSession("SSC12345678");

      expect(res.success).toBe(false);
      expect(db.orders.updateMany).toHaveBeenCalledWith({
        where: {
          id: "SSC12345678",
          status: Allstatus.unpaid,
          buyer_id: "BUYER_ALICE",
        },
        data: { status: Allstatus.abandoned },
      });
    });
  });

  describe("getOrderProduct", () => {
    it("rejects unauthenticated callers", async () => {
      mockGetUser.mockResolvedValue(null);

      const res = await getOrderProduct("SSC12345678");

      expect(res).toEqual({ success: false, message: "Unauthorized" });
      expect(db.orderproduct.findMany).not.toHaveBeenCalled();
    });

    it("scopes order items by parent order buyer_id", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.orderproduct.findMany.mockResolvedValue([]);

      const res = await getOrderProduct("SSC12345678");

      expect(res.success).toBe(true);
      expect(db.orderproduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            orderId: "SSC12345678",
            order: { buyer_id: "BUYER_ALICE" },
          },
        }),
      );
    });
  });

  describe("Deleteaddress", () => {
    it("rejects unauthenticated callers", async () => {
      mockGetUser.mockResolvedValue(null);

      const res = await Deleteaddress(5);

      expect(res).toEqual({ success: false, message: "Unauthorized" });
      expect(db.address.deleteMany).not.toHaveBeenCalled();
    });

    it("rejects invalid address IDs", async () => {
      mockGetUser.mockResolvedValue(alice);

      expect((await Deleteaddress(0)).success).toBe(false);
      expect((await Deleteaddress(-3)).success).toBe(false);
      expect((await Deleteaddress(1.5)).success).toBe(false);
      expect(db.address.deleteMany).not.toHaveBeenCalled();
    });

    it("refuses deleting an address owned by another user", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.address.deleteMany.mockResolvedValue({ count: 0 });

      const res = await Deleteaddress(99);

      expect(db.address.deleteMany).toHaveBeenCalledWith({
        where: { id: 99, userId: 10 },
      });
      expect(res).toEqual({ success: false, message: "Address Not Found" });
    });

    it("deletes when the address belongs to the caller", async () => {
      mockGetUser.mockResolvedValue(alice);
      db.address.deleteMany.mockResolvedValue({ count: 1 });

      const res = await Deleteaddress(5);

      expect(res).toEqual({ success: true, message: "Address Deleted" });
    });
  });
});

describe("/api/order IDOR & status protection", () => {
  it("GET ?ty=shipping scopes order lookup to caller buyer_id", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.address.findMany.mockResolvedValue([]);
    db.orders.findUnique.mockResolvedValue(null);

    const res = await orderGET(
      makeReq(
        null,
        "https://store.example/api/order?ty=shipping&q=SSC99999999",
      ),
    );

    expect(res.status).toBe(200);
    expect(db.orders.findUnique).toHaveBeenCalledWith({
      where: { id: "SSC99999999", buyer_id: "BUYER_ALICE" },
      select: { shipping: true },
    });
  });

  it("PUT returns 404 when order does not belong to caller", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orders.findUnique.mockResolvedValue(null);

    const res = await orderPUT(
      makeReq({ id: "SSC99999999", ty: "setShipping", addressId: 1 }),
    );

    expect(res.status).toBe(404);
    expect(db.orders.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "SSC99999999", buyer_id: "BUYER_ALICE" },
      }),
    );
    expect(db.orders.updateMany).not.toHaveBeenCalled();
  });

  it("PUT returns 409 when attempting to modify a Paid order", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orders.findUnique.mockResolvedValue({
      status: Allstatus.paid,
      price: { subtotal: 50, total: 50 },
      Orderproduct: [],
    });

    const res = await orderPUT(
      makeReq({ id: "SSC12345678", ty: "removeAddress" }),
    );

    expect(res.status).toBe(409);
    expect(db.orders.updateMany).not.toHaveBeenCalled();
  });

  it("PUT removeAddress preserves variant extras and rounds totals on Unpaid orders", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orders.findUnique.mockResolvedValue({
      status: Allstatus.unpaid,
      price: { subtotal: 20, extra: 5, shipping: 3, total: 28 },
      Orderproduct: [
        {
          quantity: 2,
          details: [{ variant_id: 1, value: "XL" }],
          product: {
            price: 10,
            discount: null,
            Variant: [
              {
                id: 1,
                price: null,
                option_value: [{ val: "XL", name: "XL", price: 2.5 }],
              },
            ],
          },
        },
      ],
    });
    db.orders.updateMany.mockResolvedValue({ count: 1 });

    const res = await orderPUT(
      makeReq({ id: "SSC12345678", ty: "removeAddress" }),
    );

    expect(res.status).toBe(200);
    expect(db.orders.updateMany).toHaveBeenCalledWith({
      where: {
        id: "SSC12345678",
        buyer_id: "BUYER_ALICE",
        status: Allstatus.unpaid,
      },
      data: expect.objectContaining({
        price: { subtotal: 20, extra: 5, shipping: 0, total: 25 },
        shipping_id: null,
      }),
    });
  });
});

describe("/api/order/cart IDOR & quantity validation", () => {
  it.each([
    { id: 1, qty: 0 },
    { id: 1, qty: -2 },
    { id: 1, qty: 1.5 },
    { id: 1, qty: "3" },
    { id: -1, qty: 1 },
  ])("PUT rejects invalid payload %j with 400", async (body) => {
    mockGetUser.mockResolvedValue(alice);

    const res = await cartPUT(makeReq(body));

    expect(res.status).toBe(400);
    expect(db.orderproduct.findFirst).not.toHaveBeenCalled();
    expect(db.orderproduct.updateMany).not.toHaveBeenCalled();
  });

  it("PUT returns 404 when cart item belongs to another user or is not Incart", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue(null);

    const res = await cartPUT(makeReq({ id: 55, qty: 2 }));

    expect(res.status).toBe(404);
    expect(db.orderproduct.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 55, user_id: 10, status: Allstatus.incart },
      }),
    );
    expect(db.orderproduct.updateMany).not.toHaveBeenCalled();
  });

  it("PUT rejects quantity exceeding available stock with 400", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue({
      id: 55,
      orderId: null,
      details: [],
      order: null,
      product: {
        stocktype: "stock",
        stock: 3,
        Stock: [],
        Variant: [],
      },
    });

    const res = await cartPUT(makeReq({ id: 55, qty: 5 }));

    expect(res.status).toBe(400);
    expect(db.orderproduct.updateMany).not.toHaveBeenCalled();
  });

  it("PUT updates owned Incart item when quantity is within stock", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue({
      id: 55,
      orderId: null,
      details: [],
      order: null,
      product: {
        stocktype: "stock",
        stock: 5,
        Stock: [],
        Variant: [],
      },
    });
    db.orderproduct.updateMany.mockResolvedValue({ count: 1 });

    const res = await cartPUT(makeReq({ id: 55, qty: 3 }));

    expect(res.status).toBe(200);
    expect(db.orderproduct.updateMany).toHaveBeenCalledWith({
      where: { id: 55, user_id: 10, status: Allstatus.incart },
      data: { quantity: 3 },
    });
  });

  it("DELETE returns 404 when item belongs to another user or is not Incart", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue(null);

    const res = await cartDELETE(makeReq({ id: 77 }));

    expect(res.status).toBe(404);
    expect(db.orderproduct.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 77, user_id: 10, status: Allstatus.incart },
      }),
    );
    expect(db.orderproduct.deleteMany).not.toHaveBeenCalled();
  });

  it("DELETE refuses 409 if attached to a non-unpaid order", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue({
      id: 77,
      order: { id: "SSC12345678", status: Allstatus.paid },
    });

    const res = await cartDELETE(makeReq({ id: 77 }));

    expect(res.status).toBe(409);
    expect(db.orderproduct.deleteMany).not.toHaveBeenCalled();
  });

  it("DELETE deletes owned Incart item, releases held stock, and cleans up empty Unpaid order", async () => {
    mockGetUser.mockResolvedValue(alice);
    db.orderproduct.findFirst.mockResolvedValue({
      id: 77,
      quantity: 2,
      stockAllocation: [{ id: 12, qty: 2 }],
      order: { id: "SSC12345678", status: Allstatus.unpaid },
      product: {
        id: 12,
        stocktype: "stock",
        stock: 3,
        Stock: [],
      },
    });
    db.orderproduct.deleteMany.mockResolvedValue({ count: 1 });
    db.orderproduct.count.mockResolvedValue(0);
    db.orders.deleteMany.mockResolvedValue({ count: 1 });
    (Prisma.products.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    const res = await cartDELETE(makeReq({ id: 77 }));

    expect(res.status).toBe(200);
    expect(db.orderproduct.deleteMany).toHaveBeenCalledWith({
      where: { id: 77, user_id: 10, status: Allstatus.incart },
    });
    expect(Prisma.products.updateMany).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { stock: { increment: 2 } },
    });
    expect(db.orders.deleteMany).toHaveBeenCalledWith({
      where: { id: "SSC12345678", status: Allstatus.unpaid },
    });
  });
});
