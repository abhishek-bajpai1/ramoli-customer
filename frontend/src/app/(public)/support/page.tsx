import { Clock, Mail, Phone, ShieldCheck } from "lucide-react";

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">
        Help &amp; Customer Support
      </h1>
      <p className="mt-2 text-slate-600">
        Need help completing your Personal Loan application, uploading documents,
        or checking your status? Our customer support team is here to assist you.
      </p>

      <div className="mt-8 grid gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <Phone className="h-6 w-6 text-[#b8860b]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Toll-Free Helpline
          </h2>
          <p className="mt-1 text-sm font-semibold text-[#b8860b]">
            1800-120-7266
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Keep your application reference ready (never share your OTP).
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <Mail className="h-6 w-6 text-[#b8860b]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Email Support
          </h2>
          <p className="mt-1 text-sm font-semibold text-[#b8860b]">
            support@ramolifinance.in
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Typical response within 1 business day.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <Clock className="h-6 w-6 text-[#b8860b]" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Support Hours
          </h2>
          <p className="mt-1 text-sm font-medium text-slate-800">
            Mon – Sat, 9:00 AM – 7:00 PM IST
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Closed on national holidays.
          </p>
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-amber-200 bg-[#fff8e1] p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-[#b8860b]"
            aria-hidden="true"
          />
          <div className="text-sm text-amber-950">
            <h2 className="font-bold">Security Reminder</h2>
            <p className="mt-1">
              Ramoli Finance representatives will never ask for your OTP, full
              bank password, or upfront fees to approve a Personal Loan. Always
              upload documents only inside the authenticated Customer Portal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
