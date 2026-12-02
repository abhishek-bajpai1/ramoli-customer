"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { trackEvent } from "@/lib/analytics";

const FAQS = [
  {
    q: "Who can apply for a Ramoli Finance Personal Loan?",
    a: "Salaried individuals and self-employed professionals/business owners residing in India who meet Ramoli Finance age, income, and verification criteria may submit an application. Final eligibility is assessed after backend verification and credit review.",
  },
  {
    q: "Can I save my application and finish it later?",
    a: "Yes. Once you verify your mobile number with OTP, every completed step is saved securely on our server so you can resume your draft from any device after logging in.",
  },
  {
    q: "Which documents should I keep ready?",
    a: "Keep your PAN card copy, current address proof (Passport, Voter ID, Driving Licence, or recent utility bill), last 6 months bank statement, and last 3 months salary slips (for salaried) or latest 2 years ITR (for self-employed). Never upload unmasked Aadhaar.",
  },
  {
    q: "How do I track my application after submission?",
    a: "Log in to the Customer Portal with your registered mobile number and OTP to view your unique application reference, live customer-visible status timeline, and any pending document requests.",
  },
  {
    q: "Is my personal and financial data secure?",
    a: "Yes. Sessions use secure HttpOnly cookies, sensitive identifiers such as PAN and bank account numbers are masked after saving, documents are stored privately, and explicit versioned consents are captured before submission.",
  },
];

