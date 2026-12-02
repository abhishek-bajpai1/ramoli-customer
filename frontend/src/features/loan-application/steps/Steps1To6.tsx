"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { ErrorSummary } from "@/components/feedback/ErrorSummary";
import { FieldWrapper, inputClassName } from "@/components/forms/Field";
import { DocumentAutofillCard } from "@/features/loan-application/DocumentAutofillCard";
import { formatInr } from "@/lib/config/portal";
import type {
  AddressSection,
  BankDetailsSection,
  EmploymentSection,
  ExtractedDocumentFields,
  IncomeObligationsSection,
  LoanApplication,
  LoanRequirementSection,
  PersonalDetailsSection,
  PersonalLoanConfig,
} from "@/types/portal";

interface StepProps {
  app: LoanApplication;
  config: PersonalLoanConfig;
  saving: boolean;
  serverFieldErrors: Record<string, string>;
  onSave: (section: string, payload: Record<string, unknown>) => Promise<void>;
  onApplicationUpdate?: (updated: LoanApplication) => void;
  onBack?: () => void;
}

function StepActions({
  onBack,
  saving,
  submitLabel = "Save & Continue",
}: {
  onBack?: () => void;
  saving: boolean;
  submitLabel?: string;
}) {
  return (
    <div className="mt-8 flex flex-col-reverse justify-between gap-3 border-t border-slate-100 pt-6 sm:flex-row">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Back
        </button>
      ) : (
        <div />
      )}
      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#b8860b] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#9a7009] disabled:opacity-60"
      >
        {saving ? "Saving Draft..." : submitLabel}
      </button>
    </div>
  );
}

