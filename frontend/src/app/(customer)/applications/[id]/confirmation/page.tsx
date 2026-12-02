"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, FileCheck2 } from "lucide-react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime, formatInr } from "@/lib/config/portal";
import type { LoanApplication } from "@/types/portal";

export default function ApplicationConfirmationPage() {
  const params = useParams<{ id: string }>();
  const [app, setApp] = useState<LoanApplication | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ application: LoanApplication }>(`/api/v1/applications/${params.id}`)
      .then((data) => setApp(data.application))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not retrieve confirmation details."
        )
      );
  }, [params.id]);

  if (error) {
    return <AlertBanner tone="error" message={error} />;
  }

  if (!app) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#b8860b]">
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Application Submitted Successfully
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Thank you for applying with Ramoli Finance. We have received your
          Personal Loan application and recorded your consents.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Application Reference
              </dt>
              <dd className="mt-1 font-mono text-lg font-bold text-[#b8860b]">
                {app.applicationRef}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Submitted On
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {formatDateTime(app.submittedAt || app.updatedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Requested Amount
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {app.loanRequirement
                  ? formatInr(app.loanRequirement.requestedAmount)
                  : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Preferred Tenure
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {app.loanRequirement
                  ? `${app.loanRequirement.preferredTenureMonths} months`
                  : "—"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-6 rounded-xl border border-sky-100 bg-sky-50/70 p-4 text-left text-xs text-sky-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <FileCheck2 className="h-4 w-4 text-sky-700" aria-hidden="true" />
            What happens next?
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Our team will review your submitted information, verification
              results, and supporting documents.
            </li>
            <li>
              If any additional document is needed, we will notify you inside
              this portal.
            </li>
            <li>
              Note: Submission does not guarantee approval; final terms are
              subject to credit and compliance review.
            </li>
          </ul>
        </div>

        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href={`/applications/${app.id}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-6 text-sm font-semibold text-white hover:bg-[#9a7009]"
          >
            <span>Track Application Status</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
