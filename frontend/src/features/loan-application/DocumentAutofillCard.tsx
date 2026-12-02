"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import { apiFetch } from "@/lib/api/client";
import type { ExtractedDocumentFields, LoanApplication } from "@/types/portal";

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

export function DocumentAutofillCard({
  applicationId,
  category,
  title,
  subtitle,
  alreadyUploadedFileName,
  ekycVerified,
  ekycRef,
  onExtracted,
}: {
  applicationId: string;
  category: "IDENTITY_PROOF" | "ADDRESS_PROOF";
  title: string;
  subtitle: string;
  alreadyUploadedFileName?: string;
  ekycVerified?: boolean;
  ekycRef?: string;
  onExtracted: (
    updatedApp: LoanApplication,
    extracted: ExtractedDocumentFields
  ) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    if (!allowed.includes(file.type)) {
      setErrorMessage("Please upload a clear JPG, PNG, or PDF file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage("File must be smaller than 5 MB.");
      return;
    }

    setBusy(true);
    try {
      const initRes = await apiFetch<{ uploadId: string }>(
        `/api/v1/applications/${applicationId}/documents/upload-init`,
        {
          method: "POST",
          body: JSON.stringify({
            category,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          }),
        }
      );

      const dataBase64 = await fileToBase64(file);

      const completeRes = await apiFetch<{
        application: LoanApplication;
        extracted?: ExtractedDocumentFields;
      }>(`/api/v1/applications/${applicationId}/documents/complete`, {
        method: "POST",
        body: JSON.stringify({
          uploadId: initRes.uploadId,
          category,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          dataBase64,
        }),
      });

      void trackEvent("document_upload_succeeded", {
        category,
        autofill: true,
      });

      const extracted = completeRes.extracted ?? {
        source: "UNKNOWN",
        fieldsFilled: [],
      };
      onExtracted(completeRes.application, extracted);

      const hasAddressFields = Boolean(
        extracted.address && Object.keys(extracted.address).length > 0
      );
      const hasPersonalFields = Boolean(
        extracted.personalDetails &&
          Object.keys(extracted.personalDetails).length > 0
      );

      if (category === "ADDRESS_PROOF" && !hasAddressFields) {
        setStatusMessage(
          extracted.hint ||
            "No address block was detected. Upload the back side of your Aadhaar card (or full e-Aadhaar) to auto-fill address."
        );
      } else if (category === "IDENTITY_PROOF" && !hasPersonalFields) {
        setStatusMessage(
          extracted.hint ||
            "Document saved, but personal details could not be read clearly. Please enter them manually below."
        );
      } else if (extracted.fieldsFilled.length > 0) {
        const isPanVerified =
          category === "IDENTITY_PROOF" &&
          completeRes.application.kyc?.pan?.status === "VERIFIED";
        const isAadhaarVerified =
          category === "ADDRESS_PROOF" &&
          completeRes.application.kyc?.kyc?.status === "VERIFIED";
        setStatusMessage(
          `${isPanVerified ? "PAN eKYC Verified & " : isAadhaarVerified ? "Aadhaar eKYC Verified & " : ""}Auto-filled: ${extracted.fieldsFilled.join(", ")}. Please review the fields below.`
        );
      } else {
        setStatusMessage(
          extracted.hint ||
            "Document saved, but the text was too unclear to auto-fill. Please enter the fields manually below."
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not process this document."
      );
      void trackEvent("document_upload_failed", { category });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-amber-200/90 bg-[#fff8e1]/70 p-4 sm:p-5">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#b8860b] uppercase">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Auto-Fill &amp; Instant eKYC</span>
          </p>
          {ekycVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>eKYC Verified</span>
            </span>
          )}
        </div>
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="text-xs leading-relaxed text-slate-600">{subtitle}</p>
        {ekycVerified && ekycRef && (
          <p className="font-mono text-[11px] font-medium text-emerald-800">
            eKYC Ref: {ekycRef}
          </p>
        )}
        {alreadyUploadedFileName && !statusMessage && (
          <p className="truncate text-xs font-medium text-slate-700">
            Attached: {alreadyUploadedFileName}
          </p>
        )}
      </div>

      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          disabled={busy}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            void handleFileChange(f);
          }}
          className="hidden"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="ramoli-btn-gold inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Scanning document...</span>
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {alreadyUploadedFileName
                  ? "Re-upload & Scan"
                  : "Upload & Auto-Fill"}
              </span>
            </>
          )}
        </button>

        {statusMessage && (
          <p
            role="status"
            className="mt-3 flex items-start gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-medium text-slate-800 ring-1 ring-amber-200"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#b8860b]"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </p>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 ring-1 ring-rose-200"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
