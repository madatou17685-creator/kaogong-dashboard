import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Tabs({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap items-center gap-1.5 rounded-full border-2 border-line-strong bg-surface-2 p-1 shadow-control",
        className,
      )}
    >
      {children}
    </nav>
  );
}

export function TabLink({
  href,
  active,
  children,
  className,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={cn(
        "tap-control inline-flex h-7 items-center rounded-full border-2 px-3.5 text-xs transition-[color,background-color,border-color] duration-150",
        active
          ? "border-line-strong bg-riso-coral font-bold text-riso-ink"
          : "border-transparent font-medium text-muted hover:bg-riso-butter/60 hover:text-riso-ink",
        className,
      )}
    >
      {children}
    </Link>
  );
}
