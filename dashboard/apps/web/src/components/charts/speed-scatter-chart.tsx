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
}

const AXIS_TICK = { fill: "var(--subtle)", fontSize: 11 } as const;
const GRID_STROKE = "var(--line)";

function ScatterTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as unknown as SpeedScatterPoint | undefined;
  if (!point) return null;

  return (
    <div className="rounded-[6px] border border-line bg-surface px-3 py-2 text-xs shadow-none">
      <p className="font-medium text-ink">{point.name}</p>
      <p className="mt-1 tabular-nums text-muted">
        {point.secondsPerQuestion.toFixed(1)}s/题 ·{" "}
        {point.scoreRatePct.toFixed(1)}%
      </p>
      <p className="mt-0.5 tabular-nums text-subtle">
        {formatInt(point.paperQuestions)} 卷面题 · {point.quadrant}
      </p>
    </div>
  );
}

/**
 * 模块速度/正确率散点（T4.6）。
 *
 * 阈值线 x=60s（广东卷 90 题/90 分钟）、y=75%（蓝图加权约 75.7%）。
 * 背景四块只是象限提示；没有渐变、没有额外依赖。
 */
export function SpeedScatterChart({
  points,
  ariaLabel = "模块秒每卷面题与卷面得分率散点图",
}: {
  points: readonly SpeedScatterPoint[];
  ariaLabel?: string;
}) {
  return (
    <div className="h-[340px] w-full min-w-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart
          margin={{ top: 22, right: 18, bottom: 26, left: 2 }}
          accessibilityLayer={false}
        >
          <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" />

          <ReferenceArea
            x1={0}
            x2={SPEED_SLOW_SECONDS}
            y1={SPEED_TARGET_PCT}
            y2={100}
            fill="var(--positive)"
            fillOpacity={0.05}
            stroke="none"
            label={{
              value: "快且准",
              position: "insideTopLeft",
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />
          <ReferenceArea
            x1={SPEED_SLOW_SECONDS}
            x2={130}
            y1={SPEED_TARGET_PCT}
            y2={100}
            fill="var(--positive)"
            fillOpacity={0.08}
            stroke="none"
            label={{
              value: "慢且准",
              position: "insideTopRight",
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />
          <ReferenceArea
            x1={0}
            x2={SPEED_SLOW_SECONDS}
            y1={0}
            y2={SPEED_TARGET_PCT}
            fill="var(--negative)"
            fillOpacity={0.04}
            stroke="none"
            label={{
              value: "快且错",
              position: "insideBottomLeft",
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />
          <ReferenceArea
            x1={SPEED_SLOW_SECONDS}
            x2={130}
            y1={0}
            y2={SPEED_TARGET_PCT}
            fill="var(--negative)"
            fillOpacity={0.09}
            stroke="none"
            label={{
              value: "慢且错",
              position: "insideBottomRight",
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />

          <ReferenceLine
            x={SPEED_SLOW_SECONDS}
            stroke="var(--line)"
            strokeDasharray="4 4"
          />
          <ReferenceLine
            y={SPEED_TARGET_PCT}
            stroke="var(--line)"
            strokeDasharray="4 4"
          />

          <XAxis
            type="number"
            dataKey="secondsPerQuestion"
            name="秒/卷面题"
            domain={[0, 130]}
            tick={AXIS_TICK}
            axisLine={{ stroke: GRID_STROKE }}
            tickLine={false}
            tickCount={7}
            label={{
              value: "秒 / 卷面题",
              position: "insideBottom",
              offset: -16,
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />
          <YAxis
            type="number"
            dataKey="scoreRatePct"
            name="卷面得分率"
            domain={[0, 100]}
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            tickFormatter={(value: number) => `${value}%`}
            label={{
              value: "得分率",
              angle: -90,
              position: "insideLeft",
              fill: "var(--subtle)",
              fontSize: 10,
            }}
          />
          <ZAxis
            type="number"
            dataKey="paperQuestions"
            range={[90, 420]}
          />

          <Tooltip
            cursor={{ stroke: "var(--line)", strokeDasharray: "3 3" }}
            content={(props: TooltipContentProps) => (
              <ScatterTooltip {...props} />
            )}
          />

          <Scatter
            name="模块"
            data={points as SpeedScatterPoint[]}
            fill="var(--accent)"
            fillOpacity={0.55}
            stroke="var(--accent)"
            strokeWidth={1.5}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="name"
              content={(props) => {
                const value = String(props.value ?? "");
                const x = typeof props.x === "number" ? props.x : 0;
                const y = typeof props.y === "number" ? props.y : 0;
                // 言语/资料两点很近：资料标签放下方，避免文字互相压住。
                const dy = value === "资料分析" ? 18 : -8;
                return (
                  <text
                    x={x}
                    y={y + dy}
                    textAnchor="middle"
                    fill="var(--muted)"
                    fontSize={10}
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
