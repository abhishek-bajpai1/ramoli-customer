import Link from "next/link";

export function BrandLogo({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-offset-4"
    >
      <span
        aria-hidden="true"
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#d4a017] to-[#b8860b] text-lg font-bold tracking-tight text-white shadow-md shadow-[#d4a017]/30"
      >
        RF
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-base font-bold tracking-tight text-slate-800">
            Ramoli Finance
          </span>
          <span className="text-[11px] font-semibold tracking-widest text-[#d4a017] uppercase">
            Customer Portal
          </span>
        </span>
      )}
    </Link>
  );
}
