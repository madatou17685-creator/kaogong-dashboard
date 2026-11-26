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
  neutral: "bg-surface-2 text-ink",
  accent: "bg-riso-coral text-riso-ink",
  mark: "bg-riso-mint text-riso-ink",
  positive: "bg-riso-mint text-riso-ink",
  negative: "bg-riso-coral text-riso-ink",
  warning: "bg-riso-butter text-riso-ink",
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
        "inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong px-2.5 py-0.5 text-2xs font-semibold leading-4",
        TONE_CLASS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
