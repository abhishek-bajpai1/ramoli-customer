import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { sendError } from "../utils/http";

export const ADMIN_SESSION_COOKIE = "ramoli_admin_session";
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

function getAdminSecret(): string {
  const base =
    process.env.SESSION_SECRET?.trim() ||
    "ramoli-finance-dev-session-secret-change-in-production-2026";
  return `${base}:admin`;
}

interface AdminSessionPayload {
  email: string;
  role: "ADMIN";
  iat: number;
  exp: number;
}

function signAdmin(data: string): string {
  return crypto
    .createHmac("sha256", getAdminSecret())
    .update(data)
    .digest("base64url");
}

export function createAdminSessionToken(email: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    email,
    role: "ADMIN",
    iat: now,
    exp: now + ADMIN_SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString(
    "base64url"
  );
  return `${encoded}.${signAdmin(encoded)}`;
}

export function verifyAdminSessionToken(
  token: string
): AdminSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  const expected = signAdmin(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf-8")
    ) as AdminSessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (payload.role !== "ADMIN" || !payload.email || payload.exp < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function setAdminSessionCookie(res: Response, email: string): void {
  const token = createAdminSessionToken(email);
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS * 1000,
  });
}

export function clearAdminSessionCookie(res: Response): void {
  res.clearCookie(ADMIN_SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

export function verifyAdminCredentials(
  emailInput: string,
  passwordInput: string
): boolean {
  const expectedEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const expectedPassword = process.env.ADMIN_PASSWORD?.trim();
  if (!expectedEmail || !expectedPassword) {
    return false;
  }

  const emailA = Buffer.from(emailInput.trim().toLowerCase());
  const emailB = Buffer.from(expectedEmail);
  const passA = Buffer.from(passwordInput);
  const passB = Buffer.from(expectedPassword);

  const emailMatch =
    emailA.length === emailB.length && crypto.timingSafeEqual(emailA, emailB);
  const passMatch =
    passA.length === passB.length && crypto.timingSafeEqual(passA, passB);

  return emailMatch && passMatch;
}

export interface AdminRequest extends Request {
  adminEmail?: string;
}

export function requireAdminAuth(
  req: AdminRequest,
  res: Response,
  next: NextFunction
): void {
  const raw = req.cookies?.[ADMIN_SESSION_COOKIE];
  if (!raw || typeof raw !== "string") {
    sendError(res, "ADMIN_UNAUTHORIZED", "Admin sign-in required.", 401);
    return;
  }
  const payload = verifyAdminSessionToken(raw);
  if (!payload) {
    sendError(
      res,
      "ADMIN_SESSION_EXPIRED",
      "Admin session expired. Please sign in again.",
      401
    );
    return;
  }
  req.adminEmail = payload.email;
  next();
}
