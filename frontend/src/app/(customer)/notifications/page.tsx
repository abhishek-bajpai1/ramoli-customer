"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useCustomerSession } from "@/components/layout/CustomerShell";
import { AlertBanner } from "@/components/status/StatusBadge";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime } from "@/lib/config/portal";
import type { PortalNotification } from "@/types/portal";

export default function NotificationsPage() {
  const { refreshSession } = useCustomerSession();
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ notifications: PortalNotification[] }>(
      "/api/v1/customer/notifications"
    )
      .then((data) => setNotifications(data.notifications))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Could not load notifications."
        )
      )
      .finally(() => setLoading(false));
  }, []);

  async function markRead(id: string) {
    try {
      await apiFetch(`/api/v1/customer/notifications/${id}`, {
        method: "PATCH",
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      await refreshSession();
    } catch {
      // non-blocking
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Notifications</h1>
        <p className="mt-1 text-sm text-slate-600">
          Updates on your Personal Loan applications and any pending actions.
        </p>
      </div>

      {error && <AlertBanner tone="error" message={error} />}

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Bell className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            You&apos;re all caught up
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Status changes and document updates will appear here.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {notifications.map((item) => (
            <li
              key={item.id}
              className={`rounded-2xl border p-5 transition ${
                item.read
                  ? "border-slate-200 bg-white"
                  : "border-[#b8860b]/30 bg-[#fff8e1]/60"
              }`}
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <div className="flex items-center gap-2">
                    {!item.read && (
                      <span
                        aria-label="Unread"
                        className="h-2.5 w-2.5 rounded-full bg-[#b8860b]"
                      />
                    )}
                    <h2 className="text-sm font-bold text-slate-900">
                      {item.title}
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{item.message}</p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {formatDateTime(item.createdAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {item.actionUrl && (
                    <Link
                      href={item.actionUrl}
                      className="inline-flex min-h-[40px] items-center rounded-xl bg-[#b8860b] px-3.5 text-xs font-semibold text-white hover:bg-[#9a7009]"
                    >
                      Open
                    </Link>
                  )}
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void markRead(item.id)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
