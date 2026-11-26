"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatInt, formatPercent } from "@/lib/format";

/**
 * 日题量 + 正确率双轴图（T4.1 / T4.2 共用）
 *
 * 口径：
 *   - 柱 = daily_rollup.answered（当日作答数）
 *   - 线 = correct / answered；answered=0 时为 null，**断线不补 0**，
 *     否则「没做题」会被画成「全错」。
 *
 * 服务端只传纯数组，本组件不读库、不 import @kg/db。
 */
export interface VolumeAccuracyPoint {
  date: string;
  answered: number;
  accuracy: number | null;
}

export interface VolumeAccuracyChartProps {
  data: readonly VolumeAccuracyPoint[];
  height?: number;
  ariaLabel?: string;
  /** 高亮的区间终点（例如最近作答日），用于 X 轴标注 */
  emptyLabel?: string;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";

function tickDates(dates: readonly string[]): string[] {
  if (dates.length <= 1) return [...dates];
  const step = Math.max(1, Math.ceil(dates.length / 6));
  const out: string[] = [];
  for (let i = 0; i < dates.length; i += step) {
    const d = dates[i];
    if (d) out.push(d);
  }
  const last = dates[dates.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

function ChartTooltip({
  active,
  payload,
  label,
}: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;

  const row = payload[0]?.payload as unknown as VolumeAccuracyPoint | undefined;
  if (!row) return null;

  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs text-ink shadow-control">
      <p className="font-mono font-bold num">{String(label ?? row.date)}</p>
      <p className="mt-1 text-muted">
        题量 <span className="font-semibold num text-ink">{formatInt(row.answered)}</span>
      </p>
      <p className="text-muted">
        正确率{" "}
        <span className="font-semibold num text-ink">
          {row.accuracy === null
            ? "无作答"
            : formatPercent(row.accuracy, 1)}
        </span>
      </p>
    </div>
  );
}

export function VolumeAccuracyChart({
  data,
  height = 240,
  ariaLabel,
  emptyLabel,
}: VolumeAccuracyChartProps) {
  const dates = data.map((d) => d.date);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-card border-2 border-dashed border-line-strong/40 text-sm text-muted"
        style={{ height }}
      >
        {emptyLabel ?? "该区间没有记录"}
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `日题量与正确率双轴图，${data.length} 天，共 ${data.reduce((s, d) => s + d.answered, 0)} 题`
      }
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" debounce={0}>
        <ComposedChart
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
            ticks={tickDates(dates)}
            tickFormatter={(value) => String(value).slice(5)}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            minTickGap={16}
          />

          <YAxis
            yAxisId="volume"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={46}
            allowDecimals={false}
          />

          <YAxis
            yAxisId="accuracy"
            orientation="right"
            domain={[0, 1]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={38}
            tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`}
          />

          <Tooltip
            content={(props: TooltipContentProps) => (
              <ChartTooltip {...props} />
            )}
            cursor={{ fill: "var(--riso-butter)", opacity: 0.25 }}
          />

          <Bar
            yAxisId="volume"
            dataKey="answered"
            name="题量"
            fill="var(--riso-butter)"
            fillOpacity={0.85}
            stroke="var(--line-strong)"
            strokeWidth={1.5}
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
            isAnimationActive={false}
          />

          <Line
            yAxisId="accuracy"
            type="monotone"
            dataKey="accuracy"
            name="正确率"
            stroke="var(--riso-coral)"
            strokeWidth={2.25}
            dot={
              data.length <= 120
                ? {
                    r: 3,
                    strokeWidth: 1.5,
                    stroke: "var(--line-strong)",
                    fill: "var(--riso-coral)",
                  }
                : false
            }
            activeDot={{
              r: 4.5,
              strokeWidth: 1.5,
              stroke: "var(--line-strong)",
              fill: "var(--riso-coral)",
            }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
