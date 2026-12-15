"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatInt } from "@/lib/format";

export interface TimeOfDayPoint {
  hour: number;
  sessions: number;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;

function HourTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as unknown as TimeOfDayPoint | undefined;
  if (!point) return null;
  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs shadow-control">
      <p className="font-mono font-bold num text-ink">
        {String(point.hour).padStart(2, "0")}:00–{String(point.hour).padStart(2, "0")}:59
      </p>
      <p className="mt-0.5 font-mono num text-muted">
        {formatInt(point.sessions)} 场
      </p>
    </div>
  );
}

export function TimeOfDayChart({
  data,
  peakHour,
  height = 220,
  ariaLabel,
}: {
  data: readonly TimeOfDayPoint[];
  peakHour: number | null;
  height?: number;
  ariaLabel?: string;
}) {
  const total = data.reduce((sum, point) => sum + point.sessions, 0);
  const peakSessions =
    peakHour === null
      ? null
      : data.find((point) => point.hour === peakHour)?.sessions ?? null;

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `做题时段分布柱状图，峰值 ${peakHour ?? "—"} 点${
          peakSessions === null ? "" : `（${peakSessions} 场）`
        }，共 ${total} 场`
      }
      className="w-full min-w-0"
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data as TimeOfDayPoint[]}
          margin={{ top: 8, right: 8, bottom: 4, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid
            stroke="var(--chart-grid)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="hour"
            tick={AXIS_TICK}
            axisLine={{ stroke: "var(--line)" }}
            tickLine={false}
            interval={2}
            tickFormatter={(value: number) => String(value).padStart(2, "0")}
          />
          <YAxis
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={36}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "var(--riso-butter)", opacity: 0.25 }}
            content={(props: TooltipContentProps) => <HourTooltip {...props} />}
          />
          <Bar dataKey="sessions" isAnimationActive={false} radius={[4, 4, 0, 0]}>
            {data.map((point) => (
              <Cell
                key={point.hour}
                fill={
                  point.hour === peakHour
                    ? "var(--riso-coral)"
                    : "var(--riso-butter)"
                }
                fillOpacity={point.hour === peakHour ? 1 : 0.7}
                stroke="var(--line-strong)"
                strokeWidth={point.sessions > 0 ? 1.5 : 0}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
