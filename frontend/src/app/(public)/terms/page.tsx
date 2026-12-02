export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Terms of Use
      </h1>
      <p className="mt-2 text-xs font-medium text-slate-500">
        Version v1.0-2026-12 &bull; Effective 02 December 2026
      </p>
      <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-700">
        <p>
          By accessing the Ramoli Finance Customer Application Portal, you agree
          to provide accurate, complete, and truthful information for your
          Personal Loan application.
        </p>
        <h2 className="text-lg font-bold text-slate-900">
          No Automatic Approval Guarantee
        </h2>
        <p>
          Submission of a Personal Loan application through this portal initiates
          verification and credit assessment. Approval, sanctioned loan amount,
          tenure, interest rate, and disbursement remain subject to Ramoli
          Finance&apos;s underwriting and compliance policies.
        </p>
        <h2 className="text-lg font-bold text-slate-900">
          Account &amp; Session Security
        </h2>
        <p>
          You are responsible for keeping your mobile device and OTPs
          confidential. Always log out when using a shared device.
        </p>
      </div>
    </div>
  );
}
