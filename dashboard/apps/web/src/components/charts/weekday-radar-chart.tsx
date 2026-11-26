"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatInt } from "@/lib/format";

export interface WeekdayPoint {
  label: string;
  sessions: number;
}

function WeekdayTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as unknown as WeekdayPoint | undefined;
  if (!point) return null;
  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs shadow-control">
      <p className="font-bold text-ink">周{point.label}</p>
      <p className="mt-0.5 font-mono num text-muted">
        {formatInt(point.sessions)} 场
      </p>
    </div>
  );
}

export function WeekdayRadarChart({
  data,
  height = 260,
  ariaLabel,
}: {
  data: readonly WeekdayPoint[];
  height?: number;
  ariaLabel?: string;
}) {
  const peak = data.reduce<WeekdayPoint | null>(
    (best, point) =>
      best === null || point.sessions > best.sessions ? point : best,
    null,
  );
  const total = data.reduce((sum, point) => sum + point.sessions, 0);

  return (
    <div
      role="img"
      aria-label={
        ariaLabel ??
        `星期分布雷达图，周${peak?.label ?? "—"}场次最多（${
          peak?.sessions ?? 0
        } 场），共 ${total} 场`
      }
      className="w-full min-w-0"
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart
          data={data as WeekdayPoint[]}
          outerRadius="72%"
          accessibilityLayer={false}
        >
          <PolarGrid stroke="var(--line)" />
          <PolarAngleAxis
            dataKey="label"
            tick={{ fill: "var(--ink)", fontSize: 11, fontWeight: 600 }}
          />
          <PolarRadiusAxis tick={false} axisLine={false} />
          <Tooltip
            content={(props: TooltipContentProps) => (
              <WeekdayTooltip {...props} />
            )}
          />
          <Radar
            name="场次"
            dataKey="sessions"
            stroke="var(--line-strong)"
            fill="var(--riso-mint)"
            fillOpacity={0.55}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
