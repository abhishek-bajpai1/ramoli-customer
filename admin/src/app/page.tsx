"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Eye,
  FileText,
  Gauge,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from "lucide-react";

interface DocAuthenticity {
  verdict: "GENUINE" | "SUSPICIOUS" | "LIKELY_FAKE";
  score: number;
  flags: string[];
  checksRun: string[];
  fileSha256: string;
  checkedAt: string;
}

interface DocItem {
  id: string;
  category: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  uploadedAt: string;
  reuploadReason?: string;
  authenticity?: DocAuthenticity;
}

interface CibilReport {
  controlNumber?: string;
  bureau: "TransUnion CIBIL" | "Experian" | "Equifax" | "CRIF High Mark";
  mode: "LIVE" | "MANUAL" | "SANDBOX";
  score: number;
  riskBand: "EXCELLENT" | "GOOD" | "FAIR" | "HIGH_RISK";
  consentVerified: boolean;
  panMasked?: string;
  pulledAt: string;
  pulledBy: string;
  remarks?: string;
  reportDocId?: string;
  reportFileName?: string;
  foirPct?: number;
}

interface RiskComplianceChecks {
  amlScreeningCleared: boolean;
  notPoliticallyExposed: boolean;
  sanctionsWatchlistCleared: boolean;
  kycIdentityMatched: boolean;
  incomeBankVerified: boolean;
  fraudDedupeCleared: boolean;
  riskCategory: "LOW" | "MEDIUM" | "HIGH";
  remarks?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

const COMPLIANCE_ITEMS: {
  key: keyof Pick<
    RiskComplianceChecks,
    | "amlScreeningCleared"
    | "notPoliticallyExposed"
    | "sanctionsWatchlistCleared"
    | "kycIdentityMatched"
    | "incomeBankVerified"
    | "fraudDedupeCleared"
  >;
  title: string;
  subtitle: string;
}[] = [
  {
    key: "amlScreeningCleared",
    title: "AML / CFT Screening Cleared",
    subtitle: "Anti-Money Laundering & Counter-Terrorism Financing check passed",
  },
  {
    key: "notPoliticallyExposed",
    title: "Not Politically Exposed (Non-PEP)",
    subtitle: "Applicant is not a Politically Exposed Person or related party",
  },
  {
    key: "sanctionsWatchlistCleared",
    title: "Sanctions & Watchlist Cleared",
    subtitle: "No match on RBI / UN / OFAC / MHA / SEBI negative watchlists",
  },
  {
    key: "kycIdentityMatched",
    title: "KYC & Identity Cross-Verified",
    subtitle: "PAN, Masked Aadhaar, Name & DOB verified with no tampering",
  },
  {
    key: "incomeBankVerified",
    title: "Income & Bank Details Verified",
    subtitle: "Employment, income/FOIR & Cancelled Cheque / IFSC verified",
  },
  {
    key: "fraudDedupeCleared",
    title: "Fraud & Dedupe Check Cleared",
    subtitle: "No duplicate identity or adverse fraud/bureau alerts",
  },
];

const DEFAULT_COMPLIANCE: RiskComplianceChecks = {
  amlScreeningCleared: false,
  notPoliticallyExposed: false,
  sanctionsWatchlistCleared: false,
  kycIdentityMatched: false,
  incomeBankVerified: false,
  fraudDedupeCleared: false,
  riskCategory: "LOW",
  remarks: "",
};

interface AdminApplication {
  id: string;
  applicationRef: string;
  status: string;
  updatedAt: string;
  submittedAt?: string;
  customerSummary?: {
    fullName?: string;
    email?: string;
    maskedMobile: string;
  };
  loanRequirement?: {
    requestedAmount: number;
    preferredTenureMonths: number;
    purpose: string;
  };
  personalDetails?: {
    legalName: string;
    dateOfBirth: string;
    gender: string;
    maskedPan?: string;
  };
  address?: {
    currentAddress: {
      line1: string;
      city: string;
      state: string;
      pinCode: string;
    };
  };
  employment?: {
    employmentType: string;
    employerOrBusinessName: string;
  };
  incomeObligations?: {
    monthlyNetIncome: number;
    totalExistingMonthlyEmi: number;
  };
  bankDetails?: {
    accountHolderName: string;
    maskedAccountNumber?: string;
    ifscCode: string;
    bankName?: string;
    branchName?: string;
    accountType: string;
  };
  kyc?: {
    pan?: { status: string; referenceId?: string };
    kyc?: { status: string; referenceId?: string };
  };
  cibilReport?: CibilReport;
  riskCompliance?: RiskComplianceChecks;
  documents: DocItem[];
}

type BucketKey = "PENDING" | "APPROVED" | "REJECTED" | "DRAFTS" | "ALL";

const PENDING_STATUSES = new Set([
  "SUBMITTED",
  "VERIFICATION_PENDING",
  "UNDER_REVIEW",
  "DOCUMENTS_REQUIRED",
  "ON_HOLD",
]);

const APPROVED_STATUSES = new Set([
  "APPROVED",
  "SANCTIONED",
  "AGREEMENT_PENDING",
  "READY_FOR_DISBURSEMENT",
  "DISBURSED",
]);

const STATUS_OPTIONS = [
  "DRAFT",
  "SUBMITTED",
  "VERIFICATION_PENDING",
  "DOCUMENTS_REQUIRED",
  "UNDER_REVIEW",
  "ON_HOLD",
  "APPROVED",
  "REJECTED",
  "SANCTIONED",
  "READY_FOR_DISBURSEMENT",
  "DISBURSED",
];

function matchesBucket(status: string, bucket: BucketKey): boolean {
  if (bucket === "ALL") return true;
  if (bucket === "PENDING") return PENDING_STATUSES.has(status);
  if (bucket === "APPROVED") return APPROVED_STATUSES.has(status);
  if (bucket === "REJECTED") return status === "REJECTED";
  if (bucket === "DRAFTS") return status === "DRAFT";
  return true;
}

function formatInr(n?: number) {
  if (n === undefined || n === null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

function formatDate(iso?: string) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatApplicantContact(summary?: AdminApplication["customerSummary"]) {
  if (!summary) return "";
  const parts: string[] = [];
  const mobile = summary.maskedMobile?.trim();
  const email = summary.email?.trim();
  if (mobile) parts.push(mobile);
  if (email && email.toLowerCase() !== mobile?.toLowerCase()) {
    parts.push(email);
  }
  return parts.join(" • ");
}

function statusPillClass(status: string) {
  if (APPROVED_STATUSES.has(status)) {
    return "bg-emerald-100 text-emerald-900 ring-emerald-200";
  }
  if (status === "REJECTED") {
    return "bg-rose-100 text-rose-900 ring-rose-200";
  }
  if (status === "DRAFT") {
    return "bg-slate-100 text-slate-700 ring-slate-200";
  }
  return "bg-[#fff8e1] text-[#9a7009] ring-amber-200";
}

function docBadgeClass(status: string) {
  if (status === "VERIFIED") {
    return "bg-emerald-100 text-emerald-900 border-emerald-200";
  }
  if (status === "REUPLOAD_REQUIRED" || status === "FAILED") {
    return "bg-rose-100 text-rose-900 border-rose-200";
  }
  return "bg-amber-50 text-amber-900 border-amber-200";
}

function docBadgeLabel(status: string) {
  if (status === "VERIFIED") return "PASSED";
  if (status === "REUPLOAD_REQUIRED") return "FAILED (Re-upload Req)";
  return status;
}

function cibilScoreTone(score: number) {
  if (score >= 750) {
    return {
      text: "text-emerald-700",
      bar: "bg-emerald-600",
      badge: "bg-emerald-100 text-emerald-900 border-emerald-200",
    };
  }
  if (score >= 700) {
    return {
      text: "text-[#b8860b]",
      bar: "bg-[#b8860b]",
      badge: "bg-amber-100 text-amber-900 border-amber-200",
    };
  }
  if (score >= 650) {
    return {
      text: "text-orange-700",
      bar: "bg-orange-500",
      badge: "bg-orange-100 text-orange-900 border-orange-200",
    };
  }
  return {
    text: "text-rose-700",
    bar: "bg-rose-600",
    badge: "bg-rose-100 text-rose-900 border-rose-200",
  };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const detailPanelRef = useRef<HTMLDivElement>(null);

  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeBucket, setActiveBucket] = useState<BucketKey>("PENDING");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [failDocId, setFailDocId] = useState<string | null>(null);
  const [failReason, setFailReason] = useState("");
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState("UNDER_REVIEW");
  const [statusNote, setStatusNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    mimeType: string;
    url: string;
  } | null>(null);

  const [editingCibil, setEditingCibil] = useState(false);
  const [cibilScoreInput, setCibilScoreInput] = useState("");
  const [cibilBureauInput, setCibilBureauInput] = useState<
    CibilReport["bureau"]
  >("TransUnion CIBIL");
  const [cibilControlInput, setCibilControlInput] = useState("");
  const [cibilRemarksInput, setCibilRemarksInput] = useState("");
  const [cibilPdfFile, setCibilPdfFile] = useState<File | null>(null);
  const [complianceForm, setComplianceForm] =
    useState<RiskComplianceChecks>(DEFAULT_COMPLIANCE);

  async function loadAll() {
    setLoading(true);
    setErrorBanner(null);
    try {
      const meRes = await fetch("/api/v1/admin/auth/me", {
        credentials: "include",
      });
      if (meRes.status === 401) {
        router.replace("/login");
        return;
      }
      const meJson = (await meRes.json()) as {
        data?: { admin?: { email: string } };
      };
      setAdminEmail(meJson.data?.admin?.email ?? "Admin");

      const appsRes = await fetch("/api/v1/admin/applications", {
        credentials: "include",
      });
      if (appsRes.status === 401) {
        router.replace("/login");
        return;
      }
      const appsJson = (await appsRes.json()) as {
        ok?: boolean;
        data?: { applications: AdminApplication[] };
        error?: { message?: string };
      };
      if (appsJson.ok && appsJson.data) {
        const list = appsJson.data.applications;
        setApplications(list);
        // If Pending Review is empty on first load, gracefully switch to All
        const hasPending = list.some((a) => PENDING_STATUSES.has(a.status));
        if (!selectedId && !hasPending && list.length > 0) {
          setActiveBucket("ALL");
        }
      } else {
        setErrorBanner(
          appsJson.error?.message || "Could not load applications."
        );
      }
    } catch {
      setErrorBanner("Network error while loading admin dashboard.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Always compute bucket counts live so KPI cards never go stale
  const bucketCounts = useMemo(() => {
    return {
      PENDING: applications.filter((a) => PENDING_STATUSES.has(a.status)).length,
      APPROVED: applications.filter((a) => APPROVED_STATUSES.has(a.status)).length,
      REJECTED: applications.filter((a) => a.status === "REJECTED").length,
      DRAFTS: applications.filter((a) => a.status === "DRAFT").length,
      ALL: applications.length,
    };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (!matchesBucket(a.status, activeBucket)) return false;
      if (!q) return true;
      const hay = [
        a.applicationRef,
        a.personalDetails?.legalName,
        a.personalDetails?.maskedPan,
        a.customerSummary?.fullName,
        a.customerSummary?.email,
        a.customerSummary?.maskedMobile,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [applications, search, activeBucket]);

  // Keep selectedApp strictly inside the active filtered bucket
  const selectedApp = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((a) => a.id === selectedId) ?? filtered[0];
  }, [filtered, selectedId]);

  useEffect(() => {
    if (selectedApp) {
      setNextStatus(selectedApp.status);
      const validCibil =
        selectedApp.cibilReport && selectedApp.cibilReport.mode !== "SANDBOX"
          ? selectedApp.cibilReport
          : undefined;
      setCibilScoreInput(validCibil ? String(validCibil.score) : "");
      setCibilBureauInput(validCibil?.bureau ?? "TransUnion CIBIL");
      setCibilControlInput(validCibil?.controlNumber ?? "");
      setCibilRemarksInput(validCibil?.remarks ?? "");
      setCibilPdfFile(null);
      setEditingCibil(false);
      setComplianceForm({
        ...DEFAULT_COMPLIANCE,
        ...(selectedApp.riskCompliance ?? {}),
        remarks: selectedApp.riskCompliance?.remarks ?? "",
      });
    }
    setFailDocId(null);
    setFailReason("");
  }, [selectedApp?.id, selectedApp?.status]);

  function showToast(msg: string) {
    setErrorBanner(null);
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  function handleSelectApplication(appId: string) {
    setSelectedId(appId);
    setFailDocId(null);
    setFailReason("");
    setErrorBanner(null);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(() => {
        detailPanelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 60);
    }
  }

  async function handleDocDecision(
    appId: string,
    docId: string,
    decision: "PASS" | "FAIL",
    reason?: string
  ) {
    setActionBusy(`${docId}:${decision}`);
    setErrorBanner(null);
    try {
      const res = await fetch(
        `/api/v1/admin/applications/${appId}/documents/${docId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ decision, reason }),
        }
      );
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        data?: { application: AdminApplication };
        error?: { message?: string };
      };
      if (res.ok && data.ok && data.data) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === appId
              ? { ...data.data!.application, customerSummary: a.customerSummary }
              : a
          )
        );
        setFailDocId(null);
        setFailReason("");
        showToast(
          decision === "PASS"
            ? "Document marked as PASSED."
            : "Document marked as FAILED & customer notified."
        );
      } else {
        setErrorBanner(
          data.error?.message || "Could not update document verification."
        );
      }
    } catch {
      setErrorBanner("Network error while updating document status.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleStatusUpdate(appId: string) {
    if (!nextStatus) return;
    setActionBusy("status");
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/v1/admin/applications/${appId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          status: nextStatus,
          customerMessage: statusNote.trim() || undefined,
        }),
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        data?: { application: AdminApplication };
        error?: { message?: string };
      };
      if (res.ok && data.ok && data.data) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === appId
              ? { ...data.data!.application, customerSummary: a.customerSummary }
              : a
          )
        );
        setStatusNote("");
        showToast(
          `Application status updated to ${nextStatus.replaceAll("_", " ")}.`
        );
      } else {
        setErrorBanner(
          data.error?.message || "Could not update application status."
        );
      }
    } catch {
      setErrorBanner("Network error while updating application status.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSaveManualCibil(appId: string) {
    const scoreNum = Number(cibilScoreInput);
    if (!Number.isInteger(scoreNum) || scoreNum < 300 || scoreNum > 900) {
      setErrorBanner("Enter a valid official CIBIL score between 300 and 900.");
      return;
    }

    setActionBusy("cibil");
    setErrorBanner(null);
    try {
      let pdfBase64: string | undefined;
      let pdfFileName: string | undefined;
      if (cibilPdfFile) {
        if (cibilPdfFile.size > 10 * 1024 * 1024) {
          setErrorBanner("Official CIBIL PDF must be smaller than 10 MB.");
          setActionBusy(null);
          return;
        }
        pdfBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || "");
            const idx = raw.indexOf(",");
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error("Could not read PDF file."));
          reader.readAsDataURL(cibilPdfFile);
        });
        pdfFileName = cibilPdfFile.name;
      }

      const res = await fetch(
        `/api/v1/admin/applications/${appId}/cibil/manual`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            score: scoreNum,
            bureau: cibilBureauInput,
            controlNumber: cibilControlInput.trim() || undefined,
            remarks: cibilRemarksInput.trim() || undefined,
            pdfBase64,
            pdfFileName,
          }),
        }
      );
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        data?: { application: AdminApplication; cibilReport: CibilReport };
        error?: { message?: string };
      };
      if (res.ok && data.ok && data.data) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === appId
              ? { ...data.data!.application, customerSummary: a.customerSummary }
              : a
          )
        );
        setEditingCibil(false);
        setCibilPdfFile(null);
        showToast(
          `Official ${data.data.cibilReport.bureau} score (${data.data.cibilReport.score}) saved.`
        );
      } else {
        setErrorBanner(
          data.error?.message || "Could not save official CIBIL record."
        );
      }
    } catch {
      setErrorBanner("Network error while saving CIBIL record.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSaveCompliance(appId: string) {
    setActionBusy("compliance");
    setErrorBanner(null);
    try {
      const res = await fetch(
        `/api/v1/admin/applications/${appId}/compliance`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            amlScreeningCleared: complianceForm.amlScreeningCleared,
            notPoliticallyExposed: complianceForm.notPoliticallyExposed,
            sanctionsWatchlistCleared: complianceForm.sanctionsWatchlistCleared,
            kycIdentityMatched: complianceForm.kycIdentityMatched,
            incomeBankVerified: complianceForm.incomeBankVerified,
            fraudDedupeCleared: complianceForm.fraudDedupeCleared,
            riskCategory: complianceForm.riskCategory,
            remarks: complianceForm.remarks?.trim() || undefined,
          }),
        }
      );
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        data?: {
          application: AdminApplication;
          riskCompliance: RiskComplianceChecks;
        };
        error?: { message?: string };
      };
      if (res.ok && data.ok && data.data) {
        setApplications((prev) =>
          prev.map((a) =>
            a.id === appId
              ? { ...data.data!.application, customerSummary: a.customerSummary }
              : a
          )
        );
        setComplianceForm({
          ...DEFAULT_COMPLIANCE,
          ...data.data.riskCompliance,
          remarks: data.data.riskCompliance.remarks ?? "",
        });
        showToast("Risk & Compliance checks saved and audit-logged.");
      } else {
        setErrorBanner(
          data.error?.message || "Could not save Risk & Compliance checks."
        );
      }
    } catch {
      setErrorBanner("Network error while saving Risk & Compliance checks.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/v1/admin/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    router.replace("/login");
  }

  if (loading && !adminEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fffdf7]">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-amber-200 border-t-[#b8860b]" />
          <p className="mt-3 text-sm text-slate-600">
            Loading Admin Dashboard...
          </p>
        </div>
      </div>
    );
  }

  const buckets: {
    key: BucketKey;
    label: string;
    count: number;
    countTone: string;
    activeRing: string;
  }[] = [
    {
      key: "PENDING",
      label: "Pending Review",
      count: bucketCounts.PENDING,
      countTone: "text-[#b8860b]",
      activeRing: "border-[#b8860b] bg-[#fff8e1] ring-2 ring-[#b8860b]/25",
    },
    {
      key: "APPROVED",
      label: "Approved / Disbursed",
      count: bucketCounts.APPROVED,
      countTone: "text-emerald-700",
      activeRing: "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20",
    },
    {
      key: "REJECTED",
      label: "Rejected Applications",
      count: bucketCounts.REJECTED,
      countTone: "text-rose-700",
      activeRing: "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20",
    },
    {
      key: "DRAFTS",
      label: "Drafts",
      count: bucketCounts.DRAFTS,
      countTone: "text-slate-600",
      activeRing: "border-slate-500 bg-slate-100/80 ring-2 ring-slate-400/25",
    },
    {
      key: "ALL",
      label: "All Applications",
      count: bucketCounts.ALL,
      countTone: "text-slate-900",
      activeRing: "border-slate-800 bg-slate-50 ring-2 ring-slate-800/15",
    },
  ];

  const cibil =
    selectedApp?.cibilReport && selectedApp.cibilReport.mode !== "SANDBOX"
      ? selectedApp.cibilReport
      : undefined;
  const cibilTone = cibil ? cibilScoreTone(cibil.score) : null;

  const complianceCheckedCount = COMPLIANCE_ITEMS.filter(
    (item) => complianceForm[item.key]
  ).length;
  const allComplianceCleared =
    complianceCheckedCount === COMPLIANCE_ITEMS.length;

  return (
    <div className="min-h-screen bg-[#fffdf7]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-amber-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-start gap-2">
            <img
              src="/ramoli-logo.png"
              alt="Ramoli Dealers Private Limited"
              className="h-9 w-auto object-contain sm:h-10"
            />
            <span className="mt-0.5 rounded-full border border-[#d4a017]/50 bg-[#fff8e1] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#9a7009] uppercase">
              Admin Panel
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-xs font-medium text-slate-600 sm:inline">
              {adminEmail}
            </span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
        {toast && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{toast}</span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-bold text-rose-700 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Clickable Application Buckets */}
        <section aria-label="Application Buckets">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {buckets.map((b) => {
              const isActive = activeBucket === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => setActiveBucket(b.key)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    isActive
                      ? b.activeRing
                      : "border-amber-200/70 bg-white hover:border-amber-300 hover:bg-amber-50/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-600">
                      {b.label}
                    </p>
                    {isActive && (
                      <span className="h-2 w-2 rounded-full bg-[#b8860b]" />
                    )}
                  </div>
                  <p className={`mt-1.5 text-2xl font-extrabold ${b.countTone}`}>
                    {b.count}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bucket Header + Search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-base font-bold text-slate-900">
              {buckets.find((b) => b.key === activeBucket)?.label}{" "}
              <span className="text-sm font-semibold text-slate-500">
                ({filtered.length})
              </span>
            </h1>
            <p className="text-xs text-slate-500">
              Click any bucket above to switch between Pending Review, Approved,
              Rejected, and Draft applications.
            </p>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, name, PAN, email..."
              className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900"
            />
          </div>
        </div>

        {/* Main Split Workbench */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Bucket Queue */}
          <div className="space-y-2.5 lg:col-span-4">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No applications in{" "}
                <strong>
                  {buckets.find((b) => b.key === activeBucket)?.label}
                </strong>
                .
              </div>
            ) : (
              filtered.map((app) => {
                const active = selectedApp?.id === app.id;
                const verifiedCount = app.documents.filter(
                  (d) => d.status === "VERIFIED"
                ).length;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => handleSelectApplication(app.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-[#b8860b] bg-[#fff8e1]/80 shadow-sm"
                        : "border-slate-200 bg-white hover:border-amber-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {app.applicationRef}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ring-1 ${statusPillClass(app.status)}`}
                      >
                        {app.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-slate-900">
                      {app.personalDetails?.legalName ||
                        app.customerSummary?.fullName ||
                        "Applicant"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {app.loanRequirement
                        ? `${formatInr(app.loanRequirement.requestedAmount)} • ${app.loanRequirement.preferredTenureMonths} mo`
                        : "Loan details pending"}{" "}
                      &bull; {app.documents.length} doc(s) ({verifiedCount}{" "}
                      passed)
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>Updated {formatDate(app.updatedAt)}</span>
                      {app.cibilReport && app.cibilReport.mode !== "SANDBOX" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-700">
                          CIBIL {app.cibilReport.score}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Detail, CIBIL & Document Pass/Fail Workbench */}
          <div ref={detailPanelRef} className="lg:col-span-8">
            {!selectedApp ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Select an application from the bucket to inspect details, run
                CIBIL check, and verify documents.
              </div>
            ) : (
              <div className="space-y-6 rounded-2xl border border-amber-200/80 bg-white p-5 shadow-2xs sm:p-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#b8860b]">
                      {selectedApp.applicationRef}
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-slate-900">
                      {selectedApp.personalDetails?.legalName ||
                        selectedApp.customerSummary?.fullName ||
                        "Applicant"}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatApplicantContact(selectedApp.customerSummary) ||
                        "Contact pending"}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ring-1 ${statusPillClass(selectedApp.status)}`}
                    >
                      {selectedApp.status.replaceAll("_", " ")}
                    </span>
                    {selectedApp.kyc?.pan?.status === "VERIFIED" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        eKYC Verified ({selectedApp.kyc.pan.referenceId})
                      </span>
                    )}
                  </div>
                </div>

                {/* Applicant Snapshot */}
                <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Loan Amount</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">
                      {selectedApp.loanRequirement
                        ? `${formatInr(selectedApp.loanRequirement.requestedAmount)} (${selectedApp.loanRequirement.preferredTenureMonths}m)`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">PAN (Masked)</dt>
                    <dd className="mt-0.5 font-mono font-bold text-slate-900">
                      {selectedApp.personalDetails?.maskedPan || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Monthly Income</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">
                      {formatInr(selectedApp.incomeObligations?.monthlyNetIncome)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Employment</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {selectedApp.employment?.employerOrBusinessName || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Bank &amp; IFSC</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {selectedApp.bankDetails?.maskedAccountNumber || "—"}{" "}
                      {selectedApp.bankDetails?.ifscCode
                        ? `(${selectedApp.bankDetails.ifscCode})`
                        : ""}
                    </dd>
                    {(selectedApp.bankDetails?.bankName ||
                      selectedApp.bankDetails?.branchName) && (
                      <dd className="mt-0.5 text-[11px] text-slate-600">
                        {[
                          selectedApp.bankDetails?.bankName,
                          selectedApp.bankDetails?.branchName,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-slate-500">City / PIN</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {selectedApp.address
                        ? `${selectedApp.address.currentAddress.city} – ${selectedApp.address.currentAddress.pinCode}`
                        : "—"}
                    </dd>
                  </div>
                </dl>

                {/* Official CIBIL Verification (Manual Score + PDF Upload) */}
                <section className="space-y-3 rounded-2xl border border-amber-200/80 bg-[#fffbf0] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-[#b8860b]" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Official CIBIL Verification
                      </h3>
                      {cibil ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                          VERIFIED RECORD
                        </span>
                      ) : (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                          Manual Entry / PDF Upload
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {cibil?.reportDocId && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              title: `Official ${cibil.bureau} Report`,
                              fileName:
                                cibil.reportFileName || "CIBIL_Report.pdf",
                              mimeType: "application/pdf",
                              url: `/api/v1/admin/applications/${selectedApp.id}/cibil/pdf`,
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-semibold text-[#8c6506] hover:bg-amber-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Official CIBIL PDF</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingCibil((v) => !v)}
                        className="ramoli-btn-gold inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {editingCibil
                            ? "Close Form"
                            : cibil
                              ? "Update CIBIL Record"
                              : "Add Verified CIBIL Score & PDF"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {!cibil && !editingCibil && (
                    <p className="text-xs text-slate-600">
                      Automated bureau API is disabled to prevent simulated
                      scores. Click{" "}
                      <strong>Add Verified CIBIL Score &amp; PDF</strong> to
                      record the applicant&apos;s genuine CIBIL score and attach
                      the official bureau report PDF.
                    </p>
                  )}

                  {cibil && !editingCibil && (
                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="rounded-xl bg-white p-3.5 ring-1 ring-amber-200/80 sm:col-span-4">
                        <p className="text-[11px] font-semibold text-slate-500">
                          {cibil.bureau.toUpperCase()} SCORE
                        </p>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span
                            className={`text-3xl font-black ${cibilTone?.text}`}
                          >
                            {cibil.score}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${cibilTone?.badge}`}
                          >
                            {cibil.riskBand.replaceAll("_", " ")}
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${cibilTone?.bar}`}
                            style={{
                              width: `${Math.max(0, Math.min(100, Math.round(((cibil.score - 300) / 600) * 100)))}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:col-span-8">
                        <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                          <p className="text-[11px] text-slate-500">
                            Calculated FOIR
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {cibil.foirPct !== undefined
                              ? `${cibil.foirPct}%`
                              : "—"}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                          <p className="text-[11px] text-slate-500">
                            Control Number
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-bold text-slate-900">
                            {cibil.controlNumber || "—"}
                          </p>
                        </div>
                        <div className="col-span-2 rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200/80">
                          <p>
                            <strong>Recorded by:</strong> {cibil.pulledBy} on{" "}
                            {formatDate(cibil.pulledAt)}
                          </p>
                          {cibil.remarks && (
                            <p className="mt-1 text-slate-600">
                              <strong>Remarks:</strong> {cibil.remarks}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {editingCibil && (
                    <div className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-amber-200">
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Verified CIBIL Score (300–900){" "}
                            <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="number"
                            min={300}
                            max={900}
                            value={cibilScoreInput}
                            onChange={(e) => setCibilScoreInput(e.target.value)}
                            placeholder="e.g. 765"
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Credit Bureau
                          </label>
                          <select
                            value={cibilBureauInput}
                            onChange={(e) =>
                              setCibilBureauInput(
                                e.target.value as CibilReport["bureau"]
                              )
                            }
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
                          >
                            <option value="TransUnion CIBIL">
                              TransUnion CIBIL
                            </option>
                            <option value="Experian">Experian</option>
                            <option value="Equifax">Equifax</option>
                            <option value="CRIF High Mark">
                              CRIF High Mark
                            </option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Control Number (Optional)
                          </label>
                          <input
                            type="text"
                            value={cibilControlInput}
                            onChange={(e) =>
                              setCibilControlInput(e.target.value)
                            }
                            placeholder="From official PDF"
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-xs text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Upload Official CIBIL Report PDF (Optional, max 10
                            MB)
                          </label>
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={(e) =>
                              setCibilPdfFile(e.target.files?.[0] ?? null)
                            }
                            className="mt-1 block w-full rounded-lg border border-slate-300 bg-slate-50 p-1.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#fff8e1] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#9a7009]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700">
                            Underwriting Remarks (Optional)
                          </label>
                          <input
                            type="text"
                            value={cibilRemarksInput}
                            onChange={(e) =>
                              setCibilRemarksInput(e.target.value)
                            }
                            placeholder="e.g. Zero DPD, 2 active credit cards"
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={actionBusy === "cibil"}
                          onClick={() =>
                            void handleSaveManualCibil(selectedApp.id)
                          }
                          className="ramoli-btn-gold inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {actionBusy === "cibil"
                              ? "Saving..."
                              : "Save Official CIBIL Record"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCibil(false)}
                          className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {/* Document Verification Section (Inline Preview + PASS / FAIL) */}
                <section className="space-y-3">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileText className="h-4 w-4 text-[#b8860b]" />
                    <span>
                      Uploaded Documents ({selectedApp.documents.length})
                    </span>
                  </h3>

                  {selectedApp.documents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                      No documents uploaded by this applicant yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedApp.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-xl border border-slate-200 p-4"
                        >
                          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900">
                                  {doc.label}
                                </span>
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${docBadgeClass(doc.status)}`}
                                >
                                  {docBadgeLabel(doc.status)}
                                </span>
                                {doc.authenticity && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                      doc.authenticity.verdict === "GENUINE"
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                        : doc.authenticity.verdict === "SUSPICIOUS"
                                          ? "border-amber-300 bg-amber-100 text-amber-900"
                                          : "border-rose-300 bg-rose-100 text-rose-900"
                                    }`}
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    <span>
                                      {doc.authenticity.verdict === "GENUINE"
                                        ? `Authentic (${doc.authenticity.score}/100)`
                                        : doc.authenticity.verdict === "SUSPICIOUS"
                                          ? `Suspicious (${doc.authenticity.score}/100)`
                                          : `Likely Fake (${doc.authenticity.score}/100)`}
                                    </span>
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {doc.fileName} &bull;{" "}
                                {(doc.sizeBytes / 1024).toFixed(1)} KB
                              </p>
                              {doc.authenticity &&
                                doc.authenticity.flags.length > 0 && (
                                  <ul className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-950">
                                    {doc.authenticity.flags.map((flag, i) => (
                                      <li
                                        key={i}
                                        className="flex items-start gap-1.5"
                                      >
                                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                                        <span>{flag}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              {doc.reuploadReason && (
                                <p className="mt-1 text-xs font-medium text-rose-700">
                                  Fail Reason: {doc.reuploadReason}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    title: doc.label,
                                    fileName: doc.fileName,
                                    mimeType: doc.mimeType,
                                    url: `/api/v1/admin/applications/${selectedApp.id}/documents/${doc.id}`,
                                  })
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>View Doc</span>
                              </button>

                              <button
                                type="button"
                                disabled={actionBusy !== null}
                                onClick={() =>
                                  void handleDocDecision(
                                    selectedApp.id,
                                    doc.id,
                                    "PASS"
                                  )
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Pass</span>
                              </button>

                              <button
                                type="button"
                                disabled={actionBusy !== null}
                                onClick={() => {
                                  setFailDocId(doc.id);
                                  setFailReason(doc.reuploadReason || "");
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>Fail</span>
                              </button>
                            </div>
                          </div>

                          {failDocId === doc.id && (
                            <div className="mt-3 flex flex-col gap-2 rounded-xl bg-rose-50 p-3 sm:flex-row">
                              <input
                                type="text"
                                value={failReason}
                                onChange={(e) => setFailReason(e.target.value)}
                                placeholder="Reason for failing (e.g. Blurry PAN image, please re-upload)"
                                className="min-h-[40px] flex-1 rounded-lg border border-rose-200 bg-white px-3 text-xs text-slate-900"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={actionBusy !== null}
                                  onClick={() =>
                                    void handleDocDecision(
                                      selectedApp.id,
                                      doc.id,
                                      "FAIL",
                                      failReason
                                    )
                                  }
                                  className="min-h-[40px] rounded-lg bg-rose-700 px-3.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                                >
                                  Confirm Fail
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setFailDocId(null)}
                                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Risk & Compliance Checks (AML / Non-PEP / Sanctions / RBI) */}
                <section className="space-y-4 border-t border-slate-100 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClipboardCheck className="h-4 w-4 text-[#b8860b]" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Risk &amp; Compliance Checks (AML / PEP)
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          allComplianceCleared
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {complianceCheckedCount} / {COMPLIANCE_ITEMS.length}{" "}
                        Cleared
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetVal = !allComplianceCleared;
                        setComplianceForm((prev) => ({
                          ...prev,
                          amlScreeningCleared: targetVal,
                          notPoliticallyExposed: targetVal,
                          sanctionsWatchlistCleared: targetVal,
                          kycIdentityMatched: targetVal,
                          incomeBankVerified: targetVal,
                          fraudDedupeCleared: targetVal,
                        }));
                      }}
                      className="text-xs font-semibold text-[#b8860b] hover:underline"
                    >
                      {allComplianceCleared ? "Uncheck All" : "Tick All Checks"}
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {COMPLIANCE_ITEMS.map((item) => {
                      const checked = complianceForm[item.key];
                      return (
                        <label
                          key={item.key}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                            checked
                              ? "border-emerald-300 bg-emerald-50/60"
                              : "border-slate-200 bg-white hover:border-amber-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setComplianceForm((prev) => ({
                                ...prev,
                                [item.key]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                          />
                          <span>
                            <span className="block text-xs font-bold text-slate-900">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-slate-600">
                              {item.subtitle}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        RBI Risk Category
                      </label>
                      <select
                        value={complianceForm.riskCategory}
                        onChange={(e) =>
                          setComplianceForm((prev) => ({
                            ...prev,
                            riskCategory: e.target
                              .value as RiskComplianceChecks["riskCategory"],
                          }))
                        }
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                      >
                        <option value="LOW">Low Risk</option>
                        <option value="MEDIUM">Medium Risk</option>
                        <option value="HIGH">High Risk</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Compliance Officer Remarks (Optional)
                      </label>
                      <input
                        type="text"
                        value={complianceForm.remarks ?? ""}
                        onChange={(e) =>
                          setComplianceForm((prev) => ({
                            ...prev,
                            remarks: e.target.value,
                          }))
                        }
                        placeholder="e.g. Screened on AML & PEP lists — no adverse findings"
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={actionBusy === "compliance"}
                      onClick={() => void handleSaveCompliance(selectedApp.id)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {actionBusy === "compliance"
                          ? "Saving..."
                          : "Save Risk & Compliance Sign-Off"}
                      </span>
                    </button>
                    {selectedApp.riskCompliance?.reviewedAt && (
                      <p className="text-[11px] text-slate-500">
                        Last signed off by{" "}
                        <strong>{selectedApp.riskCompliance.reviewedBy}</strong>{" "}
                        on {formatDate(selectedApp.riskCompliance.reviewedAt)}
                      </p>
                    )}
                  </div>
                </section>

                {/* Application Status Decision */}
                <section className="space-y-3 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-900">
                    Update Application Status
                  </h3>
                  {APPROVED_STATUSES.has(nextStatus) && !allComplianceCleared && (
                    <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>
                        Reminder: {COMPLIANCE_ITEMS.length - complianceCheckedCount}{" "}
                        Risk &amp; Compliance check(s) (AML / Non-PEP) are still
                        unchecked above.
                      </span>
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select
                      aria-label="Application status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional customer-visible message"
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={actionBusy === "status"}
                    onClick={() => void handleStatusUpdate(selectedApp.id)}
                    className="ramoli-btn-gold inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 text-xs font-semibold transition disabled:opacity-60"
                  >
                    {actionBusy === "status"
                      ? "Updating..."
                      : "Save Application Status"}
                  </button>
                </section>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Inline Document & Official CIBIL PDF Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDoc.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {previewDoc.title}
                </h3>
                <p className="text-xs text-slate-500">{previewDoc.fileName}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Open in New Tab</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                  aria-label="Close document preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {previewDoc.mimeType === "application/pdf" ? (
                <iframe
                  title={previewDoc.fileName}
                  src={previewDoc.url}
                  className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="mx-auto max-h-[72vh] rounded-xl object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