export default function LandingPage() {
  useEffect(() => {
    void trackEvent("landing_viewed", { page: "home" });
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="ramoli-grid-bg relative overflow-hidden border-b border-amber-200/70 bg-gradient-to-br from-[#fffdf7] via-[#fff8e1] to-[#fef3c7]/50 text-slate-900">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#d4a017]/15 blur-3xl"
        />
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#d4a017]/40 bg-[#fef3c7]/70 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#9a7009]">
              <Sparkles className="h-3.5 w-3.5 text-[#d4a017]" aria-hidden="true" />
              Personal Loan Customer Portal
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              Apply for a{" "}
              <span className="bg-gradient-to-r from-[#d4a017] to-[#b8860b] bg-clip-text text-transparent">
                Personal Loan
              </span>{" "}
              with clarity, security, and full status visibility.
            </h1>
            <p className="max-w-xl text-base text-slate-600 sm:text-lg">
              Complete your Personal Loan application online in 3 quick steps.
              Save drafts securely, upload optional documents, and track every
              milestone from submission onward.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                onClick={() =>
                  void trackEvent("apply_now_clicked", { source: "hero" })
                }
                className="ramoli-btn-gold inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-6 text-base font-semibold transition"
              >
                <span>Apply Now</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-[52px] items-center justify-center rounded-xl border-2 border-[#d4a017]/45 bg-white/80 px-6 text-base font-semibold text-[#9a7009] transition hover:border-[#d4a017] hover:bg-[#fff8e1]"
              >
                Resume Draft / Track Status
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              Loan eligibility, final sanctioned amount, and terms are subject to
              Ramoli Finance verification and credit policy.
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-amber-200/80 bg-white/95 p-6 text-slate-900 shadow-xl shadow-[#d4a017]/10 backdrop-blur">
              <h2 className="text-lg font-bold text-slate-900">
                Personal Loan at a Glance
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Illustrative product range configured for online applications:
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-amber-100 bg-[#fffdf7] p-3.5">
                  <dt className="text-xs font-medium text-slate-500">
                    Request Range
                  </dt>
                  <dd className="mt-1 text-base font-bold text-[#b8860b]">
                    ₹50,000 – ₹25L
                  </dd>
                </div>
                <div className="rounded-xl border border-amber-100 bg-[#fffdf7] p-3.5">
                  <dt className="text-xs font-medium text-slate-500">
                    Preferred Tenure
                  </dt>
                  <dd className="mt-1 text-base font-bold text-[#b8860b]">
                    12 – 60 Months
                  </dd>
                </div>
                <div className="rounded-xl border border-amber-100 bg-[#fffdf7] p-3.5">
                  <dt className="text-xs font-medium text-slate-500">
                    Applicant Profiles
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    Salaried &amp; Self-Employed
                  </dd>
                </div>
                <div className="rounded-xl border border-amber-100 bg-[#fffdf7] p-3.5">
                  <dt className="text-xs font-medium text-slate-500">
                    Draft Support
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-800">
                    Save &amp; Resume Anytime
                  </dd>
                </div>
              </dl>
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-[#fff8e1] p-3 text-xs text-slate-800">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#b8860b]"
                  aria-hidden="true"
                />
                <span>
                  OTP-secured login, masked PAN &amp; bank details, and explicit
                  purpose-specific consents.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="overview" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            A guided 4-stage digital journey
          </h2>
          <p className="mt-2 text-slate-600">
            Designed for mobile and desktop so you can complete each step
            confidently without losing progress.
          </p>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Lock,
              step: "01",
              title: "Verify Mobile via OTP",
              desc: "Register or sign in securely using your 10-digit Indian mobile number.",
            },
            {
              icon: Clock,
              step: "02",
              title: "Complete Guided Form",
              desc: "Enter loan requirement, personal, address, employment, income, and bank details.",
            },
            {
              icon: FileCheck2,
              step: "03",
              title: "Verify KYC & Upload Docs",
              desc: "Initiate compliant KYC checks and upload supporting documents privately.",
            },
            {
              icon: CheckCircle2,
              step: "04",
              title: "Submit & Track Live",
              desc: "Review declarations, submit once for a unique reference, and track updates.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fff8e1] text-[#b8860b]">
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold tracking-wider text-slate-400">
                  STEP {item.step}
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Eligibility & Documents Guidance */}
      <section
        id="eligibility"
        className="border-y border-slate-200 bg-white py-14"
      >
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
            <h2 className="text-xl font-bold text-slate-900">
              General Eligibility Guidance
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Indicative criteria — authoritative eligibility is evaluated by
              Ramoli Finance after submission.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              {[
                "Indian resident aged between 21 and 60 years.",
                "Salaried individual or self-employed professional/business owner.",
                "Valid PAN and active Indian bank account with IFSC.",
                "Verifiable regular monthly income and current residential address.",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#b8860b]"
                    aria-hidden="true"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
            <h2 className="text-xl font-bold text-slate-900">
              Documents to Keep Handy
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Checklist adapts automatically based on your employment category.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              {[
                "Identity Proof: PAN card copy (PDF, JPG, or PNG up to 5 MB).",
                "Address Proof: Passport, Voter ID, Driving Licence, or recent utility bill.",
                "Banking: Last 6 months bank statement (PDF up to 10 MB).",
                "Income: Last 3 months salary slips (Salaried) or Latest 2 years ITR (Self-Employed).",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <FileCheck2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#b8860b]"
                    aria-hidden="true"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section id="faqs" className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Frequently Asked Questions
        </h2>
        <div className="mt-6 space-y-3">
          {FAQS.map((item) => (
            <details
              key={item.q}
              className="group rounded-2xl border border-slate-200 bg-white p-5 open:border-[#b8860b]/40"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold text-slate-900">
                <span>{item.q}</span>
                <span
                  aria-hidden="true"
                  className="text-xl font-normal text-[#b8860b] transition group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {item.a}
              </p>
            </details>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl bg-[#b8860b] p-6 text-white sm:flex-row sm:p-8">
          <div>
            <h3 className="text-xl font-bold">Ready to begin your application?</h3>
            <p className="mt-1 text-sm text-amber-50">
              Start in under 2 minutes with mobile OTP verification.
            </p>
          </div>
          <Link
            href="/register"
            onClick={() =>
              void trackEvent("apply_now_clicked", { source: "footer_cta" })
            }
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#d4a017] px-6 text-sm font-semibold text-slate-950 transition hover:bg-[#e0ad22]"
          >
            <span>Start Application</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
