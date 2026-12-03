"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileBarChart2,
  FileText,
  Gauge,
  LogOut,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";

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
}

interface CibilTradeline {
  lenderName: string;
  accountType: string;
  ownership: string;
  status: string;
  openedDate: string;
  sanctionedOrLimitInr: number;
  currentBalanceInr: number;
  emiInr: number;
  overdueInr: number;
  dpdStatus: string;
}

interface CibilEnquiry {
  institution: string;
  enquiryDate: string;
  purpose: string;
  amountInr: number;
}

interface CibilReport {
  controlNumber: string;
  bureau: string;
  mode: "LIVE" | "SANDBOX";
  score: number;
  riskBand: "EXCELLENT" | "GOOD" | "FAIR" | "HIGH_RISK";
  consentVerified: boolean;
  panMasked?: string;
  pulledAt: string;
  pulledBy: string;
  summary: {
    totalAccounts: number;
    activeAccounts: number;
    closedAccounts: number;
    totalSanctionedInr: number;
    totalCurrentBalanceInr: number;
    totalOverdueInr: number;
    creditUtilizationPct: number;
    onTimePaymentPct: number;
    creditAgeYears: number;
    enquiriesLast30Days: number;
    enquiriesLast90Days: number;
    foirPct: number;
    recommendation: "RECOMMEND_APPROVE" | "MANUAL_REVIEW" | "HIGH_RISK_DECLINE";
    recommendationNote: string;
  };
  tradelines: CibilTradeline[];
  enquiries: CibilEnquiry[];
}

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
    appId: string;
    doc: DocItem;
  } | null>(null);
  const [showCibilModal, setShowCibilModal] = useState(false);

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
    }
    setFailDocId(null);
    setFailReason("");
    setShowCibilModal(false);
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

  async function handleCibilCheck(appId: string) {
    setActionBusy("cibil");
    setErrorBanner(null);
    try {
      const res = await fetch(
        `/api/v1/admin/applications/${appId}/cibil/check`,
        {
          method: "POST",
          credentials: "include",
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
        showToast(
          `CIBIL Score fetched: ${data.data.cibilReport.score} (${data.data.cibilReport.riskBand.replaceAll("_", " ")}). Full report is ready.`
        );
      } else {
        setErrorBanner(data.error?.message || "Could not run CIBIL check.");
      }
    } catch {
      setErrorBanner("Network error while running CIBIL bureau check.");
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

  const cibil = selectedApp?.cibilReport;
  const cibilTone = cibil ? cibilScoreTone(cibil.score) : null;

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
                      {app.cibilReport && (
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

                {/* CIBIL Credit Bureau Verification Section */}
                <section className="space-y-3 rounded-2xl border border-amber-200/80 bg-[#fffbf0] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-[#b8860b]" />
                      <h3 className="text-sm font-bold text-slate-900">
                        CIBIL Credit Bureau Verification
                      </h3>
                      {cibil && (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#9a7009] ring-1 ring-amber-200">
                          {cibil.mode === "LIVE" ? "LIVE BUREAU" : "SANDBOX"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={actionBusy === "cibil"}
                        onClick={() => void handleCibilCheck(selectedApp.id)}
                        className="ramoli-btn-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition disabled:opacity-60"
                      >
                        <Gauge className="h-3.5 w-3.5" />
                        <span>
                          {actionBusy === "cibil"
                            ? "Checking CIBIL..."
                            : cibil
                              ? "Re-check CIBIL"
                              : "Check CIBIL Score"}
                        </span>
                      </button>
                      {cibil && (
                        <>
                          <button
                            type="button"
                            onClick={() => setShowCibilModal(true)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-semibold text-[#8c6506] hover:bg-amber-50"
                          >
                            <FileBarChart2 className="h-3.5 w-3.5" />
                            <span>View Full Report</span>
                          </button>
                          <a
                            href={`/api/v1/admin/applications/${selectedApp.id}/cibil/report`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Print / PDF</span>
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {!cibil ? (
                    <p className="text-xs text-slate-600">
                      Click <strong>Check CIBIL Score</strong> to pull the
                      applicant&apos;s credit score (300–900), FOIR, active
                      tradelines, overdue status, and generate the full
                      downloadable bureau report.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-12">
                        <div className="rounded-xl bg-white p-3.5 ring-1 ring-amber-200/80 sm:col-span-4">
                          <p className="text-[11px] font-semibold text-slate-500">
                            CIBIL SCORE (300–900)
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
                          <p className="mt-1.5 font-mono text-[10px] text-slate-400">
                            Control: {cibil.controlNumber}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:col-span-8 sm:grid-cols-4">
                          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                            <p className="text-[11px] text-slate-500">FOIR</p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900">
                              {cibil.summary.foirPct}%
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                            <p className="text-[11px] text-slate-500">
                              Utilization
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900">
                              {cibil.summary.creditUtilizationPct}%
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                            <p className="text-[11px] text-slate-500">
                              Overdue
                            </p>
                            <p
                              className={`mt-0.5 text-sm font-bold ${
                                cibil.summary.totalOverdueInr > 0
                                  ? "text-rose-700"
                                  : "text-emerald-700"
                              }`}
                            >
                              {formatInr(cibil.summary.totalOverdueInr)}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                            <p className="text-[11px] text-slate-500">
                              Active / Total
                            </p>
                            <p className="mt-0.5 text-sm font-bold text-slate-900">
                              {cibil.summary.activeAccounts} /{" "}
                              {cibil.summary.totalAccounts}
                            </p>
                          </div>
                          <div className="col-span-2 rounded-xl bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200/80 sm:col-span-4">
                            <strong className="text-slate-900">
                              {cibil.summary.recommendation.replaceAll("_", " ")}
                              :
                            </strong>{" "}
                            {cibil.summary.recommendationNote}
                          </div>
                        </div>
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
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {doc.fileName} &bull;{" "}
                                {(doc.sizeBytes / 1024).toFixed(1)} KB
                              </p>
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
                                  setPreviewDoc({ appId: selectedApp.id, doc })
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

                {/* Application Status Decision */}
                <section className="space-y-3 border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-bold text-slate-900">
                    Update Application Status
                  </h3>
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

      {/* Inline Document Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDoc.doc.label}`}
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
                  {previewDoc.doc.label}
                </h3>
                <p className="text-xs text-slate-500">
                  {previewDoc.doc.fileName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/v1/admin/applications/${previewDoc.appId}/documents/${previewDoc.doc.id}`}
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
              {previewDoc.doc.mimeType === "application/pdf" ? (
                <iframe
                  title={previewDoc.doc.fileName}
                  src={`/api/v1/admin/applications/${previewDoc.appId}/documents/${previewDoc.doc.id}`}
                  className="h-[72vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={`/api/v1/admin/applications/${previewDoc.appId}/documents/${previewDoc.doc.id}`}
                  alt={previewDoc.doc.label}
                  className="mx-auto max-h-[72vh] rounded-xl object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full CIBIL Report Modal */}
      {showCibilModal && selectedApp && cibil && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full CIBIL Credit Bureau Report"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setShowCibilModal(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-[#fffbf0] px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Full CIBIL Credit Bureau Report — {selectedApp.applicationRef}
                </h3>
                <p className="text-xs text-slate-600">
                  {selectedApp.personalDetails?.legalName || "Applicant"} &bull;
                  Control No:{" "}
                  <span className="font-mono font-semibold">
                    {cibil.controlNumber}
                  </span>{" "}
                  &bull; Pulled {formatDate(cibil.pulledAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/v1/admin/applications/${selectedApp.id}/cibil/report`}
                  target="_blank"
                  rel="noreferrer"
                  className="ramoli-btn-gold inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print / Save PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowCibilModal(false)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  aria-label="Close CIBIL report"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 overflow-auto p-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">CIBIL Score</p>
                  <p className={`text-2xl font-black ${cibilTone?.text}`}>
                    {cibil.score}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">
                    Total Current Balance
                  </p>
                  <p className="text-lg font-bold text-slate-900">
                    {formatInr(cibil.summary.totalCurrentBalanceInr)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">On-Time Payments</p>
                  <p className="text-lg font-bold text-slate-900">
                    {cibil.summary.onTimePaymentPct}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">
                    Credit History Age
                  </p>
                  <p className="text-lg font-bold text-slate-900">
                    {cibil.summary.creditAgeYears} yrs
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold tracking-wider text-slate-700 uppercase">
                  Credit Accounts (Tradelines)
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Lender</th>
                        <th className="px-3 py-2.5">Type</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Limit / Loan</th>
                        <th className="px-3 py-2.5 text-right">Balance</th>
                        <th className="px-3 py-2.5 text-right">EMI</th>
                        <th className="px-3 py-2.5 text-right">Overdue</th>
                        <th className="px-3 py-2.5">DPD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cibil.tradelines.map((t, idx) => (
                        <tr key={`${t.lenderName}-${idx}`}>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {t.lenderName}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {t.accountType.replaceAll("_", " ")}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                t.status === "ACTIVE"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            {formatInr(t.sanctionedOrLimitInr)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            {formatInr(t.currentBalanceInr)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            {formatInr(t.emiInr)}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-right font-mono font-semibold ${
                              t.overdueInr > 0
                                ? "text-rose-700"
                                : "text-slate-600"
                            }`}
                          >
                            {formatInr(t.overdueInr)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {t.dpdStatus}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold tracking-wider text-slate-700 uppercase">
                  Recent Credit Enquiries
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Institution</th>
                        <th className="px-3 py-2.5">Purpose</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cibil.enquiries.map((e, idx) => (
                        <tr key={`${e.institution}-${idx}`}>
                          <td className="px-3 py-2.5 font-mono text-slate-600">
                            {e.enquiryDate}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {e.institution}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {e.purpose}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono">
                            {formatInr(e.amountInr)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
