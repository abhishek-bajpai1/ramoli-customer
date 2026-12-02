"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import type { LoanApplication } from "@/types/portal";

export default function ApplyLauncherPage() {
  const router = useRouter();
  const initiatedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initiatedRef.current) return;
    initiatedRef.current = true;

    async function launch() {
      try {
        const res = await apiFetch<{
          application: LoanApplication;
          resumedExistingDraft: boolean;
        }>("/api/v1/applications", {
          method: "POST",
        });
        void trackEvent("application_started", {
          resumed_draft: res.resumedExistingDraft,
        });
        router.replace(`/apply/${res.application.id}`);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not start your Personal Loan application."
        );
      }
    }
    void launch();
  }, [router]);

  if (error) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <AlertBanner tone="error" title="Unable to start application" message={error} />
      </div>
    );
  }

  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#b8860b]" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          Preparing your Personal Loan application...
        </p>
      </div>
    </div>
  );
}
