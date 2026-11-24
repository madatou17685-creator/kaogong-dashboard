import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "mark"
  | "positive"
  | "negative"
  | "warning";

const TONE_CLASS: Record<BadgeTone, string> = {
  neutral: "border-line bg-surface-2/80 text-muted",
  accent: "border-accent/25 bg-accent-soft text-accent-strong dark:text-accent",
  mark: "border-accent/25 bg-accent-soft text-accent-strong dark:text-accent",
  positive: "border-positive/25 bg-positive-soft text-positive",
  negative: "border-negative/25 bg-negative-soft text-negative",
  warning: "border-warning/25 bg-warning-soft text-warning",
};

export function Badge({
  tone = "neutral",
  className,
  title,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-2xs font-normal leading-4",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
