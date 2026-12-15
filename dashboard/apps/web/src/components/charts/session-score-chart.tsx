"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatScore } from "@/lib/format";

export interface SessionScorePoint {
  exerciseId: number;
  date: string;
  name: string;
  score: number;
  paperAvgScore: number | null;
  paperRankPct: number | null;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";

function ScoreTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload as unknown as SessionScorePoint | undefined;
  if (!row) return null;

  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs text-ink shadow-control">
      <p className="max-w-[240px] truncate font-bold">{row.name}</p>
      <p className="mt-0.5 font-mono text-2xs num text-subtle">{row.date}</p>
      <p className="mt-1 text-muted">
        得分 <span className="font-bold num text-ink">{formatScore(row.score, 1)}</span>
        {row.paperAvgScore !== null ? (
          <span className="ml-2 num text-subtle">
            均分 {formatScore(row.paperAvgScore, 1)}
          </span>
        ) : null}
      </p>
      {row.paperRankPct !== null ? (
        <p className="font-mono text-2xs num text-muted">
          全站百分位 {row.paperRankPct.toFixed(1)}%
        </p>
      ) : null}
    </div>
  );
}

export function SessionScoreChart({
  data,
  height = 220,
}: {
  data: readonly SessionScorePoint[];
  height?: number;
}) {
  return (
    <div
      role="img"
      aria-label={`有效套卷分数趋势，共 ${data.length} 场`}
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%" debounce={0}>
        <LineChart
          data={[...data]}
          margin={{ top: 10, right: 12, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="date"
            tick={AXIS_TICK}
            axisLine={{ stroke: GRID_STROKE }}
            tickLine={false}
            minTickGap={22}
            tickFormatter={(val: string) => val.slice(5)}
          />
          <YAxis
            domain={["auto", "auto"]}
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            width={42}
          />
          <Tooltip content={(props: TooltipContentProps) => <ScoreTooltip {...props} />} />
          <Line
            type="monotone"
            dataKey="paperAvgScore"
            name="全站均分"
            stroke="var(--subtle)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="score"
            name="我的得分"
            stroke="var(--riso-coral)"
            strokeWidth={2.5}
            dot={{
              r: 3.5,
              fill: "var(--riso-coral)",
              stroke: "var(--line-strong)",
              strokeWidth: 1.5,
            }}
            activeDot={{
              r: 5,
              fill: "var(--riso-butter)",
              stroke: "var(--line-strong)",
              strokeWidth: 1.75,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
