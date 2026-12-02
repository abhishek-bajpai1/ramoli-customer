import crypto from "crypto";
import { Router } from "express";
import { repository } from "../db/repository";
import {
  type AuthenticatedRequest,
  clearSessionCookie,
  hashOtp,
  requireAuth,
  setSessionCookie,
} from "../middleware/auth";
import { recordAuditEvent } from "../services/audit";
import { verifyRecaptchaToken } from "../services/recaptcha";
import { sendError, sendOk } from "../utils/http";
import {
  maskMobile,
  otpRequestSchema,
  otpVerifySchema,
} from "../validation/schemas";

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;

export const authRouter = Router();

authRouter.post("/otp/request", async (req, res) => {
  try {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        fieldErrors[String(issue.path[0] ?? "mobile")] = issue.message;
      }
      sendError(
        res,
        "VALIDATION_ERROR",
        "Please check the mobile number and terms acknowledgement.",
        400,
        fieldErrors
      );
      return;
    }

    const { mobile } = parsed.data;
    const recaptchaToken =
      typeof req.body?.recaptchaToken === "string"
        ? req.body.recaptchaToken
        : undefined;
    const captchaCheck = await verifyRecaptchaToken(recaptchaToken, req.ip);
    if (!captchaCheck.allowed) {
      sendError(
        res,
        "RECAPTCHA_FAILED",
        captchaCheck.reason || "Bot security check failed. Please try again.",
        403
      );
      return;
    }

    const now = Date.now();
    const existing = await repository.findLatestOtp(mobile);
    if (existing) {
      const resendAt = new Date(existing.resendAvailableAt).getTime();
      if (resendAt > now) {
        const retryAfterSeconds = Math.ceil((resendAt - now) / 1000);
        sendError(
          res,
          "OTP_COOLDOWN",
          `Please wait ${retryAfterSeconds} seconds before requesting a new OTP.`,
          429
        );
        return;
      }
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = hashOtp(mobile, otp);
    await repository.createOtp({
      mobile,
      otpHash,
      expiresAt: new Date(now + OTP_EXPIRY_MS),
      resendAvailableAt: new Date(now + RESEND_COOLDOWN_MS),
    });

    void recordAuditEvent({
      event: "AUTH_OTP_REQUESTED",
      req,
      metadata: { recaptchaScore: captchaCheck.score ?? null },
    });

    sendOk(res, {
      maskedMobile: maskMobile(mobile),
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      resendCooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
      ...(process.env.NODE_ENV !== "production" ? { devPreviewOtp: otp } : {}),
    });
  } catch {
    sendError(
      res,
      "OTP_REQUEST_FAILED",
      "We could not send an OTP right now. Please try again shortly.",
      500
    );
  }
});

