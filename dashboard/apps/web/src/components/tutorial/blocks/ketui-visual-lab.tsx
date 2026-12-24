"use client";

import { useId, useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Plot,
  Point,
  Polygon,
  Text,
  Vector,
} from "mafs";
import "mafs/core.css";
import { Activity, Mountain, Triangle, Zap } from "lucide-react";
import { cn } from "@/lib/cn";
import "./ketui-mafs.css";

export type KetuiVisualLabKind = "kt-physics-lab" | "kt-circuit-contour";

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function roundTo(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function fmt(v: number, digits = 1): string {
  const n = Number(v.toFixed(digits));
  return Object.is(n, -0) ? "0.0" : n.toFixed(digits);
}

// ════════════════════════════════════════════════════════════════════════════
// 1. 运动学 s-t / v-t 联动坐标系 + 斜面受力矢量分解台（kt-physics-lab · Mafs）
// ════════════════════════════════════════════════════════════════════════════

const MOTION_PRESETS = [
  { label: "上抛折返 (v₀=8, a=−2)", v0: 8, acc: -2, probeT: 4 },
  { label: "匀加速启动 (v₀=2, a=+2)", v0: 2, acc: 2, probeT: 3 },
  { label: "匀速直线 (v₀=6, a=0)", v0: 6, acc: 0, probeT: 3 },
] as const;

const SLOPE_PRESETS = [0, 30, 45, 60, 90] as const;

function PhysicsMotionSlopeLab() {
  const [tab, setTab] = useState<"motion" | "slope">("motion");
  const [v0, setV0] = useState(8); // m/s [0..12]
  const [acc, setAcc] = useState(-2); // m/s^2 [-4..3]
  const [probeT, setProbeT] = useState(2); // s [0..6]
  const [thetaDeg, setThetaDeg] = useState(30); // degrees [0..90]

  const v0SliderId = useId();
  const accSliderId = useId();
  const tSliderId = useId();
  const thetaSliderId = useId();

  // 运动学实时计算
  const vAt = (t: number) => v0 + acc * t;
  const sAt = (t: number) => v0 * t + 0.5 * acc * t * t;
  const vProbe = vAt(probeT);
  const sProbe = sAt(probeT);
  const vEndAt2 = vAt(2);
  const turnT = acc < 0 && v0 > 0 ? v0 / -acc : null;
  const turnInRange = turnT !== null && turnT > 0.05 && turnT <= 6;
  const sMax = turnT !== null ? sAt(turnT) : null;

  // 正/负位移阴影面积（v-t 图下 0 → probeT）
  const hasArea = probeT > 0.06;
  let posPoly: [number, number][] | null = null;
  let negPoly: [number, number][] | null = null;
  if (hasArea) {
    if (turnT !== null && turnT > 0.02 && turnT < probeT - 0.02) {
      posPoly = [
        [0, 0],
        [0, v0],
        [turnT, 0],
      ];
      negPoly = [
        [turnT, 0],
        [probeT, vProbe],
        [probeT, 0],
      ];
    } else {
      const avgV = (v0 + vProbe) / 2;
      const trap: [number, number][] = [
        [0, 0],
        [0, v0],
        [probeT, vProbe],
        [probeT, 0],
      ];
      if (avgV >= 0) posPoly = trap;
      else negPoly = trap;
    }
  }

  // s-t 图实时切线（斜率 = v(probeT)）
  const tanSpan = 0.8;
  const tanX1 = clamp(probeT - tanSpan, 0, 6);
  const tanX2 = clamp(probeT + tanSpan, 0, 6);
  const tanY1 = sProbe + vProbe * (tanX1 - probeT);
  const tanY2 = sProbe + vProbe * (tanX2 - probeT);

  // 斜面受力几何（G = 100 N 映射向量长度 L = 1.9）
  const rad = (thetaDeg * Math.PI) / 180;
  const sinT = Math.sin(rad);
  const cosT = Math.cos(rad);
  const gParallel = 100 * sinT;
  const gNormal = 100 * cosT;

  const anchorA: [number, number] = [-2.0, -1.3];
  const wedgeLen = 3.6;
  const topCorner: [number, number] = [
    anchorA[0] + wedgeLen * cosT,
    anchorA[1] + wedgeLen * sinT,
  ];
  const rightCorner: [number, number] = [topCorner[0], anchorA[1]];

  // 可拖拽倾角控制点位于半径 2.8 的四分之一圆弧
  const handleRadius = 2.8;
  const angleHandlePt: [number, number] = [
    anchorA[0] + handleRadius * cosT,
    anchorA[1] + handleRadius * sinT,
  ];

  // 物块中心 O 沿斜面中段贴合表面上移 halfH
  const sDist = 1.85;
  const halfW = 0.42;
  const halfH = 0.28;
  const uSlope: [number, number] = [cosT, sinT];
  const uNorm: [number, number] = [-sinT, cosT];
  const blockCenter: [number, number] = [
    anchorA[0] + sDist * uSlope[0] + halfH * uNorm[0],
    anchorA[1] + sDist * uSlope[1] + halfH * uNorm[1],
  ];
  const blockCorners: [number, number][] = [
    [
      blockCenter[0] - halfW * uSlope[0] - halfH * uNorm[0],
      blockCenter[1] - halfW * uSlope[1] - halfH * uNorm[1],
    ],
    [
      blockCenter[0] + halfW * uSlope[0] - halfH * uNorm[0],
      blockCenter[1] + halfW * uSlope[1] - halfH * uNorm[1],
    ],
    [
      blockCenter[0] + halfW * uSlope[0] + halfH * uNorm[0],
      blockCenter[1] + halfW * uSlope[1] + halfH * uNorm[1],
    ],
    [
      blockCenter[0] - halfW * uSlope[0] + halfH * uNorm[0],
      blockCenter[1] - halfW * uSlope[1] + halfH * uNorm[1],
    ],
  ];

  // 受力向量终点（从 blockCenter 出发）
  const forceScale = 1.85;
  const gTip: [number, number] = [blockCenter[0], blockCenter[1] - forceScale];
  const gParLen = forceScale * sinT;
  const gPerpLen = forceScale * cosT;
  const gParTip: [number, number] = [
    blockCenter[0] - gParLen * uSlope[0],
    blockCenter[1] - gParLen * uSlope[1],
  ];
  const gPerpTip: [number, number] = [
    blockCenter[0] - gPerpLen * uNorm[0],
    blockCenter[1] - gPerpLen * uNorm[1],
  ];
  const nTip: [number, number] = [
    blockCenter[0] + gPerpLen * uNorm[0],
    blockCenter[1] + gPerpLen * uNorm[1],
  ];

  return (
    <section
      data-visual-lab="kt-physics-lab"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "motion" ? (
              <Activity className="size-3.5" aria-hidden />
            ) : (
              <Triangle className="size-3.5" aria-hidden />
            )}
            交互教具 · Mafs 运动坐标系 & 斜面受力分解台
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "motion"
              ? "直接拖动图上动点：v-t 面积 = 位移 s，s-t 切线斜率 = 速度 v"
              : "直接拖动圆弧倾角点：检验 θ→0° 与 θ→90° 力向量分解"}
          </h3>
        </div>
        <div
          className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs"
          role="tablist"
          aria-label="切换物理实验室"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "motion"}
            onClick={() => setTab("motion")}
            className={cn(
              "tap-control rounded-full px-3 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "motion"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            s-t / v-t 联动
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "slope"}
            onClick={() => setTab("slope")}
            className={cn(
              "tap-control rounded-full px-3 py-1 font-bold transition-colors motion-reduce:transition-none",
              tab === "slope"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            斜面受力分解
          </button>
        </div>
      </div>

      {tab === "motion" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xs font-medium text-subtle">经典工况：</span>
            {MOTION_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setV0(p.v0);
                  setAcc(p.acc);
                  setProbeT(p.probeT);
                }}
                className={cn(
                  "riso-pill tap-control px-2.5 py-1 text-2xs font-bold num",
                  v0 === p.v0 && acc === p.acc
                    ? "bg-riso-butter text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={v0SliderId} className="text-subtle">
                  初速度 v₀（拖红点）
                </label>
                <span className="font-mono font-bold num text-ink">
                  {fmt(v0, 1)} m/s
                </span>
              </div>
              <input
                id={v0SliderId}
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={v0}
                onChange={(e) => setV0(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={accSliderId} className="text-subtle">
                  加速度 a（拖橙点改斜率）
                </label>
                <span className="font-mono font-bold num text-accent">
                  {fmt(acc, 1)} m/s²
                </span>
              </div>
              <input
                id={accSliderId}
                type="range"
                min={-4}
                max={3}
                step={0.5}
                value={acc}
                onChange={(e) => setAcc(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={tSliderId} className="text-subtle">
                  观测时刻 t（拖绿点）
                </label>
                <span className="font-mono font-bold num text-mark">
                  {fmt(probeT, 1)} s
                </span>
              </div>
              <input
                id={tSliderId}
                type="range"
                min={0}
                max={6}
                step={0.1}
                value={probeT}
                onChange={(e) => setProbeT(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {/* v-t 交互坐标系 */}
            <div className="kg-mafs-host riso-sheet space-y-1.5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
                <span className="font-bold text-ink">
                  v-t 图（斜率 = a · 阴影面积 = 位移 s）
                </span>
                <span className="font-mono num text-subtle">
                  红拖 v₀ / 橙拖斜率 / 绿拖 t
                </span>
              </div>
              <Mafs
                height={230}
                pan={false}
                zoom={false}
                preserveAspectRatio={false}
                viewBox={{ x: [-0.5, 6.5], y: [-14, 20] }}
              >
                <Coordinates.Cartesian
                  subdivisions={false}
                  xAxis={{
                    lines: 1,
                    labels: (n) => (n >= 0 && n <= 6 ? `${n}s` : ""),
                  }}
                  yAxis={{
                    lines: 4,
                    labels: (n) => (n >= -12 && n <= 16 && n % 4 === 0 ? `${n}` : ""),
                  }}
                />

                {posPoly ? (
                  <Polygon
                    points={posPoly}
                    color="var(--positive)"
                    fillOpacity={0.28}
                    strokeOpacity={0.4}
                    weight={1}
                  />
                ) : null}
                {negPoly ? (
                  <Polygon
                    points={negPoly}
                    color="var(--accent)"
                    fillOpacity={0.28}
                    strokeOpacity={0.4}
                    weight={1}
                  />
                ) : null}

                <Line.Segment
                  point1={[0, v0]}
                  point2={[6, vAt(6)]}
                  color="var(--accent)"
                  weight={3}
                />
                <Line.Segment
                  point1={[probeT, 0]}
                  point2={[probeT, vProbe]}
                  color="var(--mark)"
                  style="dashed"
                  weight={1.8}
                />

                {turnInRange && turnT !== null ? (
                  <>
                    <Point x={turnT} y={0} color="var(--riso-coral)" />
                    <Text
                      x={turnT}
                      y={-3.2}
                      size={11}
                      color="var(--accent)"
                    >
                      {`t₀=${fmt(turnT, 1)}s`}
                    </Text>
                  </>
                ) : null}

                {/* 拖动初速度 v0 */}
                <MovablePoint
                  point={[0, v0]}
                  color="var(--accent)"
                  constrain={([, y]) => [0, clamp(roundTo(y, 0.5), 0, 12)]}
                  onMove={([, y]) => setV0(clamp(roundTo(y, 0.5), 0, 12))}
                />

                {/* 拖动 t=2s 处速度点改斜率 a */}
                <MovablePoint
                  point={[2, vEndAt2]}
                  color="var(--warning)"
                  constrain={([, y]) => [
                    2,
                    clamp(v0 + 2 * roundTo((y - v0) / 2, 0.5), v0 - 8, v0 + 6),
                  ]}
                  onMove={([, y]) => setAcc(clamp(roundTo((y - v0) / 2, 0.5), -4, 3))}
                />

                {/* 拖动观测时刻 t */}
                <MovablePoint
                  point={[probeT, 0]}
                  color="var(--mark)"
                  constrain={([x]) => [clamp(roundTo(x, 0.1), 0, 6), 0]}
                  onMove={([x]) => setProbeT(clamp(roundTo(x, 0.1), 0, 6))}
                />
              </Mafs>
            </div>

            {/* s-t 交互坐标系 */}
            <div className="kg-mafs-host riso-sheet space-y-1.5 p-3">
              <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
                <span className="font-bold text-ink">
                  s-t 图（虚线切线斜率 = 瞬时速度 v）
                </span>
                <span className="font-mono num text-subtle">
                  拐点 = v-t 过零点
                </span>
              </div>
              <Mafs
                height={230}
                pan={false}
                zoom={false}
                preserveAspectRatio={false}
                viewBox={{ x: [-0.5, 6.5], y: [-14, 48] }}
              >
                <Coordinates.Cartesian
                  subdivisions={false}
                  xAxis={{
                    lines: 1,
                    labels: (n) => (n >= 0 && n <= 6 ? `${n}s` : ""),
                  }}
                  yAxis={{
                    lines: 10,
                    labels: (n) =>
                      n >= -10 && n <= 40 && n % 10 === 0 ? `${n}m` : "",
                  }}
                />

                <Plot.OfX
                  y={sAt}
                  domain={[0, 6]}
                  color="var(--mark)"
                  weight={3}
                />

                <Line.Segment
                  point1={[probeT, 0]}
                  point2={[probeT, sProbe]}
                  color="var(--mark)"
                  style="dashed"
                  weight={1.5}
                />

                {/* 动态切线 */}
                <Line.Segment
                  point1={[tanX1, tanY1]}
                  point2={[tanX2, tanY2]}
                  color="var(--accent)"
                  style="dashed"
                  weight={2.2}
                />

                {turnInRange && turnT !== null && sMax !== null ? (
                  <>
                    <Line.Segment
                      point1={[turnT, 0]}
                      point2={[turnT, sMax]}
                      color="var(--warning)"
                      style="dashed"
                      weight={1.3}
                      opacity={0.7}
                    />
                    <Point x={turnT} y={sMax} color="var(--riso-butter)" />
                    <Text
                      x={turnT}
                      y={clamp(sMax + 6, -8, 43)}
                      size={11}
                      color="var(--warning)"
                    >
                      {`拐点 ${fmt(sMax, 1)}m`}
                    </Text>
                  </>
                ) : null}

                {/* 拖动 s-t 曲线上的点同步 t */}
                <MovablePoint
                  point={[probeT, sProbe]}
                  color="var(--mark)"
                  constrain={([x]) => {
                    const tx = clamp(roundTo(x, 0.1), 0, 6);
                    return [tx, sAt(tx)];
                  }}
                  onMove={([x]) => setProbeT(clamp(roundTo(x, 0.1), 0, 6))}
                />
              </Mafs>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3 text-xs font-mono num">
            <div className="riso-card-sm bg-surface-2 p-2.5">
              <p className="text-2xs text-subtle">观测瞬时速度 v(t)</p>
              <p className="mt-0.5 text-base font-bold text-accent">
                {fmt(vProbe, 1)} m/s
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-2.5">
              <p className="text-2xs text-subtle">净位移 s(t) = v-t 净面积</p>
              <p className="mt-0.5 text-base font-bold text-mark">
                {fmt(sProbe, 1)} m
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-2.5">
              <p className="text-2xs text-subtle">s-t 切线斜率校验</p>
              <p className="mt-0.5 text-base font-bold text-ink">
                k = {fmt(vProbe, 1)}
                {Math.abs(vProbe) < 0.05 ? "（水平·折返）" : ""}
              </p>
            </div>
          </div>

          <p className="rounded-control border-[1.5px] border-line-strong bg-surface p-3 text-xs leading-5 num text-ink">
            {turnInRange && turnT !== null && sMax !== null ? (
              <>
                <strong>折返时刻 t₀ = {fmt(turnT, 1)} s：</strong>
                此时 v-t 线穿过横轴（v = 0），对应 s-t 图达最高拐点 s_max ={" "}
                {fmt(sMax, 1)} m；此后红色负面积开始抵消绿色正面积，物体反向折返！
              </>
            ) : acc === 0 ? (
              "a = 0 时为匀速直线运动：v-t 呈水平直线，s-t 呈倾斜直线，正面积匀速累加。"
            ) : (
              "当前 [0, 6 s] 内速度方向未反转：位移 s 随时间单调递增，切线斜率始终为正。"
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SLOPE_PRESETS.map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setThetaDeg(deg)}
                  className={cn(
                    "riso-pill tap-control px-3 py-1 font-mono text-2xs font-bold num",
                    thetaDeg === deg
                      ? "bg-riso-mint text-riso-ink"
                      : "bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {deg}°
                </button>
              ))}
            </div>
            <span className="text-2xs font-medium text-subtle">
              拖动右端黄点可直接旋转斜面倾角 θ
            </span>
          </div>

          <div className="riso-card-sm space-y-1.5 p-3 text-xs">
            <div className="flex justify-between">
              <label htmlFor={thetaSliderId} className="text-subtle">
                斜面倾角 θ（物重 G = 100 N）
              </label>
              <span className="font-mono font-bold num text-ink">
                {thetaDeg}°
              </span>
            </div>
            <input
              id={thetaSliderId}
              type="range"
              min={0}
              max={90}
              step={1}
              value={thetaDeg}
              onChange={(e) => setThetaDeg(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div className="kg-mafs-host riso-sheet p-3">
            <Mafs
              height={290}
              pan={false}
              zoom={false}
              preserveAspectRatio="contain"
              viewBox={{ x: [-4.2, 3.8], y: [-3.3, 2.5] }}
            >
              <Coordinates.Cartesian
                subdivisions={false}
                xAxis={false}
                yAxis={false}
              />

              {/* 水平地面 */}
              <Line.Segment
                point1={[-3.4, anchorA[1]]}
                point2={[3.2, anchorA[1]]}
                color="var(--line-strong)"
                weight={2}
              />

              {/* 斜面楔块 */}
              <Polygon
                points={[anchorA, topCorner, rightCorner]}
                color="var(--line-strong)"
                fillOpacity={0.09}
                weight={2}
              />

              {/* 倾角四分之一弧导轨 */}
              <Plot.Parametric
                domain={[0, Math.PI / 2]}
                xy={(a) => [
                  anchorA[0] + handleRadius * Math.cos(a),
                  anchorA[1] + handleRadius * Math.sin(a),
                ]}
                color="var(--line-strong)"
                style="dashed"
                opacity={0.45}
                weight={1.4}
              />

              {/* 物块 */}
              <Polygon
                points={blockCorners}
                color="var(--ink)"
                fillOpacity={0.14}
                weight={2}
              />

              {/* 分解虚线（平行四边形法则） */}
              {thetaDeg > 3 && thetaDeg < 87 ? (
                <>
                  <Line.Segment
                    point1={gParTip}
                    point2={gTip}
                    color="var(--mark)"
                    style="dashed"
                    weight={1.4}
                  />
                  <Line.Segment
                    point1={gPerpTip}
                    point2={gTip}
                    color="var(--accent)"
                    style="dashed"
                    weight={1.4}
                  />
                </>
              ) : null}

              {/* 重力 G */}
              <Vector
                tail={blockCenter}
                tip={gTip}
                color="var(--ink)"
                weight={3}
              />
              <Text x={gTip[0] + 0.12} y={gTip[1] - 0.18} attach="s" color="var(--ink)">
                {`G=100N`}
              </Text>

              {/* 下滑分力 G∥ */}
              {thetaDeg >= 4 ? (
                <>
                  <Vector
                    tail={blockCenter}
                    tip={gParTip}
                    color="var(--accent)"
                    weight={3}
                  />
                  <Text
                    x={gParTip[0] - 0.15}
                    y={gParTip[1] + 0.12}
                    attach="w"
                    color="var(--accent)"
                  >
                    {`G∥=${fmt(gParallel, 0)}`}
                  </Text>
                </>
              ) : null}

              {/* 垂直分力 G⊥ */}
              {thetaDeg <= 86 ? (
                <>
                  <Vector
                    tail={blockCenter}
                    tip={gPerpTip}
                    color="var(--mark)"
                    weight={3}
                  />
                  <Text
                    x={gPerpTip[0] + 0.18}
                    y={gPerpTip[1] - 0.08}
                    attach="e"
                    color="var(--mark)"
                  >
                    {`G⊥=${fmt(gNormal, 0)}`}
                  </Text>
                </>
              ) : null}

              {/* 支持力 N */}
              {thetaDeg <= 86 ? (
                <>
                  <Vector
                    tail={blockCenter}
                    tip={nTip}
                    color="var(--positive)"
                    weight={2.6}
                  />
                  <Text
                    x={nTip[0] - 0.05}
                    y={nTip[1] + 0.18}
                    attach="n"
                    color="var(--positive)"
                  >
                    {`N=${fmt(gNormal, 0)}`}
                  </Text>
                </>
              ) : null}

              {/* 倾角文字 */}
              <Text x={anchorA[0] + 0.65} y={anchorA[1] + 0.25} color="var(--ink)">
                {`θ=${thetaDeg}°`}
              </Text>

              {/* 可拖拽倾角控制点 */}
              <MovablePoint
                point={angleHandlePt}
                color="var(--warning)"
                constrain={([x, y]) => {
                  const dx = Math.max(0, x - anchorA[0]);
                  const dy = Math.max(0, y - anchorA[1]);
                  const deg = clamp(
                    Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
                    0,
                    90,
                  );
                  const r = (deg * Math.PI) / 180;
                  return [
                    anchorA[0] + handleRadius * Math.cos(r),
                    anchorA[1] + handleRadius * Math.sin(r),
                  ];
                }}
                onMove={([x, y]) => {
                  const dx = Math.max(0, x - anchorA[0]);
                  const dy = Math.max(0, y - anchorA[1]);
                  const deg = clamp(
                    Math.round((Math.atan2(dy, dx) * 180) / Math.PI),
                    0,
                    90,
                  );
                  setThetaDeg(deg);
                }}
              />
            </Mafs>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">下滑分力 G∥ = G·sinθ</p>
              <p className="mt-1 font-mono text-xl font-bold num text-accent">
                {gParallel.toFixed(1)} N
              </p>
              <p className="mt-1 text-2xs text-muted">
                θ 越大下滑趋势越强（θ=0° 时 0 N，θ=90° 时 100 N）。
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">斜面支持力 N = G·cosθ</p>
              <p className="mt-1 font-mono text-xl font-bold num text-mark">
                {gNormal.toFixed(1)} N
              </p>
              <p className="mt-1 text-2xs text-muted">
                θ 越大正压力越小（θ=0° 时 100 N，θ=90° 时 0 N）。
              </p>
            </div>
          </div>

          <p className="rounded-control border-[1.5px] border-line-strong bg-surface p-3 text-xs leading-5 num text-ink">
            {thetaDeg === 0
              ? "极值检验（水平面 θ = 0°）：无下滑分力 G∥ = 0 N，支持力 N = G = 100 N。"
              : thetaDeg === 90
                ? "极值检验（竖直墙 θ = 90°）：重力全部化为竖直下滑分力 G∥ = 100 N，法向压力 N = 0 N。"
                : thetaDeg === 45
                  ? "等分特例（θ = 45°）：sin45° = cos45° ≈ 0.707，G∥ 与 N 大小完全相等（均约 70.7 N）。"
                  : `三角验证：√(G∥² + N²) = √(${gParallel.toFixed(1)}² + ${gNormal.toFixed(1)}²) = 100.0 N = G（恒成立）。`}
          </p>
        </div>
      )}
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// 2. 动态电路滑变模拟 + 等高线山脊山谷切换器（kt-circuit-contour · 保持原实现）
// ════════════════════════════════════════════════════════════════════════════

function CircuitContourLab() {
  const [tab, setTab] = useState<"circuit" | "contour">("circuit");
  const [rVar, setRVar] = useState(6); // 滑动变阻器阻值 (Ω)
  const [terrain, setTerrain] = useState<"ridge" | "valley">("ridge");

  const uTotal = 12;
  const rFixed = 6;
  const rTotal = rFixed + rVar;
  const current = uTotal / rTotal;
  const uFixed = current * rFixed;
  const uVar = current * rVar;

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {tab === "circuit" ? (
              <Zap className="size-3.5" aria-hidden />
            ) : (
              <Mountain className="size-3.5" aria-hidden />
            )}
            交互教具 · 动态电路模拟 & 等高线山脊山谷辨析
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {tab === "circuit"
              ? "串联动态电路：R₂ 增大 ⇒ I总 减小、U₁ 减小、U₂ 增大"
              : "等高线四字铁律：凸低为脊（分水岭）· 凸高为谷（易成河）"}
          </h3>
        </div>
        <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("circuit")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "circuit"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            动态串联电路
          </button>
          <button
            type="button"
            onClick={() => setTab("contour")}
            className={cn(
              "rounded-full px-3 py-1 font-bold",
              tab === "contour"
                ? "bg-riso-mint text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            等高线脊/谷
          </button>
        </div>
      </div>

      {tab === "circuit" ? (
        <div className="space-y-4">
          <label className="riso-card-sm block space-y-1.5 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-subtle">
                电源 U = 12V · 定值 R₁ = 6Ω · 滑动变阻器 R₂
              </span>
              <span className="font-mono font-bold num text-accent">{rVar} Ω</span>
            </div>
            <input
              type="range"
              min={2}
              max={24}
              step={2}
              value={rVar}
              onChange={(e) => setRVar(Number(e.target.value))}
              className="w-full accent-accent"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-4 text-xs font-mono num">
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">总电阻 R总</p>
              <p className="mt-1 text-lg font-bold text-ink">{rTotal} Ω</p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">总电流 I总</p>
              <p className="mt-1 text-lg font-bold text-accent">
                {current.toFixed(2)} A
              </p>
            </div>
            <div className="riso-card-sm bg-surface-2 p-3">
              <p className="text-2xs text-subtle">定值分压 U₁</p>
              <p className="mt-1 text-lg font-bold text-mark">
                {uFixed.toFixed(2)} V
              </p>
            </div>
            <div className="riso-card-active p-3 text-today-ink">
              <p className="text-2xs text-today-muted">滑变分压 U₂</p>
              <p className="mt-1 text-lg font-bold text-today-ink">
                {uVar.toFixed(2)} V
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTerrain("ridge")}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold",
                terrain === "ridge"
                  ? "bg-riso-butter text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山脊（等高线凸向低海拔）
            </button>
            <button
              type="button"
              onClick={() => setTerrain("valley")}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs font-bold",
                terrain === "valley"
                  ? "bg-riso-mint text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              山谷（等高线凸向高海拔）
            </button>
          </div>

          <div className="riso-card-sm bg-surface-2 p-4">
            <svg
              viewBox="0 0 360 150"
              className="mx-auto w-full max-w-[360px]"
              role="img"
              aria-label={terrain === "ridge" ? "山脊等高线示意图" : "山谷等高线示意图"}
            >
              {[0, 1, 2].map((i) => {
                const elev = terrain === "ridge" ? 300 - i * 100 : 100 + i * 100;
                const y = 32 + i * 36;
                return (
                  <g key={i}>
                    <path
                      d={`M 40 ${y} Q 180 ${y + 38} 320 ${y}`}
                      fill="none"
                      stroke="var(--line-strong)"
                      strokeWidth="2.2"
                    />
                    <text x="52" y={y - 5} fontSize="11" fontWeight="700" fill="var(--ink)">
                      {elev}m
                    </text>
                  </g>
                );
              })}
              <line
                x1="180"
                y1="24"
                x2="180"
                y2="132"
                stroke={terrain === "ridge" ? "var(--accent)" : "var(--mark)"}
                strokeWidth="2.5"
                strokeDasharray="6 4"
              />
              <text
                x="192"
                y="138"
                fontSize="11"
                fontWeight="700"
                fill={terrain === "ridge" ? "var(--accent)" : "var(--mark)"}
              >
                {terrain === "ridge" ? "山脊线（凸向低处 100m）" : "山谷线（凸向高处 300m · 河流）"}
              </text>
            </svg>
          </div>
          <p className="text-xs text-muted">
            {terrain === "ridge"
              ? "中心海拔高于两侧 ⇒ 凸低为脊，属于分水岭，不能发育河流，视野开阔。"
              : "中心海拔低于两侧 ⇒ 凸高为谷，水流由两侧高处向谷底汇集，易发育河流且雨季忌宿营。"}
          </p>
        </div>
      )}
    </section>
  );
}

export function KetuiVisualLab({ labKind }: { labKind: KetuiVisualLabKind }) {
  if (labKind === "kt-circuit-contour") {
    return <CircuitContourLab />;
  }
  return <PhysicsMotionSlopeLab />;
}
