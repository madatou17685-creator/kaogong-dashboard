"use client";

import {
  Area,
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
 * 日题量 / 正确率双轴面积图（T4.2）
 *
 * 左轴 = 当日作答数（Area，与「日题量」同源）；
 * 右轴 = 当日正确率 correct/answered（Line，0-100%）。
 *
 * 为什么题量用 Area、正确率用 Line：两条都画面积会互相遮盖；
 * 正确率是比例，用线更准确，也避免「面积大=正确率高」的误读。
 *
 * 无作答日 accuracy=null，`connectNulls=false` 断线，不补 0（D3）。
 * 只用 flat fill，无渐变（AGENTS §7）。
 */
export interface DailyAreaPoint {
  date: string;
  answered: number;
  accuracy: number | null;
}

export interface DailyAreaChartProps {
  data: readonly DailyAreaPoint[];
  height?: number;
  ariaLabel?: string;
  /**
   * 横轴标签格式：
   *   - "md"：MM-DD（区间 ≤ 90 天，年份可由窗口说明推断）
   *   - "ym"：YY/MM（全部区间跨 5 年，只写 MM-DD 无法判断年份）
   */
  xFormat?: "md" | "ym";
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";

function tickDates(dates: readonly string[]): string[] {
  if (dates.length <= 1) return [...dates];
  const step = Math.max(1, Math.ceil(dates.length / 8));
  const out: string[] = [];
  for (let i = 0; i < dates.length; i += step) {
    const d = dates[i];
    if (d) out.push(d);
  }
  const last = dates[dates.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

/** 全部区间的刻度只保留「该月第一次出现」，避免同月重复 */
function monthlyTicks(dates: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const date of dates) {
    const month = date.slice(0, 7);
    if (seen.has(month)) continue;
    seen.add(month);
    out.push(date);
  }
  return out;
}

function AreaTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as unknown as DailyAreaPoint | undefined;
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
          {row.accuracy === null ? "无作答" : formatPercent(row.accuracy, 1)}
        </span>
      </p>
    </div>
  );
}

export function DailyAreaChart({
  data,
  height = 260,
  ariaLabel,
  xFormat = "md",
}: DailyAreaChartProps) {
  const dates = data.map((d) => d.date);
  const ticks =
    xFormat === "ym" ? monthlyTicks(dates) : tickDates(dates);

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `日题量与正确率双轴面积图，${data.length} 天，共 ${data.reduce((s, d) => s + d.answered, 0)} 题`
      }
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" debounce={0}>
        <ComposedChart
          data={[...data]}
          margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            vertical={false}
          />

          <XAxis
            dataKey="date"
            ticks={ticks}
            tickFormatter={(value) => {
              const text = String(value);
              return xFormat === "ym"
                ? `${text.slice(2, 4)}/${text.slice(5, 7)}`
                : text.slice(5);
            }}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: GRID_STROKE }}
            interval="preserveStartEnd"
            minTickGap={24}
          />

          <YAxis
            yAxisId="volume"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={48}
            allowDecimals={false}
          />

          <YAxis
            yAxisId="accuracy"
            orientation="right"
            domain={[0, 1]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(value) => `${Math.round(Number(value) * 100)}%`}
          />

          <Tooltip
            content={(props: TooltipContentProps) => <AreaTooltip {...props} />}
            cursor={{ stroke: "var(--line-strong)" }}
          />

          <Area
            yAxisId="volume"
            type="linear"
            dataKey="answered"
            name="题量"
            stroke="var(--line-strong)"
            strokeOpacity={0.75}
            strokeWidth={1.5}
            fill="var(--riso-butter)"
            fillOpacity={0.55}
            isAnimationActive={false}
          />

          <Line
            yAxisId="accuracy"
            type="monotone"
            dataKey="accuracy"
            name="正确率"
            stroke="var(--riso-mint)"
            strokeWidth={2.25}
            dot={
              data.length <= 120
                ? {
                    r: 3,
                    strokeWidth: 1.5,
                    stroke: "var(--line-strong)",
                    fill: "var(--riso-mint)",
                  }
                : false
            }
            activeDot={{
              r: 4.5,
              strokeWidth: 1.5,
              stroke: "var(--line-strong)",
              fill: "var(--riso-mint)",
            }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