authRouter.post("/otp/verify", async (req, res) => {
  try {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, "VALIDATION_ERROR", "Enter a valid 6-digit OTP.", 400, {
        otp: parsed.error.issues[0]?.message ?? "Invalid OTP format.",
      });
      return;
    }

    const { mobile, otp } = parsed.data;
    const challenge = await repository.findLatestOtp(mobile);
    if (!challenge || challenge.consumed) {
      sendError(
        res,
        "OTP_INVALID",
        "This OTP is invalid or has expired. Please request a new OTP.",
        400
      );
      return;
    }

    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      await repository.updateOtp(challenge.id, { consumed: true });
      sendError(
        res,
        "OTP_EXPIRED",
        "Your OTP has expired. Please request a new OTP to continue.",
        400
      );
      return;
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      await repository.updateOtp(challenge.id, { consumed: true });
      sendError(
        res,
        "OTP_MAX_ATTEMPTS",
        "Too many incorrect attempts. Please request a new OTP.",
        429
      );
      return;
    }

    const expectedHash = hashOtp(mobile, otp);
    const valid = crypto.timingSafeEqual(
      Buffer.from(challenge.otpHash),
      Buffer.from(expectedHash)
    );

    if (!valid) {
      const nextAttempts = challenge.attempts + 1;
      await repository.updateOtp(challenge.id, {
        attempts: nextAttempts,
        consumed: nextAttempts >= challenge.maxAttempts,
      });
      const remaining = Math.max(0, challenge.maxAttempts - nextAttempts);
      sendError(
        res,
        "OTP_MISMATCH",
        remaining > 0
          ? `The OTP entered is incorrect. ${remaining} attempt(s) remaining.`
          : "Too many incorrect attempts. Please request a new OTP.",
        400
      );
      return;
    }

    await repository.updateOtp(challenge.id, { consumed: true });
    const { customer, isNew } = await repository.findOrCreateCustomerByMobile(
      mobile
    );
    setSessionCookie(res, customer.id);

    void recordAuditEvent({
      event: "AUTH_OTP_VERIFIED",
      req,
      customerId: customer.id,
      metadata: { isNewCustomer: isNew },
    });

    if (isNew) {
      await repository.createNotification({
        customerId: customer.id,
        title: "Welcome to Ramoli Finance",
        message:
          "Your customer portal account is active. You can start your Personal Loan application anytime and save drafts as you go.",
        category: "GENERAL",
        actionUrl: "/apply",
      });
    }

    sendOk(res, {
      customer,
      isNewCustomer: isNew,
      requiresBasicProfile: !customer.fullName || !customer.email,
    });
  } catch {
    sendError(
      res,
      "OTP_VERIFY_FAILED",
      "Unable to verify OTP right now. Please try again.",
      500
    );
  }
});

authRouter.post("/google", async (req, res) => {
  try {
    const idToken =
      typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";
    if (!idToken) {
      sendError(res, "VALIDATION_ERROR", "Missing Google sign-in token.", 400);
      return;
    }

    const firebaseApiKey =
      process.env.FIREBASE_WEB_API_KEY ||
      "AIzaSyBqRQfYeNkErMnxXIuWi4tacPj2zcl7dYc";

    // Authoritative server-side verification via Firebase Identity Toolkit
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      sendError(
        res,
        "GOOGLE_AUTH_INVALID",
        "Could not verify your Google sign-in session. Please try again.",
        401
      );
      return;
    }

    const lookupData = (await lookupRes.json()) as {
      users?: {
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }[];
    };
    const fbUser = lookupData.users?.[0];
    if (!fbUser?.localId || !fbUser?.email) {
      sendError(
        res,
        "GOOGLE_AUTH_INCOMPLETE",
        "Google account email could not be verified.",
        401
      );
      return;
    }

    const { customer, isNew } = await repository.findOrCreateCustomerByGoogle({
      firebaseUid: fbUser.localId,
      email: fbUser.email,
      fullName: fbUser.displayName,
    });

    setSessionCookie(res, customer.id);

    void recordAuditEvent({
      event: "AUTH_GOOGLE_SIGNED_IN",
      req,
      customerId: customer.id,
      metadata: { isNewCustomer: isNew },
    });

    if (isNew) {
      await repository.createNotification({
        customerId: customer.id,
        title: "Welcome to Ramoli Finance",
        message:
          "Your Google account is connected to the Ramoli Finance Customer Portal. You can start your Personal Loan application anytime.",
        category: "GENERAL",
        actionUrl: "/apply",
      });
    }

    sendOk(res, {
      customer,
      isNewCustomer: isNew,
      requiresBasicProfile: !customer.fullName || !customer.email,
    });
  } catch {
    sendError(
      res,
      "GOOGLE_AUTH_FAILED",
      "Unable to sign in with Google right now. Please try again.",
      500
    );
  }
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  sendOk(res, { loggedOut: true });
});

authRouter.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  const customer = await repository.getCustomerById(req.customerId!);
  if (!customer) {
    sendError(res, "UNAUTHORIZED", "Session is no longer valid.", 401);
    return;
  }
  sendOk(res, {
    customer,
    requiresBasicProfile: !customer.fullName || !customer.email,
  });
});
