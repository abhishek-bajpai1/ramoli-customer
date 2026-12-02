"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FilePlus2, FileText } from "lucide-react";
import { AlertBanner, StatusBadge } from "@/components/status/StatusBadge";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime, formatInr, STATUS_MODEL } from "@/lib/config/portal";
import type { LoanApplication } from "@/types/portal";

export default function ApplicationsListPage() {
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ applications: LoanApplication[] }>("/api/v1/applications")
      .then((data) => setApplications(data.applications))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load applications."
        )
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Applications</h1>
          <p className="mt-1 text-sm text-slate-600">
            View your saved Personal Loan drafts and track submitted
            applications.
          </p>
        </div>
        <Link
          href="/apply"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white hover:bg-[#9a7009]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>New Application</span>
        </Link>
      </div>

      {error && <AlertBanner tone="error" message={error} />}

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText
            className="mx-auto h-10 w-10 text-slate-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            No applications found
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Start a Personal Loan application to see it listed here.
          </p>
          <Link
            href="/apply"
            className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white"
          >
            <span>Apply Now</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => (
            <article
              key={app.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-mono text-base font-bold text-slate-900">
                      {app.applicationRef}
                    </h2>
                    <StatusBadge status={app.status} />
                  </div>
                  <p className="text-sm text-slate-700">
                    {app.loanRequirement
                      ? `Requested ${formatInr(app.loanRequirement.requestedAmount)} for ${app.loanRequirement.preferredTenureMonths} months (${app.loanRequirement.purpose})`
                      : "Personal Loan Draft — Loan requirement not saved yet"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {STATUS_MODEL[app.status].message} &bull; Updated{" "}
                    {formatDateTime(app.updatedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {app.status === "DRAFT" ? (
                    <Link
                      href={`/apply/${app.id}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#b8860b] px-4 text-sm font-semibold text-white hover:bg-[#9a7009]"
                    >
                      Resume Draft
                    </Link>
                  ) : (
                    <Link
                      href={`/applications/${app.id}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Track Application
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
