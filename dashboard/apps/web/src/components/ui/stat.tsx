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
      ? "grid-cols-2 xl:grid-cols-5"
      : columns === 3
        ? "grid-cols-1 sm:grid-cols-3"
        : "grid-cols-2 xl:grid-cols-4";

  return (
    <section
      aria-label={label}
      className={cn(
        "grid gap-px overflow-hidden rounded-card border border-line bg-line shadow-card",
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
    <div className={cn("flex flex-col justify-between gap-4 bg-surface p-5 sm:p-6", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {delta ? (
          <span
            className={cn(
              "shrink-0 text-2xs font-medium num",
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
            "flex items-baseline gap-1.5 font-semibold tracking-tight num",
            tone === "accent" ? "text-accent" : "text-ink",
            "text-[1.875rem] leading-none",
          )}
        >
          {value}
          {unit ? (
            <span className="text-sm font-normal text-muted">{unit}</span>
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
