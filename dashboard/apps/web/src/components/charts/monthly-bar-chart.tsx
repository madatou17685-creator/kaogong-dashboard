"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatInt, formatPercent } from "@/lib/format";

/** 月度柱状（T4.2）：按月聚合 answered，正确率放 tooltip。 */
export interface MonthDatum {
  month: string;
  answered: number;
  accuracy: number | null;
}

export interface MonthlyBarChartProps {
  data: readonly MonthDatum[];
  height?: number;
  ariaLabel?: string;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--line)";

function MonthTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as unknown as MonthDatum | undefined;
  if (!row) return null;

  return (
    <div className="rounded-card border border-line bg-surface px-3 py-2 text-xs text-ink">
      <p className="font-medium tabular-nums">{String(label ?? row.month)}</p>
      <p className="mt-1 text-muted">
        题量 <span className="tabular-nums text-ink">{formatInt(row.answered)}</span>
      </p>
      <p className="text-muted">
        正确率{" "}
        <span className="tabular-nums text-ink">
          {row.accuracy === null ? "无作答" : formatPercent(row.accuracy, 1)}
        </span>
      </p>
    </div>
  );
}

export function MonthlyBarChart({
  data,
  height = 220,
  ariaLabel,
}: MonthlyBarChartProps) {
  // 全期 50 个月，逐月标会糊成一片：只标 1 月（带年份）与 7 月。
  const ticks = data
    .map((d) => d.month)
    .filter((m) => m.endsWith("-01") || m.endsWith("-07"));

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `月度题量柱状图，${data.length} 个月，共 ${data.reduce((s, d) => s + d.answered, 0)} 题`
      }
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" debounce={0}>
        <BarChart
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
            dataKey="month"
            ticks={ticks}
            tickFormatter={(value) => {
              const text = String(value);
              // 只标 1 月与 7 月，格式 YY/MM，避免「07」无法区分年份
              return `${text.slice(2, 4)}/${text.slice(5, 7)}`;
            }}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            interval={0}
            minTickGap={0}
          />

          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={48}
            allowDecimals={false}
          />

          <Tooltip
            content={(props: TooltipContentProps) => <MonthTooltip {...props} />}
            cursor={{ fill: "var(--surface-2)", opacity: 0.6 }}
          />

          <Bar
            dataKey="answered"
            name="题量"
            fill="var(--accent)"
            fillOpacity={0.45}
            stroke="var(--accent)"
            strokeOpacity={0.6}
            radius={[2, 2, 0, 0]}
            maxBarSize={26}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
