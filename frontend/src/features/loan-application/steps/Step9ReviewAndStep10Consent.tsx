"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Edit3, ShieldCheck } from "lucide-react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import { formatDate, formatInr } from "@/lib/config/portal";
import type { LoanApplication, PersonalLoanConfig } from "@/types/portal";

export function getMissingRequirements(
  app: LoanApplication,
  config: PersonalLoanConfig
): { label: string; step: number }[] {
  const missing: { label: string; step: number }[] = [];
  if (!app.loanRequirement) missing.push({ label: "Loan Requirement", step: 1 });
  if (!app.personalDetails?.panProvided) {
    missing.push({ label: "Personal Details & PAN", step: 2 });
  }
  if (!app.address) missing.push({ label: "Address Details", step: 3 });
  if (!app.employment) missing.push({ label: "Employment Details", step: 4 });
  if (!app.incomeObligations) {
    missing.push({ label: "Income & Obligations", step: 5 });
  }
  if (!app.bankDetails?.accountNumberProvided) {
    missing.push({ label: "Bank Details", step: 6 });
  }

  const empType = app.employment?.employmentType ?? "SALARIED";
  const requiredDocs = config.documentChecklist.filter(
    (d) => d.mandatory && d.applicableTo.includes(empType)
  );
  const uploadedCats = new Set(app.documents.map((d) => d.category));
  for (const doc of requiredDocs) {
    if (!uploadedCats.has(doc.category)) {
      missing.push({ label: `Document: ${doc.label}`, step: 8 });
    }
  }
  return missing;
}

