"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";

export function ErrorSummary({
  errors,
  title = "Please review the following before continuing:",
}: {
  errors: Record<string, string>;
  title?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const entries = Object.entries(errors).filter(([, msg]) => Boolean(msg));

  useEffect(() => {
    if (entries.length > 0 && ref.current) {
      ref.current.focus();
    }
  }, [entries.length]);

  if (entries.length === 0) return null;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="error-summary-heading"
      className="mb-6 rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
          aria-hidden="true"
        />
        <div className="space-y-2">
          <h2 id="error-summary-heading" className="text-sm font-semibold">
            {title}
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {entries.map(([key, msg]) => (
              <li key={key}>
                <a
                  href={`#${key}`}
                  className="underline decoration-rose-400 underline-offset-2 hover:text-rose-800"
                >
                  {msg}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
