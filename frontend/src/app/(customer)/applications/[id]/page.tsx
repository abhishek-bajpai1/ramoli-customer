"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
} from "lucide-react";
import { AlertBanner, StatusBadge } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime, formatInr, STATUS_MODEL } from "@/lib/config/portal";
import type { LoanApplication } from "@/types/portal";

export default function ApplicationTrackingPage() {
  const params = useParams<{ id: string }>();
  const [app, setApp] = useState<LoanApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void trackEvent("tracking_viewed", { page: "application_tracking" });
    apiFetch<{ application: LoanApplication }>(`/api/v1/applications/${params.id}`)
      .then((data) => setApp(data.application))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "We could not load this application."
        )
      )
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="space-y-4">
        <AlertBanner
          tone="error"
          title="Application unavailable"
          message={
            error ||
            "We could not find this application in your account."
          }
        />
        <Link
          href="/applications"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#b8860b] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Applications
        </Link>
      </div>
    );
  }

  const currentMeta = STATUS_MODEL[app.status];

  return (
    <div className="space-y-6">
      <Link
        href="/applications"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to My Applications
      </Link>

      {/* Current Status Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Application Reference
            </p>
            <h1 className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {app.applicationRef}
            </h1>
            <p className="mt-2 text-sm text-slate-700">{currentMeta.message}</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <StatusBadge status={app.status} />
            <span className="text-xs text-slate-500">
              Last updated: {formatDateTime(app.updatedAt)}
            </span>
          </div>
        </div>

        {app.pendingCustomerAction && (
          <div className="mt-5">
            <AlertBanner
              tone="warning"
              title="Action Required"
              message={app.pendingCustomerAction}
            />
          </div>
        )}

        {app.status === "DRAFT" && (
          <div className="mt-5">
            <Link
              href={`/apply/${app.id}`}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white hover:bg-[#9a7009]"
            >
              Continue Draft Application
            </Link>
          </div>
        )}
      </section>

      {/* Customer-visible Status Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-bold text-slate-900">Status History</h2>
        <ol className="mt-5 space-y-5 border-l-2 border-amber-200 pl-6">
          {[...app.statusHistory].reverse().map((entry, idx) => (
            <li key={`${entry.status}-${entry.timestamp}-${idx}`} className="relative">
              <span
                aria-hidden="true"
                className={`absolute -left-[33px] flex h-6 w-6 items-center justify-center rounded-full ${
                  idx === 0
                    ? "bg-[#b8860b] text-white"
                    : "bg-emerald-100 text-[#b8860b]"
                }`}
              >
                {idx === 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <Clock className="h-3.5 w-3.5" />
                )}
              </span>
              <p className="text-sm font-bold text-slate-900">{entry.label}</p>
              <p className="mt-0.5 text-sm text-slate-600">{entry.message}</p>
              <p className="mt-1 text-xs text-slate-400">
                {formatDateTime(entry.timestamp)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Masked Application Snapshot */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <FileText className="h-5 w-5 text-[#b8860b]" aria-hidden="true" />
          <span>Application Summary</span>
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Requested Amount</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {app.loanRequirement
                ? formatInr(app.loanRequirement.requestedAmount)
                : "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Preferred Tenure</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {app.loanRequirement
                ? `${app.loanRequirement.preferredTenureMonths} months`
                : "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Applicant Name</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {app.personalDetails?.legalName || "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">PAN (Masked)</dt>
            <dd className="mt-1 font-mono font-semibold text-slate-900">
              {app.personalDetails?.maskedPan || "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Bank Account (Masked)</dt>
            <dd className="mt-1 font-mono font-semibold text-slate-900">
              {app.bankDetails?.maskedAccountNumber || "—"}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <dt className="text-xs text-slate-500">Uploaded Documents</dt>
            <dd className="mt-1 font-semibold text-slate-900">
              {app.documents.length} file(s)
            </dd>
          </div>
        </dl>
      </section>

      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-3">
          <HelpCircle className="h-5 w-5 text-[#b8860b]" aria-hidden="true" />
          <p className="text-sm text-slate-700">
            Have a question about reference{" "}
            <strong className="font-mono">{app.applicationRef}</strong>?
          </p>
        </div>
        <Link
          href="/support"
          className="text-sm font-semibold text-[#b8860b] hover:underline"
        >
          Contact Support
        </Link>
      </div>
    </div>
  );
}
