"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExternalLink, FileText, FolderOpen, ShieldCheck } from "lucide-react";
import { AlertBanner, StatusBadge } from "@/components/status/StatusBadge";
import { apiFetch } from "@/lib/api/client";
import { formatDateTime, formatFileSize } from "@/lib/config/portal";
import type { LoanApplication } from "@/types/portal";

export default function DocumentsHubPage() {
  const [applications, setApplications] = useState<LoanApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ applications: LoanApplication[] }>("/api/v1/applications")
      .then((data) => setApplications(data.applications))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load documents.")
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Documents</h1>
        <p className="mt-1 text-sm text-slate-600">
          Private, authenticated access to documents linked to your Personal
          Loan applications.
        </p>
      </div>

      {error && <AlertBanner tone="error" message={error} />}

      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FolderOpen
            className="mx-auto h-10 w-10 text-slate-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            No documents uploaded yet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Start a Personal Loan application to upload required documents.
          </p>
          <Link
            href="/apply"
            className="mt-5 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-5 text-sm font-semibold text-white"
          >
            Start Application
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {applications.map((app) => (
            <section
              key={app.id}
              className="rounded-2xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-mono text-base font-bold text-slate-900">
                    {app.applicationRef}
                  </h2>
                  <StatusBadge status={app.status} />
                </div>
                {app.status === "DRAFT" && (
                  <Link
                    href={`/apply/${app.id}?step=3`}
                    className="text-sm font-semibold text-[#b8860b] hover:underline"
                  >
                    Manage / Upload Documents
                  </Link>
                )}
              </div>

              {app.documents.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No files uploaded for this application yet.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {app.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-start gap-3">
                        <FileText
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#b8860b]"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {doc.label}
                          </p>
                          <p className="text-xs text-slate-500">
                            {doc.fileName} &bull; {formatFileSize(doc.sizeBytes)}{" "}
                            &bull; Uploaded {formatDateTime(doc.uploadedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff8e1] px-2.5 py-1 text-xs font-semibold text-emerald-800">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {doc.status}
                        </span>
                        <a
                          href={`/api/v1/applications/${app.id}/documents/${doc.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <span>Preview</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
