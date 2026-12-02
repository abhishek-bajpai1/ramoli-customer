import type { NextFunction, Request, Response } from "express";
import { sendError } from "../utils/http";

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Checks rate limit via Upstash Redis REST API when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are configured. Returns null if Upstash is not configured
 * or unreachable, allowing graceful fallback to in-memory limiting.
 */
async function checkUpstashRateLimit(
  key: string,
  windowMs: number,
  maxRequests: number
): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const endpoint = `${url.replace(/\/$/, "")}/pipeline`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["PTTL", key],
      ]),
    });

    if (!res.ok) return null;
    const results = (await res.json()) as { result?: number }[];
    const count = Number(results?.[0]?.result ?? 1);
    let pttl = Number(results?.[1]?.result ?? -1);

    if (count === 1 || pttl < 0) {
      await fetch(`${url.replace(/\/$/, "")}/pexpire/${encodeURIComponent(key)}/${windowMs}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      pttl = windowMs;
    }

    if (count > maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    return null;
  }
}

/**
 * Distributed Upstash Redis rate limiter with automatic in-memory fallback.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, Bucket>();

  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `ramoli:rl:${req.baseUrl}:${ip}`;

    const redisCheck = await checkUpstashRateLimit(
      key,
      options.windowMs,
      options.maxRequests
    );
    if (redisCheck) {
      if (!redisCheck.allowed) {
        res.setHeader("Retry-After", String(redisCheck.retryAfterSeconds));
        sendError(res, "RATE_LIMITED", options.message, 429);
        return;
      }
      next();
      return;
    }

    // Local / fallback sliding-window bucket
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfter = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfter));
      sendError(res, "RATE_LIMITED", options.message, 429);
      return;
    }

    existing.count += 1;
    next();
  };
}

/**
 * CSRF defense-in-depth: verifies Origin header on mutating cookie-authenticated requests.
 */
export function verifyOriginOnMutations(allowedOrigins: string[]) {
  const allowedSet = new Set(allowedOrigins.map((o) => o.replace(/\/$/, "")));

  return (req: Request, res: Response, next: NextFunction): void => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      next();
      return;
    }

    const origin = req.headers.origin;
    if (origin) {
      const normalized = origin.replace(/\/$/, "");
      const isVercelPreview =
        normalized.startsWith("https://") && normalized.endsWith(".vercel.app");
      if (!allowedSet.has(normalized) && !isVercelPreview) {
        sendError(
          res,
          "FORBIDDEN_ORIGIN",
          "Request origin is not permitted.",
          403
        );
        return;
      }
    }

    next();
  };
}
