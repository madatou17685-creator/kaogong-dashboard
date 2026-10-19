import type { ReactNode } from "react";
import { Sparkline } from "@/components/sparkline";
import { cn } from "@/lib/cn";

export interface KpiDelta {
  value: number;
  suffix?: string;
  tone: "positive" | "negative" | "neutral";
  label: string;
}

export interface KpiCardProps {
  title: string;
  value: string;
  unit?: string;
  /** 鼠标悬停时的完整精度/原始值 */
  valueTitle?: string;
  caption?: ReactNode;
  delta?: KpiDelta | null;
  sparkline?: readonly number[] | null;
  sparklineLabel?: string;
  className?: string;
}

const TONE_CLASS: Record<KpiDelta["tone"], string> = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-subtle",
};

function DeltaBadge({ delta }: { delta: KpiDelta }) {
  const arrow = delta.value > 0 ? "↑" : delta.value < 0 ? "↓" : "→";
  const sign = delta.value > 0 ? "+" : "";

  return (
    <div className={cn("flex items-center gap-1 text-xs", TONE_CLASS[delta.tone])}>
      <span aria-hidden>{arrow}</span>
      <span className="tabular-nums">
        {sign}
        {delta.value}
        {delta.suffix ?? ""}
      </span>
      <span className="text-subtle">{delta.label}</span>
    </div>
  );
}

export function KpiCard({
  title,
  value,
  unit,
  valueTitle,
  caption,
  delta,
  sparkline,
  sparklineLabel,
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-surface p-4",
        className,
      )}
    >
      <p className="text-xs text-muted">{title}</p>

      <div className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className="flex items-baseline gap-1 text-3xl font-semibold tracking-tight tabular-nums text-ink"
            title={valueTitle}
          >
            <span>{value}</span>
            {unit ? (
              <span className="text-sm font-normal text-muted">{unit}</span>
            ) : null}
          </p>
          {delta ? <DeltaBadge delta={delta} /> : null}
        </div>

        {sparkline && sparkline.length > 0 ? (
          <Sparkline
            values={sparkline}
            label={sparklineLabel}
            className="mt-1"
          />
        ) : null}
      </div>

      {caption ? (
        <div className="mt-3 text-xs leading-4 text-subtle">{caption}</div>
      ) : null}
    </div>
  );
}
