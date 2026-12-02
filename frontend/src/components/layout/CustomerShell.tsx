"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import {
  Bell,
  FilePlus2,
  FileText,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import type { CustomerProfile } from "@/types/portal";

interface CustomerContextValue {
  customer: CustomerProfile;
  unreadCount: number;
  refreshSession: () => Promise<void>;
}

const CustomerContext = createContext<CustomerContextValue | null>(null);

export function useCustomerSession(): CustomerContextValue {
  const ctx = useContext(CustomerContext);
  if (!ctx) {
    throw new Error("useCustomerSession must be used inside CustomerShell");
  }
  return ctx;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/apply", label: "Apply for Personal Loan", icon: FilePlus2 },
  { href: "/applications", label: "My Applications", icon: FileText },
  { href: "/documents", label: "Documents", icon: FolderOpen },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile & Security", icon: User },
  { href: "/support", label: "Help & Support", icon: HelpCircle },
];

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  async function loadSession() {
    try {
      const me = await apiFetch<{ customer: CustomerProfile }>("/api/v1/auth/me");
      setCustomer(me.customer);
      try {
        const notif = await apiFetch<{ unreadCount: number }>(
          "/api/v1/customer/notifications"
        );
        setUnreadCount(notif.unreadCount);
      } catch {
        // non-blocking
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.replace("/login");
        return;
      }
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogout() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  if (loading || !customer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fffdf7] p-6">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#b8860b]" />
          <p className="mt-3 text-sm font-medium text-slate-600">
            Verifying your secure session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <CustomerContext.Provider
      value={{ customer, unreadCount, refreshSession: loadSession }}
    >
      <div className="min-h-screen bg-[#fffdf7] lg:grid lg:grid-cols-[260px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden border-r border-slate-200 bg-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="border-b border-slate-100 px-5 py-4">
              <BrandLogo href="/dashboard" />
            </div>
            <nav aria-label="Customer Portal" className="space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium transition ${
                      active
                        ? "bg-[#fff8e1] font-semibold text-[#b8860b]"
                        : "text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.href === "/notifications" && unreadCount > 0 && (
                      <span className="rounded-full bg-[#b8860b] px-2 py-0.5 text-[11px] font-bold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="border-t border-slate-100 p-4">
            <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-slate-900">
                {customer.fullName || "Ramoli Applicant"}
              </p>
              <p className="text-xs text-slate-500">{customer.maskedMobile}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Mobile Header + Main Content */}
        <div className="flex min-h-screen flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <BrandLogo href="/dashboard" />
            <div className="flex items-center gap-2">
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700"
              >
                <Bell className="h-5 w-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#b8860b] px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label="Toggle navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700"
              >
                {menuOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Menu className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </header>

          {menuOpen && (
            <nav
              aria-label="Mobile Customer Portal"
              className="border-b border-slate-200 bg-white p-3 lg:hidden"
            >
              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium ${
                        active
                          ? "bg-[#fff8e1] font-semibold text-[#b8860b]"
                          : "text-slate-700"
                      }`}
                    >
                      <item.icon className="h-4 w-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-rose-700"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Logout</span>
                </button>
              </div>
            </nav>
          )}

          <main
            id="main-content"
            className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:py-8"
          >
            {children}
          </main>
        </div>
      </div>
    </CustomerContext.Provider>
  );
}
