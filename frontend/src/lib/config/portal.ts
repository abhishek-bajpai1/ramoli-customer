import type { ApplicationStatus, StatusMeta } from "@/types/portal";

export const STATUS_MODEL: Record<ApplicationStatus, StatusMeta> = {
  DRAFT: {
    key: "DRAFT",
    label: "Draft",
    message:
      "Your application has not been submitted. Continue where you left off.",
    tone: "neutral",
  },
  SUBMITTED: {
    key: "SUBMITTED",
    label: "Application Submitted",
    message: "We have received your application.",
    tone: "info",
  },
  VERIFICATION_PENDING: {
    key: "VERIFICATION_PENDING",
    label: "Verification in Progress",
    message: "We are verifying the information provided.",
    tone: "info",
  },
  DOCUMENTS_REQUIRED: {
    key: "DOCUMENTS_REQUIRED",
    label: "Action Required – Documents",
    message: "Please upload the requested documents to continue.",
    tone: "warning",
  },
  UNDER_REVIEW: {
    key: "UNDER_REVIEW",
    label: "Under Review",
    message: "Your application is being reviewed.",
    tone: "info",
  },
  ON_HOLD: {
    key: "ON_HOLD",
    label: "Temporarily On Hold",
    message: "Your application needs additional review. We will update you.",
    tone: "warning",
  },
  APPROVED: {
    key: "APPROVED",
    label: "Approved",
    message:
      "Your application has been approved, subject to next steps and final terms.",
    tone: "success",
  },
  REJECTED: {
    key: "REJECTED",
    label: "Not Approved",
    message:
      "We are unable to proceed. Please refer to the communication shared by Ramoli Finance.",
    tone: "danger",
  },
  SANCTIONED: {
    key: "SANCTIONED",
    label: "Sanction Issued",
    message: "Your sanction details are available for review.",
    tone: "success",
  },
  AGREEMENT_PENDING: {
    key: "AGREEMENT_PENDING",
    label: "Agreement Pending",
    message: "Please complete the required agreement formalities.",
    tone: "warning",
  },
  READY_FOR_DISBURSEMENT: {
    key: "READY_FOR_DISBURSEMENT",
    label: "Disbursement Processing",
    message: "Your application is in the disbursement process.",
    tone: "info",
  },
  DISBURSED: {
    key: "DISBURSED",
    label: "Disbursed",
    message: "The loan amount has been disbursed.",
    tone: "success",
  },
};

export const WIZARD_STEPS = [
  { number: 1, key: "onboarding", shortTitle: "Details", title: "Loan & Personal Details" },
  { number: 2, key: "financials", shortTitle: "Work & Bank", title: "Employment, Income & Bank" },
  { number: 3, key: "documentsSubmit", shortTitle: "Docs & Submit", title: "Optional Documents & Submit" },
] as const;

export function formatInr(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return "₹0";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso?: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
