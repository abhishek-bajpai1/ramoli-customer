"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { FieldWrapper, inputClassName } from "@/components/forms/Field";
import { useCustomerSession } from "@/components/layout/CustomerShell";
import { AlertBanner } from "@/components/status/StatusBadge";
import { ApiClientError, apiFetch } from "@/lib/api/client";

export default function ProfileSecurityPage() {
  const router = useRouter();
  const { customer, refreshSession } = useCustomerSession();

  const [fullName, setFullName] = useState(customer.fullName ?? "");
  const [email, setEmail] = useState(customer.email ?? "");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setErrorMessage(null);
    setFieldErrors({});
    setSaving(true);

    try {
      await apiFetch("/api/v1/customer/profile", {
        method: "PATCH",
        body: JSON.stringify({ fullName: fullName.trim(), email: email.trim() }),
      });
      await refreshSession();
      setStatusMessage("Profile updated successfully.");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setErrorMessage("Could not update profile.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Profile &amp; Security
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your permitted contact details. Sensitive identifiers remain
          masked for your protection.
        </p>
      </div>

      {statusMessage && <AlertBanner tone="success" message={statusMessage} />}
      {errorMessage && <AlertBanner tone="error" message={errorMessage} />}

      <form
        onSubmit={handleSave}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
      >
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-500">
            Registered Mobile Number (Masked)
          </p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900">
            {customer.maskedMobile}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            To change your registered mobile number, please contact Ramoli
            Finance Support for re-authentication.
          </p>
        </div>

        <FieldWrapper
          id="fullName"
          label="Full Legal Name"
          required
          error={fieldErrors.fullName}
        >
          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={fieldErrors.fullName ? "true" : "false"}
            className={inputClassName(Boolean(fieldErrors.fullName))}
            required
          />
        </FieldWrapper>

        <FieldWrapper
          id="email"
          label="Email Address"
          required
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? "true" : "false"}
            className={inputClassName(Boolean(fieldErrors.email))}
            required
          />
        </FieldWrapper>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-6 text-sm font-semibold text-white hover:bg-[#9a7009] disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Profile Changes"}
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-[#b8860b]"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Session &amp; Privacy Controls
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Your session is protected by an HttpOnly, SameSite cookie. No
              OTPs, PANs, bank account numbers, or documents are stored in
              browser local storage.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out of Portal</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
