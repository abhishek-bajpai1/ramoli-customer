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
      className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-offset-4"
    >
      {compact ? (
        <img
          src="/favicon.png"
          alt="Ramoli Dealers Private Limited"
          className="h-9 w-9 rounded-lg object-contain"
        />
      ) : (
        <span className="inline-flex items-start gap-1.5">
          <img
            src="/ramoli-logo.png"
            alt="Ramoli Dealers Private Limited"
            className="h-10 w-auto object-contain sm:h-11"
          />
          <span className="mt-0.5 rounded-full border border-[#d4a017]/50 bg-[#fff8e1] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#9a7009] uppercase">
            Beta Version
          </span>
        </span>
      )}
    </Link>
  );
}
