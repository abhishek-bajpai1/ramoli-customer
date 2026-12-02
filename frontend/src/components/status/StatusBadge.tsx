import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileWarning,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { STATUS_MODEL } from "@/lib/config/portal";
import type { ApplicationStatus } from "@/types/portal";

const TONE_STYLES = {
  neutral: "bg-slate-100 text-slate-800 border-slate-200",
  info: "bg-sky-50 text-sky-900 border-sky-200",
  warning: "bg-amber-50 text-amber-900 border-amber-200",
  success: "bg-[#fff8e1] text-emerald-900 border-amber-200",
  danger: "bg-rose-50 text-rose-900 border-rose-200",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const meta = STATUS_MODEL[status] ?? STATUS_MODEL.DRAFT;
  const Icon =
    meta.tone === "success"
      ? CheckCircle2
      : meta.tone === "warning"
        ? FileWarning
        : meta.tone === "danger"
          ? XCircle
          : meta.tone === "info"
            ? ShieldCheck
            : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${TONE_STYLES[meta.tone]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function AlertBanner({
  tone = "error",
  title,
  message,
}: {
  tone?: "error" | "warning" | "info" | "success";
  title?: string;
  message: string;
}) {
  const styles =
    tone === "error"
      ? "border-rose-200 bg-rose-50 text-rose-900"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50 text-amber-950"
        : tone === "success"
          ? "border-amber-200 bg-[#fff8e1] text-emerald-900"
          : "border-sky-200 bg-sky-50 text-sky-950";

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${styles}`}
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <p className={title ? "mt-0.5" : ""}>{message}</p>
      </div>
    </div>
  );
}
