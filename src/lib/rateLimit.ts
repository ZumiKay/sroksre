import Prisma from "./prisma";

export interface RateLimitOptions {
  maxAttempts: number;
  windowMinutes: number;
  lockMinutes?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMinutes?: number;
}

export function getClientIp(
  headersLike?: { get(name: string): string | null } | null,
): string {
  if (!headersLike) return "unknown";
  const forwarded = headersLike.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headersLike.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export function clampPageLimit(
  raw: unknown,
  defaultLimit = 10,
  maxLimit = 100,
): number {
  const parsed = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(Math.floor(parsed), maxLimit);
}

/**
 * Postgres-backed rate limiter reusing the LoginAttempt table with prefixed
 * identifiers (`rl:<scope>:<key>`) so it works across serverless instances
 * without extra infrastructure or schema migrations.
 */
export async function consumeRateLimit(
  scope: string,
  key: string,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  const identifier = `rl:${scope}:${key.trim().toLowerCase() || "unknown"}`;
  const now = new Date();
  const windowMs = options.windowMinutes * 60 * 1000;
  const lockMinutes = options.lockMinutes ?? options.windowMinutes;

  try {
    if (!Prisma?.loginAttempt?.findUnique) {
      return { allowed: true };
    }

    const existing = await Prisma.loginAttempt.findUnique({
      where: { identifier },
    });

    if (
      existing?.isLocked &&
      existing.lockedUntil &&
      existing.lockedUntil > now
    ) {
      const retryAfterMinutes = Math.max(
        1,
        Math.ceil((existing.lockedUntil.getTime() - now.getTime()) / 60000),
      );
      return { allowed: false, retryAfterMinutes };
    }

    const windowStart = new Date(now.getTime() - windowMs);
    const shouldReset =
      !existing ||
      existing.lastAttemptAt < windowStart ||
      (existing.isLocked &&
        existing.lockedUntil &&
        existing.lockedUntil <= now);

    const nextAttempts = shouldReset ? 1 : existing.failedAttempts + 1;
    const isNowOverLimit = nextAttempts > options.maxAttempts;
    const lockedUntil = isNowOverLimit
      ? new Date(now.getTime() + lockMinutes * 60 * 1000)
      : null;

    await Prisma.loginAttempt.upsert({
      where: { identifier },
      create: {
        identifier,
        failedAttempts: 1,
        isLocked: options.maxAttempts <= 0,
        lockedUntil:
          options.maxAttempts <= 0
            ? new Date(now.getTime() + lockMinutes * 60 * 1000)
            : null,
        lastAttemptAt: now,
      },
      update: {
        failedAttempts: nextAttempts,
        isLocked: isNowOverLimit,
        lockedUntil,
        lastAttemptAt: now,
      },
    });

    if (isNowOverLimit) {
      return { allowed: false, retryAfterMinutes: lockMinutes };
    }

    return { allowed: true };
  } catch (error) {
    console.error("[RateLimit] check failed:", error);
    return { allowed: true };
  }
}
