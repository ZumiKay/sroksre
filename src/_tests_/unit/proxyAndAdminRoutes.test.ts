jest.mock("next/server", () => {
  const json = (body: unknown, init?: { status?: number }) => ({
    status: init?.status ?? 200,
    json: async () => body,
    type: "json",
  });
  return {
    NextResponse: {
      json,
      next: () => ({ status: 200, type: "next" }),
      redirect: (url: URL) => ({
        status: 307,
        type: "redirect",
        location: url.toString(),
      }),
      rewrite: (url: URL) => ({
        status: 200,
        type: "rewrite",
        location: url.toString(),
      }),
    },
  };
});

jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));
jest.mock("@/src/lib/adminGuard", () => ({ getAdminSessionStatus: jest.fn() }));
jest.mock("@/src/lib/session", () => ({
  requireAdmin: jest.fn(),
  getUser: jest.fn(),
}));
jest.mock("@/src/lib/prisma", () => ({ __esModule: true, default: {} }));
jest.mock("@/src/lib/promotion", () => ({
  resetPromotionExpiryCheck: jest.fn(),
  revertExpiredPromotions: jest.fn(),
  syncExpiredPromotions: jest.fn(),
}));
jest.mock("@/src/lib/adminlib", () => ({
  CreateProduct: jest.fn(),
  DeleteProduct: jest.fn(),
  EditProduct: jest.fn(),
  createCategory: jest.fn(),
  deleteCategory: jest.fn(),
  updateCategory: jest.fn(),
}));
jest.mock("@/src/lib/admin/variant.operations", () => ({
  handleDeleteVariant: jest.fn(),
}));
jest.mock("@/src/lib/utilities", () => ({
  DeleteImageFromStorage: jest.fn(),
  calculatePagination: jest.fn(),
  caculateArrayPagination: jest.fn(),
  calculateDiscountProductPrice: jest.fn(),
  removeSpaceAndToLowerCase: jest.fn(),
}));
jest.mock("@vercel/blob/client", () => ({ handleUpload: jest.fn() }));
jest.mock("@vercel/blob", () => ({ del: jest.fn() }));
jest.mock("@/src/app/api/products/cover/helper/Cleanup", () => ({
  DeleteImageTempForCurrentUser: jest.fn(),
}));

import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { getAdminSessionStatus } from "@/src/lib/adminGuard";
import { requireAdmin } from "@/src/lib/session";
import proxy from "@/src/proxy";

import * as variantRoute from "@/src/app/api/products/variant/route";
import * as variantTemplateRoute from "@/src/app/api/products/variant/template/route";
import * as promotionCheckRoute from "@/src/app/api/promotion/check/route";
import * as promotionRoute from "@/src/app/api/promotion/route";
import * as bannerRoute from "@/src/app/api/banner/route";
import * as categoriesRoute from "@/src/app/api/categories/route";
import * as homeRoute from "@/src/app/api/home/route";
import * as homeBannerRoute from "@/src/app/api/home/banner/route";
import * as homeProductRoute from "@/src/app/api/home/product/route";
import * as imageRoute from "@/src/app/api/image/route";
import * as policyRoute from "@/src/app/api/policy/route";
import * as productsCrudRoute from "@/src/app/api/products/crud/route";
import * as productsCoverRoute from "@/src/app/api/products/cover/route";

const mockGetToken = getToken as jest.Mock;
const mockGetAdminStatus = getAdminSessionStatus as jest.Mock;
const mockRequireAdmin = requireAdmin as jest.Mock;

const makeProxyReq = (path: string, method = "GET") => {
  const url = new URL(`https://store.example${path}`);
  return {
    method,
    url: url.toString(),
    nextUrl: Object.assign(url, {
      clone: () => new URL(url.toString()),
    }),
  } as unknown as NextRequest;
};

const makeApiReq = (path = "https://store.example/api/test") =>
  ({
    url: path,
    nextUrl: new URL(path),
    json: async () => ({}),
  }) as unknown as NextRequest;

beforeEach(() => {
  jest.resetAllMocks();
});

