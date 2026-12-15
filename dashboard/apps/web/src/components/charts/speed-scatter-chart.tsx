"use client";

import {
  CartesianGrid,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatInt } from "@/lib/format";
import {
  SPEED_SLOW_SECONDS,
  SPEED_TARGET_PCT,
  type SpeedQuadrant,
} from "@/lib/speed";

export interface SpeedScatterPoint {
  name: string;
  secondsPerQuestion: number;
  scoreRatePct: number;
  paperQuestions: number;
  quadrant: SpeedQuadrant;
  budgetSec?: number;
  paceRatio?: number;
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--chart-grid)";

function ScatterTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as unknown as SpeedScatterPoint | undefined;
  if (!point) return null;

  return (
    <div className="rounded-control border-2 border-line-strong bg-surface px-3 py-2 text-xs text-ink shadow-control">
      <p className="font-bold text-ink">{point.name}</p>
      <p className="mt-1 font-mono num text-muted">
        {point.secondsPerQuestion.toFixed(1)}s/题 ·{" "}
        {point.scoreRatePct.toFixed(1)}%
      </p>
      {point.budgetSec !== undefined && point.paceRatio !== undefined ? (
        <p className="mt-0.5 font-mono num text-muted">
          模块预算 {point.budgetSec}s/题 ·{" "}
          <span
            className={
              point.paceRatio > 1.05 ? "font-semibold text-negative" : "font-semibold text-positive"
            }
          >
            {point.paceRatio.toFixed(2)}× 预算
          </span>
        </p>
      ) : null}
      <p className="mt-0.5 font-mono num text-subtle">
        {formatInt(point.paperQuestions)} 卷面题 · {point.quadrant}
      </p>
    </div>
  );
}

/**
 * 模块速度/正确率散点（T4.6 / 动态考场参考线 + 不截断 X 轴）。
 */
export function SpeedScatterChart({
  points,
  avgBudgetSeconds = SPEED_SLOW_SECONDS,
  ariaLabel = "模块秒每卷面题与卷面得分率散点图",
}: {
  points: readonly SpeedScatterPoint[];
  avgBudgetSeconds?: number;
  ariaLabel?: string;
}) {
  const maxSeconds = points.reduce(
    (max, p) => Math.max(max, p.secondsPerQuestion),
    0,
  );
  const xMax = Math.max(130, Math.ceil(maxSeconds / 10) * 10 + 10);

  return (
    <div className="h-[340px] w-full min-w-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart
          margin={{ top: 26, right: 20, bottom: 26, left: 14 }}
          accessibilityLayer={false}
        >
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" />

          <ReferenceArea
            x1={0}
            x2={avgBudgetSeconds}
            y1={SPEED_TARGET_PCT}
            y2={100}
            fill="var(--riso-mint)"
            fillOpacity={0.14}
            stroke="none"
            label={{
              value: "快且准",
              position: "insideTopLeft",
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />
          <ReferenceArea
            x1={avgBudgetSeconds}
            x2={xMax}
            y1={SPEED_TARGET_PCT}
            y2={100}
            fill="var(--riso-butter)"
            fillOpacity={0.16}
            stroke="none"
            label={{
              value: "慢且准",
              position: "insideTopRight",
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />
          <ReferenceArea
            x1={0}
            x2={avgBudgetSeconds}
            y1={0}
            y2={SPEED_TARGET_PCT}
            fill="var(--riso-butter)"
            fillOpacity={0.1}
            stroke="none"
            label={{
              value: "快且错",
              position: "insideBottomLeft",
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />
          <ReferenceArea
            x1={avgBudgetSeconds}
            x2={xMax}
            y1={0}
            y2={SPEED_TARGET_PCT}
            fill="var(--riso-coral)"
            fillOpacity={0.14}
            stroke="none"
            label={{
              value: "慢且错",
              position: "insideBottomRight",
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />

          <ReferenceLine
            x={avgBudgetSeconds}
            stroke="var(--line-strong)"
            strokeOpacity={0.45}
            strokeDasharray="4 4"
          />
          <ReferenceLine
            y={SPEED_TARGET_PCT}
            stroke="var(--line-strong)"
            strokeOpacity={0.45}
            strokeDasharray="4 4"
          />

          <XAxis
            type="number"
            dataKey="secondsPerQuestion"
            name="秒/卷面题"
            domain={[0, xMax]}
            tick={AXIS_TICK}
            axisLine={{ stroke: GRID_STROKE }}
            tickLine={false}
            tickCount={7}
            label={{
              value: "秒 / 卷面题",
              position: "insideBottom",
              offset: -16,
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />
          <YAxis
            type="number"
            dataKey="scoreRatePct"
            name="卷面得分率"
            domain={[0, 100]}
            width={44}
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) => `${value}%`}
            label={{
              value: "得分率",
              angle: -90,
              position: "insideLeft",
              dx: -6,
              fill: "var(--muted)",
              fontSize: 11,
            }}
          />
          <ZAxis
            type="number"
            dataKey="paperQuestions"
            range={[110, 440]}
          />

          <Tooltip
            cursor={{ stroke: "var(--line-strong)", strokeDasharray: "3 3" }}
            content={(props: TooltipContentProps) => (
              <ScatterTooltip {...props} />
            )}
          />

          <Scatter
            name="模块"
            data={points as SpeedScatterPoint[]}
            fill="var(--riso-coral)"
            fillOpacity={0.85}
            stroke="var(--line-strong)"
            strokeWidth={1.75}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="name"
              content={(props) => {
                const value = String(props.value ?? "");
                const x = typeof props.x === "number" ? props.x : 0;
                const y = typeof props.y === "number" ? props.y : 0;
                // 言语/资料两点很近：资料标签放下方，避免文字互相压住。
                const dy = value === "资料分析" ? 18 : -10;
                return (
                  <text
                    x={x}
                    y={y + dy}
                    textAnchor="middle"
                    fill="var(--ink)"
                    fontSize={11}
                    fontWeight={600}
                  >
                    {value}
                  </text>
                );
              }}
            />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