/* STEP 1: SCR-06 Loan Requirement */
export function Step1LoanRequirement({
  app,
  config,
  saving,
  serverFieldErrors,
  onSave,
}: StepProps) {
  const initial: LoanRequirementSection = app.loanRequirement ?? {
    requestedAmount: 300000,
    preferredTenureMonths: 36,
    purpose: config.purposes[0] ?? "Home Renovation",
    purposeOther: "",
    existingRamoliCustomer: "NO",
  };
  const [form, setForm] = useState(initial);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (
      !form.requestedAmount ||
      form.requestedAmount < config.amountMin ||
      form.requestedAmount > config.amountMax
    ) {
      errs.requestedAmount = `Enter an amount between ${formatInr(config.amountMin)} and ${formatInr(config.amountMax)}.`;
    }
    if (!form.purpose) errs.purpose = "Select a loan purpose.";
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    await onSave("loanRequirement", { ...form });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorSummary errors={errors} />
      <div className="space-y-6">
        <FieldWrapper
          id="requestedAmount"
          label="Requested Loan Amount (INR)"
          required
          hint={`Permitted range: ${formatInr(config.amountMin)} to ${formatInr(config.amountMax)}. Final sanctioned amount is subject to credit assessment.`}
          error={errors.requestedAmount}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-[#b8860b]">
                {formatInr(form.requestedAmount)}
              </span>
              <input
                id="requestedAmount"
                name="requestedAmount"
                type="text"
                inputMode="numeric"
                value={form.requestedAmount || ""}
                onChange={(e) => {
                  const val = Number(e.target.value.replace(/\D/g, ""));
                  setForm((p) => ({ ...p, requestedAmount: val }));
                }}
                aria-invalid={errors.requestedAmount ? "true" : "false"}
                className={`${inputClassName(Boolean(errors.requestedAmount))} max-w-[180px] text-right font-semibold`}
              />
            </div>
            <input
              type="range"
              aria-label="Adjust requested loan amount"
              min={config.amountMin}
              max={config.amountMax}
              step={config.amountStep}
              value={Math.min(
                Math.max(form.requestedAmount || config.amountMin, config.amountMin),
                config.amountMax
              )}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  requestedAmount: Number(e.target.value),
                }))
              }
              className="w-full accent-[#b8860b]"
            />
          </div>
        </FieldWrapper>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Preferred Repayment Tenure (Months) <span className="text-rose-700">*</span>
          </legend>
          <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {config.tenureOptionsMonths.map((months) => {
              const selected = form.preferredTenureMonths === months;
              return (
                <label
                  key={months}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold transition ${
                    selected
                      ? "border-[#b8860b] bg-[#fff8e1] text-[#b8860b]"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="preferredTenureMonths"
                    value={months}
                    checked={selected}
                    onChange={() =>
                      setForm((p) => ({ ...p, preferredTenureMonths: months }))
                    }
                    className="visually-hidden"
                  />
                  <span>{months} mo</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <FieldWrapper
          id="purpose"
          label="Purpose of Personal Loan"
          required
          error={errors.purpose}
        >
          <select
            id="purpose"
            name="purpose"
            value={form.purpose}
            onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
            aria-invalid={errors.purpose ? "true" : "false"}
            className={inputClassName(Boolean(errors.purpose))}
          >
            {config.purposes.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </FieldWrapper>

        {form.purpose === "Other" && (
          <FieldWrapper
            id="purposeOther"
            label="Specify Loan Purpose"
            hint="Briefly describe how you plan to use the funds."
          >
            <input
              id="purposeOther"
              name="purposeOther"
              type="text"
              value={form.purposeOther ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, purposeOther: e.target.value }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>
        )}

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Are you an existing Ramoli Finance customer?
          </legend>
          <div className="mt-2 flex gap-4">
            {(["NO", "YES"] as const).map((opt) => (
              <label
                key={opt}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
              >
                <input
                  type="radio"
                  name="existingRamoliCustomer"
                  value={opt}
                  checked={form.existingRamoliCustomer === opt}
                  onChange={() =>
                    setForm((p) => ({ ...p, existingRamoliCustomer: opt }))
                  }
                  className="h-4 w-4"
                />
                <span>{opt === "YES" ? "Yes" : "No"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <StepActions saving={saving} />
    </form>
  );
}

/* STEP 2: SCR-07 Personal Details */
export function Step2PersonalDetails({
  app,
  config,
  saving,
  serverFieldErrors,
  onSave,
  onApplicationUpdate,
  onBack,
}: StepProps) {
  const existing = app.personalDetails;
  const [form, setForm] = useState<PersonalDetailsSection>({
    legalName: existing?.legalName ?? "",
    dateOfBirth: existing?.dateOfBirth ?? "",
    gender: existing?.gender ?? "MALE",
    maritalStatus: existing?.maritalStatus ?? "SINGLE",
    pan: "",
    fatherOrSpouseName: existing?.fatherOrSpouseName ?? "",
  });
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };
  const uploadedPanDoc = app.documents.find(
    (d) => d.category === "IDENTITY_PROOF"
  );

  function handleDocumentExtracted(
    updatedApp: LoanApplication,
    extracted: ExtractedDocumentFields
  ) {
    onApplicationUpdate?.(updatedApp);
    const pd = extracted.personalDetails;
    if (!pd) return;
    setForm((prev) => ({
      ...prev,
      legalName: pd.legalName || prev.legalName,
      dateOfBirth: pd.dateOfBirth || prev.dateOfBirth,
      gender: pd.gender || prev.gender,
      pan: pd.pan || prev.pan,
      fatherOrSpouseName: pd.fatherOrSpouseName || prev.fatherOrSpouseName,
    }));
    setLocalErrors({});
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.legalName.trim().length < 2) {
      errs.legalName = "Enter your full legal name as per PAN.";
    }
    if (!form.dateOfBirth) {
      errs.dateOfBirth = "Enter your date of birth.";
    }
    const cleanPan = (form.pan ?? "").trim().toUpperCase();
    if (!existing?.panProvided && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      errs.pan = "Enter a valid 10-character PAN (e.g., ABCDE1234F).";
    } else if (cleanPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      errs.pan = "Enter a valid 10-character PAN (e.g., ABCDE1234F).";
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await onSave("personalDetails", {
      ...form,
      pan: cleanPan || undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <DocumentAutofillCard
        applicationId={app.id}
        category="IDENTITY_PROOF"
        title="Upload PAN Card to auto-fill Personal Details"
        subtitle="Upload a clear JPG, PNG, or PDF of your PAN Card. We will extract your Name, PAN, Date of Birth, and Father's Name automatically and attach it to your Documents checklist."
        alreadyUploadedFileName={uploadedPanDoc?.fileName}
        onExtracted={handleDocumentExtracted}
      />
      <ErrorSummary errors={errors} />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldWrapper
            id="legalName"
            label="Full Legal Name (as per PAN)"
            required
            error={errors.legalName}
          >
            <input
              id="legalName"
              name="legalName"
              type="text"
              autoComplete="name"
              value={form.legalName}
              onChange={(e) =>
                setForm((p) => ({ ...p, legalName: e.target.value }))
              }
              aria-invalid={errors.legalName ? "true" : "false"}
              className={inputClassName(Boolean(errors.legalName))}
              required
            />
          </FieldWrapper>
        </div>

        <FieldWrapper
          id="dateOfBirth"
          label="Date of Birth"
          required
          hint={`Applicant age must be ${config.minAgeYears}–${config.maxAgeYears} years.`}
          error={errors.dateOfBirth}
        >
          <input
            id="dateOfBirth"
            name="dateOfBirth"
            type="date"
            autoComplete="bday"
            value={form.dateOfBirth}
            onChange={(e) =>
              setForm((p) => ({ ...p, dateOfBirth: e.target.value }))
            }
            aria-invalid={errors.dateOfBirth ? "true" : "false"}
            className={inputClassName(Boolean(errors.dateOfBirth))}
            required
          />
        </FieldWrapper>

        <FieldWrapper
          id="pan"
          label="Permanent Account Number (PAN)"
          required={!existing?.panProvided}
          hint={
            existing?.panProvided
              ? `Saved on server as ${existing.maskedPan}. Leave blank to keep existing PAN or enter a new PAN to update.`
              : "10 characters (e.g., ABCDE1234F). Masked automatically after saving."
          }
          error={errors.pan}
        >
          <input
            id="pan"
            name="pan"
            type="text"
            maxLength={10}
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={form.pan ?? ""}
            onChange={(e) =>
              setForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))
            }
            placeholder={existing?.maskedPan || "ABCDE1234F"}
            aria-invalid={errors.pan ? "true" : "false"}
            className={`${inputClassName(Boolean(errors.pan))} font-mono uppercase`}
          />
        </FieldWrapper>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Gender <span className="text-rose-700">*</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {[
              { v: "MALE", l: "Male" },
              { v: "FEMALE", l: "Female" },
              { v: "OTHER", l: "Other" },
              { v: "PREFER_NOT_TO_SAY", l: "Prefer not to say" },
            ].map((g) => (
              <label
                key={g.v}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
              >
                <input
                  type="radio"
                  name="gender"
                  value={g.v}
                  checked={form.gender === g.v}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      gender: g.v as PersonalDetailsSection["gender"],
                    }))
                  }
                  className="h-4 w-4"
                />
                <span>{g.l}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Marital Status <span className="text-rose-700">*</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {[
              { v: "SINGLE", l: "Single" },
              { v: "MARRIED", l: "Married" },
              { v: "OTHER", l: "Other" },
            ].map((m) => (
              <label
                key={m.v}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
              >
                <input
                  type="radio"
                  name="maritalStatus"
                  value={m.v}
                  checked={form.maritalStatus === m.v}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      maritalStatus:
                        m.v as PersonalDetailsSection["maritalStatus"],
                    }))
                  }
                  className="h-4 w-4"
                />
                <span>{m.l}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="sm:col-span-2">
          <FieldWrapper
            id="fatherOrSpouseName"
            label="Father's / Spouse's Name (Optional)"
          >
            <input
              id="fatherOrSpouseName"
              name="fatherOrSpouseName"
              type="text"
              value={form.fatherOrSpouseName ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, fatherOrSpouseName: e.target.value }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>
        </div>
      </div>
      <StepActions onBack={onBack} saving={saving} />
    </form>
  );
}

/* STEP 3: SCR-08 Address */
export function Step3Address({
  app,
  config,
  saving,
  serverFieldErrors,
  onSave,
  onApplicationUpdate,
  onBack,
}: StepProps) {
  const emptyAddr = {
    line1: "",
    line2: "",
    landmark: "",
    city: "",
    state: config.states[0] ?? "Maharashtra",
    pinCode: "",
  };
  const [form, setForm] = useState<AddressSection>(
    app.address ?? {
      currentAddress: { ...emptyAddr },
      residenceType: "RENTED",
      yearsAtCurrentAddress: 2,
      permanentSameAsCurrent: true,
      permanentAddress: { ...emptyAddr },
    }
  );
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };
  const uploadedAddressDoc = app.documents.find(
    (d) => d.category === "ADDRESS_PROOF"
  );

  function handleAddressExtracted(
    updatedApp: LoanApplication,
    extracted: ExtractedDocumentFields
  ) {
    onApplicationUpdate?.(updatedApp);
    const addr = extracted.address;
    if (!addr) return;
    setForm((prev) => ({
      ...prev,
      currentAddress: {
        ...prev.currentAddress,
        line1: addr.line1 || prev.currentAddress.line1,
        line2: addr.line2 || prev.currentAddress.line2,
        city: addr.city || prev.currentAddress.city,
        state: addr.state || prev.currentAddress.state,
        pinCode: addr.pinCode || prev.currentAddress.pinCode,
      },
    }));
    setLocalErrors({});
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.currentAddress.line1.trim().length < 5) {
      errs["currentAddress.line1"] = "Enter your current street address.";
    }
    if (form.currentAddress.city.trim().length < 2) {
      errs["currentAddress.city"] = "Enter your current city.";
    }
    if (!/^[1-9][0-9]{5}$/.test(form.currentAddress.pinCode.trim())) {
      errs["currentAddress.pinCode"] = "Enter a valid 6-digit Indian PIN code.";
    }
    if (!form.permanentSameAsCurrent) {
      const perm = form.permanentAddress ?? emptyAddr;
      if (perm.line1.trim().length < 5) {
        errs["permanentAddress.line1"] = "Enter your permanent street address.";
      }
      if (perm.city.trim().length < 2) {
        errs["permanentAddress.city"] = "Enter your permanent city.";
      }
      if (!/^[1-9][0-9]{5}$/.test(perm.pinCode.trim())) {
        errs["permanentAddress.pinCode"] =
          "Enter a valid 6-digit permanent PIN code.";
      }
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await onSave("address", {
      ...form,
      permanentAddress: form.permanentSameAsCurrent
        ? undefined
        : form.permanentAddress,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <DocumentAutofillCard
        applicationId={app.id}
        category="ADDRESS_PROOF"
        title="Upload Masked Aadhaar Card to auto-fill Address"
        subtitle="Upload a clear JPG, PNG, or PDF of your Masked Aadhaar card. We will extract your street address, city, state, and 6-digit PIN code automatically without storing full Aadhaar numbers."
        alreadyUploadedFileName={uploadedAddressDoc?.fileName}
        onExtracted={handleAddressExtracted}
      />
      <ErrorSummary errors={errors} />
      <div className="space-y-6">
        <fieldset className="space-y-4">
          <legend className="text-base font-bold text-slate-900">
            Current Residential Address
          </legend>
          <FieldWrapper
            id="currentAddress.line1"
            label="Flat / House No., Building & Street"
            required
            error={errors["currentAddress.line1"]}
          >
            <input
              id="currentAddress.line1"
              type="text"
              autoComplete="address-line1"
              value={form.currentAddress.line1}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  currentAddress: { ...p.currentAddress, line1: e.target.value },
                }))
              }
              className={inputClassName(Boolean(errors["currentAddress.line1"]))}
              required
            />
          </FieldWrapper>

          <div className="grid gap-4 sm:grid-cols-2">
            <FieldWrapper id="currentAddress.line2" label="Area / Locality">
              <input
                id="currentAddress.line2"
                type="text"
                autoComplete="address-line2"
                value={form.currentAddress.line2 ?? ""}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    currentAddress: {
                      ...p.currentAddress,
                      line2: e.target.value,
                    },
                  }))
                }
                className={inputClassName()}
              />
            </FieldWrapper>
            <FieldWrapper id="currentAddress.landmark" label="Landmark (Optional)">
              <input
                id="currentAddress.landmark"
                type="text"
                value={form.currentAddress.landmark ?? ""}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    currentAddress: {
                      ...p.currentAddress,
                      landmark: e.target.value,
                    },
                  }))
                }
                className={inputClassName()}
              />
            </FieldWrapper>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FieldWrapper
              id="currentAddress.city"
              label="City"
              required
              error={errors["currentAddress.city"]}
            >
              <input
                id="currentAddress.city"
                type="text"
                autoComplete="address-level2"
                value={form.currentAddress.city}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    currentAddress: { ...p.currentAddress, city: e.target.value },
                  }))
                }
                className={inputClassName(Boolean(errors["currentAddress.city"]))}
                required
              />
            </FieldWrapper>
            <FieldWrapper id="currentAddress.state" label="State" required>
              <select
                id="currentAddress.state"
                autoComplete="address-level1"
                value={form.currentAddress.state}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    currentAddress: { ...p.currentAddress, state: e.target.value },
                  }))
                }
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
              id="currentAddress.pinCode"
              label="PIN Code"
              required
              error={errors["currentAddress.pinCode"]}
            >
              <input
                id="currentAddress.pinCode"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                value={form.currentAddress.pinCode}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    currentAddress: {
                      ...p.currentAddress,
                      pinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                    },
                  }))
                }
                placeholder="400001"
                className={inputClassName(Boolean(errors["currentAddress.pinCode"]))}
                required
              />
            </FieldWrapper>
          </div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="text-sm font-semibold text-slate-800">
              Residence Type <span className="text-rose-700">*</span>
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[
                { v: "OWNED", l: "Self-Owned" },
                { v: "RENTED", l: "Rented" },
                { v: "FAMILY_OWNED", l: "Family-Owned" },
                { v: "COMPANY_PROVIDED", l: "Company Provided" },
              ].map((r) => (
                <label
                  key={r.v}
                  className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
                >
                  <input
                    type="radio"
                    name="residenceType"
                    checked={form.residenceType === r.v}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        residenceType: r.v as AddressSection["residenceType"],
                      }))
                    }
                    className="h-4 w-4"
                  />
                  <span>{r.l}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <FieldWrapper
            id="yearsAtCurrentAddress"
            label="Years at Current Address"
            required
          >
            <input
              id="yearsAtCurrentAddress"
              type="text"
              inputMode="numeric"
              value={form.yearsAtCurrentAddress}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  yearsAtCurrentAddress: Number(
                    e.target.value.replace(/\D/g, "") || 0
                  ),
                }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <input
            id="permanentSameAsCurrent"
            type="checkbox"
            checked={form.permanentSameAsCurrent}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                permanentSameAsCurrent: e.target.checked,
                permanentAddress: p.permanentAddress ?? { ...emptyAddr },
              }))
            }
            className="h-5 w-5 rounded"
          />
          <label
            htmlFor="permanentSameAsCurrent"
            className="text-sm font-semibold text-slate-800"
          >
            Permanent address is the same as my current address
          </label>
        </div>

        {!form.permanentSameAsCurrent && (
          <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-5">
            <legend className="px-1 text-base font-bold text-slate-900">
              Permanent Address
            </legend>
            <FieldWrapper
              id="permanentAddress.line1"
              label="Flat / House No., Building & Street"
              required
              error={errors["permanentAddress.line1"]}
            >
              <input
                id="permanentAddress.line1"
                type="text"
                value={form.permanentAddress?.line1 ?? ""}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    permanentAddress: {
                      ...(p.permanentAddress ?? emptyAddr),
                      line1: e.target.value,
                    },
                  }))
                }
                className={inputClassName(Boolean(errors["permanentAddress.line1"]))}
              />
            </FieldWrapper>
            <div className="grid gap-4 sm:grid-cols-3">
              <FieldWrapper
                id="permanentAddress.city"
                label="City"
                required
                error={errors["permanentAddress.city"]}
              >
                <input
                  id="permanentAddress.city"
                  type="text"
                  value={form.permanentAddress?.city ?? ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      permanentAddress: {
                        ...(p.permanentAddress ?? emptyAddr),
                        city: e.target.value,
                      },
                    }))
                  }
                  className={inputClassName(
                    Boolean(errors["permanentAddress.city"])
                  )}
                />
              </FieldWrapper>
              <FieldWrapper id="permanentAddress.state" label="State" required>
                <select
                  id="permanentAddress.state"
                  value={form.permanentAddress?.state ?? config.states[0]}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      permanentAddress: {
                        ...(p.permanentAddress ?? emptyAddr),
                        state: e.target.value,
                      },
                    }))
                  }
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
                id="permanentAddress.pinCode"
                label="PIN Code"
                required
                error={errors["permanentAddress.pinCode"]}
              >
                <input
                  id="permanentAddress.pinCode"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.permanentAddress?.pinCode ?? ""}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      permanentAddress: {
                        ...(p.permanentAddress ?? emptyAddr),
                        pinCode: e.target.value.replace(/\D/g, "").slice(0, 6),
                      },
                    }))
                  }
                  className={inputClassName(
                    Boolean(errors["permanentAddress.pinCode"])
                  )}
                />
              </FieldWrapper>
            </div>
          </fieldset>
        )}
      </div>
      <StepActions onBack={onBack} saving={saving} />
    </form>
  );
}

