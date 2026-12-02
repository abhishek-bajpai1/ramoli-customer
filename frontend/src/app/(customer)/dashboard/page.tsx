"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  FilePlus2,
  FileText,
  LifeBuoy,
  ShieldCheck,
} from "lucide-react";
import { useCustomerSession } from "@/components/layout/CustomerShell";
import { AlertBanner, StatusBadge } from "@/components/status/StatusBadge";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime, formatInr, STATUS_MODEL } from "@/lib/config/portal";
import type { LoanApplication, PortalNotification } from "@/types/portal";

export default function DashboardPage() {
  const { customer } = useCustomerSession();
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [appsData, notifData] = await Promise.all([
          apiFetch<{ applications: LoanApplication[] }>("/api/v1/applications"),
          apiFetch<{ notifications: PortalNotification[] }>(
            "/api/v1/customer/notifications"
          ),
        ]);
        if (!active) return;
        setApplications(appsData.applications);
        setNotifications(notifData.notifications.slice(0, 3));
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your dashboard right now."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const draft = applications.find((a) => a.status === "DRAFT");
  const submitted = applications.filter((a) => a.status !== "DRAFT");

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#b8860b] to-[#d4a017] p-6 text-white sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wide text-amber-200 uppercase">
            Ramoli Finance Personal Loan Portal
          </p>
          <h1 className="mt-1 text-2xl font-bold">
            Welcome{customer.fullName ? `, ${customer.fullName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-amber-50">
            Manage your Personal Loan drafts, upload documents securely, and
            track live application updates.
          </p>
        </div>
        <Link
          href={draft ? `/apply/${draft.id}` : "/apply"}
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#d4a017] px-5 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-[#e0ad22]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>{draft ? "Continue Draft" : "Apply for Personal Loan"}</span>
        </Link>
      </div>

      {error && <AlertBanner tone="error" message={error} />}

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Total Applications
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {loading ? "—" : applications.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Saved Drafts</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">
            {loading ? "—" : draft ? 1 : 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Submitted</p>
          <p className="mt-1 text-2xl font-bold text-[#b8860b]">
            {loading ? "—" : submitted.length}
          </p>
        </div>
      </div>

      {/* Draft continuation banner */}
      {draft && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={draft.status} />
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {draft.applicationRef}
                </span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-slate-900">
                Continue your Personal Loan Draft
              </h2>
              <p className="mt-0.5 text-sm text-slate-700">
                Draft in progress &bull; Last updated{" "}
                {formatDateTime(draft.updatedAt)}
              </p>
            </div>
            <Link
              href={`/apply/${draft.id}`}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white hover:bg-[#9a7009]"
            >
              <span>Resume Application</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* Applications List or Empty State */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Your Applications</h2>
          <Link
            href="/applications"
            className="text-sm font-semibold text-[#b8860b] hover:underline"
          >
            View all
          </Link>
        </div>

        {loading ? (
          <div className="mt-4 space-y-3">
            <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : applications.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <FileText
              className="mx-auto h-10 w-10 text-slate-400"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              No applications yet
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              Start a new Personal Loan application whenever you&apos;re ready.
              You can save your progress at any step.
            </p>
            <Link
              href="/apply"
              className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white hover:bg-[#9a7009]"
            >
              <span>Apply Now</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {applications.map((app) => {
              const statusMeta = STATUS_MODEL[app.status];
              return (
                <div
                  key={app.id}
                  className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {app.applicationRef}
                      </span>
                      <StatusBadge status={app.status} />
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {app.loanRequirement
                        ? `${formatInr(app.loanRequirement.requestedAmount)} • ${app.loanRequirement.preferredTenureMonths} months`
                        : "Personal Loan Application"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {statusMeta.message}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {app.status === "DRAFT" ? (
                      <Link
                        href={`/apply/${app.id}`}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#b8860b] px-4 text-sm font-semibold text-white hover:bg-[#9a7009]"
                      >
                        Continue Draft
                      </Link>
                    ) : (
                      <Link
                        href={`/applications/${app.id}`}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Track Status
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom grid: Notifications + Support */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Bell className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
              <span>Recent Updates</span>
            </h2>
            <Link
              href="/notifications"
              className="text-xs font-semibold text-[#b8860b] hover:underline"
            >
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No notifications yet. Application updates will appear here.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {n.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <LifeBuoy className="h-4 w-4 text-[#b8860b]" aria-hidden="true" />
            <span>Need Assistance?</span>
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Reach Ramoli Finance support if you have questions about documents
            or your application status.
          </p>
          <div className="mt-4 space-y-1.5 text-sm text-slate-700">
            <p>
              <strong>Helpline:</strong> 1800-120-7266 (Mon–Sat, 9 AM – 7 PM)
            </p>
            <p>
              <strong>Email:</strong> support@ramolifinance.in
            </p>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#fff8e1] p-3 text-xs text-amber-950">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#b8860b]" aria-hidden="true" />
            <span>
              Your PAN and bank account numbers are masked across all portal
              screens.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
