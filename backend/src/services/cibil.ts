import type { CibilReport, LoanApplication } from "../types/portal";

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

export function calculateRealFoirPct(app: LoanApplication): number | undefined {
  const monthlyIncome = app.incomeObligations?.monthlyNetIncome;
  if (!monthlyIncome || monthlyIncome <= 0) return undefined;
  const existingEmi = app.incomeObligations?.totalExistingMonthlyEmi ?? 0;
  const reqAmount = app.loanRequirement?.requestedAmount ?? 0;
  const reqTenure = app.loanRequirement?.preferredTenureMonths ?? 36;
  const proposedEmi = estimateMonthlyEmi(reqAmount, reqTenure);
  return Math.min(
    100,
    Math.round(((existingEmi + proposedEmi) / monthlyIncome) * 100)
  );
}

export function getRiskBandForScore(
  score: number
): CibilReport["riskBand"] {
  if (score >= 750) return "EXCELLENT";
  if (score >= 700) return "GOOD";
  if (score >= 650) return "FAIR";
  return "HIGH_RISK";
}

/**
 * Builds a genuine admin-verified CIBIL record (manual score + optional official CIBIL PDF).
 * Sandbox/simulated score generation is disabled so underwriters only ever see real bureau data.
 */
export function buildManualCibilRecord(input: {
  app: LoanApplication;
  score: number;
  bureau: CibilReport["bureau"];
  controlNumber?: string;
  remarks?: string;
  pulledBy: string;
  reportDocId?: string;
  reportFileName?: string;
}): CibilReport {
  const consentVerified = input.app.consents.some(
    (c) => c.key === "CREDIT_BUREAU_CONSENT" && c.accepted
  );

  return {
    controlNumber: input.controlNumber?.trim() || undefined,
    bureau: input.bureau,
    mode: "MANUAL",
    score: input.score,
    riskBand: getRiskBandForScore(input.score),
    consentVerified,
    panMasked: input.app.personalDetails?.maskedPan,
    pulledAt: new Date().toISOString(),
    pulledBy: input.pulledBy,
    remarks: input.remarks?.trim() || undefined,
    reportDocId: input.reportDocId,
    reportFileName: input.reportFileName,
    foirPct: calculateRealFoirPct(input.app),
  };
}
