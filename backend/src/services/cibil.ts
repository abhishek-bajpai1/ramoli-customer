import crypto from "crypto";
import type {
  CibilEnquiry,
  CibilReport,
  CibilTradeline,
  LoanApplication,
} from "../types/portal";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

function deterministicInt(seed: string, min: number, max: number): number {
  const hash = crypto.createHash("sha256").update(seed).digest();
  const num = hash.readUInt32BE(0);
  return min + (num % (max - min + 1));
}

function estimateMonthlyEmi(
  principal: number,
  tenureMonths: number,
  annualRatePct = 14.5
): number {
  if (!principal || !tenureMonths) return 0;
  const r = annualRatePct / 12 / 100;
  const pow = Math.pow(1 + r, tenureMonths);
  return Math.round((principal * r * pow) / (pow - 1));
}

/**
 * Runs a TransUnion CIBIL Credit Bureau check for an application.
 * - If CIBIL_API_URL & CIBIL_API_KEY are configured in .env, calls the live NBFC bureau gateway.
 * - Otherwise runs a deterministic NBFC Sandbox bureau engine anchored to the applicant's PAN,
 *   income, existing EMIs, and requested loan amount so underwriters can test full CIBIL reports.
 */
export async function runCibilBureauCheck(
  app: LoanApplication,
  pulledBy: string
): Promise<CibilReport> {
  const now = new Date();
  const nowIso = now.toISOString();
  const seedBase = `${app.personalDetails?.maskedPan || app.applicationRef}:${app.id}`;
  const consentVerified = app.consents.some(
    (c) => c.key === "CREDIT_BUREAU_CONSENT" && c.accepted
  );

  // Live CIBIL Gateway hook (activated automatically when NBFC credentials are set in .env)
  const liveUrl = process.env.CIBIL_API_URL?.trim();
  const liveKey = process.env.CIBIL_API_KEY?.trim();
  if (liveUrl && liveKey) {
    try {
      const res = await fetch(liveUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${liveKey}`,
        },
        body: JSON.stringify({
          applicationRef: app.applicationRef,
          legalName: app.personalDetails?.legalName,
          dateOfBirth: app.personalDetails?.dateOfBirth,
          maskedPan: app.personalDetails?.maskedPan,
          consentVerified,
        }),
      });
      if (res.ok) {
        const payload = (await res.json()) as Partial<CibilReport>;
        if (typeof payload.score === "number" && payload.summary) {
          return {
            ...(payload as CibilReport),
            bureau: "TransUnion CIBIL",
            mode: "LIVE",
            pulledAt: nowIso,
            pulledBy,
          };
        }
      }
    } catch (err) {
      console.warn(
        "[Ramoli CIBIL] Live gateway unreachable, falling back to sandbox:",
        (err as Error).message
      );
    }
  }

  // Deterministic NBFC Sandbox CIBIL Engine
  const monthlyIncome = app.incomeObligations?.monthlyNetIncome ?? 50000;
  const existingEmi = app.incomeObligations?.totalExistingMonthlyEmi ?? 0;
  const reqAmount = app.loanRequirement?.requestedAmount ?? 200000;
  const reqTenure = app.loanRequirement?.preferredTenureMonths ?? 36;
  const proposedEmi = estimateMonthlyEmi(reqAmount, reqTenure);
  const foirPct =
    monthlyIncome > 0
      ? Math.min(99, Math.round(((existingEmi + proposedEmi) / monthlyIncome) * 100))
      : 50;

  // Compute realistic score anchored to applicant profile + deterministic hash
  let baseScore = deterministicInt(`${seedBase}:score`, 675, 815);
  if (app.kyc?.pan?.status === "VERIFIED") baseScore += 18;
  if (existingEmi === 0) baseScore += 15;
  if (foirPct > 65) baseScore -= 45;
  const score = Math.max(580, Math.min(860, baseScore));

  const riskBand: CibilReport["riskBand"] =
    score >= 750
      ? "EXCELLENT"
      : score >= 700
        ? "GOOD"
        : score >= 650
          ? "FAIR"
          : "HIGH_RISK";

  const creditAgeYears = Number(
    (deterministicInt(`${seedBase}:age`, 24, 96) / 12).toFixed(1)
  );
  const creditUtilizationPct =
    score >= 750
      ? deterministicInt(`${seedBase}:util`, 12, 32)
      : score >= 700
        ? deterministicInt(`${seedBase}:util`, 28, 52)
        : deterministicInt(`${seedBase}:util`, 55, 84);
  const onTimePaymentPct =
    score >= 750 ? 100 : score >= 700 ? 97 : score >= 650 ? 91 : 82;

  const hasOverdue = score < 660;
  const ccLimit = Math.round(Math.max(50000, monthlyIncome * 2.5) / 10000) * 10000;
  const ccBalance = Math.round((ccLimit * creditUtilizationPct) / 100);
  const overdueAmount = hasOverdue ? deterministicInt(`${seedBase}:ovd`, 3500, 18000) : 0;

  const tradelines: CibilTradeline[] = [
    {
      lenderName: "HDFC Bank Ltd.",
      accountType: "CREDIT_CARD",
      ownership: "INDIVIDUAL",
      status: "ACTIVE",
      openedDate: "2022-04-15",
      sanctionedOrLimitInr: ccLimit,
      currentBalanceInr: ccBalance,
      emiInr: Math.round(ccBalance * 0.05),
      overdueInr: overdueAmount,
      dpdStatus: hasOverdue ? "030 (SMA-1)" : "000 (Standard)",
    },
    {
      lenderName: "ICICI Bank Ltd.",
      accountType: "CONSUMER_DURABLE",
      ownership: "INDIVIDUAL",
      status: "CLOSED",
      openedDate: "2021-09-10",
      sanctionedOrLimitInr: 85000,
      currentBalanceInr: 0,
      emiInr: 0,
      overdueInr: 0,
      dpdStatus: "000 (Closed - Paid in Full)",
    },
  ];

  if (existingEmi > 0) {
    const loanSanctioned = Math.round((existingEmi * 28) / 10000) * 10000;
    const loanBalance = Math.round(loanSanctioned * 0.58);
    tradelines.unshift({
      lenderName: "State Bank of India",
      accountType: "PERSONAL_LOAN",
      ownership: "INDIVIDUAL",
      status: "ACTIVE",
      openedDate: "2023-11-01",
      sanctionedOrLimitInr: loanSanctioned,
      currentBalanceInr: loanBalance,
      emiInr: existingEmi,
      overdueInr: 0,
      dpdStatus: "000 (Standard)",
    });
  } else {
    tradelines.push({
      lenderName: "Axis Bank Ltd.",
      accountType: "CREDIT_CARD",
      ownership: "INDIVIDUAL",
      status: "ACTIVE",
      openedDate: "2023-02-20",
      sanctionedOrLimitInr: 120000,
      currentBalanceInr: Math.round(120000 * 0.14),
      emiInr: 0,
      overdueInr: 0,
      dpdStatus: "000 (Standard)",
    });
  }

  const enquiries: CibilEnquiry[] = [
    {
      institution: "Ramoli Dealers Private Limited",
      enquiryDate: nowIso.slice(0, 10),
      purpose: "Personal Loan",
      amountInr: reqAmount,
    },
  ];
  if (score < 740) {
    const prevDate = new Date(now.getTime() - 42 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    enquiries.push({
      institution: "Bajaj Finance Ltd.",
      enquiryDate: prevDate,
      purpose: "Personal Loan",
      amountInr: Math.round(reqAmount * 0.8),
    });
  }

  const activeAccounts = tradelines.filter((t) => t.status === "ACTIVE").length;
  const closedAccounts = tradelines.filter((t) => t.status === "CLOSED").length;
  const totalSanctionedInr = tradelines.reduce(
    (sum, t) => sum + t.sanctionedOrLimitInr,
    0
  );
  const totalCurrentBalanceInr = tradelines.reduce(
    (sum, t) => sum + t.currentBalanceInr,
    0
  );
  const totalOverdueInr = tradelines.reduce((sum, t) => sum + t.overdueInr, 0);

  let recommendation: CibilReport["summary"]["recommendation"];
  let recommendationNote: string;
  if (score >= 730 && totalOverdueInr === 0 && foirPct <= 55) {
    recommendation = "RECOMMEND_APPROVE";
    recommendationNote = `Strong bureau score (${score}) with clean repayment history and healthy FOIR (${foirPct}%). Eligible for standard Personal Loan terms.`;
  } else if (score >= 660 && foirPct <= 68) {
    recommendation = "MANUAL_REVIEW";
    recommendationNote = `Moderate risk profile (Score ${score}, FOIR ${foirPct}%). Verify bank statement & income stability before final sanction.`;
  } else {
    recommendation = "HIGH_RISK_DECLINE";
    recommendationNote = `High credit risk (Score ${score}, FOIR ${foirPct}%, Overdue ${formatInr(totalOverdueInr)}). Escalate to Senior Credit Manager or decline.`;
  }

  const controlNumber = `CBL-${now.getFullYear()}-${crypto
    .createHash("sha256")
    .update(`${seedBase}:${nowIso.slice(0, 10)}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase()}`;

  return {
    controlNumber,
    bureau: "TransUnion CIBIL",
    mode: "SANDBOX",
    score,
    riskBand,
    consentVerified,
    panMasked: app.personalDetails?.maskedPan,
    pulledAt: nowIso,
    pulledBy,
    summary: {
      totalAccounts: tradelines.length,
      activeAccounts,
      closedAccounts,
      totalSanctionedInr,
      totalCurrentBalanceInr,
      totalOverdueInr,
      creditUtilizationPct,
      onTimePaymentPct,
      creditAgeYears,
      enquiriesLast30Days: 1,
      enquiriesLast90Days: enquiries.length,
      foirPct,
      recommendation,
      recommendationNote,
    },
    tradelines,
    enquiries,
  };
}

/**
 * Renders a self-contained, printable Credit Bureau (CIBIL) Report HTML page
 * with Ramoli Finance branding and a one-click Print / Save as PDF button.
 */
export function renderCibilReportHtml(
  app: LoanApplication,
  report: CibilReport
): string {
  const applicantName = escapeHtml(
    app.personalDetails?.legalName || "Applicant"
  );
  const appRef = escapeHtml(app.applicationRef);
  const pan = escapeHtml(report.panMasked || app.personalDetails?.maskedPan || "—");
  const dob = escapeHtml(app.personalDetails?.dateOfBirth || "—");
  const cityPin = app.address
    ? escapeHtml(
        `${app.address.currentAddress.city}, ${app.address.currentAddress.state} – ${app.address.currentAddress.pinCode}`
      )
    : "—";
  const scoreColor =
    report.score >= 750
      ? "#047857"
      : report.score >= 700
        ? "#b8860b"
        : report.score >= 650
          ? "#c2410c"
          : "#be123c";
  const scorePct = Math.max(
    0,
    Math.min(100, Math.round(((report.score - 300) / 600) * 100))
  );

  const tradelineRows = report.tradelines
    .map(
      (t) => `
      <tr>
        <td><strong>${escapeHtml(t.lenderName)}</strong></td>
        <td>${escapeHtml(t.accountType.replaceAll("_", " "))}</td>
        <td><span class="pill ${t.status === "ACTIVE" ? "pill-active" : "pill-closed"}">${escapeHtml(t.status)}</span></td>
        <td>${escapeHtml(t.openedDate)}</td>
        <td class="num">${formatInr(t.sanctionedOrLimitInr)}</td>
        <td class="num">${formatInr(t.currentBalanceInr)}</td>
        <td class="num">${formatInr(t.emiInr)}</td>
        <td class="num ${t.overdueInr > 0 ? "danger" : ""}">${formatInr(t.overdueInr)}</td>
        <td>${escapeHtml(t.dpdStatus)}</td>
      </tr>`
    )
    .join("");

  const enquiryRows = report.enquiries
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.enquiryDate)}</td>
        <td><strong>${escapeHtml(e.institution)}</strong></td>
        <td>${escapeHtml(e.purpose)}</td>
        <td class="num">${formatInr(e.amountInr)}</td>
      </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CIBIL Credit Report — ${appRef} (${applicantName})</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 24px; background: #fffdf7; color: #0f172a; }
    .page { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #e5d5a8; border-radius: 16px; padding: 28px 32px; box-shadow: 0 4px 20px rgba(15,23,42,0.06); }
    .topbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #f1e5c4; padding-bottom: 18px; margin-bottom: 20px; }
    .brand { font-size: 18px; font-weight: 800; color: #9a7009; letter-spacing: 0.01em; }
    .sub { font-size: 12px; color: #64748b; margin-top: 3px; }
    .actions { display: flex; gap: 8px; }
    .btn { background: #b8860b; color: #fff; border: none; border-radius: 10px; padding: 10px 16px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn:hover { background: #9a7009; }
    .mode-badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #fff8e1; color: #9a7009; border: 1px solid #e5c670; margin-top: 6px; }
    .score-box { display: grid; grid-template-columns: 220px 1fr; gap: 20px; background: #fffbf0; border: 1px solid #f1dca0; border-radius: 14px; padding: 20px; margin-bottom: 22px; }
    .score-num { font-size: 48px; font-weight: 900; color: ${scoreColor}; line-height: 1; }
    .score-band { font-size: 12px; font-weight: 800; color: ${scoreColor}; margin-top: 6px; letter-spacing: 0.06em; }
    .gauge { height: 10px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-top: 10px; }
    .gauge-fill { height: 100%; width: ${scorePct}%; background: ${scoreColor}; }
    .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    .kpi-label { font-size: 11px; color: #64748b; font-weight: 600; }
    .kpi-val { font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    h2 { font-size: 14px; font-weight: 800; color: #0f172a; margin: 22px 0 10px; text-transform: uppercase; letter-spacing: 0.04em; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 9px 8px; text-align: left; }
    th { background: #f8fafc; color: #475569; font-weight: 700; font-size: 11px; text-transform: uppercase; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .danger { color: #be123c; font-weight: 700; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
    .pill-active { background: #dcfce7; color: #166534; }
    .pill-closed { background: #e2e8f0; color: #475569; }
    .note { background: #f8fafc; border-left: 4px solid #b8860b; padding: 12px 14px; font-size: 12px; color: #334155; border-radius: 6px; }
    .footer { margin-top: 24px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print {
      body { background: #fff; padding: 0; }
      .page { border: none; box-shadow: none; padding: 0; }
      .actions { display: none; }
    }
    @media (max-width: 720px) {
      .score-box { grid-template-columns: 1fr; }
      .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="topbar">
      <div>
        <div class="brand">Ramoli Dealers Private Limited — Credit Bureau Report</div>
        <div class="sub">Bureau: ${escapeHtml(report.bureau)} &bull; Control No: <strong>${escapeHtml(report.controlNumber)}</strong> &bull; Ref: <strong>${appRef}</strong></div>
        <div class="mode-badge">${report.mode === "LIVE" ? "LIVE BUREAU PULL" : "NBFC SANDBOX REPORT (READY FOR LIVE CIBIL API)"}</div>
      </div>
      <div class="actions">
        <button class="btn" onclick="window.print()">Print / Save PDF</button>
      </div>
    </div>

    <div class="score-box">
      <div>
        <div class="kpi-label">CIBIL TRANSUNION SCORE</div>
        <div class="score-num">${report.score}</div>
        <div class="score-band">${escapeHtml(report.riskBand.replaceAll("_", " "))} (300–900)</div>
        <div class="gauge"><div class="gauge-fill"></div></div>
      </div>
      <div>
        <div class="kpi-label">APPLICANT &amp; UNDERWRITING ASSESSMENT</div>
        <p style="margin:6px 0 8px;font-size:14px;"><strong>${applicantName}</strong> &bull; PAN: <code>${pan}</code> &bull; DOB: ${dob}</p>
        <p style="margin:0 0 10px;font-size:12px;color:#475569;">Address: ${cityPin} &bull; Bureau Consent: <strong>${report.consentVerified ? "Verified" : "Pending"}</strong></p>
        <div class="note">
          <strong>Underwriting Recommendation (${escapeHtml(report.summary.recommendation.replaceAll("_", " "))}):</strong><br />
          ${escapeHtml(report.summary.recommendationNote)}
        </div>
      </div>
    </div>

    <div class="grid">
      <div class="kpi"><div class="kpi-label">Active / Total Accounts</div><div class="kpi-val">${report.summary.activeAccounts} / ${report.summary.totalAccounts}</div></div>
      <div class="kpi"><div class="kpi-label">Total Current Balance</div><div class="kpi-val">${formatInr(report.summary.totalCurrentBalanceInr)}</div></div>
      <div class="kpi"><div class="kpi-label">Total Overdue</div><div class="kpi-val ${report.summary.totalOverdueInr > 0 ? "danger" : ""}">${formatInr(report.summary.totalOverdueInr)}</div></div>
      <div class="kpi"><div class="kpi-label">FOIR (Incl. New Loan)</div><div class="kpi-val">${report.summary.foirPct}%</div></div>
      <div class="kpi"><div class="kpi-label">Credit Utilization</div><div class="kpi-val">${report.summary.creditUtilizationPct}%</div></div>
      <div class="kpi"><div class="kpi-label">On-Time Payments</div><div class="kpi-val">${report.summary.onTimePaymentPct}%</div></div>
      <div class="kpi"><div class="kpi-label">Credit History Age</div><div class="kpi-val">${report.summary.creditAgeYears} yrs</div></div>
      <div class="kpi"><div class="kpi-label">Enquiries (30d / 90d)</div><div class="kpi-val">${report.summary.enquiriesLast30Days} / ${report.summary.enquiriesLast90Days}</div></div>
    </div>

    <h2>Credit Accounts (Tradelines)</h2>
    <table>
      <thead>
        <tr>
          <th>Lender</th>
          <th>Account Type</th>
          <th>Status</th>
          <th>Opened</th>
          <th class="num">Limit / Sanctioned</th>
          <th class="num">Current Balance</th>
          <th class="num">Monthly EMI</th>
          <th class="num">Overdue</th>
          <th>DPD Status</th>
        </tr>
      </thead>
      <tbody>${tradelineRows}</tbody>
    </table>

    <h2>Recent Credit Enquiries</h2>
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Institution</th>
          <th>Purpose</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>${enquiryRows}</tbody>
    </table>

    <div class="footer">
      <span>Generated by ${escapeHtml(report.pulledBy)} on ${new Date(report.pulledAt).toLocaleString("en-IN")}</span>
      <span>Confidential — For Ramoli Finance Internal Underwriting Use Only</span>
    </div>
  </div>
</body>
</html>`;
}