/* STEP 9: SCR-14 Review */
export function Step9Review({
  app,
  config,
  onJumpToStep,
  onNext,
  onBack,
}: {
  app: LoanApplication;
  config: PersonalLoanConfig;
  onJumpToStep: (step: number) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const missing = useMemo(
    () => getMissingRequirements(app, config),
    [app, config]
  );

  const sections = [
    {
      step: 1,
      title: "Loan Requirement",
      rows: [
        ["Requested Amount", app.loanRequirement ? formatInr(app.loanRequirement.requestedAmount) : "—"],
        ["Preferred Tenure", app.loanRequirement ? `${app.loanRequirement.preferredTenureMonths} months` : "—"],
        ["Purpose", app.loanRequirement?.purpose || "—"],
      ],
    },
    {
      step: 2,
      title: "Personal Details",
      rows: [
        ["Legal Name", app.personalDetails?.legalName || "—"],
        ["Date of Birth", formatDate(app.personalDetails?.dateOfBirth)],
        ["PAN (Masked)", app.personalDetails?.maskedPan || "Not provided"],
      ],
    },
    {
      step: 3,
      title: "Address",
      rows: [
        [
          "Current Address",
          app.address
            ? `${app.address.currentAddress.line1}, ${app.address.currentAddress.city}, ${app.address.currentAddress.state} – ${app.address.currentAddress.pinCode}`
            : "—",
        ],
        ["Residence Type", app.address?.residenceType?.replace("_", " ") || "—"],
      ],
    },
    {
      step: 4,
      title: "Employment",
      rows: [
        ["Category", app.employment?.employmentType?.replace("_", " ") || "—"],
        ["Employer / Business", app.employment?.employerOrBusinessName || "—"],
        ["Industry", app.employment?.industry || "—"],
      ],
    },
    {
      step: 5,
      title: "Income & Obligations",
      rows: [
        ["Monthly Net Income", app.incomeObligations ? formatInr(app.incomeObligations.monthlyNetIncome) : "—"],
        ["Existing Monthly EMIs", app.incomeObligations ? formatInr(app.incomeObligations.totalExistingMonthlyEmi) : "—"],
      ],
    },
    {
      step: 6,
      title: "Bank Details",
      rows: [
        ["Account Holder", app.bankDetails?.accountHolderName || "—"],
        ["Account Number (Masked)", app.bankDetails?.maskedAccountNumber || "Not provided"],
        ["IFSC Code", app.bankDetails?.ifscCode || "—"],
      ],
    },
    {
      step: 8,
      title: "Uploaded Documents",
      rows: [
        [
          "Files Attached",
          app.documents.length > 0
            ? app.documents.map((d) => d.label).join(", ")
            : "None uploaded",
        ],
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {missing.length > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold">
                Complete the remaining items before submitting
              </h3>
              <ul className="mt-2 space-y-1 text-sm">
                {missing.map((m) => (
                  <li key={`${m.step}-${m.label}`} className="flex items-center gap-2">
                    <span>&bull; {m.label}</span>
                    <button
                      type="button"
                      onClick={() => onJumpToStep(m.step)}
                      className="text-xs font-semibold text-[#b8860b] underline"
                    >
                      Complete now
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <AlertBanner
          tone="success"
          title="All required sections and documents are complete"
          message="Please review your details below and proceed to Consents & Submit."
        />
      )}

      <div className="space-y-4">
        {sections.map((sec) => (
          <section
            key={sec.title}
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">{sec.title}</h3>
              <button
                type="button"
                onClick={() => onJumpToStep(sec.step)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#b8860b] hover:underline"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {sec.rows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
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
          Proceed to Consents &amp; Submit
        </button>
      </div>
    </div>
  );
}

/* STEP 10: SCR-15 Consent & Submission */
export function Step10ConsentAndSubmit({
  app,
  config,
  onJumpToStep,
  onBack,
}: {
  app: LoanApplication;
  config: PersonalLoanConfig;
  onJumpToStep: (step: number) => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const missing = useMemo(
    () => getMissingRequirements(app, config),
    [app, config]
  );

  // Explicit, unchecked by default per Section 15/20 compliance rule
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allMandatoryChecked = config.consents
    .filter((c) => c.mandatory)
    .every((c) => Boolean(checkedMap[c.key]));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (missing.length > 0) {
      setError(
        `Please complete missing sections first: ${missing.map((m) => m.label).join(", ")}.`
      );
      return;
    }

    if (!allMandatoryChecked) {
      setError(
        "Please review and check every required consent and declaration to submit."
      );
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/applications/${app.id}/consents`, {
        method: "POST",
        body: JSON.stringify({
          consents: config.consents.map((c) => ({
            key: c.key,
            accepted: Boolean(checkedMap[c.key]),
          })),
        }),
      });

      const idempotencyKey = `submit-${app.id}-${app.applicationRef}`;
      await apiFetch(`/api/v1/applications/${app.id}/submit`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ idempotencyKey }),
      });

      void trackEvent("application_submitted", { product: "personal_loan" });
      router.push(`/applications/${app.id}/confirmation`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not submit your application. Please try again."
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-[#fff8e1] p-4 text-xs text-amber-950">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#b8860b]" aria-hidden="true" />
        <p>
          Each consent below is purpose-specific, unchecked by default, and
          recorded with its notice version and server timestamp upon submission.
        </p>
      </div>

      {missing.length > 0 && (
        <AlertBanner
          tone="warning"
          title="Missing items detected"
          message={`Before submitting, please complete: ${missing.map((m) => m.label).join(", ")}.`}
        />
      )}

      {error && <AlertBanner tone="error" message={error} />}

      <div className="space-y-4">
        {config.consents.map((c) => {
          const checked = Boolean(checkedMap[c.key]);
          return (
            <label
              key={c.key}
              className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-5 transition ${
                checked
                  ? "border-[#b8860b] bg-[#fff8e1]/60"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  setCheckedMap((prev) => ({
                    ...prev,
                    [c.key]: e.target.checked,
                  }));
                  setError(null);
                }}
                className="mt-1 h-5 w-5 shrink-0 rounded"
              />
              <span className="space-y-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {c.title}
                  </span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                    {c.version}
                  </span>
                </span>
                <span className="block text-xs leading-relaxed text-slate-700">
                  {c.text}
                </span>
              </span>
            </label>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Review
          </button>
          {missing.length > 0 && (
            <button
              type="button"
              onClick={() => onJumpToStep(missing[0].step)}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-950"
            >
              Fix Missing Item
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-7 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9a7009] disabled:opacity-60"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? "Submitting Application..." : "Submit Application"}</span>
        </button>
      </div>
    </form>
  );
}
