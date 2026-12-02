"use client";

import { Check } from "lucide-react";
import { WIZARD_STEPS } from "@/lib/config/portal";

export function WizardStepper({
  currentStep,
  completedSteps,
  onSelectStep,
}: {
  currentStep: number;
  completedSteps: number[];
  onSelectStep: (step: number) => void;
}) {
  const completedSet = new Set(completedSteps);
  const progressPct = Math.round((completedSet.size / WIZARD_STEPS.length) * 100);
  const activeStepMeta = WIZARD_STEPS[currentStep - 1];

  return (
    <nav aria-label="Application progress" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      {/* Mobile summary */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <div>
          <p className="text-xs font-semibold text-[#b8860b]">
            Step {currentStep} of {WIZARD_STEPS.length}
          </p>
          <p className="text-sm font-bold text-slate-900">
            {activeStepMeta?.title}
          </p>
        </div>
        <span className="rounded-full bg-[#fff8e1] px-2.5 py-1 text-xs font-semibold text-[#b8860b]">
          {progressPct}% saved
        </span>
      </div>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 md:hidden">
        <div
          className="h-full rounded-full bg-[#b8860b] transition-all"
          style={{ width: `${Math.max(10, (currentStep / WIZARD_STEPS.length) * 100)}%` }}
        />
      </div>

      {/* Desktop horizontal stepper */}
      <ol className="hidden grid-cols-10 gap-1.5 md:grid">
        {WIZARD_STEPS.map((step) => {
          const isCurrent = step.number === currentStep;
          const isDone = completedSet.has(step.number);
          return (
            <li key={step.number} aria-current={isCurrent ? "step" : undefined}>
              <button
                type="button"
                onClick={() => onSelectStep(step.number)}
                className={`flex w-full flex-col items-center gap-1.5 rounded-xl px-1.5 py-2 text-center transition ${
                  isCurrent
                    ? "bg-[#fff8e1] text-[#b8860b] ring-1 ring-[#b8860b]/30"
                    : isDone
                      ? "text-slate-800 hover:bg-slate-50"
                      : "text-slate-500 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? "bg-[#b8860b] text-white"
                      : isDone
                        ? "bg-emerald-100 text-[#b8860b]"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {isDone && !isCurrent ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    step.number
                  )}
                </span>
                <span className="truncate text-[11px] font-semibold">
                  {step.shortTitle}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
