import type { ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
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
  const Icon = delta.value > 0 ? ArrowUp : delta.value < 0 ? ArrowDown : ArrowRight;
  const sign = delta.value > 0 ? "+" : "";

  return (
    <div
      className={cn(
        "flex items-center gap-1 text-2xs num",
        TONE_CLASS[delta.tone],
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span>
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
        "flex flex-col rounded-card border border-line bg-surface p-5 sm:p-6",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{title}</p>
        {sparkline && sparkline.length > 0 ? (
          <Sparkline values={sparkline} label={sparklineLabel} />
        ) : null}
      </div>

      <p
        className="mt-3 flex items-baseline gap-1.5 text-[1.75rem] font-medium leading-tight tracking-tight num text-ink"
        title={valueTitle}
      >
        <span>{value}</span>
        {unit ? (
          <span className="text-sm font-normal text-muted">{unit}</span>
        ) : null}
      </p>

      {delta ? (
        <div className="mt-1">
          <DeltaBadge delta={delta} />
        </div>
      ) : null}

      {caption ? (
        <div className="mt-3 border-t border-line pt-3 text-2xs leading-4 text-subtle">
          {caption}
        </div>
      ) : null}
    </div>
  );
}
