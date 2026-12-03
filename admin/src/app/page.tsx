"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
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
    accountType: string;
  };
  kyc?: {
    pan?: { status: string; referenceId?: string };
    kyc?: { status: string; referenceId?: string };
  };
  documents: DocItem[];
}

interface Stats {
  total: number;
  drafts: number;
  pendingReview: number;
  approved: number;
  rejected: number;
}

const STATUS_OPTIONS = [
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

function formatInr(n?: number) {
  if (!n) return "—";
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

export default function AdminDashboardPage() {
  const router = useRouter();
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    drafts: 0,
    pendingReview: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [failDocId, setFailDocId] = useState<string | null>(null);
  const [failReason, setFailReason] = useState("");
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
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
      const appsJson = (await appsRes.json()) as {
        ok?: boolean;
        data?: { applications: AdminApplication[]; stats: Stats };
      };
      if (appsJson.ok && appsJson.data) {
        setApplications(appsJson.data.applications);
        setStats(appsJson.data.stats);
        if (!selectedId && appsJson.data.applications[0]) {
          setSelectedId(appsJson.data.applications[0].id);
          setNextStatus(appsJson.data.applications[0].status);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        a.applicationRef,
        a.personalDetails?.legalName,
        a.customerSummary?.fullName,
        a.customerSummary?.email,
        a.customerSummary?.maskedMobile,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [applications, search, statusFilter]);

  const selectedApp = useMemo(
    () => applications.find((a) => a.id === selectedId) ?? filtered[0] ?? null,
    [applications, selectedId, filtered]
  );

  useEffect(() => {
    if (selectedApp) {
      setNextStatus(selectedApp.status);
    }
  }, [selectedApp?.id, selectedApp?.status]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }

  async function handleDocDecision(
    appId: string,
    docId: string,
    decision: "PASS" | "FAIL",
    reason?: string
  ) {
    setActionBusy(`${docId}:${decision}`);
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
      const data = (await res.json()) as {
        ok?: boolean;
        data?: { application: AdminApplication };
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
      }
    } finally {
      setActionBusy(null);
    }
  }

  async function handleStatusUpdate(appId: string) {
    if (!nextStatus) return;
    setActionBusy("status");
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
      const data = (await res.json()) as {
        ok?: boolean;
        data?: { application: AdminApplication };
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
        showToast(`Application status updated to ${nextStatus}.`);
      }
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
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-amber-200 border-t-[#b8860b]" />
          <p className="mt-3 text-sm text-slate-600">Loading Admin Dashboard...</p>
        </div>
      </div>
    );
  }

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
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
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

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{toast}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: "Total Applications", value: stats.total, tone: "text-slate-900" },
            { label: "Pending Review", value: stats.pendingReview, tone: "text-[#b8860b]" },
            { label: "Drafts", value: stats.drafts, tone: "text-slate-600" },
            { label: "Approved / Disbursed", value: stats.approved, tone: "text-emerald-700" },
            { label: "Rejected", value: stats.rejected, tone: "text-rose-700" },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl border border-amber-200/70 bg-white p-4 shadow-2xs"
            >
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <p className={`mt-1 text-2xl font-bold ${k.tone}`}>{k.value}</p>
            </div>
          ))}
        </div>

        {/* Search & Status Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ref (RML-PL-...), applicant name, email, mobile..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pr-3.5 pl-10 text-sm text-slate-900"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>

        {/* Main Split Workbench */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Queue */}
          <div className="space-y-2.5 lg:col-span-5">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No matching applications found.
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
                    onClick={() => setSelectedId(app.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-[#b8860b] bg-[#fff8e1]/70 shadow-sm"
                        : "border-slate-200 bg-white hover:border-amber-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {app.applicationRef}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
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
                    <p className="mt-1 text-[11px] text-slate-400">
                      Updated {formatDate(app.updatedAt)}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right Detail & Document Pass/Fail Workbench */}
          <div className="lg:col-span-7">
            {!selectedApp ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Select an application from the left to inspect and verify
                documents.
              </div>
            ) : (
              <div className="space-y-6 rounded-2xl border border-amber-200/80 bg-white p-6 shadow-2xs">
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
                      {selectedApp.customerSummary?.maskedMobile}
                      {selectedApp.customerSummary?.email
                        ? ` • ${selectedApp.customerSummary.email}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="rounded-full bg-[#fff8e1] px-3 py-1 text-xs font-bold text-[#9a7009] ring-1 ring-amber-200">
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
                      {formatInr(selectedApp.loanRequirement?.requestedAmount)}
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
                    <dt className="text-slate-500">Bank (Masked)</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {selectedApp.bankDetails?.maskedAccountNumber || "—"}{" "}
                      {selectedApp.bankDetails?.ifscCode
                        ? `(${selectedApp.bankDetails.ifscCode})`
                        : ""}
                    </dd>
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

                {/* Document Verification Section (View + PASS / FAIL) */}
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
                              <a
                                href={`/api/v1/admin/applications/${selectedApp.id}/documents/${doc.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <span>View Doc</span>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>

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
                                  onClick={() =>
                                    void handleDocDecision(
                                      selectedApp.id,
                                      doc.id,
                                      "FAIL",
                                      failReason
                                    )
                                  }
                                  className="min-h-[40px] rounded-lg bg-rose-700 px-3.5 text-xs font-semibold text-white hover:bg-rose-800"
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
    </div>
  );
}
