"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { buildCumulativeTicks } from "@/lib/cumulative-ticks";
import { formatInt } from "@/lib/format";

/**
 * 全期累计作答曲线（T4.2）
 *
 * 不随 range 切换重置：它的意义是「到目前为止总共做了多少」，
 * 换区间只看同一根曲线的一段，不会出现「累计被清零」的错觉。
 */
export interface CumulativeDatum {
  date: string;
  cumulative: number;
}

export interface CumulativeChartProps {
  data: readonly CumulativeDatum[];
  height?: number;
  ariaLabel?: string;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";

function CumulativeTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as unknown as CumulativeDatum | undefined;
  if (!row) return null;

  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs text-ink shadow-control">
      <p className="font-mono font-bold num">{String(label ?? row.date)}</p>
      <p className="mt-1 text-muted">
        累计作答{" "}
        <span className="font-semibold num text-ink">
          {formatInt(row.cumulative)}
        </span>{" "}
        题
      </p>
    </div>
  );
}

export function CumulativeChart({
  data,
  height = 200,
  ariaLabel,
}: CumulativeChartProps) {
  const dates = data.map((d) => d.date);
  const last = data[data.length - 1]?.cumulative ?? 0;

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ?? `累计作答曲线，截至 ${dates[dates.length - 1] ?? "—"} 共 ${last} 题`
      }
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" debounce={0}>
        <AreaChart
          data={[...data]}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            vertical={false}
          />

          <XAxis
            dataKey="date"
            ticks={buildCumulativeTicks(dates)}
            tickFormatter={(value) => {
              const text = String(value);
              return `${text.slice(2, 4)}/${text.slice(5, 7)}`;
            }}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            minTickGap={16}
          />

          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={48}
            allowDecimals={false}
          />

          <Tooltip
            content={(props: TooltipContentProps) => (
              <CumulativeTooltip {...props} />
            )}
            cursor={{ stroke: "var(--line-strong)" }}
          />

          <Area
            type="stepAfter"
            dataKey="cumulative"
            name="累计作答"
            stroke="var(--riso-coral)"
            strokeWidth={2.25}
            fill="var(--riso-coral)"
            fillOpacity={0.22}
            dot={false}
            activeDot={{
              r: 4,
              strokeWidth: 1.5,
              stroke: "var(--line-strong)",
              fill: "var(--riso-coral)",
            }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
