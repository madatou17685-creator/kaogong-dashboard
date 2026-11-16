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
        "inline-flex items-center gap-0.5 rounded-control border border-line bg-surface p-1",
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
        "tap-control inline-flex h-8 items-center rounded-[2px] px-3 text-xs transition-colors duration-150",
        active
          ? "bg-mark text-mark-ink"
          : "text-muted hover:bg-surface-2 hover:text-ink",
        className,
      )}
    >
      {children}
    </Link>
  );
}
