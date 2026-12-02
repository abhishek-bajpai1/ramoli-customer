import React from "react";

interface FieldWrapperProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function FieldWrapper({
  id,
  label,
  required,
  hint,
  error,
  children,
}: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-sm font-semibold text-slate-800"
      >
        {label}
        {required && (
          <span className="ml-1 text-rose-700" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-slate-600">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          className="text-xs font-medium text-rose-700"
          role="status"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function inputClassName(hasError?: boolean): string {
  return `w-full rounded-xl border bg-white px-3.5 py-2.5 text-slate-900 shadow-2xs transition placeholder:text-slate-400 ${
    hasError
      ? "border-rose-500 bg-rose-50/40"
      : "border-slate-300 hover:border-slate-400 focus:border-[#b8860b]"
  }`;
}
