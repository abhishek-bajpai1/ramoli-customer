import type { NextFunction, Request, Response } from "express";
import { sendError } from "../utils/http";

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory sliding-window IP rate limiter (defense against OTP flooding & API abuse).
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${req.baseUrl}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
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
