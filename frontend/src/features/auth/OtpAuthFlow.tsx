"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { FieldWrapper, inputClassName } from "@/components/forms/Field";
import { AlertBanner } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import {
  consumeGoogleRedirectResult,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from "@/lib/firebase/client";
import { RecaptchaV2Widget } from "@/lib/security/recaptcha";
import type { CustomerProfile } from "@/types/portal";

type Step = "MOBILE" | "OTP" | "PROFILE";

export function OtpAuthFlow({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("MOBILE");
  const [mobile, setMobile] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otp, setOtp] = useState("");
  const [maskedMobile, setMaskedMobile] = useState("");
  const [devPreviewOtp, setDevPreviewOtp] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [recaptchaReset, setRecaptchaReset] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    void trackEvent("registration_started", { flow: mode });
  }, [mode]);

  async function finalizeGoogleToken(result: {
    idToken: string;
    email: string | null;
    displayName: string | null;
  }) {
    const data = await apiFetch<{
      customer: CustomerProfile;
      isNewCustomer: boolean;
      requiresBasicProfile: boolean;
    }>("/api/v1/auth/google", {
      method: "POST",
      body: JSON.stringify({ idToken: result.idToken }),
    });
    void trackEvent("registration_completed", { flow: `${mode}_google` });

    if (data.requiresBasicProfile) {
      setFullName(data.customer.fullName ?? result.displayName ?? "");
      setEmail(data.customer.email ?? result.email ?? "");
      setStep("PROFILE");
    } else {
      router.push(mode === "register" ? "/apply" : "/dashboard");
      router.refresh();
    }
  }

  useEffect(() => {
    let active = true;
    consumeGoogleRedirectResult()
      .then(async (res) => {
        if (!active || !res) return;
        setGoogleLoading(true);
        try {
          await finalizeGoogleToken(res);
        } catch (err) {
          if (active) {
            setErrorMessage(
              err instanceof Error
                ? err.message
                : "Could not complete Google Sign-In."
            );
          }
        } finally {
          if (active) setGoogleLoading(false);
        }
      })
      .catch(() => {
        // ignore no-redirect state
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleGoogleSignIn() {
    setErrorMessage(null);
    setFieldErrors({});
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      await finalizeGoogleToken(result);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      if (
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request"
      ) {
        // user closed popup voluntarily
      } else if (code === "auth/popup-blocked") {
        await signInWithGoogleRedirect();
        return;
      } else if (code === "auth/operation-not-allowed") {
        setErrorMessage(
          "Google Sign-In is not enabled in Firebase Console yet. Enable Google provider under Authentication → Sign-in method."
        );
      } else if (code === "auth/unauthorized-domain") {
        setErrorMessage(
          "This domain is not authorized in Firebase Console. Add localhost under Authentication → Settings → Authorized domains."
        );
      } else if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          `Could not complete Google Sign-In${code ? ` (${code})` : ""}. Please try again or use mobile OTP.`
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const cleaned = mobile.replace(/\D/g, "");
    const localErrors: Record<string, string> = {};
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      localErrors.mobile =
        "Enter a valid 10-digit Indian mobile number starting with 6–9.";
    }
    if (!acceptedTerms) {
      localErrors.acceptedTerms =
        "Please acknowledge the Privacy Notice and Terms of Use to continue.";
    }
    if (!recaptchaToken) {
      localErrors.recaptcha =
        'Please complete the "I\'m not a robot" verification below.';
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch<{
        maskedMobile: string;
        resendCooldownSeconds: number;
        devPreviewOtp?: string;
      }>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({
          mobile: cleaned,
          acceptedTerms,
          recaptchaToken,
        }),
      });
      setMobile(cleaned);
      setMaskedMobile(data.maskedMobile);
      setCooldown(data.resendCooldownSeconds);
      setDevPreviewOtp(data.devPreviewOtp ?? null);
      setOtp("");
      setStep("OTP");
      void trackEvent("otp_requested", { flow: mode });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMessage("Could not send OTP right now. Please try again.");
      }
      setRecaptchaReset((n) => n + 1);
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (cooldown > 0 || loading) return;
    setErrorMessage(null);
    setLoading(true);
    try {
      const data = await apiFetch<{
        maskedMobile: string;
        resendCooldownSeconds: number;
        devPreviewOtp?: string;
      }>("/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ mobile, acceptedTerms: true }),
      });
      setCooldown(data.resendCooldownSeconds);
      setDevPreviewOtp(data.devPreviewOtp ?? null);
      setOtp("");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not resend OTP."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const cleanedOtp = otp.replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setFieldErrors({ otp: "Enter the 6-digit OTP sent to your mobile." });
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch<{
        customer: CustomerProfile;
        isNewCustomer: boolean;
        requiresBasicProfile: boolean;
      }>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ mobile, otp: cleanedOtp }),
      });
      void trackEvent("otp_verified", {
        is_new_customer: data.isNewCustomer,
      });

      if (data.requiresBasicProfile) {
        setFullName(data.customer.fullName ?? "");
        setEmail(data.customer.email ?? "");
        setStep("PROFILE");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMessage("OTP verification failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveBasicProfile(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      localErrors.fullName = "Enter your full legal name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      localErrors.email = "Enter a valid email address.";
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setLoading(true);
    try {
      await apiFetch("/api/v1/customer/profile", {
        method: "PATCH",
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
        }),
      });
      void trackEvent("registration_completed", { flow: mode });
      router.push(mode === "register" ? "/apply" : "/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMessage("Could not save profile details.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ramoli-grid-bg min-h-[calc(100vh-76px)] bg-gradient-to-br from-[#fffdf7] via-[#fffdf7] to-[#fef3c7]/55">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
        {/* Left Editorial Hero Column */}
        <div className="space-y-6 lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#d4a017]/35 bg-[#fef3c7]/75 px-4 py-1.5 text-xs font-semibold text-[#9a7009]">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-emerald-500"
            />
            Ramoli Finance &nbsp;|&nbsp; Personal Loan Customer Portal
          </span>

          <h1
            className="text-4xl font-bold tracking-tight text-[#141e30] sm:text-5xl lg:text-[54px] lg:leading-[1.08]"
            style={{
              fontFamily:
                "'Playfair Display', Georgia, 'Times New Roman', serif",
            }}
          >
            Your Trusted
            <br />
            Financial
            <br />
            Partner in India
          </h1>

          <p className="max-w-lg text-base leading-relaxed text-slate-600">
            Ramoli Finance offers fast, transparent, and flexible Personal Loan
            solutions for salaried and self-employed individuals. Complete your
            application in 3 quick steps and track every update live.
          </p>

          <ul className="space-y-3 text-sm font-medium text-slate-700">
            {[
              "Personal Loans from ₹50,000 to ₹25 Lakhs",
              "Fast 3-step digital onboarding with save & resume drafts",
              "Instant PAN & Aadhaar auto-fill with eKYC verification",
              "Transparent live application status tracking",
            ].map((point) => (
              <li key={point} className="flex items-center gap-2.5">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap gap-2.5 pt-1">
            {["Personal Loan", "Instant eKYC", "Optional Documents"].map(
              (tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-amber-200/90 bg-white/90 px-3.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs"
                >
                  {tag}
                </span>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/register"
              className="ramoli-btn-gold inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 text-sm font-semibold transition"
            >
              <span>Apply for Personal Loan</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/#faqs"
              className="inline-flex min-h-[46px] items-center rounded-xl border border-[#d4a017]/40 bg-[#fff8e1]/70 px-5 text-sm font-semibold text-[#9a7009] transition hover:border-[#d4a017] hover:bg-[#fff8e1]"
            >
              View Eligibility &amp; FAQs
            </Link>
          </div>
        </div>

        {/* Right Auth Card Column */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-amber-200/70 bg-white p-6 shadow-xl shadow-[#d4a017]/10 sm:p-8">
            {/* Sign In / Create Account tabs */}
            <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100/80 p-1">
              <Link
                href="/login"
                className={`flex min-h-[40px] items-center justify-center rounded-lg text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-[#141e30] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className={`flex min-h-[40px] items-center justify-center rounded-lg text-xs font-semibold transition ${
                  mode === "register"
                    ? "bg-[#141e30] text-white shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </Link>
            </div>

            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff8e1] text-[#b8860b]">
                {step === "MOBILE" ? (
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                ) : step === "OTP" ? (
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {step === "MOBILE"
                    ? mode === "register"
                      ? "Start Your Application"
                      : "Customer Portal Sign In"
                    : step === "OTP"
                      ? "Verify Mobile OTP"
                      : "Complete Basic Profile"}
                </h2>
                <p className="text-xs text-slate-600">
                  {step === "MOBILE"
                    ? "Sign in with mobile OTP or Google account"
                    : step === "OTP"
                      ? `Enter the 6-digit code sent to ${maskedMobile}`
                      : "Tell us how to address you and send updates"}
                </p>
              </div>
            </div>

        {errorMessage && (
          <div className="mb-5">
            <AlertBanner tone="error" message={errorMessage} />
          </div>
        )}

        {step === "MOBILE" && (
          <form onSubmit={handleRequestOtp} noValidate className="space-y-5">
            <FieldWrapper
              id="mobile"
              label="Mobile Number (India +91)"
              required
              hint="10-digit mobile number used for OTP and application updates."
              error={fieldErrors.mobile}
            >
              <div className="flex items-center">
                <span className="inline-flex min-h-[48px] items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3.5 text-sm font-semibold text-slate-600">
                  +91
                </span>
                <input
                  id="mobile"
                  name="mobile"
                  type="text"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  enterKeyHint="next"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, "").slice(0, 10));
                    if (fieldErrors.mobile) {
                      setFieldErrors((prev) => ({ ...prev, mobile: "" }));
                    }
                  }}
                  placeholder="9876543210"
                  aria-invalid={fieldErrors.mobile ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.mobile ? "mobile-error" : "mobile-hint"
                  }
                  className={`${inputClassName(Boolean(fieldErrors.mobile))} rounded-l-none`}
                  required
                />
              </div>
            </FieldWrapper>

            <div>
              <div className="flex items-start gap-3">
                <input
                  id="acceptedTerms"
                  name="acceptedTerms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    if (fieldErrors.acceptedTerms) {
                      setFieldErrors((prev) => ({ ...prev, acceptedTerms: "" }));
                    }
                  }}
                  aria-invalid={fieldErrors.acceptedTerms ? "true" : "false"}
                  className="mt-1 h-5 w-5 shrink-0 rounded border-slate-400"
                />
                <label
                  htmlFor="acceptedTerms"
                  className="text-xs leading-relaxed text-slate-700"
                >
                  I acknowledge the Ramoli Finance{" "}
                  <Link
                    href="/privacy"
                    className="font-semibold text-[#b8860b] underline"
                  >
                    Privacy Notice
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/terms"
                    className="font-semibold text-[#b8860b] underline"
                  >
                    Terms of Use
                  </Link>{" "}
                  and agree to receive a one-time verification code on this
                  mobile number.
                </label>
              </div>
              {fieldErrors.acceptedTerms && (
                <p className="mt-1.5 text-xs font-medium text-rose-700">
                  {fieldErrors.acceptedTerms}
                </p>
              )}
            </div>

            <div>
              <RecaptchaV2Widget
                onTokenChange={(tok) => {
                  setRecaptchaToken(tok);
                  if (tok && fieldErrors.recaptcha) {
                    setFieldErrors((prev) => ({ ...prev, recaptcha: "" }));
                  }
                }}
                resetSignal={recaptchaReset}
              />
              {fieldErrors.recaptcha && (
                <p className="mt-1 text-center text-xs font-medium text-rose-700">
                  {fieldErrors.recaptcha}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#b8860b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9a7009] disabled:opacity-60"
            >
              {loading ? "Sending OTP..." : "Send Verification OTP"}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
                or
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              disabled={loading || googleLoading}
              onClick={() => void handleGoogleSignIn()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>
                {googleLoading
                  ? "Connecting with Google..."
                  : mode === "register"
                    ? "Sign up with Google"
                    : "Continue with Google"}
              </span>
            </button>

            <p className="text-center text-xs text-slate-600">
              {mode === "register" ? (
                <>
                  Already have an application?{" "}
                  <Link
                    href="/login"
                    className="font-semibold text-[#b8860b] hover:underline"
                  >
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New to Ramoli Finance?{" "}
                  <Link
                    href="/register"
                    className="font-semibold text-[#b8860b] hover:underline"
                  >
                    Apply for a Personal Loan
                  </Link>
                </>
              )}
            </p>
          </form>
        )}

        {step === "OTP" && (
          <form onSubmit={handleVerifyOtp} noValidate className="space-y-5">
            {devPreviewOtp && (
              <AlertBanner
                tone="info"
                title="Development OTP Preview"
                message={`No SMS gateway connected in local dev. Use OTP: ${devPreviewOtp}`}
              />
            )}

            <FieldWrapper
              id="otp"
              label="6-Digit One-Time Password (OTP)"
              required
              hint="Expires in 5 minutes. You can paste the code directly."
              error={fieldErrors.otp}
            >
              <input
                id="otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                enterKeyHint="done"
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                  if (fieldErrors.otp) {
                    setFieldErrors((prev) => ({ ...prev, otp: "" }));
                  }
                }}
                placeholder="123456"
                aria-invalid={fieldErrors.otp ? "true" : "false"}
                aria-describedby={fieldErrors.otp ? "otp-error" : "otp-hint"}
                className={`${inputClassName(Boolean(fieldErrors.otp))} text-center font-mono text-xl tracking-[0.45em]`}
                required
              />
            </FieldWrapper>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#b8860b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9a7009] disabled:opacity-60"
            >
              {loading ? "Verifying..." : "Verify & Continue"}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep("MOBILE");
                  setErrorMessage(null);
                  setDevPreviewOtp(null);
                }}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Change number
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={handleResendOtp}
                className="font-semibold text-[#b8860b] hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        {step === "PROFILE" && (
          <form
            onSubmit={handleSaveBasicProfile}
            noValidate
            className="space-y-5"
          >
            <FieldWrapper
              id="fullName"
              label="Full Legal Name"
              required
              hint="Enter your name exactly as printed on your PAN card."
              error={fieldErrors.fullName}
            >
              <input
                id="fullName"
                name="fullName"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName) {
                    setFieldErrors((prev) => ({ ...prev, fullName: "" }));
                  }
                }}
                placeholder="e.g. Aarav Sharma"
                aria-invalid={fieldErrors.fullName ? "true" : "false"}
                className={inputClassName(Boolean(fieldErrors.fullName))}
                required
              />
            </FieldWrapper>

            <FieldWrapper
              id="email"
              label="Email Address"
              required
              hint="Used for application receipts and status notifications."
              error={fieldErrors.email}
            >
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                placeholder="aarav.sharma@example.com"
                aria-invalid={fieldErrors.email ? "true" : "false"}
                className={inputClassName(Boolean(fieldErrors.email))}
                required
              />
            </FieldWrapper>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#b8860b] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9a7009] disabled:opacity-60"
            >
              {loading ? "Saving..." : "Continue to Portal"}
            </button>
          </form>
        )}
          </div>
        </div>
      </div>
    </div>
  );
}
