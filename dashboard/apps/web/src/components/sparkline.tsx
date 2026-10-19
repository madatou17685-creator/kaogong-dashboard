import { cn } from "@/lib/cn";

export interface SparklineProps {
  values: readonly number[];
  width?: number;
  height?: number;
  label?: string;
  className?: string;
}

export function Sparkline({
  values,
  width = 96,
  height = 28,
  label,
  className,
}: SparklineProps) {
  const data = values.filter((value) => Number.isFinite(value));
  if (data.length === 0) return null;

  const padding = 2;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min;
  const middle = height / 2;
  const points = data
    .map((value, index) => {
      const x =
        data.length === 1
          ? padding
          : padding + (index / (data.length - 1)) * (width - padding * 2);
      const y =
        data.length === 1 || span === 0
          ? middle
          : height -
            padding -
            ((value - min) / span) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={label ?? "趋势"}
      className={cn("shrink-0 overflow-visible", className)}
      preserveAspectRatio="none"
    >
      <polyline
        points={points}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
