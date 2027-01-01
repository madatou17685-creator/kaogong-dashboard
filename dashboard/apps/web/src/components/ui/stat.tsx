import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/cn";

export function StatRibbon({
  label,
  columns = 4,
  className,
  children,
}: {
  label: string;
  columns?: 3 | 4 | 5;
  className?: string;
  children: ReactNode;
}) {
  const columnClass =
    columns === 5
      ? "grid-cols-2 [&>*:last-child]:col-span-2 md:grid-cols-5 md:[&>*:last-child]:col-span-1 [&>*]:md:p-4 [&>*]:xl:p-6"
      : columns === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-2 xl:grid-cols-4";

  return (
    <section
      aria-label={label}
      className={cn(
        "grid gap-[2px] overflow-hidden rounded-card border-2 border-line-strong bg-line shadow-card",
        columnClass,
        className,
      )}
    >
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  note,
  delta,
  progress,
  progressMax = 100,
  progressLabel,
  tone = "neutral",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  note?: ReactNode;
  delta?: { text: string; tone?: "positive" | "negative" | "neutral" };
  progress?: number;
  progressMax?: number;
  progressLabel?: string;
  tone?: "neutral" | "accent";
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col justify-between gap-4 bg-surface p-5 sm:p-6", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-muted">{label}</p>
        {delta ? (
          <span
            className={cn(
              "shrink-0 font-mono text-2xs font-semibold num",
              delta.tone === "positive" && "text-positive",
              delta.tone === "negative" && "text-negative",
              (!delta.tone || delta.tone === "neutral") && "text-subtle",
            )}
          >
            {delta.text}
          </span>
        ) : null}
      </div>

      <div>
        <p
          className={cn(
            "flex items-baseline gap-1.5 font-display font-bold tracking-tight num",
            tone === "accent" ? "text-accent" : "text-ink",
            "text-[2rem] leading-none",
          )}
        >
          {value}
          {unit ? (
            <span className="font-sans text-sm font-medium text-muted">{unit}</span>
          ) : null}
        </p>
        {progress !== undefined ? (
          <Progress
            value={progress}
            max={progressMax}
            label={progressLabel}
            className="mt-3"
          />
        ) : null}
        {note ? (
          <div className="mt-2.5 text-2xs leading-4 text-subtle">{note}</div>
        ) : null}
      </div>
    </div>
  );
}
