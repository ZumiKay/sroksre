jest.mock("next/headers", () => ({
  headers: jest.fn(),
}));
jest.mock("next/cache", () => ({
  revalidateTag: jest.fn(),
  revalidatePath: jest.fn(),
}));
jest.mock("@/src/lib/prisma", () => ({
  __esModule: true,
  default: {
    loginAttempt: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    usersession: {
      deleteMany: jest.fn(),
    },
    notification: {
      createMany: jest.fn(),
    },
    policy: {
      findUnique: jest.fn(),
    },
  },
}));
jest.mock("../../lib/prisma", () => jest.requireMock("@/src/lib/prisma"));
jest.mock("@/src/lib/session", () => ({
  getUser: jest.fn(),
  requireAdmin: jest.fn(),
}));
jest.mock("@/src/lib/turnstile", () => ({
  verifyTurnstile: jest.fn(),
}));
jest.mock("@/src/lib/email", () => ({
  ...jest.requireActual("@/src/lib/email"),
  handleEmail: jest.fn(),
}));
jest.mock("@/src/lib/socketAuth", () => ({
  pushAdminNotification: jest.fn().mockResolvedValue(undefined),
}));

import { headers } from "next/headers";
import Prisma from "@/src/lib/prisma";
import { getUser } from "@/src/lib/session";
import { verifyTurnstile } from "@/src/lib/turnstile";
import { handleEmail } from "@/src/lib/email";
import {
  clampPageLimit,
  consumeRateLimit,
  getClientIp,
} from "@/src/lib/rateLimit";
import { generateRandomPassword } from "@/src/lib/utilities";
import { handleCheckandRegisterUser } from "@/src/lib/userlib";
import { clearPaypalTokenCache, generateAccessToken } from "@/src/lib/paypal";
import { SendInquiry } from "@/src/app/contact/action";
import { getPolicyById } from "@/src/app/privacyandpolicy/action";
import { SaveNotification } from "@/src/lib/notification";
import { Editprofileaction } from "@/src/app/dashboard/action";
import bcrypt from "bcryptjs";

const db = Prisma as unknown as {
  loginAttempt: { findUnique: jest.Mock; upsert: jest.Mock };
  user: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  usersession: { deleteMany: jest.Mock };
  notification: { createMany: jest.Mock };
  policy: { findUnique: jest.Mock };
};

beforeEach(() => {
  jest.resetAllMocks();
  clearPaypalTokenCache();
  (headers as jest.Mock).mockResolvedValue(
    new Headers({ "x-forwarded-for": "203.0.113.5" }),
  );
});

