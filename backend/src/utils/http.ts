import crypto from "crypto";
import type { Response } from "express";

export function makeCorrelationId(): string {
  return `rml-${crypto.randomBytes(6).toString("hex")}`;
}

export function sendOk<T>(res: Response, data: T, status = 200): void {
  const correlationId = makeCorrelationId();
  res.setHeader("x-correlation-id", correlationId);
  res.status(status).json({ ok: true, correlationId, data });
}

export function sendError(
  res: Response,
  code: string,
  message: string,
  status = 400,
  fieldErrors?: Record<string, string>
): void {
  const correlationId = makeCorrelationId();
  res.setHeader("x-correlation-id", correlationId);
  res.status(status).json({
    ok: false,
    correlationId,
    error: { code, message, fieldErrors },
  });
}
