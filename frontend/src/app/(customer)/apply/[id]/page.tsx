"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { ApplicationWizard } from "@/features/loan-application/ApplicationWizard";
import { apiFetch } from "@/lib/api/client";
import type { LoanApplication, PersonalLoanConfig } from "@/types/portal";

export default function ApplyWizardPage() {
  const params = useParams<{ id: string }>();
  const [app, setApp] = useState<LoanApplication | null>(null);
  const [config, setConfig] = useState<PersonalLoanConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${params.id}`
      ),
      apiFetch<PersonalLoanConfig>("/api/v1/config/personal-loan"),
    ])
      .then(([appRes, cfgRes]) => {
        if (!active) return;
        setApp(appRes.application);
        setConfig(cfgRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "We could not load this draft application."
        );
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  if (error) {
    return (
      <div className="space-y-4">
        <AlertBanner tone="error" title="Unable to open draft" message={error} />
        <Link
          href="/dashboard"
          className="inline-block text-sm font-semibold text-[#b8860b] hover:underline"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  if (!app || !config) {
    return (
      <div className="space-y-4">
        <div className="h-20 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  return <ApplicationWizard initialApplication={app} config={config} />;
}
