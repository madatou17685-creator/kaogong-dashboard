"use client";

import { useId, useMemo, useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Point,
  Polygon,
  Text,
} from "mafs";
import "mafs/core.css";
import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

const RATIOS = [
  { label: "1∶3", a1: 1, a2: 3, w1: 0.25 },
  { label: "1∶2", a1: 1, a2: 2, w1: 1 / 3 },
  { label: "1∶1", a1: 1, a2: 1, w1: 0.5 },
  { label: "2∶1", a1: 2, a2: 1, w1: 2 / 3 },
  { label: "3∶1", a1: 3, a2: 1, w1: 0.75 },
] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function ZiliaofenxiSaltwaterLeverLab() {
  const [r1, setR1] = useState(4);
  const [r2, setR2] = useState(24);
  const [w1, setW1] = useState(0.5); // 基期权重 A1 / (A1 + A2)，连续范围 [0.1, 0.9]
  const [showPresentTrap, setShowPresentTrap] = useState(true);

  const r1Id = useId();
  const r2Id = useId();
  const rMixId = useId();

  const handleR1 = (next: number) => {
    let safe = clamp(Math.round(next), -20, 40);
    if (Math.abs(safe - r2) < 2) {
      safe = r2 - 2 >= -20 ? r2 - 2 : r2 + 2;
    }
    setR1(safe);
  };

  const handleR2 = (next: number) => {
    let safe = clamp(Math.round(next), -20, 40);
    if (Math.abs(safe - r1) < 2) {
      safe = r1 + 2 <= 40 ? r1 + 2 : r1 - 2;
    }
    setR2(safe);
  };

  const rTrue = w1 * r1 + (1 - w1) * r2;
  const w2 = 1 - w1;
  // 若误用现期量比 B1:B2 = A1(1+r1) : A2(1+r2) 去求混合 R
  const b1 = w1 * (1 + r1 / 100);
  const b2 = w2 * (1 + r2 / 100);
  const rTrap = (b1 * r1 + b2 * r2) / (b1 + b2);
  const drift = rTrap - rTrue;

  // 允许通过混合增速滑杆或拖支点反推基期权重 w1
  const loR = Math.min(r1, r2);
  const hiR = Math.max(r1, r2);
  const span = Math.max(2, hiR - loR);
  const mixMin = Number((loR + span * 0.1).toFixed(1));
  const mixMax = Number((hiR - span * 0.1).toFixed(1));

  const setRFromFulcrum = (x: number) => {
    const clampedX = clamp(x, mixMin, mixMax);
    const nextW1 = clamp((r2 - clampedX) / (r2 - r1), 0.1, 0.9);
    setW1(nextW1);
  };

  // 窄区间自动缩放 Mafs viewBox.x
  const useZoom = span < 20;
  const zoomPad = Math.max(3, Math.ceil(span * 0.25));
  const axisMin = useZoom ? Math.max(-20, loR - zoomPad) : -20;
  const axisMax = useZoom ? Math.min(40, hiR + zoomPad) : 40;
  const viewSpan = Math.max(6, axisMax - axisMin);
  const xPad = Math.max(2, viewSpan * 0.08);
  const tickStep = useMemo(() => {
    if (viewSpan <= 18) return 2;
    if (viewSpan <= 36) return 5;
    return 10;
  }, [viewSpan]);
  const triHalf = Math.max(0.45, viewSpan * 0.02);

  // 基期比展示
  const aRatioDisplay = (w1 / w2).toFixed(2);
  const matchedPreset = RATIOS.find((p) => Math.abs(p.w1 - w1) < 0.015);

  const arm1 = Math.abs(rTrue - r1);
  const arm2 = Math.abs(r2 - rTrue);
  const narrowArm = Math.min(arm1, arm2) < viewSpan * 0.26;
  const xTicks = useMemo(() => {
    const out: number[] = [];
    const start = Math.ceil(axisMin / tickStep) * tickStep;
    for (let v = start; v <= axisMax; v += tickStep) {
      out.push(v);
    }
    return out;
  }, [axisMin, axisMax, tickStep]);

  return (
    <section
      data-visual-lab="zlx-saltwater-lever"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 盐水动态杠杆 &「现期代基期」误差演示
          </h3>
        </div>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-1 text-xs text-muted">
          <input
            type="checkbox"
            checked={showPresentTrap}
            onChange={(e) => setShowPresentTrap(e.target.checked)}
            className="accent-accent"
          />
          叠加误用「现期量比」偏移点
        </label>
      </div>

      {/* 交互滑杆 */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={r1Id}>部分 1 增速 R₁</label>
            <strong className="font-mono num text-accent">{r1}%</strong>
          </div>
          <input
            id={r1Id}
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r1}
            onChange={(e) => handleR1(Number(e.target.value))}
            aria-label="调整部分 1 增速 R1"
            className="w-full accent-accent"
          />
        </div>

        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={r2Id}>部分 2 增速 R₂</label>
            <strong className="font-mono num text-positive">{r2}%</strong>
          </div>
          <input
            id={r2Id}
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r2}
            onChange={(e) => handleR2(Number(e.target.value))}
            aria-label="调整部分 2 增速 R2"
            className="w-full accent-accent"
          />
        </div>

        <div className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={rMixId}>混合支点增速 R</label>
            <strong className="font-mono num text-warning">
              {rTrue.toFixed(1)}%
            </strong>
          </div>
          <input
            id={rMixId}
            type="range"
            min={mixMin}
            max={mixMax}
            step={0.1}
            value={clamp(rTrue, mixMin, mixMax)}
            onChange={(e) => setRFromFulcrum(Number(e.target.value))}
            aria-label="调整混合增速支点 R"
            className="w-full accent-accent"
          />
        </div>
      </div>

      {/* 基期量之比预设按钮 */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">基期量之比 A₁ ∶ A₂ 快捷预设：</span>
        {RATIOS.map((rt) => (
          <button
            key={rt.label}
            type="button"
            onClick={() => setW1(rt.w1)}
            className={cn(
              "tap-control min-h-[44px] min-w-[44px] rounded-control border px-3 py-1 font-mono text-xs font-medium num transition-colors motion-reduce:transition-none",
              matchedPreset?.label === rt.label
                ? "border-accent bg-accent-soft text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {rt.label}
          </button>
        ))}
        <span className="font-mono text-2xs num text-subtle">
          当前占比：A₁ {(w1 * 100).toFixed(0)}% / A₂ {(w2 * 100).toFixed(0)}%
        </span>
      </div>

      {/* Mafs 可拖数轴杠杆 */}
      <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
          <span className="text-subtle">
            直接拖动红点 R₁、绿点 R₂ 与黄点支点 R，实时联动杠杆臂长与基期比
          </span>
          {useZoom ? (
            <span className="rounded border border-mark/40 bg-mark-soft px-1.5 py-0.5 font-mono num text-mark">
              已自动缩放 {axisMin}%–{axisMax}%
            </span>
          ) : null}
        </div>
        <Mafs
          height={240}
          pan={false}
          zoom={false}
          preserveAspectRatio={false}
          viewBox={{ x: [axisMin - xPad, axisMax + xPad], y: [-2.85, 2.85] }}
        >
          <Coordinates.Cartesian
            subdivisions={false}
            yAxis={false}
            xAxis={{
              lines: tickStep,
              labels: false,
            }}
          />

          {/* 显式去重 x 轴刻度（规避 Mafs 边缘双影刻度且位于支点下方不遮挡） */}
          {xTicks.map((tick) => (
            <Text key={tick} x={tick} y={-0.96} size={10} color="var(--subtle)">
              {`${tick}%`}
            </Text>
          ))}

          {/* 活跃线段 */}
          <Line.Segment
            point1={[r1, 0]}
            point2={[r2, 0]}
            color="var(--ink)"
            weight={4.2}
          />

          {/* 臂长标尺 */}
          <Line.Segment
            point1={[r1, 0.9]}
            point2={[rTrue, 0.9]}
            color="var(--accent)"
            weight={1.8}
          />
          <Line.Segment
            point1={[rTrue, 0.9]}
            point2={[r2, 0.9]}
            color="var(--positive)"
            weight={1.8}
          />
          <Text
            x={(r1 + rTrue) / 2}
            y={narrowArm ? 1.52 : 1.32}
            size={10}
            color="var(--accent)"
          >
            {`d₁=${arm1.toFixed(1)}`}
          </Text>
          <Text
            x={(rTrue + r2) / 2}
            y={narrowArm ? 0.46 : 1.32}
            size={10}
            color="var(--positive)"
          >
            {`d₂=${arm2.toFixed(1)}`}
          </Text>

          {/* 端点标签 */}
          <Text x={r1} y={2.25} size={10} color="var(--accent)">
            {`R₁=${r1}%`}
          </Text>
          <Text x={r2} y={2.25} size={10} color="var(--positive)">
            {`R₂=${r2}%`}
          </Text>

          {/* 真实支点三角形 */}
          <Polygon
            points={[
              [rTrue, -0.05],
              [rTrue - triHalf, -0.56],
              [rTrue + triHalf, -0.56],
            ]}
            color="var(--warning)"
            fillOpacity={0.92}
            weight={1.5}
          />
          <Text x={rTrue} y={-1.56} size={11} color="var(--warning)">
            {`真实 R=${rTrue.toFixed(1)}%`}
          </Text>

          {/* 误用现期代基期偏移点 */}
          {showPresentTrap && Math.abs(drift) >= 0.05 ? (
            <>
              <Line.Segment
                point1={[rTrue, -0.02]}
                point2={[rTrap, -0.02]}
                color="var(--negative)"
                weight={3}
              />
              <Line.Segment
                point1={[rTrap, 0.65]}
                point2={[rTrap, -2.02]}
                color="var(--negative)"
                style="dashed"
                weight={1.8}
              />
              <Point x={rTrap} y={0} color="var(--negative)" />
              <Text x={rTrap} y={-2.36} size={10} color="var(--negative)">
                {`误算 ${rTrap.toFixed(1)}%（偏 ${drift > 0 ? `+${drift.toFixed(2)}` : drift.toFixed(2)}pp）`}
              </Text>
            </>
          ) : null}

          {/* 可拖动点 R1 / R2 / 支点 R */}
          <MovablePoint
            point={[r1, 0]}
            color="var(--accent)"
            constrain={([x]) => {
              let safe = clamp(Math.round(x), -20, 40);
              if (Math.abs(safe - r2) < 2) {
                safe = r2 - 2 >= -20 ? r2 - 2 : r2 + 2;
              }
              return [safe, 0];
            }}
            onMove={([x]) => handleR1(x)}
          />
          <MovablePoint
            point={[r2, 0]}
            color="var(--positive)"
            constrain={([x]) => {
              let safe = clamp(Math.round(x), -20, 40);
              if (Math.abs(safe - r1) < 2) {
                safe = r1 + 2 <= 40 ? r1 + 2 : r1 - 2;
              }
              return [safe, 0];
            }}
            onMove={([x]) => handleR2(x)}
          />
          <MovablePoint
            point={[rTrue, 0]}
            color="var(--warning)"
            constrain={([x]) => [clamp(x, mixMin, mixMax), 0]}
            onMove={([x]) => setRFromFulcrum(x)}
          />
        </Mafs>
      </div>

      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2">
          <span className="text-subtle">反比核验：</span>
          <span className="font-mono num text-ink">
            d₁ = {arm1.toFixed(1)}% ｜ d₂ = {arm2.toFixed(1)}% ⇒ A₁∶A₂ = d₂∶d₁ ≈{" "}
            {matchedPreset ? matchedPreset.label : `${aRatioDisplay}∶1`}
          </span>
        </div>
        <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-muted num">
          {Math.abs(drift) < 0.3
            ? "当前增速差较小，用现期量代基期量误差不到 0.3 个百分点（安全）。"
            : `增速差达 ${Math.abs(r2 - r1)}pp：现期代基期会向增速高的一侧漂移 ${Math.abs(drift).toFixed(2)}pp，近选项务必修正！`}
        </div>
      </div>
    </section>
  );
}
