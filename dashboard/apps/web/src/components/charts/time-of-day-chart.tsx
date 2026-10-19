"use client";

import {
  Bar,
  BarChart,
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
    <div className="rounded-[6px] border border-line bg-surface px-3 py-2 text-xs">
      <p className="tabular-nums text-ink">
        {String(point.hour).padStart(2, "0")}:00–{String(point.hour).padStart(2, "0")}:59
      </p>
      <p className="mt-0.5 tabular-nums text-muted">
        {formatInt(point.sessions)} 场
      </p>
    </div>
  );
}

export function TimeOfDayChart({
  data,
  peakHour,
  height = 220,
}: {
  data: readonly TimeOfDayPoint[];
  peakHour: number | null;
  height?: number;
}) {
  return (
    <div className="w-full min-w-0" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data as TimeOfDayPoint[]} margin={{ top: 8, right: 4, bottom: 4, left: -20 }}>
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
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)" }}
            content={(props: TooltipContentProps) => <HourTooltip {...props} />}
          />
          <Bar dataKey="sessions" isAnimationActive={false} radius={[2, 2, 0, 0]}>
            {data.map((point) => (
              <Cell
                key={point.hour}
                fill={
                  point.hour === peakHour ? "var(--accent)" : "var(--muted)"
                }
                fillOpacity={point.hour === peakHour ? 1 : 0.35}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