/* STEP 4: SCR-09 Employment */
export function Step4Employment({
  app,
  config,
  saving,
  serverFieldErrors,
  onSave,
  onBack,
}: StepProps) {
  const [form, setForm] = useState<EmploymentSection>(
    app.employment ?? {
      employmentType: "SALARIED",
      employerOrBusinessName: "",
      industry: config.industries[0] ?? "Information Technology & Software",
      designationOrNature: "",
      totalExperienceYears: 3,
      currentTenureYears: 2,
      workEmail: "",
      gstRegistered: "NO",
    }
  );
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };
  const isSalaried = form.employmentType === "SALARIED";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.employerOrBusinessName.trim().length < 2) {
      errs.employerOrBusinessName = isSalaried
        ? "Enter your employer's registered name."
        : "Enter your business or practice name.";
    }
    if (form.designationOrNature.trim().length < 2) {
      errs.designationOrNature = isSalaried
        ? "Enter your current designation."
        : "Enter the nature of your business.";
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    await onSave("employment", { ...form });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorSummary errors={errors} />
      <div className="space-y-6">
        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Employment Category <span className="text-rose-700">*</span>
          </legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {[
              {
                v: "SALARIED",
                title: "Salaried",
                desc: "Employed with a company, MNC, or government organization",
              },
              {
                v: "SELF_EMPLOYED",
                title: "Self-Employed",
                desc: "Business owner, proprietor, or independent professional",
              },
            ].map((opt) => {
              const selected = form.employmentType === opt.v;
              return (
                <label
                  key={opt.v}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                    selected
                      ? "border-[#b8860b] bg-[#fff8e1]"
                      : "border-slate-300 bg-white hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name="employmentType"
                    checked={selected}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        employmentType: opt.v as EmploymentSection["employmentType"],
                      }))
                    }
                    className="mt-1 h-4 w-4"
                  />
                  <span>
                    <span className="block text-sm font-bold text-slate-900">
                      {opt.title}
                    </span>
                    <span className="block text-xs text-slate-600">
                      {opt.desc}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-5 sm:grid-cols-2">
          <FieldWrapper
            id="employerOrBusinessName"
            label={isSalaried ? "Employer Name" : "Business / Practice Name"}
            required
            error={errors.employerOrBusinessName}
          >
            <input
              id="employerOrBusinessName"
              type="text"
              value={form.employerOrBusinessName}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  employerOrBusinessName: e.target.value,
                }))
              }
              className={inputClassName(Boolean(errors.employerOrBusinessName))}
              required
            />
          </FieldWrapper>

          <FieldWrapper id="industry" label="Industry" required>
            <select
              id="industry"
              value={form.industry}
              onChange={(e) =>
                setForm((p) => ({ ...p, industry: e.target.value }))
              }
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
            label={isSalaried ? "Current Designation" : "Nature of Business"}
            required
            error={errors.designationOrNature}
          >
            <input
              id="designationOrNature"
              type="text"
              value={form.designationOrNature}
              onChange={(e) =>
                setForm((p) => ({ ...p, designationOrNature: e.target.value }))
              }
              className={inputClassName(Boolean(errors.designationOrNature))}
              required
            />
          </FieldWrapper>

          <FieldWrapper
            id="workEmail"
            label={isSalaried ? "Official Work Email (Optional)" : "Business Email (Optional)"}
            error={errors.workEmail}
          >
            <input
              id="workEmail"
              type="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={form.workEmail ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, workEmail: e.target.value }))
              }
              className={inputClassName(Boolean(errors.workEmail))}
            />
          </FieldWrapper>

          <FieldWrapper
            id="totalExperienceYears"
            label={isSalaried ? "Total Work Experience (Years)" : "Total Business Vintage (Years)"}
            required
          >
            <input
              id="totalExperienceYears"
              type="text"
              inputMode="numeric"
              value={form.totalExperienceYears}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  totalExperienceYears: Number(
                    e.target.value.replace(/\D/g, "") || 0
                  ),
                }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>

          <FieldWrapper
            id="currentTenureYears"
            label={isSalaried ? "Years with Current Employer" : "Years in Current Business"}
            required
          >
            <input
              id="currentTenureYears"
              type="text"
              inputMode="numeric"
              value={form.currentTenureYears}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  currentTenureYears: Number(
                    e.target.value.replace(/\D/g, "") || 0
                  ),
                }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>

          {!isSalaried && (
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-semibold text-slate-800">
                Is your business GST registered?
              </legend>
              <div className="mt-2 flex gap-4">
                {(["YES", "NO"] as const).map((opt) => (
                  <label
                    key={opt}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
                  >
                    <input
                      type="radio"
                      name="gstRegistered"
                      checked={form.gstRegistered === opt}
                      onChange={() =>
                        setForm((p) => ({ ...p, gstRegistered: opt }))
                      }
                      className="h-4 w-4"
                    />
                    <span>{opt === "YES" ? "Yes" : "No"}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </div>
      <StepActions onBack={onBack} saving={saving} />
    </form>
  );
}

/* STEP 5: SCR-10 Income & Obligations */
export function Step5IncomeObligations({
  app,
  saving,
  serverFieldErrors,
  onSave,
  onBack,
}: StepProps) {
  const [form, setForm] = useState<IncomeObligationsSection>(
    app.incomeObligations ?? {
      monthlyNetIncome: 65000,
      incomeFrequency: "MONTHLY",
      otherMonthlyIncome: 0,
      hasExistingLoans: "NO",
      totalExistingMonthlyEmi: 0,
      creditCardObligations: 0,
    }
  );
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.monthlyNetIncome || form.monthlyNetIncome < 10000) {
      errs.monthlyNetIncome = "Monthly net income must be at least ₹10,000.";
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await onSave("incomeObligations", {
      ...form,
      totalExistingMonthlyEmi:
        form.hasExistingLoans === "YES" ? form.totalExistingMonthlyEmi : 0,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorSummary errors={errors} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FieldWrapper
          id="monthlyNetIncome"
          label="Monthly Net Income (INR)"
          required
          hint="In-hand monthly salary or average monthly net business income."
          error={errors.monthlyNetIncome}
        >
          <input
            id="monthlyNetIncome"
            type="text"
            inputMode="numeric"
            value={form.monthlyNetIncome || ""}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                monthlyNetIncome: Number(e.target.value.replace(/\D/g, "") || 0),
              }))
            }
            className={inputClassName(Boolean(errors.monthlyNetIncome))}
            required
          />
        </FieldWrapper>

        <FieldWrapper id="incomeFrequency" label="Income Credit Frequency" required>
          <select
            id="incomeFrequency"
            value={form.incomeFrequency}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                incomeFrequency:
                  e.target.value as IncomeObligationsSection["incomeFrequency"],
              }))
            }
            className={inputClassName()}
          >
            <option value="MONTHLY">Monthly</option>
            <option value="BIWEEKLY">Bi-Weekly</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="ANNUAL">Annual</option>
          </select>
        </FieldWrapper>

        <FieldWrapper
          id="otherMonthlyIncome"
          label="Other Verified Monthly Income (INR, Optional)"
        >
          <input
            id="otherMonthlyIncome"
            type="text"
            inputMode="numeric"
            value={form.otherMonthlyIncome ?? 0}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                otherMonthlyIncome: Number(
                  e.target.value.replace(/\D/g, "") || 0
                ),
              }))
            }
            className={inputClassName()}
          />
        </FieldWrapper>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-800">
            Do you have any existing loan EMIs?
          </legend>
          <div className="mt-2 flex gap-4">
            {(["NO", "YES"] as const).map((opt) => (
              <label
                key={opt}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
              >
                <input
                  type="radio"
                  name="hasExistingLoans"
                  checked={form.hasExistingLoans === opt}
                  onChange={() =>
                    setForm((p) => ({ ...p, hasExistingLoans: opt }))
                  }
                  className="h-4 w-4"
                />
                <span>{opt === "YES" ? "Yes" : "No"}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {form.hasExistingLoans === "YES" && (
          <FieldWrapper
            id="totalExistingMonthlyEmi"
            label="Total Existing Monthly EMIs (INR)"
            required
          >
            <input
              id="totalExistingMonthlyEmi"
              type="text"
              inputMode="numeric"
              value={form.totalExistingMonthlyEmi}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  totalExistingMonthlyEmi: Number(
                    e.target.value.replace(/\D/g, "") || 0
                  ),
                }))
              }
              className={inputClassName()}
            />
          </FieldWrapper>
        )}

        <FieldWrapper
          id="creditCardObligations"
          label="Monthly Credit Card Minimum / Repayment (INR, Optional)"
        >
          <input
            id="creditCardObligations"
            type="text"
            inputMode="numeric"
            value={form.creditCardObligations ?? 0}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                creditCardObligations: Number(
                  e.target.value.replace(/\D/g, "") || 0
                ),
              }))
            }
            className={inputClassName()}
          />
        </FieldWrapper>
      </div>
      <StepActions onBack={onBack} saving={saving} />
    </form>
  );
}

