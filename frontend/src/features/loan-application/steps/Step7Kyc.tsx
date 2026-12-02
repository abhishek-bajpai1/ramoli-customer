"use client";

import { useState } from "react";
import { CheckCircle2, Clock, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import type { LoanApplication, VerificationItem } from "@/types/portal";

export function Step7Kyc({
  app,
  onApplicationUpdate,
  onNext,
  onBack,
}: {
  app: LoanApplication;
  onApplicationUpdate: (updated: LoanApplication) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const [consent, setConsent] = useState(Boolean(app.kyc?.kycConsentAccepted));
  const [busyType, setBusyType] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items: {
    type: "KYC" | "PAN" | "BANK";
    title: string;
    desc: string;
    state: VerificationItem;
  }[] = [
    {
      type: "KYC",
      title: "Identity Verification (UIDAI-Compliant eKYC / DigiLocker)",
      desc: "Verifies identity via approved provider handoff without storing full Aadhaar numbers in browser storage.",
      state: app.kyc?.kyc ?? { type: "KYC", status: "NOT_STARTED", attempts: 0 },
    },
    {
      type: "PAN",
      title: "PAN Verification",
      desc: `Authoritative validation of your saved PAN (${app.personalDetails?.maskedPan || "not saved yet"}).`,
      state: app.kyc?.pan ?? { type: "PAN", status: "NOT_STARTED", attempts: 0 },
    },
    {
      type: "BANK",
      title: "Bank Account Verification",
      desc: `Validates your saved account (${app.bankDetails?.maskedAccountNumber || "not saved yet"}) and IFSC.`,
      state: app.kyc?.bank ?? { type: "BANK", status: "NOT_STARTED", attempts: 0 },
    },
  ];

  async function initiateCheck(type: "KYC" | "PAN" | "BANK") {
    setError(null);
    if (!consent) {
      setError("Please accept the verification consent before starting checks.");
      return;
    }
    setBusyType(type);
    try {
      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/verification/${type}/initiate`,
        {
          method: "POST",
          body: JSON.stringify({ kycConsentAccepted: true }),
        }
      );
      void trackEvent("verification_initiated", { check_type: type });
      onApplicationUpdate(res.application);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Could not initiate ${type} check.`
      );
    } finally {
      setBusyType(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-sm text-sky-950">
        <p className="font-semibold">How Verification Works</p>
        <p className="mt-1 text-xs leading-relaxed">
          All KYC, PAN, and Bank checks run through Ramoli Finance&apos;s
          backend services. No provider secrets or unmasked Aadhaar numbers are
          ever handled in your browser.
        </p>
      </div>

      {error && <AlertBanner tone="error" message={error} />}

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <input
          id="kycConsent"
          type="checkbox"
          checked={consent}
          onChange={(e) => {
            setConsent(e.target.checked);
            if (e.target.checked) setError(null);
          }}
          className="mt-0.5 h-5 w-5 rounded"
        />
        <label htmlFor="kycConsent" className="text-sm text-slate-800">
          I authorize Ramoli Finance to initiate UIDAI-compliant KYC, PAN, and
          bank account verification checks through approved backend providers.
        </label>
      </div>

      <div className="space-y-3">
        {items.map((item) => {
          const isVerified = item.state.status === "VERIFIED";
          const isFailed = item.state.status === "FAILED";
          const isPending = item.state.status === "PENDING";

          return (
            <div
              key={item.type}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isVerified
                        ? "bg-[#fff8e1] text-emerald-800"
                        : isFailed
                          ? "bg-rose-50 text-rose-800"
                          : isPending
                            ? "bg-amber-50 text-amber-800"
                            : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {isVerified ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : isFailed ? (
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : isPending ? (
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {item.state.status.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{item.desc}</p>
                {item.state.message && (
                  <p className="text-xs font-medium text-slate-700">
                    {item.state.message}
                    {item.state.referenceId ? ` (Ref: ${item.state.referenceId})` : ""}
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={isVerified || busyType !== null}
                onClick={() => void initiateCheck(item.type)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#b8860b] bg-white px-4 text-xs font-semibold text-[#b8860b] transition hover:bg-[#fff8e1] disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
              >
                {busyType === item.type ? (
                  "Verifying..."
                ) : isVerified ? (
                  "Verified"
                ) : isFailed ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </>
                ) : (
                  "Initiate Check"
                )}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-6 text-sm font-semibold text-white hover:bg-[#9a7009]"
        >
          Continue to Documents
        </button>
      </div>
    </div>
  );
}
