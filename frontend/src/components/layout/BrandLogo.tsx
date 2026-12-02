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
      className="inline-flex items-center rounded-lg focus-visible:outline-offset-4"
    >
      {compact ? (
        <img
          src="/favicon.png"
          alt="Ramoli Dealers Private Limited"
          className="h-9 w-9 rounded-lg object-contain"
        />
      ) : (
        <img
          src="/ramoli-logo.png"
          alt="Ramoli Dealers Private Limited"
          className="h-10 w-auto object-contain sm:h-11"
        />
      )}
    </Link>
  );
}