describe("proxy hardening", () => {
  it("treats tokens with isExpired=true as unauthenticated on /dashboard", async () => {
    mockGetToken.mockResolvedValue({
      role: "ADMIN",
      sessionid: "sid",
      isExpired: true,
    });

    const res = (await proxy(makeProxyReq("/dashboard"))) as unknown as {
      type: string;
      location: string;
    };

    expect(res.type).toBe("redirect");
    expect(res.location).toBe("https://store.example/account");
  });

  it("treats tokens with isExpired=true as unauthenticated on /account (does not redirect loop)", async () => {
    mockGetToken.mockResolvedValue({
      role: "USER",
      sessionid: "sid",
      isExpired: true,
    });

    const res = (await proxy(makeProxyReq("/account"))) as unknown as {
      type: string;
    };

    expect(res.type).toBe("next");
  });

  it("treats tokens with isExpired=true as 401 on protected API routes", async () => {
    mockGetToken.mockResolvedValue({
      role: "USER",
      sessionid: "sid",
      isExpired: true,
    });

    const res = (await proxy(makeProxyReq("/api/order/cart", "GET"))) as unknown as {
      status: number;
    };

    expect(res.status).toBe(401);
  });

  it("uses anchored path matching so /api paths containing dashboard or account stay JSON API responses", async () => {
    mockGetToken.mockResolvedValue({ role: "USER", sessionid: "sid" });

    const dashboardLike = (await proxy(
      makeProxyReq("/api/dashboard/unknown", "GET"),
    )) as unknown as { type: string; status: number };
    expect(dashboardLike.type).toBe("json");
    expect(dashboardLike.status).toBe(403);

    const accountLike = (await proxy(
      makeProxyReq("/api/something/account", "GET"),
    )) as unknown as { type: string; status: number };
    expect(accountLike.type).toBe("json");
    expect(accountLike.status).toBe(403);
  });

  it("allows NextAuth internal /api/auth/* endpoints and public POST /api/auth/register", async () => {
    mockGetToken.mockResolvedValue(null);

    const nextAuthRes = (await proxy(
      makeProxyReq("/api/auth/session", "GET"),
    )) as unknown as { type: string };
    expect(nextAuthRes.type).toBe("next");

    const signupRes = (await proxy(
      makeProxyReq("/api/auth/register", "POST"),
    )) as unknown as { type: string };
    expect(signupRes.type).toBe("next");
  });

  it("enforces admin role and live MFA/DB session on PUT /api/auth/register", async () => {
    mockGetToken.mockResolvedValue({ role: "ADMIN", sessionid: "sid" });
    mockGetAdminStatus.mockResolvedValue("mfa_required");

    const mfaRes = (await proxy(
      makeProxyReq("/api/auth/register", "PUT"),
    )) as unknown as { status: number; json: () => Promise<{ message: string }> };

    expect(mfaRes.status).toBe(403);
    expect((await mfaRes.json()).message).toBe("Two-factor login required");

    mockGetAdminStatus.mockResolvedValue("ok");
    const okRes = (await proxy(
      makeProxyReq("/api/auth/register", "PUT"),
    )) as unknown as { type: string };
    expect(okRes.type).toBe("next");
  });

  it("blocks trailing-slash admin route bypasses for regular users", async () => {
    mockGetToken.mockResolvedValue({ role: "USER", sessionid: "sid" });

    const res = (await proxy(
      makeProxyReq("/api/banner/", "DELETE"),
    )) as unknown as { status: number };

    expect(res.status).toBe(403);
  });
});

describe("in-handler requireAdmin() enforcement on admin API routes", () => {
  const adminHandlers: Array<[string, () => Promise<Response>]> = [
    ["POST /api/products/variant", () => variantRoute.POST(makeApiReq())],
    ["PUT /api/products/variant", () => variantRoute.PUT(makeApiReq())],
    ["DELETE /api/products/variant", () => variantRoute.DELETE(makeApiReq())],
    ["GET /api/products/variant/template", () => variantTemplateRoute.GET(makeApiReq())],
    ["PUT /api/products/variant/template", () => variantTemplateRoute.PUT(makeApiReq())],
    ["DELETE /api/products/variant/template", () => variantTemplateRoute.DELETE(makeApiReq())],
    ["PUT /api/promotion/check", () => promotionCheckRoute.PUT()],
    ["GET /api/promotion", () => promotionRoute.GET(makeApiReq())],
    ["POST /api/promotion", () => promotionRoute.POST(makeApiReq())],
    ["PUT /api/promotion", () => promotionRoute.PUT(makeApiReq())],
    ["DELETE /api/promotion", () => promotionRoute.DELETE(makeApiReq())],
    ["GET /api/banner", () => bannerRoute.GET(makeApiReq())],
    ["POST /api/banner", () => bannerRoute.POST(makeApiReq())],
    ["PUT /api/banner", () => bannerRoute.PUT(makeApiReq())],
    ["DELETE /api/banner", () => bannerRoute.DELETE(makeApiReq())],
    ["POST /api/categories", () => categoriesRoute.POST(makeApiReq())],
    ["PUT /api/categories", () => categoriesRoute.PUT(makeApiReq())],
    ["DELETE /api/categories", () => categoriesRoute.DELETE(makeApiReq())],
    ["GET /api/home", () => homeRoute.GET(makeApiReq())],
    ["PUT /api/home", () => homeRoute.PUT(makeApiReq())],
    ["DELETE /api/home", () => homeRoute.DELETE(makeApiReq())],
    ["GET /api/home/banner", () => homeBannerRoute.GET(makeApiReq())],
    ["GET /api/home/product", () => homeProductRoute.GET(makeApiReq())],
    ["DELETE /api/image", () => imageRoute.DELETE(makeApiReq())],
    ["PUT /api/policy", () => policyRoute.PUT(makeApiReq())],
    ["GET /api/products/crud", () => productsCrudRoute.GET()],
    ["POST /api/products/crud", () => productsCrudRoute.POST(makeApiReq())],
    ["PUT /api/products/crud", () => productsCrudRoute.PUT(makeApiReq())],
    ["DELETE /api/products/crud", () => productsCrudRoute.DELETE(makeApiReq())],
    ["POST /api/products/cover", () => productsCoverRoute.POST(makeApiReq())],
    ["DELETE /api/products/cover", () => productsCoverRoute.DELETE(makeApiReq())],
  ];

  it.each(adminHandlers)(
    "%s returns 403 when requireAdmin() returns null",
    async (_label, invoke) => {
      mockRequireAdmin.mockResolvedValue(null);
      const res = await invoke();
      expect(res.status).toBe(403);
    },
  );
});
