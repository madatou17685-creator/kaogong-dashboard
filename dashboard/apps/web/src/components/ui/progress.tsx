import { cn } from "@/lib/cn";

export function Progress({
  value,
  max = 100,
  label,
  tone = "accent",
  className,
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: "accent" | "mark" | "positive" | "warning";
  className?: string;
}) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value) ? value : 0;
  const clamped = Math.max(0, Math.min(safeMax, safeValue));
  const pct = (clamped / safeMax) * 100;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      className={cn(
        "h-1 w-full overflow-hidden rounded-full bg-surface-3",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
          tone === "accent" && "bg-accent",
          tone === "mark" && "bg-mark",
          tone === "positive" && "bg-positive",
          tone === "warning" && "bg-warning",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