/* STEP 6: SCR-11 Bank Details */
export function Step6BankDetails({
  app,
  saving,
  serverFieldErrors,
  onSave,
  onBack,
}: StepProps) {
  const existing = app.bankDetails;
  const [form, setForm] = useState<BankDetailsSection>({
    accountHolderName:
      existing?.accountHolderName ?? app.personalDetails?.legalName ?? "",
    accountNumber: "",
    ifscCode: existing?.ifscCode ?? "",
    bankName: existing?.bankName ?? "",
    accountType: existing?.accountType ?? "SAVINGS",
  });
  const [confirmAccountNumber, setConfirmAccountNumber] = useState("");
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...localErrors, ...serverFieldErrors };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.accountHolderName.trim().length < 2) {
      errs.accountHolderName = "Enter the account holder name.";
    }
    const cleanAcc = (form.accountNumber ?? "").trim();
    if (!existing?.accountNumberProvided && !/^\d{9,18}$/.test(cleanAcc)) {
      errs.accountNumber = "Enter a valid bank account number (9–18 digits).";
    } else if (cleanAcc && !/^\d{9,18}$/.test(cleanAcc)) {
      errs.accountNumber = "Enter a valid bank account number (9–18 digits).";
    }
    if (cleanAcc && cleanAcc !== confirmAccountNumber.trim()) {
      errs.confirmAccountNumber = "Account numbers do not match.";
    }
    const cleanIfsc = form.ifscCode.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      errs.ifscCode = "Enter a valid 11-character IFSC code (e.g., HDFC0001234).";
    }
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    await onSave("bankDetails", {
      ...form,
      accountNumber: cleanAcc || undefined,
      ifscCode: cleanIfsc,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <ErrorSummary errors={errors} />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[#fff8e1] p-3.5 text-xs text-amber-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#b8860b]" aria-hidden="true" />
        <span>
          Your bank account number is masked immediately after saving and is
          never stored in browser local storage.
        </span>
      </div>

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
              value={form.accountHolderName}
              onChange={(e) =>
                setForm((p) => ({ ...p, accountHolderName: e.target.value }))
              }
              className={inputClassName(Boolean(errors.accountHolderName))}
              required
            />
          </FieldWrapper>
        </div>

        <FieldWrapper
          id="accountNumber"
          label="Bank Account Number"
          required={!existing?.accountNumberProvided}
          hint={
            existing?.accountNumberProvided
              ? `Saved on server as ${existing.maskedAccountNumber}. Leave blank to keep existing account.`
              : "9 to 18 digits."
          }
          error={errors.accountNumber}
        >
          <input
            id="accountNumber"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={form.accountNumber ?? ""}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                accountNumber: e.target.value.replace(/\D/g, "").slice(0, 18),
              }))
            }
            placeholder={existing?.maskedAccountNumber || "Enter account number"}
            className={`${inputClassName(Boolean(errors.accountNumber))} font-mono`}
          />
        </FieldWrapper>

        <FieldWrapper
          id="confirmAccountNumber"
          label="Re-enter Bank Account Number"
          required={Boolean(form.accountNumber)}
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
          hint="11 characters, e.g., HDFC0001234."
          error={errors.ifscCode}
        >
          <input
            id="ifscCode"
            type="text"
            maxLength={11}
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={form.ifscCode}
            onChange={(e) =>
              setForm((p) => ({ ...p, ifscCode: e.target.value.toUpperCase() }))
            }
            placeholder="HDFC0001234"
            className={`${inputClassName(Boolean(errors.ifscCode))} font-mono uppercase`}
            required
          />
        </FieldWrapper>

        <FieldWrapper id="bankName" label="Bank Name (Optional)">
          <input
            id="bankName"
            type="text"
            value={form.bankName ?? ""}
            onChange={(e) =>
              setForm((p) => ({ ...p, bankName: e.target.value }))
            }
            placeholder="e.g. HDFC Bank"
            className={inputClassName()}
          />
        </FieldWrapper>

        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-semibold text-slate-800">
            Account Type <span className="text-rose-700">*</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {[
              { v: "SAVINGS", l: "Savings" },
              { v: "SALARY", l: "Salary" },
              { v: "CURRENT", l: "Current" },
            ].map((t) => (
              <label
                key={t.v}
                className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-slate-700"
              >
                <input
                  type="radio"
                  name="accountType"
                  checked={form.accountType === t.v}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      accountType: t.v as BankDetailsSection["accountType"],
                    }))
                  }
                  className="h-4 w-4"
                />
                <span>{t.l}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <StepActions onBack={onBack} saving={saving} />
    </form>
  );
}
