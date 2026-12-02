"use client";

import { logEvent } from "firebase/analytics";
import { getFirebaseAnalytics } from "@/lib/firebase/client";

type AllowedEventName =
  | "landing_viewed"
  | "apply_now_clicked"
  | "registration_started"
  | "otp_requested"
  | "otp_verified"
  | "registration_completed"
  | "application_started"
  | "wizard_step_viewed"
  | "wizard_step_saved"
  | "wizard_validation_error"
  | "verification_initiated"
  | "document_upload_succeeded"
  | "document_upload_failed"
  | "application_submitted"
  | "tracking_viewed"
  | "support_clicked";

type SafeParamValue = string | number | boolean;

const BLOCKED_KEY_PATTERN =
  /(pan|aadhaar|aadhar|account|ifsc|income|emi|otp|mobile|phone|email|name|address|dob|birth|file|token|secret)/i;

export async function trackEvent(
  eventName: AllowedEventName,
  params?: Record<string, SafeParamValue>
): Promise<void> {
  if (typeof window === "undefined") return;

  const safeParams: Record<string, SafeParamValue> = {};
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (!BLOCKED_KEY_PATTERN.test(key)) {
        safeParams[key] = value;
      }
    }
  }

  try {
    const analytics = await getFirebaseAnalytics();
    if (analytics) {
      logEvent(analytics, eventName, safeParams);
    }
  } catch {
    // Analytics must never block customer flows
  }
}
