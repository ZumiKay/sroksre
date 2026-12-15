jest.mock("@/src/lib/session", () => ({
  getUser: jest.fn(),
}));

jest.mock("@/src/lib/prisma", () => ({
  __esModule: true,
  default: {
    usersession: {
      findMany: jest.fn(),
    },
  },
}));

import Prisma from "@/src/lib/prisma";
import { getUser } from "@/src/lib/session";
import { hashToken } from "@/src/lib/userlib";
import { GET } from "@/src/app/api/auth/sessions/route";

const mockGetUser = getUser as jest.Mock;
const mockFindMany = Prisma.usersession.findMany as unknown as jest.Mock;

beforeEach(() => {
  jest.resetAllMocks();
});

describe("GET /api/auth/sessions", () => {
  it("filters revoked: false and strips refresh_token_hash from response", async () => {
    const rawSessionId = "live-session-token";
    const currentHash = hashToken(rawSessionId);

    mockGetUser.mockResolvedValue({ userId: 7, sessionid: rawSessionId });
    mockFindMany.mockResolvedValue([
      {
        sessionid: "uuid-1",
        refresh_token_hash: currentHash,
        device: "Chrome on macOS",
        userAgent: "Mozilla/5.0",
        ipAddress: "127.0.0.1",
        createdAt: new Date("2026-01-01"),
        lastUsed: new Date("2026-01-02"),
        expireAt: new Date("2026-01-08"),
      },
      {
        sessionid: "uuid-2",
        refresh_token_hash: "other-secret-hash",
        device: "Safari on iOS",
        userAgent: "Mozilla/5.0",
        ipAddress: "10.0.0.1",
        createdAt: new Date("2026-01-01"),
        lastUsed: new Date("2026-01-01"),
        expireAt: new Date("2026-01-08"),
      },
    ]);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 7,
          revoked: false,
        }),
      }),
    );
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions[0].isCurrent).toBe(true);
    expect(body.sessions[1].isCurrent).toBe(false);
    expect(body.sessions[0]).not.toHaveProperty("refresh_token_hash");
    expect(body.sessions[1]).not.toHaveProperty("refresh_token_hash");
  });
});
