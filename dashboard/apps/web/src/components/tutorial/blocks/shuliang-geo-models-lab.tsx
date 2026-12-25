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
import { Shapes } from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

type GeoTab = "curtain" | "scale" | "butterfly";
type Pt = [number, number];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function roundTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  if (Object.is(rounded, -0)) return "0";
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

function lineIntersection(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt | null {
  const denom =
    (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
  if (Math.abs(denom) < 1e-6) return null;
  const det1 = p1[0] * p2[1] - p1[1] * p2[0];
  const det2 = p3[0] * p4[1] - p3[1] * p4[0];
  const x =
    (det1 * (p3[0] - p4[0]) - (p1[0] - p2[0]) * det2) / denom;
  const y =
    (det1 * (p3[1] - p4[1]) - (p1[1] - p2[1]) * det2) / denom;
  return [x, y];
}

function triArea(a: Pt, b: Pt, c: Pt): number {
  return (
    Math.abs(
      (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]),
    ) / 2
  );
}

function centroid3(a: Pt, b: Pt, c: Pt): Pt {
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
}

// 预设坐标：严格保持既有数值语义与零剧透要求
const TRAP_PRESET = {
  A: [-2, 2] as Pt,
  B: [2, 2] as Pt,
  C: [3, -3] as Pt,
  D: [-3, -3] as Pt,
};

const QUAD_PRESET = {
  A: [-7, 3.5] as Pt,
  B: [6, 5] as Pt,
  C: [5, -2.5] as Pt,
  D: [-3, -2.5] as Pt,
};

export function ShuliangGeoModelsLab() {
  const [tab, setTab] = useState<GeoTab>("curtain");

  // 拉窗帘状态
  const [px, setPx] = useState(-3.5);
  const [baseLen, setBaseLen] = useState(10);
  const [heightLen, setHeightLen] = useState(6);

  // 相似缩放状态
  const [k, setK] = useState(2);

  // 蝴蝶模型顶点状态
  const [isTrapezoid, setIsTrapezoid] = useState(true);
  const [ptA, setPtA] = useState<Pt>(TRAP_PRESET.A);
  const [ptB, setPtB] = useState<Pt>(TRAP_PRESET.B);
  const [ptC, setPtC] = useState<Pt>(TRAP_PRESET.C);
  const [ptD, setPtD] = useState<Pt>(TRAP_PRESET.D);

  const pxId = useId();
  const baseId = useId();
  const heightId = useId();
  const kId = useId();
  const bfS1Id = useId();
  const bfS2Id = useId();
  const bfS3Id = useId();

  // 拉窗帘几何计算
  const ptCurtainA: Pt = [-baseLen / 2, 0];
  const ptCurtainB: Pt = [baseLen / 2, 0];
  const ptCurtainP: Pt = [px, heightLen];
  const curtainArea = (baseLen * heightLen) / 2;
  // 延续 a3161b3 的 L₁ 标签动态避让策略：动点 P 恒在上轨上方，L₁ 轨名放对侧下方防窄屏撞字
  const l1AnchorRight = px < 0;
  const pLabelAttach = px <= -3.5 ? "e" : px >= 3.5 ? "w" : "n";
  const pLabelX = px <= -3.5 ? px + 0.4 : px >= 3.5 ? px - 0.4 : px;
  const pLabelY = heightLen + 0.85;
  const hLabelLeft = px > 4.5;

  // 相似缩放整数网格判定
  const intK =
    Math.abs(k - Math.round(k)) < 0.05 && Math.round(k) >= 2
      ? Math.round(k)
      : 0;
  const scaleOriginX = 2.2;

  // 蝴蝶模型交点与四块面积计算
  const butterfly = useMemo(() => {
    const o = lineIntersection(ptA, ptC, ptB, ptD) ?? ([0, 0] as Pt);
    const s1 = triArea(ptA, ptB, o);
    const s2 = triArea(ptA, ptD, o);
    const s3 = triArea(ptD, ptC, o);
    const s4 = triArea(ptB, ptC, o);
    return {
      O: o,
      s1,
      s2,
      s3,
      s4,
      c1: centroid3(ptA, ptB, o),
      c2: centroid3(ptA, ptD, o),
      c3: centroid3(ptD, ptC, o),
      c4: centroid3(ptB, ptC, o),
    };
  }, [ptA, ptB, ptC, ptD]);

  const topWidth = Number(Math.abs(ptB[0] - ptA[0]).toFixed(1));
  const botWidth = Number(Math.abs(ptC[0] - ptD[0]).toFixed(1));
  const trapHeight = Number(Math.abs((ptA[1] + ptB[1]) / 2 - (ptC[1] + ptD[1]) / 2).toFixed(1));

  // 顶点约束与拖动处理
  const constrainA = ([x, y]: Pt): Pt => [
    clamp(roundTo(x, 0.5), -7.8, ptB[0] - 1.5),
    clamp(roundTo(y, 0.5), 0.8, 5.2),
  ];
  const constrainB = ([x, y]: Pt): Pt => [
    clamp(roundTo(x, 0.5), ptA[0] + 1.5, 7.8),
    clamp(roundTo(y, 0.5), 0.8, 5.2),
  ];
  const constrainD = ([x, y]: Pt): Pt => [
    clamp(roundTo(x, 0.5), -7.8, ptC[0] - 1.5),
    clamp(roundTo(y, 0.5), -4.5, -0.8),
  ];
  const constrainC = ([x, y]: Pt): Pt => [
    clamp(roundTo(x, 0.5), ptD[0] + 1.5, 7.8),
    clamp(roundTo(y, 0.5), -4.5, -0.8),
  ];

  const moveA = (pt: Pt) => {
    const next = constrainA(pt);
    setPtA(next);
    if (isTrapezoid) setPtB((prev) => [prev[0], next[1]]);
  };
  const moveB = (pt: Pt) => {
    const next = constrainB(pt);
    setPtB(next);
    if (isTrapezoid) setPtA((prev) => [prev[0], next[1]]);
  };
  const moveD = (pt: Pt) => {
    const next = constrainD(pt);
    setPtD(next);
    if (isTrapezoid) setPtC((prev) => [prev[0], next[1]]);
  };
  const moveC = (pt: Pt) => {
    const next = constrainC(pt);
    setPtC(next);
    if (isTrapezoid) setPtD((prev) => [prev[0], next[1]]);
  };

  const toggleTrapezoid = (checked: boolean) => {
    setIsTrapezoid(checked);
    if (checked) {
      const topY = roundTo((ptA[1] + ptB[1]) / 2, 0.5);
      const botY = roundTo((ptC[1] + ptD[1]) / 2, 0.5);
      setPtA((p) => [p[0], clamp(topY, 0.8, 5.2)]);
      setPtB((p) => [p[0], clamp(topY, 0.8, 5.2)]);
      setPtC((p) => [p[0], clamp(botY, -4.5, -0.8)]);
      setPtD((p) => [p[0], clamp(botY, -4.5, -0.8)]);
    }
  };

  const applyTrapPreset = () => {
    setIsTrapezoid(true);
    setPtA(TRAP_PRESET.A);
    setPtB(TRAP_PRESET.B);
    setPtC(TRAP_PRESET.C);
    setPtD(TRAP_PRESET.D);
  };

  const applyQuadPreset = () => {
    setIsTrapezoid(false);
    setPtA(QUAD_PRESET.A);
    setPtB(QUAD_PRESET.B);
    setPtC(QUAD_PRESET.C);
    setPtD(QUAD_PRESET.D);
  };

  return (
    <section
      data-visual-lab="sl-geo-models"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Shapes className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 平面几何三大秒杀画板（Mafs 拖拽动点）
          </h3>
        </div>
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="切换平面几何模型"
        >
          {(
            [
              ["curtain", "① 拉窗帘（等积变形）"],
              ["scale", "② 相似放缩定律"],
              ["butterfly", "③ 四边形蝴蝶定理"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "tap-control min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
                tab === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: 拉窗帘 */}
      {tab === "curtain" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
              <div className="flex justify-between text-muted">
                <label htmlFor={pxId}>拖动顶线动点 P（x 坐标）</label>
                <strong className="font-mono num text-accent">
                  x = {fmtNum(px, 1)}
                </strong>
              </div>
              <input
                id={pxId}
                type="range"
                min={-8}
                max={8}
                step={0.5}
                value={px}
                onChange={(e) => setPx(Number(e.target.value))}
                aria-label="沿平行线拖动顶点 P"
                className="w-full accent-accent"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <div className="flex justify-between text-muted">
                <label htmlFor={baseId}>固定底边 a</label>
                <strong className="font-mono num text-ink">
                  {baseLen} cm
                </strong>
              </div>
              <input
                id={baseId}
                type="range"
                min={4}
                max={14}
                step={1}
                value={baseLen}
                onChange={(e) => setBaseLen(Number(e.target.value))}
                aria-label="调整底边长度 a"
                className="w-full accent-accent"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <div className="flex justify-between text-muted">
                <label htmlFor={heightId}>平行线间距 h</label>
                <strong className="font-mono num text-mark">
                  {heightLen} cm
                </strong>
              </div>
              <input
                id={heightId}
                type="range"
                min={3}
                max={10}
                step={1}
                value={heightLen}
                onChange={(e) => setHeightLen(Number(e.target.value))}
                aria-label="调整高 h"
                className="w-full accent-accent"
              />
            </div>
          </div>

          <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-2xs text-subtle">
              <span>直接拖动红点 P 沿上轨 L₁ 左右滑动，观察面积是否变化</span>
              <span className="font-mono num">L₁ ∥ L₂ · h 恒定</span>
            </div>
            <Mafs
              height={260}
              pan={false}
              zoom={false}
              preserveAspectRatio={false}
              viewBox={{ x: [-9.5, 9.5], y: [-2.2, 12.2] }}
            >
              <Coordinates.Cartesian
                subdivisions={false}
                xAxis={false}
                yAxis={false}
              />

              {/* 平行线 L1 & L2 */}
              <Line.Segment
                point1={[-9, heightLen]}
                point2={[9, heightLen]}
                color="var(--line-strong)"
                weight={2}
              />
              <Line.Segment
                point1={[-9, 0]}
                point2={[9, 0]}
                color="var(--line-strong)"
                weight={2}
              />

              {/* L1 文案动态避让：置于上轨对侧下方 + 精简文案，窄屏 390px 全程与动点 P 零碰撞 */}
              <Text
                x={l1AnchorRight ? 8.6 : -8.6}
                y={heightLen - 0.85}
                attach={l1AnchorRight ? "w" : "e"}
                size={11}
                color="var(--subtle)"
              >
                L₁ (∥ L₂)
              </Text>
              <Text x={-8.6} y={-0.95} attach="e" size={11} color="var(--subtle)">
                L₂
              </Text>

              {/* 虚线居中参考三角形 */}
              <Polygon
                points={[[0, heightLen], ptCurtainA, ptCurtainB]}
                color="var(--line-strong)"
                fillOpacity={0}
                strokeOpacity={0.35}
                strokeStyle="dashed"
                weight={1.5}
              />

              {/* 活跃拉窗帘三角形 PAB */}
              <Polygon
                points={[ptCurtainP, ptCurtainA, ptCurtainB]}
                color="var(--accent)"
                fillOpacity={0.22}
                weight={2.4}
              />

              {/* 垂线高与直角标记 */}
              <Line.Segment
                point1={[px, heightLen]}
                point2={[px, 0]}
                color="var(--mark)"
                style="dashed"
                weight={1.8}
              />
              <Line.Segment
                point1={[px, 0.55]}
                point2={[px + (hLabelLeft ? -0.5 : 0.5), 0.55]}
                color="var(--mark)"
                weight={1.4}
              />
              <Line.Segment
                point1={[px + (hLabelLeft ? -0.5 : 0.5), 0.55]}
                point2={[px + (hLabelLeft ? -0.5 : 0.5), 0]}
                color="var(--mark)"
                weight={1.4}
              />
              <Text
                x={hLabelLeft ? px - 0.35 : px + 0.35}
                y={heightLen / 2}
                attach={hLabelLeft ? "w" : "e"}
                size={11}
                color="var(--mark)"
              >
                {`h=${heightLen}`}
              </Text>

              {/* 固定底 AB 高亮 */}
              <Line.Segment
                point1={ptCurtainA}
                point2={ptCurtainB}
                color="var(--ink)"
                weight={4}
              />
              <Point x={ptCurtainA[0]} y={0} color="var(--ink)" />
              <Point x={ptCurtainB[0]} y={0} color="var(--ink)" />
              <Text x={ptCurtainA[0] - 0.3} y={-0.85} attach="w" color="var(--ink)">
                A
              </Text>
              <Text x={ptCurtainB[0] + 0.3} y={-0.85} attach="e" color="var(--ink)">
                B
              </Text>
              <Text x={0} y={-0.95} attach="s" color="var(--ink)">
                {`固定底 a = ${baseLen}`}
              </Text>

              {/* 动点 P 文案 */}
              <Text
                x={pLabelX}
                y={pLabelY}
                attach={pLabelAttach}
                size={11}
                color="var(--accent)"
              >
                {`动点 P (${fmtNum(px, 1)}, ${heightLen})`}
              </Text>

              {/* 可拖拽动点 P */}
              <MovablePoint
                point={ptCurtainP}
                color="var(--accent)"
                constrain={([x]) => [clamp(roundTo(x, 0.5), -8, 8), heightLen]}
                onMove={([x]) => setPx(clamp(roundTo(x, 0.5), -8, 8))}
              />
            </Mafs>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive-soft/40 px-3 py-2.5 text-xs">
            <span className="font-mono font-bold num text-positive">
              面积 S = ½ × a × h = ½ × {baseLen} × {heightLen} ={" "}
              {fmtNum(curtainArea, 1)} cm²（无论 P 怎么拉，面积严格恒定！）
            </span>
            <span className="text-2xs text-muted">
              考场口诀：见平行线求不规则阴影，拉顶点到端点变规则直角/等腰图形！
            </span>
          </div>
        </div>
      ) : null}

      {/* TAB 2: 相似放缩定律 */}
      {tab === "scale" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
            <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
              <div className="flex justify-between text-muted">
                <label htmlFor={kId}>相似放缩系数 k（也可拖动右上角红点）</label>
                <strong className="font-mono text-sm num text-accent">
                  k = {fmtNum(k, 1)} 倍
                </strong>
              </div>
              <input
                id={kId}
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={k}
                onChange={(e) => setK(Number(e.target.value))}
                aria-label="调整相似放缩倍数 k"
                className="w-full accent-accent"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 1.5, 2, 3].map((presetK) => (
                <button
                  key={presetK}
                  type="button"
                  onClick={() => setK(presetK)}
                  className={cn(
                    "tap-control min-h-[44px] min-w-[44px] rounded-control border px-3 py-1.5 font-mono text-xs font-semibold num transition-colors motion-reduce:transition-none",
                    Math.abs(k - presetK) < 0.01
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {presetK}×
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="kg-mafs-host rounded-control border border-line bg-surface-2/40 p-2.5 md:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-2xs text-subtle">
                <span>同屏对比：边长比 k vs 面积比 k²（拖红点沿对角线放缩）</span>
                <span className="font-mono num">
                  {intK >= 2 ? `整数格证：${intK}×${intK} = ${intK * intK} 块` : "实时比例"}
                </span>
              </div>
              <Mafs
                height={260}
                pan={false}
                zoom={false}
                preserveAspectRatio="contain"
                viewBox={{ x: [-0.8, 6.2], y: [-0.8, 3.8] }}
              >
                <Coordinates.Cartesian
                  subdivisions={false}
                  xAxis={{ lines: 1, labels: false }}
                  yAxis={{ lines: 1, labels: false }}
                />

                {/* 原图 1×1 正方形 */}
                <Polygon
                  points={[
                    [0, 0],
                    [1, 0],
                    [1, 1],
                    [0, 1],
                  ]}
                  color="var(--mark)"
                  fillOpacity={0.25}
                  weight={2.2}
                />
                <Text x={0.5} y={0.5} color="var(--mark)" size={11}>
                  1×1
                </Text>
                <Text x={0.5} y={-0.38} color="var(--muted)" size={11}>
                  边长=1
                </Text>

                {/* 缩放引导箭头 */}
                <Line.Segment
                  point1={[1.25, 0.5]}
                  point2={[1.95, 0.5]}
                  color="var(--accent)"
                  style="dashed"
                  weight={1.8}
                />
                <Text x={1.6} y={0.95} color="var(--accent)" size={11}>
                  {`×${fmtNum(k, 1)}`}
                </Text>

                {/* 缩放对角线导轨 */}
                <Line.Segment
                  point1={[scaleOriginX, 0]}
                  point2={[scaleOriginX + 3, 3]}
                  color="var(--line-strong)"
                  style="dashed"
                  opacity={0.35}
                  weight={1.2}
                />

                {/* 缩放后正方形 */}
                <Polygon
                  points={[
                    [scaleOriginX, 0],
                    [scaleOriginX + k, 0],
                    [scaleOriginX + k, k],
                    [scaleOriginX, k],
                  ]}
                  color="var(--accent)"
                  fillOpacity={0.22}
                  weight={2.4}
                />

                {/* 整数 k≥2 单位网格证明 k² */}
                {intK >= 2
                  ? Array.from({ length: intK - 1 }, (_, i) => {
                      const offset = i + 1;
                      return (
                        <Line.Segment
                          key={`v-${offset}`}
                          point1={[scaleOriginX + offset, 0]}
                          point2={[scaleOriginX + offset, intK]}
                          color="var(--accent)"
                          style="dashed"
                          opacity={0.65}
                          weight={1.2}
                        />
                      );
                    })
                  : null}
                {intK >= 2
                  ? Array.from({ length: intK - 1 }, (_, i) => {
                      const offset = i + 1;
                      return (
                        <Line.Segment
                          key={`h-${offset}`}
                          point1={[scaleOriginX, offset]}
                          point2={[scaleOriginX + intK, offset]}
                          color="var(--accent)"
                          style="dashed"
                          opacity={0.65}
                          weight={1.2}
                        />
                      );
                    })
                  : null}

                <Text
                  x={scaleOriginX + k / 2}
                  y={k / 2}
                  color="var(--accent)"
                  size={12}
                >
                  {`S=${fmtNum(k * k, 2)}×`}
                </Text>
                <Text
                  x={scaleOriginX + k / 2}
                  y={-0.38}
                  color="var(--muted)"
                  size={11}
                >
                  {`边长=${fmtNum(k, 1)}${intK >= 2 ? `（${intK * intK}块）` : ""}`}
                </Text>

                {/* 拖动右上角沿对角线放缩 */}
                <MovablePoint
                  point={[scaleOriginX + k, k]}
                  color="var(--accent)"
                  constrain={([x, y]) => {
                    const rawK = ((x - scaleOriginX) + y) / 2;
                    const nextK = clamp(roundTo(rawK, 0.1), 0.5, 3.0);
                    return [scaleOriginX + nextK, nextK];
                  }}
                  onMove={([x, y]) => {
                    const rawK = ((x - scaleOriginX) + y) / 2;
                    setK(clamp(roundTo(rawK, 0.1), 0.5, 3.0));
                  }}
                />
              </Mafs>
            </div>

            {/* 维度指数级放大条形对比 */}
            <div className="flex flex-col justify-center space-y-3 rounded-control border border-line bg-surface-2/50 p-3 text-xs">
              <p className="font-semibold text-ink">维度指数级放大对比</p>
              {(
                [
                  {
                    label: "1D 边长 / 周长",
                    val: k,
                    barCls: "bg-mark",
                    textCls: "text-mark",
                  },
                  {
                    label: "2D 面积 / 表面积",
                    val: k * k,
                    barCls: "bg-accent",
                    textCls: "text-accent",
                  },
                  {
                    label: "3D 体积 / 容积",
                    val: k * k * k,
                    barCls: "bg-warning",
                    textCls: "text-warning",
                  },
                ] as const
              ).map((row) => {
                const pct = Math.max(4, Math.min(100, (row.val / 27) * 100));
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-2xs">
                      <span className="text-muted">{row.label}</span>
                      <strong className={cn("font-mono num", row.textCls)}>
                        {fmtNum(row.val, 2)}×
                      </strong>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full border border-line bg-surface">
                      <div
                        className={cn("h-full rounded-full transition-[width] motion-reduce:transition-none", row.barCls)}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="text-2xs leading-4 text-subtle">
                边长变为 {fmtNum(k, 1)} 倍时，面积按平方（k²）扩张，体积按立方（k³）扩张。
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-mark/35 bg-mark-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">周长 / 半径 / 高（1 次方）</p>
              <p className="mt-1 font-mono text-base font-bold num text-mark">
                k = {fmtNum(k, 2)} 倍
              </p>
            </div>
            <div className="rounded-control border border-accent/35 bg-accent-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">表面积 / 截面积（2 次方）</p>
              <p className="mt-1 font-mono text-base font-bold num text-accent">
                k² = {fmtNum(k * k, 2)} 倍
              </p>
            </div>
            <div className="rounded-control border border-warning/40 bg-warning-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">体积 / 容积（3 次方）</p>
              <p className="mt-1 font-mono text-base font-bold num text-warning">
                k³ = {fmtNum(k * k * k, 2)} 倍
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: 四边形蝴蝶定理 */}
      {tab === "butterfly" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-control border border-mark/40 bg-mark-soft/30 px-3 py-1.5 font-medium text-ink">
              <input
                type="checkbox"
                checked={isTrapezoid}
                onChange={(e) => toggleTrapezoid(e.target.checked)}
                className="accent-accent"
              />
              梯形约束（AB ∥ CD ⇒ 两翼面积恒相等 S₂ = S₄）
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={applyTrapPreset}
                className="tap-control min-h-[44px] rounded-control border border-line bg-surface-2 px-3 py-1.5 text-xs text-muted hover:text-ink"
              >
                梯形预设 4∶6∶6∶9
              </button>
              <button
                type="button"
                onClick={applyQuadPreset}
                className="tap-control min-h-[44px] rounded-control border border-accent/40 bg-accent-soft/30 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft/50"
              >
                2026 广东菜地真题（×10 m²）
              </button>
            </div>
          </div>

          {/* 配套无障碍滑杆 */}
          {isTrapezoid ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS1Id}>上底宽 AB</label>
                  <strong className="font-mono num text-accent">{fmtNum(topWidth, 1)}</strong>
                </div>
                <input
                  id={bfS1Id}
                  type="range"
                  min={2}
                  max={14}
                  step={0.5}
                  value={clamp(topWidth, 2, 14)}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    const cx = clamp((ptA[0] + ptB[0]) / 2, -7.8 + w / 2, 7.8 - w / 2);
                    setPtA([cx - w / 2, ptA[1]]);
                    setPtB([cx + w / 2, ptB[1]]);
                  }}
                  aria-label="调整梯形上底宽度 AB"
                  className="w-full accent-accent"
                />
              </div>
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS2Id}>下底宽 CD</label>
                  <strong className="font-mono num text-mark">{fmtNum(botWidth, 1)}</strong>
                </div>
                <input
                  id={bfS2Id}
                  type="range"
                  min={2}
                  max={14}
                  step={0.5}
                  value={clamp(botWidth, 2, 14)}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    const cx = clamp((ptD[0] + ptC[0]) / 2, -7.8 + w / 2, 7.8 - w / 2);
                    setPtD([cx - w / 2, ptD[1]]);
                    setPtC([cx + w / 2, ptC[1]]);
                  }}
                  aria-label="调整梯形下底宽度 CD"
                  className="w-full accent-accent"
                />
              </div>
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS3Id}>上下底高 H</label>
                  <strong className="font-mono num text-ink">{fmtNum(trapHeight, 1)}</strong>
                </div>
                <input
                  id={bfS3Id}
                  type="range"
                  min={2}
                  max={9}
                  step={0.5}
                  value={clamp(trapHeight, 2, 9)}
                  onChange={(e) => {
                    const h = Number(e.target.value);
                    const half = clamp(h / 2, 1, 4.5);
                    setPtA((p) => [p[0], clamp(half, 0.8, 5.2)]);
                    setPtB((p) => [p[0], clamp(half, 0.8, 5.2)]);
                    setPtC((p) => [p[0], clamp(-half, -4.5, -0.8)]);
                    setPtD((p) => [p[0], clamp(-half, -4.5, -0.8)]);
                  }}
                  aria-label="调整梯形总高度 H"
                  className="w-full accent-accent"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS1Id}>左顶高度 yA</label>
                  <strong className="font-mono num text-accent">{fmtNum(ptA[1], 1)}</strong>
                </div>
                <input
                  id={bfS1Id}
                  type="range"
                  min={0.8}
                  max={5.2}
                  step={0.5}
                  value={ptA[1]}
                  onChange={(e) => setPtA((p) => [p[0], Number(e.target.value)])}
                  aria-label="调整左顶点 A 高度"
                  className="w-full accent-accent"
                />
              </div>
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS2Id}>右顶高度 yB</label>
                  <strong className="font-mono num text-accent">{fmtNum(ptB[1], 1)}</strong>
                </div>
                <input
                  id={bfS2Id}
                  type="range"
                  min={0.8}
                  max={5.2}
                  step={0.5}
                  value={ptB[1]}
                  onChange={(e) => setPtB((p) => [p[0], Number(e.target.value)])}
                  aria-label="调整右顶点 B 高度"
                  className="w-full accent-accent"
                />
              </div>
              <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <div className="flex justify-between text-muted">
                  <label htmlFor={bfS3Id}>下底宽 CD</label>
                  <strong className="font-mono num text-mark">{fmtNum(botWidth, 1)}</strong>
                </div>
                <input
                  id={bfS3Id}
                  type="range"
                  min={2}
                  max={14}
                  step={0.5}
                  value={clamp(botWidth, 2, 14)}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    const cx = clamp((ptD[0] + ptC[0]) / 2, -7.8 + w / 2, 7.8 - w / 2);
                    setPtD([cx - w / 2, ptD[1]]);
                    setPtC([cx + w / 2, ptC[1]]);
                  }}
                  aria-label="调整下底宽度 CD"
                  className="w-full accent-accent"
                />
              </div>
            </div>
          )}

          <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-2xs text-subtle">
              <span>直接拖动 A / B / C / D 四个顶点，观察交点 O 与四块面积乘积</span>
              <span className="font-mono num">
                O({fmtNum(butterfly.O[0], 1)}, {fmtNum(butterfly.O[1], 1)})
              </span>
            </div>
            <Mafs
              height={280}
              pan={false}
              zoom={false}
              preserveAspectRatio="contain"
              viewBox={{ x: [-8.5, 8.5], y: [-5.5, 6.2] }}
            >
              <Coordinates.Cartesian
                subdivisions={false}
                xAxis={false}
                yAxis={false}
              />

              {/* 四个蝴蝶三角形 */}
              <Polygon
                points={[ptA, ptB, butterfly.O]}
                color="var(--accent)"
                fillOpacity={0.22}
                weight={1.8}
              />
              <Polygon
                points={[ptA, ptD, butterfly.O]}
                color="var(--mark)"
                fillOpacity={0.22}
                weight={1.8}
              />
              <Polygon
                points={[ptB, ptC, butterfly.O]}
                color="var(--mark)"
                fillOpacity={0.22}
                weight={1.8}
              />
              <Polygon
                points={[ptD, ptC, butterfly.O]}
                color="var(--warning)"
                fillOpacity={0.26}
                weight={2}
              />

              {/* 对角线 */}
              <Line.Segment
                point1={ptA}
                point2={ptC}
                color="var(--line-strong)"
                weight={1.6}
              />
              <Line.Segment
                point1={ptB}
                point2={ptD}
                color="var(--line-strong)"
                weight={1.6}
              />

              {/* 交点 O */}
              <Point x={butterfly.O[0]} y={butterfly.O[1]} color="var(--ink)" />
              <Text
                x={butterfly.O[0] + 0.35}
                y={butterfly.O[1] + 0.35}
                attach="ne"
                size={10}
                color="var(--ink)"
              >
                O
              </Text>

              {/* 面积标签 */}
              <Text x={butterfly.c1[0]} y={butterfly.c1[1]} size={11} color="var(--accent)">
                {`S₁=${fmtNum(butterfly.s1, 1)}`}
              </Text>
              <Text x={butterfly.c2[0]} y={butterfly.c2[1]} size={11} color="var(--mark)">
                {`S₂=${fmtNum(butterfly.s2, 1)}`}
              </Text>
              <Text x={butterfly.c4[0]} y={butterfly.c4[1]} size={11} color="var(--mark)">
                {`S₄=${fmtNum(butterfly.s4, 1)}`}
              </Text>
              <Text x={butterfly.c3[0]} y={butterfly.c3[1]} size={11} color="var(--warning)">
                {`S₃=${fmtNum(butterfly.s3, 1)}`}
              </Text>

              {/* 顶点标签 */}
              <Text x={ptA[0] - 0.35} y={ptA[1] + 0.35} attach="nw" color="var(--ink)">
                A
              </Text>
              <Text x={ptB[0] + 0.35} y={ptB[1] + 0.35} attach="ne" color="var(--ink)">
                B
              </Text>
              <Text x={ptC[0] + 0.35} y={ptC[1] - 0.35} attach="se" color="var(--ink)">
                C
              </Text>
              <Text x={ptD[0] - 0.35} y={ptD[1] - 0.35} attach="sw" color="var(--ink)">
                D
              </Text>

              {/* 可拖拽顶点 */}
              <MovablePoint
                point={ptA}
                color="var(--accent)"
                constrain={constrainA}
                onMove={moveA}
              />
              <MovablePoint
                point={ptB}
                color="var(--accent)"
                constrain={constrainB}
                onMove={moveB}
              />
              <MovablePoint
                point={ptD}
                color="var(--mark)"
                constrain={constrainD}
                onMove={moveD}
              />
              <MovablePoint
                point={ptC}
                color="var(--mark)"
                constrain={constrainC}
                onMove={moveC}
              />
            </Mafs>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="rounded-control border border-warning/40 bg-warning-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">核心结论（对角乘积恒相等）</p>
              <p className="mt-1 font-mono font-bold num text-ink">
                S₁ × S₃ = {fmtNum(butterfly.s1 * butterfly.s3, 1)} ＝ S₂ × S₄ ={" "}
                <span className="text-warning">
                  {fmtNum(butterfly.s2 * butterfly.s4, 1)}
                </span>
              </p>
              <p className="mt-0.5 font-mono text-2xs num text-muted">
                四块面积：{fmtNum(butterfly.s1, 1)} ∶ {fmtNum(butterfly.s2, 1)} ∶{" "}
                {fmtNum(butterfly.s4, 1)} ∶ {fmtNum(butterfly.s3, 1)}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs leading-5 text-muted">
              <strong className="text-ink">比例证明：</strong>
              等高三角形面积比等于底边比 ⇒{" "}
              <span className="font-mono text-ink">
                AO ∶ OC = S₁ ∶ S₄ = S₂ ∶ S₃
              </span>
              {isTrapezoid
                ? `；梯形中两翼 S₂ = S₄，且上底∶下底 = √S₁∶√S₃ = ${fmtNum(Math.sqrt(butterfly.s1), 2)}∶${fmtNum(Math.sqrt(butterfly.s3), 2)}。`
                : "；任意凸四边形对角积均严格相等！"}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
