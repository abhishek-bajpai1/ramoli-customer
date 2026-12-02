"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Trash2,
  Upload,
} from "lucide-react";
import { AlertBanner } from "@/components/status/StatusBadge";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import { formatFileSize } from "@/lib/config/portal";
import type {
  DocumentChecklistItem,
  ExtractedDocumentFields,
  LoanApplication,
  PersonalLoanConfig,
} from "@/types/portal";

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export function Step8Documents({
  app,
  config,
  onApplicationUpdate,
  onNext,
  onBack,
}: {
  app: LoanApplication;
  config: PersonalLoanConfig;
  onApplicationUpdate: (updated: LoanApplication) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const empType = app.employment?.employmentType ?? "SALARIED";
  const checklist = config.documentChecklist.filter((item) =>
    item.applicableTo.includes(empType)
  );

  const [uploadingCategory, setUploadingCategory] = useState<string | null>(
    null
  );
  const [progressPct, setProgressPct] = useState(0);
  const [extractNotice, setExtractNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFileSelect(
    item: DocumentChecklistItem,
    file: File | undefined
  ) {
    if (!file) return;
    setError(null);

    if (!item.acceptedMimeTypes.includes(file.type)) {
      setError(
        `${item.label}: Unsupported file format. Allowed: ${item.acceptedFormats.join(", ")}.`
      );
      void trackEvent("document_upload_failed", {
        category: item.category,
        reason: "format",
      });
      return;
    }

    if (file.size > item.maxSizeMb * 1024 * 1024) {
      setError(
        `${item.label}: File exceeds maximum size of ${item.maxSizeMb} MB.`
      );
      void trackEvent("document_upload_failed", {
        category: item.category,
        reason: "size",
      });
      return;
    }

    setUploadingCategory(item.category);
    setProgressPct(25);

    try {
      const initRes = await apiFetch<{ uploadId: string }>(
        `/api/v1/applications/${app.id}/documents/upload-init`,
        {
          method: "POST",
          body: JSON.stringify({
            category: item.category,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          }),
        }
      );
      setProgressPct(55);

      const dataBase64 = await fileToBase64(file);
      setProgressPct(80);

      const completeRes = await apiFetch<{
        application: LoanApplication;
        extracted?: ExtractedDocumentFields;
      }>(
        `/api/v1/applications/${app.id}/documents/complete`,
        {
          method: "POST",
          body: JSON.stringify({
            uploadId: initRes.uploadId,
            category: item.category,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            dataBase64,
          }),
        }
      );
      setProgressPct(100);
      onApplicationUpdate(completeRes.application);
      if (completeRes.extracted && completeRes.extracted.fieldsFilled.length > 0) {
        setExtractNotice(
          `Extracted from ${item.label}: ${completeRes.extracted.fieldsFilled.join(", ")}.`
        );
      }
      void trackEvent("document_upload_succeeded", {
        category: item.category,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Document upload failed.";
      setError(`${item.label}: ${msg}`);
      void trackEvent("document_upload_failed", {
        category: item.category,
        reason: "server",
      });
    } finally {
      setUploadingCategory(null);
      setProgressPct(0);
    }
  }

  async function handleRemove(docId: string) {
    setError(null);
    try {
      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/documents/${docId}`,
        { method: "DELETE" }
      );
      onApplicationUpdate(res.application);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove file.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
        Checklist tailored for{" "}
        <strong>{empType === "SALARIED" ? "Salaried" : "Self-Employed"}</strong>{" "}
        applicants. All uploaded files are validated server-side and stored
        privately (never publicly accessible).
      </div>

      {extractNotice && <AlertBanner tone="success" message={extractNotice} />}
      {error && <AlertBanner tone="error" message={error} />}

      <div className="space-y-4">
        {checklist.map((item) => {
          const uploaded = app.documents.find(
            (d) => d.category === item.category
          );
          const isUploading = uploadingCategory === item.category;

          return (
            <div
              key={item.category}
              className="rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {item.label}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        item.mandatory
                          ? "bg-amber-50 text-amber-900"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.mandatory ? "Mandatory" : "Optional"}
                    </span>
                    {uploaded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fff8e1] px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Uploaded
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        <FileWarning className="h-3 w-3" aria-hidden="true" />
                        Not Uploaded
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{item.purpose}</p>
                  <p className="text-[11px] text-slate-500">
                    Accepted: {item.acceptedFormats.join(", ")} &bull; Max{" "}
                    {item.maxSizeMb} MB
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#b8860b] bg-white px-4 text-xs font-semibold text-[#b8860b] transition hover:bg-[#fff8e1]">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{uploaded ? "Replace" : "Upload File"}</span>
                    <input
                      type="file"
                      accept={item.acceptedMimeTypes.join(",")}
                      disabled={uploadingCategory !== null}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        void handleFileSelect(item, f);
                      }}
                      className="visually-hidden"
                    />
                  </label>
                </div>
              </div>

              {isUploading && (
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Uploading &amp; scanning document...</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#b8860b] transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {uploaded && !isUploading && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span className="truncate font-medium text-slate-700">
                    {uploaded.fileName} ({formatFileSize(uploaded.sizeBytes)})
                  </span>
                  <div className="flex items-center gap-3">
                    <a
                      href={`/api/v1/applications/${app.id}/documents/${uploaded.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#b8860b] hover:underline"
                    >
                      <span>Preview</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleRemove(uploaded.id)}
                      className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onNext}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-6 text-sm font-semibold text-white hover:bg-[#9a7009]"
        >
          Continue to Review
        </button>
      </div>
    </div>
  );
}