describe("Group 5 — Rate limiting, OAuth & Validation", () => {
  it("extracts client IP from x-forwarded-for and clamps page limits", () => {
    expect(getClientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("1.2.3.4");
    expect(getClientIp(new Headers({ "x-real-ip": "9.8.7.6" }))).toBe("9.8.7.6");
    expect(clampPageLimit("500", 10, 100)).toBe(100);
    expect(clampPageLimit("-5", 10, 100)).toBe(10);
    expect(clampPageLimit("25", 10, 100)).toBe(25);
  });

  it("consumeRateLimit blocks once maxAttempts is exceeded", async () => {
    db.loginAttempt.findUnique.mockResolvedValue({
      identifier: "rl:vfy:203.0.113.5",
      failedAttempts: 10,
      isLocked: false,
      lockedUntil: null,
      lastAttemptAt: new Date(),
    });
    db.loginAttempt.upsert.mockResolvedValue({});

    const res = await consumeRateLimit("vfy", "203.0.113.5", {
      maxAttempts: 10,
      windowMinutes: 15,
    });

    expect(res.allowed).toBe(false);
    expect(res.retryAfterMinutes).toBe(15);
  });

  it("generateRandomPassword produces 16-character passwords", () => {
    const p1 = generateRandomPassword();
    const p2 = generateRandomPassword();
    expect(p1).toHaveLength(16);
    expect(p1).not.toBe(p2);
  });

  it("handleCheckandRegisterUser blocks silent OAuth linking onto password accounts", async () => {
    db.user.findUnique.mockResolvedValue({
      id: 4,
      role: "USER",
      email: "user@example.com",
      oauthId: null,
      type: null,
    });

    const res = await handleCheckandRegisterUser({
      data: {
        firstname: "Alice",
        email: "USER@example.com",
        password: "StrongPassword1!",
        type: "google",
        oauthId: "google-123",
      },
    });

    expect(res.success).toBe(false);
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it("Editprofileaction enforces password policy and removes global name uniqueness check", async () => {
    (getUser as jest.Mock).mockResolvedValue({ userId: 5 });
    db.user.findUnique.mockResolvedValue({
      id: 5,
      password: bcrypt.hashSync("OldPass1!", 4),
    });

    const weakForm = new FormData();
    weakForm.set(
      "password",
      JSON.stringify({ oldpassword: "OldPass1!", newpassword: "weak" }),
    );
    const weakRes = await Editprofileaction(weakForm, "password");
    expect(weakRes.success).toBe(false);
    expect(db.user.update).not.toHaveBeenCalled();

    const nameForm = new FormData();
    nameForm.set(
      "name",
      JSON.stringify({ firstname: "John", lastname: "Smith" }),
    );
    db.user.update.mockResolvedValue({});
    const nameRes = await Editprofileaction(nameForm, "name");
    expect(nameRes.success).toBe(true);
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { firstname: "John", lastname: "Smith" },
    });
  });
});

describe("Group 6 — PayPal token caching & Contact Form", () => {
  it("caches PayPal access token when expires_in > 60", async () => {
    process.env.PAYPAL_BASE = "https://api-m.sandbox.paypal.com";
    process.env.NEXT_PUBLIC_PAYPAL_ID = "cid";
    process.env.PAYPAL_KEY = "csec";
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ access_token: "cached-tok", expires_in: 3600 }),
    });
    global.fetch = mockFetch as unknown as typeof fetch;

    const t1 = await generateAccessToken();
    const t2 = await generateAccessToken();

    expect(t1).toBe("cached-tok");
    expect(t2).toBe("cached-tok");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("SendInquiry requires Turnstile and passes replyTo on success", async () => {
    db.loginAttempt.findUnique.mockResolvedValue(null);
    db.loginAttempt.upsert.mockResolvedValue({});
    (verifyTurnstile as jest.Mock).mockResolvedValue({ success: false });

    const failRes = await SendInquiry({
      fullname: "Jane Doe",
      email: "jane@example.com",
      subject: "Order help",
      message: "Need help with my order",
      captcha: "bad",
    });
    expect(failRes.success).toBe(false);
    expect(handleEmail).not.toHaveBeenCalled();

    (verifyTurnstile as jest.Mock).mockResolvedValue({ success: true });
    (handleEmail as jest.Mock).mockResolvedValue({ success: true });

    const okRes = await SendInquiry({
      fullname: "Jane Doe",
      email: "jane@example.com",
      subject: "Order help",
      message: "Need help with my order",
      orderid: "SSC12345678",
      captcha: "good",
    });
    expect(okRes.success).toBe(true);
    expect(handleEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        replyTo: "jane@example.com",
      }),
    );
  });
});

describe("Group 7 — Policy null safety & Multi-admin notifications", () => {
  it("getPolicyById returns null instead of a truthy object when policy is missing", async () => {
    db.policy.findUnique.mockResolvedValue(null);

    const res = await getPolicyById(999);

    expect(res).toBeNull();
  });

  it("SaveNotification persists notifications for all ADMIN accounts", async () => {
    db.user.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    db.notification.createMany.mockResolvedValue({ count: 2 });

    const res = await SaveNotification({
      type: "order",
      content: "New order #SSC1",
      link: "/dashboard/order?q=SSC1",
      checked: false,
    });

    expect(res.success).toBe(true);
    expect(db.notification.createMany).toHaveBeenCalledWith({
      data: [
        {
          type: "order",
          content: "New order #SSC1",
          userid: 1,
          link: "/dashboard/order?q=SSC1",
        },
        {
          type: "order",
          content: "New order #SSC1",
          userid: 2,
          link: "/dashboard/order?q=SSC1",
        },
      ],
    });
  });
});
