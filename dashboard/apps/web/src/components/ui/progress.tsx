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
        "h-3 w-full overflow-hidden rounded-full border-2 border-line-strong bg-surface riso-halftone",
        className,
      )}
    >
      <div
        className={cn(
          "h-full transition-[width] duration-300 motion-reduce:transition-none",
          pct > 0 && pct < 100 && "border-r-2 border-line-strong",
          tone === "accent" && "bg-riso-coral",
          tone === "mark" && "bg-riso-mint",
          tone === "positive" && "bg-riso-mint",
          tone === "warning" && "bg-riso-butter",
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
