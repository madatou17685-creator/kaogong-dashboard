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
const GRID_STROKE = "var(--chart-grid)";

function MonthTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as unknown as MonthDatum | undefined;
  if (!row) return null;

  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs text-ink shadow-control">
      <p className="font-mono font-bold num">{String(label ?? row.month)}</p>
      <p className="mt-1 text-muted">
        题量 <span className="font-semibold num text-ink">{formatInt(row.answered)}</span>
      </p>
      <p className="text-muted">
        正确率{" "}
        <span className="font-semibold num text-ink">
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
  // 短期区间（≤12个月）展示全部月份；全期跨度较长时按 1 月/7 月抽稀，若无命中则等步长采样。
  const months = data.map((d) => d.month);
  const filteredTicks =
    months.length <= 12
      ? months
      : months.filter((m) => m.endsWith("-01") || m.endsWith("-07"));
  const ticks =
    filteredTicks.length > 0
      ? filteredTicks
      : months.filter(
          (_, idx) =>
            idx === 0 ||
            idx === months.length - 1 ||
            idx % Math.max(1, Math.ceil(months.length / 6)) === 0,
        );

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
            interval="preserveStartEnd"
            minTickGap={18}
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
            cursor={{ fill: "var(--riso-butter)", opacity: 0.25 }}
          />

          <Bar
            dataKey="answered"
            name="题量"
            fill="var(--riso-mint)"
            fillOpacity={0.9}
            stroke="var(--line-strong)"
            strokeWidth={1.5}
            radius={[4, 4, 0, 0]}
            maxBarSize={26}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
