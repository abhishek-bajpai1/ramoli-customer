"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { ErrorSummary } from "@/components/feedback/ErrorSummary";
import { FieldWrapper, inputClassName } from "@/components/forms/Field";
import { AlertBanner, StatusBadge } from "@/components/status/StatusBadge";
import { DocumentAutofillCard } from "@/features/loan-application/DocumentAutofillCard";
import { trackEvent } from "@/lib/analytics";
import { ApiClientError, apiFetch } from "@/lib/api/client";
import {
  formatDateTime,
  formatFileSize,
  formatInr,
  WIZARD_STEPS,
} from "@/lib/config/portal";
import { prepareDocumentForUpload } from "@/lib/utils/file-upload";
import type {
  DocumentChecklistItem,
  EmploymentType,
  ExtractedDocumentFields,
  LoanApplication,
  PersonalLoanConfig,
} from "@/types/portal";

export function ApplicationWizard({
  initialApplication,
  config,
}: {
  initialApplication: LoanApplication;
  config: PersonalLoanConfig;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [app, setApp] = useState<LoanApplication>(initialApplication);

  const requestedStep = Number(searchParams.get("step"));
  const savedStep =
    initialApplication.currentStep >= 1 && initialApplication.currentStep <= 3
      ? initialApplication.currentStep
      : undefined;
  const defaultStep =
    requestedStep >= 1 && requestedStep <= 3
      ? requestedStep
      : savedStep ??
        (initialApplication.bankDetails?.accountNumberProvided
          ? 3
          : initialApplication.personalDetails?.panProvided &&
              initialApplication.address
            ? 2
            : 1);

  const [step, setStep] = useState<number>(defaultStep);
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Step 1 state: Loan + Personal + Address
  const [requestedAmount, setRequestedAmount] = useState(
    app.loanRequirement?.requestedAmount ?? 300000
  );
  const [preferredTenureMonths, setPreferredTenureMonths] = useState(
    app.loanRequirement?.preferredTenureMonths ?? 36
  );
  const [purpose, setPurpose] = useState(
    app.loanRequirement?.purpose ?? config.purposes[0] ?? "Home Renovation"
  );
  const [legalName, setLegalName] = useState(
    app.personalDetails?.legalName ?? ""
  );
  const [dateOfBirth, setDateOfBirth] = useState(
    app.personalDetails?.dateOfBirth ?? ""
  );
  const [gender, setGender] = useState<
    "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY"
  >(app.personalDetails?.gender ?? "MALE");
  const [pan, setPan] = useState("");
  const [addressLine1, setAddressLine1] = useState(
    app.address?.currentAddress.line1 ?? ""
  );
  const [addressLine2, setAddressLine2] = useState(
    app.address?.currentAddress.line2 ?? ""
  );
  const [city, setCity] = useState(app.address?.currentAddress.city ?? "");
  const [stateName, setStateName] = useState(
    app.address?.currentAddress.state ?? config.states[0] ?? "Maharashtra"
  );
  const [pinCode, setPinCode] = useState(
    app.address?.currentAddress.pinCode ?? ""
  );
  const [residenceType, setResidenceType] = useState<
    "OWNED" | "RENTED" | "FAMILY_OWNED" | "COMPANY_PROVIDED"
  >(app.address?.residenceType ?? "RENTED");

  // Step 2 state: Employment + Income + Bank
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    app.employment?.employmentType ?? "SALARIED"
  );
  const [employerOrBusinessName, setEmployerOrBusinessName] = useState(
    app.employment?.employerOrBusinessName ?? ""
  );
  const [industry, setIndustry] = useState(
    app.employment?.industry ??
      config.industries[0] ??
      "Information Technology & Software"
  );
  const [designationOrNature, setDesignationOrNature] = useState(
    app.employment?.designationOrNature ?? ""
  );
  const [monthlyNetIncome, setMonthlyNetIncome] = useState(
    app.incomeObligations?.monthlyNetIncome ?? 65000
  );
  const [totalExistingMonthlyEmi, setTotalExistingMonthlyEmi] = useState(
    app.incomeObligations?.totalExistingMonthlyEmi ?? 0
  );
  const [accountHolderName, setAccountHolderName] = useState(
    app.bankDetails?.accountHolderName ?? app.personalDetails?.legalName ?? ""
  );
  const [accountNumber, setAccountNumber] = useState("");
  const [confirmAccountNumber, setConfirmAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState(app.bankDetails?.ifscCode ?? "");
  const [bankName, setBankName] = useState(app.bankDetails?.bankName ?? "");
  const [branchName, setBranchName] = useState(
    app.bankDetails?.branchName ?? ""
  );
  const [lookingUpIfsc, setLookingUpIfsc] = useState(false);
  const [accountType, setAccountType] = useState<
    "SAVINGS" | "CURRENT" | "SALARY"
  >(app.bankDetails?.accountType ?? "SAVINGS");

  // Step 3 state: Optional Docs + Consents + Submit
  const [uploadingCategory, setUploadingCategory] = useState<string | null>(
    null
  );
  const [checkedConsents, setCheckedConsents] = useState<
    Record<string, boolean>
  >({});
  const [submitting, setSubmitting] = useState(false);

  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (app.status !== "DRAFT") {
      router.replace(`/applications/${app.id}`);
    }
  }, [app.id, app.status, router]);

  useEffect(() => {
    void trackEvent("wizard_step_viewed", { step_number: step });
    headingRef.current?.focus();
  }, [step]);

  function goToStep(nextStep: number) {
    setGlobalError(null);
    setErrors({});
    setSavedToast(null);
    setStep(Math.min(Math.max(nextStep, 1), 3));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleDocExtracted(
    updatedApp: LoanApplication,
    extracted: ExtractedDocumentFields
  ) {
    setApp(updatedApp);
    if (extracted.personalDetails) {
      const pd = extracted.personalDetails;
      if (pd.legalName) {
        setLegalName(pd.legalName);
        if (!accountHolderName) setAccountHolderName(pd.legalName);
      }
      if (pd.dateOfBirth) setDateOfBirth(pd.dateOfBirth);
      if (pd.gender) setGender(pd.gender);
      if (pd.pan) setPan(pd.pan);
    }
    if (extracted.address) {
      const a = extracted.address;
      if (a.line1) setAddressLine1(a.line1);
      if (a.line2) setAddressLine2(a.line2);
      if (a.city) setCity(a.city);
      if (a.state) setStateName(a.state);
      if (a.pinCode) setPinCode(a.pinCode);
    }
    if (extracted.bankDetails) {
      const b = extracted.bankDetails;
      if (b.ifscCode) setIfscCode(b.ifscCode);
      if (b.bankName) setBankName(b.bankName);
      if (b.branchName) setBranchName(b.branchName);
      if (b.accountHolderName && !accountHolderName) {
        setAccountHolderName(b.accountHolderName);
      }
      if (b.accountNumber) {
        setAccountNumber(b.accountNumber);
        setConfirmAccountNumber(b.accountNumber);
      }
    }
  }

  async function handleIfscChange(rawValue: string) {
    const clean = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11);
    setIfscCode(clean);
    if (/^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean)) {
      setLookingUpIfsc(true);
      try {
        const res = await apiFetch<{
          ifsc: { bankName?: string; branchName?: string };
        }>(`/api/v1/applications/ifsc/${clean}`);
        if (res.ifsc?.bankName) setBankName(res.ifsc.bankName);
        if (res.ifsc?.branchName) setBranchName(res.ifsc.branchName);
      } catch {
        // Manual entry still allowed if IFSC lookup fails
      } finally {
        setLookingUpIfsc(false);
      }
    }
  }

  async function handleSaveDraft() {
    setGlobalError(null);
    setSavingDraft(true);
    try {
      const cleanPan = pan.trim().toUpperCase();
      const cleanAcc = accountNumber.trim();
      const cleanIfsc = ifscCode.trim().toUpperCase();

      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/draft`,
        {
          method: "PATCH",
          body: JSON.stringify({
            currentStep: step,
            sections: {
              loanRequirement: {
                requestedAmount,
                preferredTenureMonths,
                purpose,
                existingRamoliCustomer: "NO",
              },
              personalDetails: {
                legalName: legalName.trim(),
                dateOfBirth,
                gender,
                maritalStatus: app.personalDetails?.maritalStatus ?? "SINGLE",
                pan:
                  cleanPan.length === 10
                    ? cleanPan
                    : undefined,
              },
              address: {
                currentAddress: {
                  line1: addressLine1.trim(),
                  line2: addressLine2.trim() || undefined,
                  city: city.trim(),
                  state: stateName,
                  pinCode: pinCode.trim(),
                },
                residenceType,
                yearsAtCurrentAddress: app.address?.yearsAtCurrentAddress ?? 2,
                permanentSameAsCurrent: true,
              },
              employment: {
                employmentType,
                employerOrBusinessName: employerOrBusinessName.trim(),
                industry,
                designationOrNature: designationOrNature.trim(),
                totalExperienceYears: app.employment?.totalExperienceYears ?? 2,
                currentTenureYears: app.employment?.currentTenureYears ?? 1,
              },
              incomeObligations: {
                monthlyNetIncome,
                incomeFrequency: "MONTHLY",
                hasExistingLoans: totalExistingMonthlyEmi > 0 ? "YES" : "NO",
                totalExistingMonthlyEmi,
              },
              bankDetails: {
                accountHolderName: accountHolderName.trim(),
                accountNumber:
                  /^\d{9,18}$/.test(cleanAcc) ? cleanAcc : undefined,
                ifscCode: cleanIfsc,
                bankName: bankName.trim() || undefined,
                branchName: branchName.trim() || undefined,
                accountType,
              },
            },
          }),
        }
      );

      setApp(res.application);
      setSavedToast(`Draft saved at Step ${step} — you will resume here`);
      void trackEvent("wizard_step_saved", { step_number: step, draft_only: true });
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Could not save draft. Please try again."
      );
    } finally {
      setSavingDraft(false);
    }
  }

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    const errs: Record<string, string> = {};

    if (
      !requestedAmount ||
      requestedAmount < config.amountMin ||
      requestedAmount > config.amountMax
    ) {
      errs.requestedAmount = `Enter an amount between ${formatInr(config.amountMin)} and ${formatInr(config.amountMax)}.`;
    }
    if (legalName.trim().length < 2) {
      errs.legalName = "Enter your full legal name as per PAN.";
    }
    if (!dateOfBirth) {
      errs.dateOfBirth = "Enter your date of birth.";
    }
    const cleanPan = pan.trim().toUpperCase();
    if (
      !app.personalDetails?.panProvided &&
      !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)
    ) {
      errs.pan = "Enter a valid 10-character PAN (e.g., ABCDE1234F).";
    } else if (cleanPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      errs.pan = "Enter a valid 10-character PAN (e.g., ABCDE1234F).";
    }
    if (addressLine1.trim().length < 5) {
      errs.addressLine1 = "Enter your house/flat number and street address.";
    }
    if (city.trim().length < 2) {
      errs.city = "Enter your city.";
    }
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      errs.pinCode = "Enter a valid 6-digit Indian PIN code.";
    }

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      await apiFetch(`/api/v1/applications/${app.id}/sections/loanRequirement`, {
        method: "PATCH",
        body: JSON.stringify({
          requestedAmount,
          preferredTenureMonths,
          purpose,
          existingRamoliCustomer: "NO",
        }),
      });

      await apiFetch(`/api/v1/applications/${app.id}/sections/personalDetails`, {
        method: "PATCH",
        body: JSON.stringify({
          legalName: legalName.trim(),
          dateOfBirth,
          gender,
          maritalStatus: app.personalDetails?.maritalStatus ?? "SINGLE",
          pan: cleanPan || undefined,
        }),
      });

      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/sections/address`,
        {
          method: "PATCH",
          body: JSON.stringify({
            currentAddress: {
              line1: addressLine1.trim(),
              line2: addressLine2.trim() || undefined,
              city: city.trim(),
              state: stateName,
              pinCode: pinCode.trim(),
            },
            residenceType,
            yearsAtCurrentAddress: app.address?.yearsAtCurrentAddress ?? 2,
            permanentSameAsCurrent: true,
          }),
        }
      );

      setApp(res.application);
      if (!accountHolderName) setAccountHolderName(legalName.trim());
      void trackEvent("wizard_step_saved", { step_number: 1 });
      setSavedToast("Step 1 saved");
      goToStep(2);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setGlobalError(err.message);
        if (err.fieldErrors) setErrors(err.fieldErrors);
      } else {
        setGlobalError("Could not save details. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError(null);
    const errs: Record<string, string> = {};

    if (employerOrBusinessName.trim().length < 2) {
      errs.employerOrBusinessName =
        employmentType === "SALARIED"
          ? "Enter your employer name."
          : "Enter your business name.";
    }
    if (!monthlyNetIncome || monthlyNetIncome < 10000) {
      errs.monthlyNetIncome = "Monthly net income must be at least ₹10,000.";
    }
    if (accountHolderName.trim().length < 2) {
      errs.accountHolderName = "Enter the account holder name.";
    }
    const cleanAcc = accountNumber.trim();
    if (
      !app.bankDetails?.accountNumberProvided &&
      !/^\d{9,18}$/.test(cleanAcc)
    ) {
      errs.accountNumber = "Enter a valid bank account number (9–18 digits).";
    } else if (cleanAcc && !/^\d{9,18}$/.test(cleanAcc)) {
      errs.accountNumber = "Enter a valid bank account number (9–18 digits).";
    }
    if (cleanAcc && cleanAcc !== confirmAccountNumber.trim()) {
      errs.confirmAccountNumber = "Account numbers do not match.";
    }
    const cleanIfsc = ifscCode.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      errs.ifscCode = "Enter a valid 11-character IFSC code (e.g., HDFC0001234).";
    }

    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      await apiFetch(`/api/v1/applications/${app.id}/sections/employment`, {
        method: "PATCH",
        body: JSON.stringify({
          employmentType,
          employerOrBusinessName: employerOrBusinessName.trim(),
          industry,
          designationOrNature:
            designationOrNature.trim() ||
            (employmentType === "SALARIED" ? "Employee" : "Proprietor"),
          totalExperienceYears: app.employment?.totalExperienceYears ?? 2,
          currentTenureYears: app.employment?.currentTenureYears ?? 1,
        }),
      });

      await apiFetch(
        `/api/v1/applications/${app.id}/sections/incomeObligations`,
        {
          method: "PATCH",
          body: JSON.stringify({
            monthlyNetIncome,
            incomeFrequency: "MONTHLY",
            hasExistingLoans: totalExistingMonthlyEmi > 0 ? "YES" : "NO",
            totalExistingMonthlyEmi,
          }),
        }
      );

      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/sections/bankDetails`,
        {
          method: "PATCH",
          body: JSON.stringify({
            accountHolderName: accountHolderName.trim(),
            accountNumber: cleanAcc || undefined,
            ifscCode: cleanIfsc,
            bankName: bankName.trim() || undefined,
            branchName: branchName.trim() || undefined,
            accountType,
          }),
        }
      );

      setApp(res.application);
      void trackEvent("wizard_step_saved", { step_number: 2 });
      setSavedToast("Step 2 saved");
      goToStep(3);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setGlobalError(err.message);
        if (err.fieldErrors) setErrors(err.fieldErrors);
      } else {
        setGlobalError("Could not save details. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDocUpload(
    item: DocumentChecklistItem,
    file: File | undefined
  ) {
    if (!file) return;
    setGlobalError(null);

    setUploadingCategory(item.category);
    try {
      const prepared = await prepareDocumentForUpload(file, item.maxSizeMb);

      const initRes = await apiFetch<{ uploadId: string }>(
        `/api/v1/applications/${app.id}/documents/upload-init`,
        {
          method: "POST",
          body: JSON.stringify({
            category: item.category,
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            sizeBytes: prepared.sizeBytes,
          }),
        }
      );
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
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            sizeBytes: prepared.sizeBytes,
            dataBase64: prepared.dataBase64,
          }),
        }
      );
      if (completeRes.extracted) {
        handleDocExtracted(completeRes.application, completeRes.extracted);
        if (completeRes.extracted.fieldsFilled.length > 0) {
          setSavedToast(
            `${item.label} uploaded — auto-filled: ${completeRes.extracted.fieldsFilled.join(", ")}`
          );
        }
      } else {
        setApp(completeRes.application);
      }
      void trackEvent("document_upload_succeeded", { category: item.category });
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : "Could not upload document."
      );
    } finally {
      setUploadingCategory(null);
    }
  }

  async function handleRemoveDoc(docId: string) {
    try {
      const res = await apiFetch<{ application: LoanApplication }>(
        `/api/v1/applications/${app.id}/documents/${docId}`,
        { method: "DELETE" }
      );
      setApp(res.application);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : "Could not remove document."
      );
    }
  }

  async function handleFinalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGlobalError(null);

    const uploadedCategories = new Set(app.documents.map((d) => d.category));
    const missingDocs = config.documentChecklist.filter(
      (item) => item.mandatory && !uploadedCategories.has(item.category)
    );
    if (missingDocs.length > 0) {
      setGlobalError(
        `Please upload all required documents before submitting: ${missingDocs.map((d) => d.label).join(", ")}.`
      );
      return;
    }

    const allChecked = config.consents
      .filter((c) => c.mandatory)
      .every((c) => Boolean(checkedConsents[c.key]));
    if (!allChecked) {
      setGlobalError(
        "Please check all required consents and declarations to submit your application."
      );
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch(`/api/v1/applications/${app.id}/consents`, {
        method: "POST",
        body: JSON.stringify({
          consents: config.consents.map((c) => ({
            key: c.key,
            accepted: Boolean(checkedConsents[c.key]),
          })),
        }),
      });

      const idempotencyKey = `submit-${app.id}-${app.applicationRef}`;
      await apiFetch(`/api/v1/applications/${app.id}/submit`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ idempotencyKey }),
      });

      void trackEvent("application_submitted", { product: "personal_loan" });
      router.push(`/applications/${app.id}/confirmation`);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Could not submit your application. Please try again."
      );
      setSubmitting(false);
    }
  }

  const currentStepMeta = WIZARD_STEPS[step - 1] ?? WIZARD_STEPS[0];
  const uploadedPanDoc = app.documents.find(
    (d) => d.category === "IDENTITY_PROOF"
  );
  const uploadedAadhaarDoc = app.documents.find(
    (d) => d.category === "ADDRESS_PROOF"
  );
  const uploadedChequeDoc = app.documents.find(
    (d) => d.category === "CANCELLED_CHEQUE"
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-500">
              {app.applicationRef}
            </span>
            <StatusBadge status={app.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Last saved: {formatDateTime(app.updatedAt)}
          </p>
        </div>
        {savedToast && (
          <span
            role="status"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#fff8e1] px-3 py-1 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {savedToast}
          </span>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-8">
        <div className="mb-6 border-b border-slate-100 pb-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#b8860b] uppercase">
                Step {step} of 3
              </p>
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="mt-1 text-xl font-bold text-slate-900 focus:outline-none sm:text-2xl"
              >
                {currentStepMeta.title}
              </h1>
            </div>
            <div className="w-28 sm:w-40">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#b8860b] transition-all"
                  style={{ width: `${Math.round((step / 3) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {globalError && (
          <div className="mb-6">
            <AlertBanner tone="error" message={globalError} />
          </div>
        )}

        {/* STEP 1: Loan + Personal + Address (with PAN & Aadhaar Autofill) */}
        {step === 1 && (
          <form onSubmit={handleStep1Submit} noValidate className="space-y-8">
            <div className="grid gap-4 lg:grid-cols-2">
              <DocumentAutofillCard
                applicationId={app.id}
                category="IDENTITY_PROOF"
                title="PAN Card — Auto-Fill & Instant eKYC"
                subtitle="Extracts Name, PAN & DOB and completes PAN eKYC automatically."
                alreadyUploadedFileName={uploadedPanDoc?.fileName}
                ekycVerified={app.kyc?.pan?.status === "VERIFIED"}
                ekycRef={app.kyc?.pan?.referenceId}
                onExtracted={handleDocExtracted}
              />
              <DocumentAutofillCard
                applicationId={app.id}
                category="ADDRESS_PROOF"
                title="Aadhaar Card (Masked) — Auto-Fill Address"
                subtitle="Upload back side or full e-Aadhaar to verify & auto-fill Address and PIN."
                required
                alreadyUploadedFileName={uploadedAadhaarDoc?.fileName}
                ekycVerified={
                  app.kyc?.kyc?.status === "VERIFIED" &&
                  Boolean(app.kyc?.kyc?.referenceId?.startsWith("EKYC-UID"))
                }
                ekycRef={
                  app.kyc?.kyc?.referenceId?.startsWith("EKYC-UID")
                    ? app.kyc?.kyc?.referenceId
                    : undefined
                }
                onExtracted={handleDocExtracted}
              />
            </div>

            <ErrorSummary errors={errors} />

            {/* Loan Requirement */}
            <section className="space-y-5">
              <h2 className="text-base font-bold text-slate-900">
                1. Loan Requirement
              </h2>
              <FieldWrapper
                id="requestedAmount"
                label="Requested Loan Amount (INR)"
                required
                hint={`Range: ${formatInr(config.amountMin)} – ${formatInr(config.amountMax)}`}
                error={errors.requestedAmount}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-2xl font-bold text-[#b8860b]">
                      {formatInr(requestedAmount)}
                    </span>
                    <input
                      id="requestedAmount"
                      type="text"
                      inputMode="numeric"
                      value={requestedAmount || ""}
                      onChange={(e) =>
                        setRequestedAmount(
                          Number(e.target.value.replace(/\D/g, ""))
                        )
                      }
                      className={`${inputClassName(Boolean(errors.requestedAmount))} max-w-[180px] text-right font-semibold`}
                    />
                  </div>
                  <input
                    type="range"
                    aria-label="Adjust loan amount"
                    min={config.amountMin}
                    max={config.amountMax}
                    step={config.amountStep}
                    value={Math.min(
                      Math.max(
                        requestedAmount || config.amountMin,
                        config.amountMin
                      ),
                      config.amountMax
                    )}
                    onChange={(e) => setRequestedAmount(Number(e.target.value))}
                    className="w-full accent-[#b8860b]"
                  />
                </div>
              </FieldWrapper>

              <div className="grid gap-5 sm:grid-cols-2">
                <fieldset>
                  <legend className="text-sm font-semibold text-slate-800">
                    Preferred Tenure <span className="text-rose-700">*</span>
                  </legend>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {config.tenureOptionsMonths.map((m) => (
                      <label
                        key={m}
                        className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border text-xs font-semibold transition ${
                          preferredTenureMonths === m
                            ? "border-[#b8860b] bg-[#fff8e1] text-[#b8860b]"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="preferredTenureMonths"
                          checked={preferredTenureMonths === m}
                          onChange={() => setPreferredTenureMonths(m)}
                          className="sr-only"
                        />
                        <span>{m} mo</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <FieldWrapper id="purpose" label="Loan Purpose" required>
                  <select
                    id="purpose"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    className={inputClassName()}
                  >
                    {config.purposes.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </FieldWrapper>
              </div>
            </section>

            {/* Personal Details */}
            <section className="space-y-5 border-t border-slate-100 pt-6">
              <h2 className="text-base font-bold text-slate-900">
                2. Personal Details
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <FieldWrapper
                  id="legalName"
                  label="Full Legal Name (as per PAN)"
                  required
                  error={errors.legalName}
                >
                  <input
                    id="legalName"
                    type="text"
                    autoComplete="name"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    className={inputClassName(Boolean(errors.legalName))}
                    required
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="pan"
                  label="PAN Number"
                  required={!app.personalDetails?.panProvided}
                  hint={
                    app.personalDetails?.panProvided
                      ? `Saved as ${app.personalDetails.maskedPan}. Leave blank to keep.`
                      : "10 characters, e.g. ABCDE1234F"
                  }
                  error={errors.pan}
                >
                  <input
                    id="pan"
                    type="text"
                    maxLength={10}
                    autoCapitalize="characters"
                    value={pan}
                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                    placeholder={app.personalDetails?.maskedPan || "ABCDE1234F"}
                    className={`${inputClassName(Boolean(errors.pan))} font-mono uppercase`}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="dateOfBirth"
                  label="Date of Birth"
                  required
                  error={errors.dateOfBirth}
                >
                  <input
                    id="dateOfBirth"
                    type="date"
                    autoComplete="bday"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className={inputClassName(Boolean(errors.dateOfBirth))}
                    required
                  />
                </FieldWrapper>

                <fieldset>
                  <legend className="text-sm font-semibold text-slate-800">
                    Gender <span className="text-rose-700">*</span>
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-4">
                    {[
                      { v: "MALE", l: "Male" },
                      { v: "FEMALE", l: "Female" },
                      { v: "OTHER", l: "Other" },
                    ].map((g) => (
                      <label
                        key={g.v}
                        className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
                      >
                        <input
                          type="radio"
                          name="gender"
                          checked={gender === g.v}
                          onChange={() =>
                            setGender(g.v as typeof gender)
                          }
                          className="h-4 w-4"
                        />
                        <span>{g.l}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </section>

            {/* Current Address */}
            <section className="space-y-5 border-t border-slate-100 pt-6">
              <h2 className="text-base font-bold text-slate-900">
                3. Current Residential Address
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldWrapper
                    id="addressLine1"
                    label="Flat / House No., Building & Street"
                    required
                    error={errors.addressLine1}
                  >
                    <input
                      id="addressLine1"
                      type="text"
                      autoComplete="address-line1"
                      value={addressLine1}
                      onChange={(e) => setAddressLine1(e.target.value)}
                      className={inputClassName(Boolean(errors.addressLine1))}
                      required
                    />
                  </FieldWrapper>
                </div>

                <FieldWrapper id="addressLine2" label="Area / Locality (Optional)">
                  <input
                    id="addressLine2"
                    type="text"
                    autoComplete="address-line2"
                    value={addressLine2}
                    onChange={(e) => setAddressLine2(e.target.value)}
                    className={inputClassName()}
                  />
                </FieldWrapper>

                <FieldWrapper id="residenceType" label="Residence Type" required>
                  <select
                    id="residenceType"
                    value={residenceType}
                    onChange={(e) =>
                      setResidenceType(e.target.value as typeof residenceType)
                    }
                    className={inputClassName()}
                  >
                    <option value="OWNED">Self-Owned</option>
                    <option value="RENTED">Rented</option>
                    <option value="FAMILY_OWNED">Family-Owned</option>
                    <option value="COMPANY_PROVIDED">Company Provided</option>
                  </select>
                </FieldWrapper>

                <FieldWrapper
                  id="city"
                  label="City"
                  required
                  error={errors.city}
                >
                  <input
                    id="city"
                    type="text"
                    autoComplete="address-level2"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className={inputClassName(Boolean(errors.city))}
                    required
                  />
                </FieldWrapper>

                <div className="grid grid-cols-2 gap-4">
                  <FieldWrapper id="stateName" label="State" required>
                    <select
                      id="stateName"
                      autoComplete="address-level1"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className={inputClassName()}
                    >
                      {config.states.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </FieldWrapper>

                  <FieldWrapper
                    id="pinCode"
                    label="PIN Code"
                    required
                    error={errors.pinCode}
                  >
                    <input
                      id="pinCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) =>
                        setPinCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="400001"
                      className={inputClassName(Boolean(errors.pinCode))}
                      required
                    />
                  </FieldWrapper>
                </div>
              </div>
            </section>

            <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-100 pt-6 sm:flex-row">
              <button
                type="button"
                disabled={savingDraft || saving}
                onClick={() => void handleSaveDraft()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-[#fff8e1] px-5 text-sm font-semibold text-[#8c6506] hover:bg-amber-100 disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{savingDraft ? "Saving Draft..." : "Save Draft"}</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-7 text-sm font-semibold text-white shadow-sm hover:bg-[#9a7009] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save & Continue to Work & Bank"}
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Employment, Income & Bank Details */}
        {step === 2 && (
          <form onSubmit={handleStep2Submit} noValidate className="space-y-8">
            <ErrorSummary errors={errors} />

            <section className="space-y-5">
              <h2 className="text-base font-bold text-slate-900">
                1. Employment &amp; Income
              </h2>

              <fieldset>
                <legend className="text-sm font-semibold text-slate-800">
                  Employment Type <span className="text-rose-700">*</span>
                </legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {[
                    { v: "SALARIED", l: "Salaried" },
                    { v: "SELF_EMPLOYED", l: "Self-Employed / Business" },
                  ].map((opt) => (
                    <label
                      key={opt.v}
                      className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-4 text-sm font-semibold transition ${
                        employmentType === opt.v
                          ? "border-[#b8860b] bg-[#fff8e1] text-[#b8860b]"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="employmentType"
                        checked={employmentType === opt.v}
                        onChange={() =>
                          setEmploymentType(opt.v as EmploymentType)
                        }
                        className="h-4 w-4"
                      />
                      <span>{opt.l}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-5 sm:grid-cols-2">
                <FieldWrapper
                  id="employerOrBusinessName"
                  label={
                    employmentType === "SALARIED"
                      ? "Employer Name"
                      : "Business / Practice Name"
                  }
                  required
                  error={errors.employerOrBusinessName}
                >
                  <input
                    id="employerOrBusinessName"
                    type="text"
                    value={employerOrBusinessName}
                    onChange={(e) => setEmployerOrBusinessName(e.target.value)}
                    className={inputClassName(
                      Boolean(errors.employerOrBusinessName)
                    )}
                    required
                  />
                </FieldWrapper>

                <FieldWrapper id="industry" label="Industry" required>
                  <select
                    id="industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className={inputClassName()}
                  >
                    {config.industries.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                </FieldWrapper>

                <FieldWrapper
                  id="designationOrNature"
                  label={
                    employmentType === "SALARIED"
                      ? "Designation (Optional)"
                      : "Nature of Business (Optional)"
                  }
                >
                  <input
                    id="designationOrNature"
                    type="text"
                    value={designationOrNature}
                    onChange={(e) => setDesignationOrNature(e.target.value)}
                    className={inputClassName()}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="monthlyNetIncome"
                  label="Monthly Net Income (INR)"
                  required
                  error={errors.monthlyNetIncome}
                >
                  <input
                    id="monthlyNetIncome"
                    type="text"
                    inputMode="numeric"
                    value={monthlyNetIncome || ""}
                    onChange={(e) =>
                      setMonthlyNetIncome(
                        Number(e.target.value.replace(/\D/g, "") || 0)
                      )
                    }
                    className={inputClassName(Boolean(errors.monthlyNetIncome))}
                    required
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="totalExistingMonthlyEmi"
                  label="Existing Monthly EMIs (INR, 0 if none)"
                >
                  <input
                    id="totalExistingMonthlyEmi"
                    type="text"
                    inputMode="numeric"
                    value={totalExistingMonthlyEmi}
                    onChange={(e) =>
                      setTotalExistingMonthlyEmi(
                        Number(e.target.value.replace(/\D/g, "") || 0)
                      )
                    }
                    className={inputClassName()}
                  />
                </FieldWrapper>
              </div>
            </section>

            {/* Bank Details */}
            <section className="space-y-5 border-t border-slate-100 pt-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  2. Bank Details
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#b8860b]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Masked after saving
                </span>
              </div>

              <DocumentAutofillCard
                applicationId={app.id}
                category="CANCELLED_CHEQUE"
                title="Cancelled Cheque — Auto-Fill IFSC & Branch"
                subtitle="Upload your Cancelled Cheque to automatically fill IFSC Code, Bank Name, Branch & Account Number."
                required
                alreadyUploadedFileName={uploadedChequeDoc?.fileName}
                onExtracted={handleDocExtracted}
              />

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <FieldWrapper
                    id="accountHolderName"
                    label="Account Holder Name"
                    required
                    error={errors.accountHolderName}
                  >
                    <input
                      id="accountHolderName"
                      type="text"
                      value={accountHolderName}
                      onChange={(e) => setAccountHolderName(e.target.value)}
                      className={inputClassName(
                        Boolean(errors.accountHolderName)
                      )}
                      required
                    />
                  </FieldWrapper>
                </div>

                <FieldWrapper
                  id="accountNumber"
                  label="Bank Account Number"
                  required={!app.bankDetails?.accountNumberProvided}
                  hint={
                    app.bankDetails?.accountNumberProvided
                      ? `Saved as ${app.bankDetails.maskedAccountNumber}. Leave blank to keep.`
                      : "9 to 18 digits"
                  }
                  error={errors.accountNumber}
                >
                  <input
                    id="accountNumber"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={accountNumber}
                    onChange={(e) =>
                      setAccountNumber(
                        e.target.value.replace(/\D/g, "").slice(0, 18)
                      )
                    }
                    placeholder={
                      app.bankDetails?.maskedAccountNumber ||
                      "Enter account number"
                    }
                    className={`${inputClassName(Boolean(errors.accountNumber))} font-mono`}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="confirmAccountNumber"
                  label="Re-enter Bank Account Number"
                  required={Boolean(accountNumber)}
                  error={errors.confirmAccountNumber}
                >
                  <input
                    id="confirmAccountNumber"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={confirmAccountNumber}
                    onChange={(e) =>
                      setConfirmAccountNumber(
                        e.target.value.replace(/\D/g, "").slice(0, 18)
                      )
                    }
                    placeholder="Re-enter account number"
                    className={`${inputClassName(Boolean(errors.confirmAccountNumber))} font-mono`}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="ifscCode"
                  label="IFSC Code"
                  required
                  hint={
                    lookingUpIfsc
                      ? "Looking up Bank & Branch..."
                      : "Auto-filled from Cancelled Cheque or type 11-char IFSC (e.g. HDFC0001234)"
                  }
                  error={errors.ifscCode}
                >
                  <input
                    id="ifscCode"
                    type="text"
                    maxLength={11}
                    autoCapitalize="characters"
                    value={ifscCode}
                    onChange={(e) => void handleIfscChange(e.target.value)}
                    placeholder="HDFC0001234"
                    className={`${inputClassName(Boolean(errors.ifscCode))} font-mono uppercase`}
                    required
                  />
                </FieldWrapper>

                <FieldWrapper id="accountType" label="Account Type" required>
                  <select
                    id="accountType"
                    value={accountType}
                    onChange={(e) =>
                      setAccountType(e.target.value as typeof accountType)
                    }
                    className={inputClassName()}
                  >
                    <option value="SAVINGS">Savings</option>
                    <option value="SALARY">Salary</option>
                    <option value="CURRENT">Current</option>
                  </select>
                </FieldWrapper>

                <FieldWrapper
                  id="bankName"
                  label="Bank Name"
                  hint="Auto-filled from Cancelled Cheque / IFSC"
                >
                  <input
                    id="bankName"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank"
                    className={inputClassName()}
                  />
                </FieldWrapper>

                <FieldWrapper
                  id="branchName"
                  label="Branch Name"
                  hint="Auto-filled from Cancelled Cheque / IFSC"
                >
                  <input
                    id="branchName"
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g. Andheri West Branch"
                    className={inputClassName()}
                  />
                </FieldWrapper>
              </div>
            </section>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={savingDraft || saving}
                  onClick={() => void handleSaveDraft()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-[#fff8e1] px-5 text-sm font-semibold text-[#8c6506] hover:bg-amber-100 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{savingDraft ? "Saving Draft..." : "Save Draft"}</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-7 text-sm font-semibold text-white shadow-sm hover:bg-[#9a7009] disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save & Continue to Submit"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* STEP 3: Optional Documents (PAN, Aadhaar, Cancelled Cheque) + Summary + Consents + Submit */}
        {step === 3 && (
          <form onSubmit={handleFinalSubmit} noValidate className="space-y-8">
            {/* Required Documents */}
            <section className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  1. Supporting Documents{" "}
                  <span className="ml-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
                    Important &bull; Required *
                  </span>
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Please upload your PAN Card, Masked Aadhaar Card, and Cancelled
                  Cheque to complete verification and submit your application.
                </p>
              </div>

              <div className="space-y-3">
                {config.documentChecklist.map((item) => {
                  const uploaded = app.documents.find(
                    (d) => d.category === item.category
                  );
                  const isUploading = uploadingCategory === item.category;
                  const inputId = `step3-doc-${item.category}`;

                  return (
                    <div
                      key={item.category}
                      className={`rounded-2xl border p-4 ${
                        uploaded
                          ? "border-emerald-200 bg-emerald-50/30"
                          : "border-amber-200 bg-amber-50/30"
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-900">
                              {item.label}
                            </h3>
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              {item.mandatory ? "Required *" : "Optional"}
                            </span>
                            {uploaded && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                Attached
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {item.purpose}
                          </p>
                        </div>

                        <div className="w-full sm:w-auto">
                          <input
                            id={inputId}
                            type="file"
                            accept="image/*,.pdf,application/pdf"
                            disabled={uploadingCategory !== null}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              void handleDocUpload(item, f);
                            }}
                            className="hidden"
                          />
                          <label
                            htmlFor={inputId}
                            aria-disabled={uploadingCategory !== null}
                            className={`inline-flex min-h-[48px] w-full shrink-0 cursor-pointer select-none items-center justify-center gap-2 rounded-xl border border-[#b8860b] bg-white px-4 text-xs font-semibold text-[#b8860b] hover:bg-[#fff8e1] sm:w-auto ${
                              uploadingCategory !== null
                                ? "pointer-events-none opacity-60"
                                : ""
                            }`}
                          >
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {isUploading
                                ? "Uploading..."
                                : uploaded
                                  ? "Replace Document"
                                  : "Upload Document"}
                            </span>
                          </label>
                        </div>
                      </div>

                      {uploaded && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-slate-200">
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
                              onClick={() => void handleRemoveDoc(uploaded.id)}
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
            </section>

            {/* Quick Summary */}
            <section className="space-y-3 border-t border-slate-100 pt-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  2. Quick Summary
                </h2>
                <div className="flex gap-3 text-xs font-semibold text-[#b8860b]">
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Work &amp; Bank
                  </button>
                </div>
              </div>

              <dl className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Loan Amount</dt>
                  <dd className="font-bold text-slate-900">
                    {app.loanRequirement
                      ? `${formatInr(app.loanRequirement.requestedAmount)} • ${app.loanRequirement.preferredTenureMonths} mo`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Applicant &amp; PAN</dt>
                  <dd className="font-semibold text-slate-900">
                    {app.personalDetails?.legalName || "—"} (
                    <span className="font-mono">
                      {app.personalDetails?.maskedPan || "—"}
                    </span>
                    )
                    {app.kyc?.pan?.status === "VERIFIED" && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        eKYC Verified
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Bank Account</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {app.bankDetails?.maskedAccountNumber || "—"} (
                    {app.bankDetails?.ifscCode || "—"})
                  </dd>
                  {(app.bankDetails?.bankName || app.bankDetails?.branchName) && (
                    <dd className="mt-0.5 text-xs text-slate-600">
                      {[app.bankDetails?.bankName, app.bankDetails?.branchName]
                        .filter(Boolean)
                        .join(" • ")}
                    </dd>
                  )}
                </div>
              </dl>
            </section>

            {/* Consents */}
            <section className="space-y-3 border-t border-slate-100 pt-6">
              <h2 className="text-base font-bold text-slate-900">
                3. Consents &amp; Declarations
              </h2>
              <div className="space-y-3">
                {config.consents.map((c) => {
                  const checked = Boolean(checkedConsents[c.key]);
                  return (
                    <label
                      key={c.key}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                        checked
                          ? "border-[#b8860b] bg-[#fff8e1]/60"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setCheckedConsents((prev) => ({
                            ...prev,
                            [c.key]: e.target.checked,
                          }));
                          setGlobalError(null);
                        }}
                        className="mt-1 h-5 w-5 shrink-0 rounded"
                      />
                      <span className="space-y-1">
                        <span className="block text-sm font-bold text-slate-900">
                          {c.title}{" "}
                          <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                            {c.version}
                          </span>
                        </span>
                        <span className="block text-xs leading-relaxed text-slate-600">
                          {c.text}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  disabled={savingDraft || submitting}
                  onClick={() => void handleSaveDraft()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-[#fff8e1] px-5 text-sm font-semibold text-[#8c6506] hover:bg-amber-100 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{savingDraft ? "Saving Draft..." : "Save Draft"}</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#b8860b] px-8 text-sm font-semibold text-white shadow-sm hover:bg-[#9a7009] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {submitting
                      ? "Submitting Application..."
                      : "Submit Loan Application"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
