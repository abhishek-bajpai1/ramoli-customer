import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { sendError } from "../utils/http";

export const SESSION_COOKIE_NAME = "ramoli_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

const DEV_FALLBACK_SECRET =
  "ramoli-finance-dev-session-secret-change-in-production-2026";

function getSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (
    process.env.NODE_ENV === "production" &&
    (!configured || configured === DEV_FALLBACK_SECRET || configured.length < 32)
  ) {
    throw new Error(
      "SESSION_SECRET must be set to a strong 32+ character secret in production."
    );
  }
  return configured || DEV_FALLBACK_SECRET;
}

interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;

}

function sign(data: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(data)
    .digest("base64url");
}

export function createSessionToken(customerId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: customerId,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  return `${encoded}.${sign(encoded)}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = sign(encoded);

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, customerId: string): void {
  const token = createSessionToken(customerId);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function hashOtp(mobile: string, otp: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`${mobile}:${otp}`)
    .digest("hex");
}

export interface AuthenticatedRequest extends Request {
  customerId?: string;
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const raw = req.cookies?.[SESSION_COOKIE_NAME];
  if (!raw || typeof raw !== "string") {
    sendError(res, "UNAUTHORIZED", "Please sign in to continue.", 401);
    return;
  }
  const payload = verifySessionToken(raw);
  if (!payload) {
    sendError(
      res,
      "SESSION_EXPIRED",
      "Your session has expired. Please sign in again.",
      401
    );
    return;
  }
  req.customerId = payload.sub;
  next();
}
