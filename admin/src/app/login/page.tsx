"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Lock, ShieldCheck } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/v1/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !payload.ok) {
        setError(payload.error?.message || "Invalid admin credentials.");
        setLoading(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to reach backend server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#fffdf7] via-[#fff8e1]/50 to-[#fef3c7]/50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-amber-200/80 bg-white p-8 shadow-xl shadow-[#d4a017]/10">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-start gap-2">
            <img
              src="/ramoli-logo.png"
              alt="Ramoli Dealers Private Limited"
              className="h-11 w-auto object-contain"
            />
            <span className="mt-0.5 rounded-full border border-[#d4a017]/50 bg-[#fff8e1] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#9a7009] uppercase">
              Admin
            </span>
          </div>
          <h1 className="mt-5 text-xl font-bold text-slate-900">
            Admin Verification Sign In
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Authorized Ramoli Finance staff only — review applications &amp;
            verify uploaded documents.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ramolifinance.in"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#b8860b]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#b8860b]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="ramoli-btn-gold inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-60"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? "Signing in..." : "Sign In to Admin Dashboard"}</span>
          </button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#b8860b]" aria-hidden="true" />
          <span>Protected by HttpOnly signed session &amp; audit logging</span>
        </div>
      </div>
    </div>
  );
}
