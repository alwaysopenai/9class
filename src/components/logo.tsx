import Image from "next/image";
import Link from "next/link";

export function Logo({
  size = 36,
  withText = true,
  href = "/",
  subtitle,
}: {
  size?: number;
  withText?: boolean;
  href?: string;
  subtitle?: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      aria-label="9class"
    >
      <Image
        src="/icon-192.png"
        alt=""
        width={size}
        height={size}
        className="rounded-xl shadow-sm"
        priority
      />
      {withText ? (
        <span className="leading-tight">
          <span className="block text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            9class
          </span>
          {subtitle ? (
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </Link>
  );
}
