export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Privacy Notice
      </h1>
      <p className="mt-2 text-xs font-medium text-slate-500">
        Version v1.0-2026-12 &bull; Effective 02 December 2026
      </p>
      <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">
        <p>
          Ramoli Finance collects only the personal, employment, income, banking,
          and document information necessary to evaluate and service your
          Personal Loan application.
        </p>
        <h2 className="text-lg font-bold text-slate-900">
          Data Minimization &amp; Masking
        </h2>
        <p>
          Sensitive identifiers such as PAN and bank account numbers are masked
          in portal summaries and never stored in browser local storage, URLs, or
          analytics events. Aadhaar verification is performed exclusively through
          legally permitted, UIDAI-compliant flows.
        </p>
        <h2 className="text-lg font-bold text-slate-900">
          Explicit, Purpose-Specific Consent
        </h2>
        <p>
          Credit bureau enquiries, KYC verification, and application processing
          are initiated only after capturing your explicit, versioned, and
          timestamped consent.
        </p>
      </div>
    </div>
  );
}
