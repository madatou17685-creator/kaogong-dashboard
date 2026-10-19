import { cn } from "@/lib/cn";

export interface CoverageRingProps {
  value: number | null;
  covered: number;
  total: number;
  label?: string;
  size?: number;
  className?: string;
}

export function CoverageRing({
  value,
  covered,
  total,
  label,
  size = 120,
  className,
}: CoverageRingProps) {
  const percent =
    value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 1000) / 10;
  const strokeWidth = Math.max(6, size * 0.083);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset =
    percent === null ? circumference : circumference * (1 - percent / 100);
  const center = size / 2;

  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`${label ?? "覆盖率"}：${
            percent === null ? "无数据" : `${percent.toFixed(1)}%`
          }，已覆盖 ${covered}/${total}`}
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--line)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform={`rotate(-90 ${center} ${center})`}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular-nums text-ink">
            {percent === null ? "—" : `${percent.toFixed(1)}%`}
          </span>
          <span className="mt-0.5 text-[11px] tabular-nums text-subtle">
            {covered}/{total}
          </span>
        </div>
      </div>

      {label ? <span className="text-xs text-muted">{label}</span> : null}
    </div>
  );
}
