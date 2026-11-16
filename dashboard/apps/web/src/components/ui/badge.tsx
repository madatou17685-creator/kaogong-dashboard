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
  neutral: "border-line bg-surface-2 text-muted",
  accent: "border-accent/30 bg-accent-soft text-accent",
  mark: "border-mark/40 bg-mark-soft text-mark",
  positive: "border-positive/30 bg-positive-soft text-positive",
  negative: "border-negative/30 bg-negative-soft text-negative",
  warning: "border-warning/30 bg-warning-soft text-warning",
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
        "inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-2xs font-medium leading-4",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
