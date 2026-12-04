import type { Request } from "express";
import { AuditLogModel } from "../db/models";
import { connectMongo } from "../db/mongodb";

export type AuditEventType =
  | "AUTH_OTP_REQUESTED"
  | "AUTH_OTP_VERIFIED"
  | "AUTH_GOOGLE_SIGNED_IN"
  | "AUTH_LOGOUT"
  | "APPLICATION_CREATED"
  | "DOCUMENT_UPLOADED"
  | "DOCUMENT_REMOVED"
  | "DOCUMENT_FRAUD_FLAGGED"
  | "EKYC_VERIFIED"
  | "CONSENTS_RECORDED"
  | "APPLICATION_SUBMITTED"
  | "ADMIN_LOGIN"
  | "ADMIN_DOC_REVIEWED"
  | "ADMIN_STATUS_UPDATED"
  | "ADMIN_CIBIL_CHECKED"
  | "ADMIN_COMPLIANCE_UPDATED";

const BLOCKED_META_KEY =
  /(pan|aadhaar|aadhar|account|otp|mobile|phone|email|password|secret|token|base64)/i;

export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (!BLOCKED_META_KEY.test(k)) {
      clean[k] = v;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Writes an immutable, PII-safe audit entry to MongoDB (`auditlogs` collection)
 * for RBI / NBFC compliance (consent evidence, auth milestones, submission trail).
 */
export async function recordAuditEvent(input: {
  event: AuditEventType;
  req?: Request;
  customerId?: string;
  applicationId?: string;
  applicationRef?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const mongo = await connectMongo();
    if (!mongo) return;

    const ipAddress =
      input.req?.ip || input.req?.socket?.remoteAddress || undefined;
    const userAgent = input.req?.headers["user-agent"]?.slice(0, 200);

    await AuditLogModel.create({
      event: input.event,
      customerId: input.customerId,
      applicationId: input.applicationId,
      applicationRef: input.applicationRef,
      ipAddress,
      userAgent,
      metadata: sanitizeAuditMetadata(input.metadata),
    });
  } catch (err) {
    console.warn("[Ramoli Audit] Log skipped:", (err as Error).message);
  }
}
