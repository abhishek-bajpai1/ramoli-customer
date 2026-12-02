import Link from "next/link";
import { BrandLogo } from "./BrandLogo";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-amber-200/70 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <BrandLogo href="/" />
        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          <Link
            href="/#overview"
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-[#fff8e1] hover:text-[#b8860b]"
          >
            Personal Loan
          </Link>
          <Link
            href="/#eligibility"
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-[#fff8e1] hover:text-[#b8860b]"
          >
            Eligibility &amp; Docs
          </Link>
          <Link
            href="/#faqs"
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-[#fff8e1] hover:text-[#b8860b]"
          >
            FAQs
          </Link>
          <Link
            href="/support"
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-[#fff8e1] hover:text-[#b8860b]"
          >
            Help &amp; Support
          </Link>
        </nav>
        <div className="flex items-center gap-2.5">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#d4a017]/50 bg-[#fff8e1]/60 px-4 text-sm font-semibold text-[#9a7009] transition hover:border-[#d4a017] hover:bg-[#fff8e1]"
          >
            Login
          </Link>
          <Link
            href="/register"
            className="ramoli-btn-gold inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition"
          >
            Apply Now
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <BrandLogo href="/" />
            <p className="text-sm text-slate-600">
              Guided, transparent Personal Loan application portal for Indian
              salaried and self-employed applicants.
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Portal Links</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/register" className="hover:text-[#b8860b]">
                  Apply for Personal Loan
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#b8860b]">
                  Track Existing Application
                </Link>
              </li>
              <li>
                <Link href="/support" className="hover:text-[#b8860b]">
                  Help &amp; Support
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Privacy &amp; Compliance
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/privacy" className="hover:text-[#b8860b]">
                  Privacy Notice
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-[#b8860b]">
                  Terms of Use
                </Link>
              </li>
              <li className="text-xs text-slate-500">
                Support: 1800-120-7266 &bull; support@ramolifinance.in
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-slate-100 pt-6 text-xs text-slate-500">
          <p>
            Disclaimer: Loan eligibility, sanctioned amount, interest rate, fees,
            and final terms are determined solely by Ramoli Finance&apos;s
            approved credit and compliance policies after verification. Submitting
            an application does not constitute loan approval or guaranteed
            disbursement.
          </p>
          <p className="mt-2">
            &copy; {new Date().getFullYear()} Ramoli Finance. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
