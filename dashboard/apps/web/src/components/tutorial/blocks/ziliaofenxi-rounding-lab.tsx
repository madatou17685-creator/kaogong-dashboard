"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import { Gauge } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 2. 截位直除误差实验室（2.3 除法与误差边界 · Rough.js + GSAP 双轨误差数轴标尺）
// ============================================================================

const ROUNDING_PRESETS = [
  { label: "52748 ÷ 56184（近 1 五位除法）", a: 52748, b: 56184 },
  { label: "18362 ÷ 41739（常规五位直除）", a: 18362, b: 41739 },
  { label: "13647 ÷ 78294（小商五位比值）", a: 13647, b: 78294 },
  { label: "743.8 ÷ 1.647（高增速基期）", a: 743.8, b: 1.647 },
  { label: "41862 ÷ 44375（近 1 选项陷阱）", a: 41862, b: 44375 },
] as const;

const GAP_OPTIONS = [1, 2, 3, 5] as const;

const SVG_W = 640;
const SVG_H = 220;
const AXIS_LEFT = 56;
const AXIS_RIGHT = 584;
const AXIS_MID = (AXIS_LEFT + AXIS_RIGHT) / 2;
const AXIS_HALF_SPAN = (AXIS_RIGHT - AXIS_LEFT) / 2;
const AXIS_Y = 112;

function roundSig(val: number, sig: 2 | 3, dir: "nearest" | "up" | "down"): number {
  if (val === 0) return 0;
  const mag = Math.floor(Math.log10(Math.abs(val)));
  const factor = 10 ** (sig - 1 - mag);
  const scaled = val * factor;
  const rounded =
    dir === "up"
      ? Math.ceil(scaled)
      : dir === "down"
        ? Math.floor(scaled)
        : Math.round(scaled);
  return rounded / factor;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtSigned(v: number, digits = 2): string {
  const fixed = v.toFixed(digits);
  if (Number(fixed) === 0) return (0).toFixed(digits);
  return v > 0 ? `+${fixed}` : fixed;
}

function badgeForGap(absErrPct: number, gapPct: number) {
  if (absErrPct <= gapPct * 0.45) {
    return {
      tone: "positive" as const,
      text: "绿灯安全",
      cls: "border-positive/40 bg-positive-soft text-positive",
      varColor: "var(--positive)",
    };
  }
  if (absErrPct <= gapPct * 0.85) {
    return {
      tone: "warning" as const,
      text: "黄灯临界",
      cls: "border-warning/40 bg-warning-soft text-warning",
      varColor: "var(--warning)",
    };
  }
  return {
    tone: "negative" as const,
    text: "红灯会错",
    cls: "border-negative/40 bg-negative-soft text-negative",
    varColor: "var(--negative)",
  };
}

function calcAnchor(
  rawX: number,
  overflow: "left" | "right" | null,
): { textX: number; anchor: "start" | "middle" | "end" } {
  if (overflow === "right") return { textX: AXIS_RIGHT - 10, anchor: "end" };
  if (overflow === "left") return { textX: AXIS_LEFT + 10, anchor: "start" };
  if (rawX > 465) return { textX: rawX - 8, anchor: "end" };
  if (rawX < 175) return { textX: rawX + 8, anchor: "start" };
  return { textX: clamp(rawX, 92, 548), anchor: "middle" };
}

export function ZiliaofenxiRoundingLab() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [sig, setSig] = useState<2 | 3>(2);
  const [mode, setMode] = useState<"nearest" | "same-up" | "opposite">("nearest");
  const [gapPct, setGapPct] = useState<(typeof GAP_OPTIONS)[number]>(2);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGGElement | null>(null);
  const pin3Ref = useRef<SVGGElement | null>(null);
  const pin2Ref = useRef<SVGGElement | null>(null);
  const bar3Ref = useRef<SVGRectElement | null>(null);
  const bar2Ref = useRef<SVGRectElement | null>(null);

  const metrics = useMemo(() => {
    const preset = ROUNDING_PRESETS[presetIdx] ?? ROUNDING_PRESETS[0];
    const exact = preset.a / preset.b;
    const aDir = mode === "nearest" ? "nearest" : "up";
    const bDir = mode === "nearest" ? "nearest" : mode === "same-up" ? "up" : "down";

    const aR2 = roundSig(preset.a, 2, aDir);
    const bR2 = roundSig(preset.b, 2, bDir);
    const est2 = aR2 / bR2;
    const signedErr2Pct = ((est2 - exact) / exact) * 100;
    const absErr2Pct = Math.abs(signedErr2Pct);

    const aR3 = roundSig(preset.a, 3, aDir);
    const bR3 = roundSig(preset.b, 3, bDir);
    const est3 = aR3 / bR3;
    const signedErr3Pct = ((est3 - exact) / exact) * 100;
    const absErr3Pct = Math.abs(signedErr3Pct);

    const aR = sig === 2 ? aR2 : aR3;
    const bR = sig === 2 ? bR2 : bR3;
    const est = sig === 2 ? est2 : est3;
    const signedErrPct = sig === 2 ? signedErr2Pct : signedErr3Pct;
    const relErrPct = Math.abs(signedErrPct);

    const dAPct = ((aR - preset.a) / preset.a) * 100;
    const dBPct = ((bR - preset.b) / preset.b) * 100;
    const firstOrderNetPct = dAPct - dBPct;

    const maxAbsForScale = Math.max(
      gapPct * 1.15,
      Math.min(Math.max(absErr2Pct, absErr3Pct), 8) * 1.2,
    );
    const domainPct = Math.max(4, Math.min(8, Math.ceil(maxAbsForScale)));

    const xOf = (pct: number) =>
      AXIS_MID + (clamp(pct, -domainPct, domainPct) / domainPct) * AXIS_HALF_SPAN;

    const ov2: "left" | "right" | null =
      signedErr2Pct > domainPct
        ? "right"
        : signedErr2Pct < -domainPct
          ? "left"
          : null;
    const ov3: "left" | "right" | null =
      signedErr3Pct > domainPct
        ? "right"
        : signedErr3Pct < -domainPct
          ? "left"
          : null;

    const x2 = xOf(signedErr2Pct);
    const x3 = xOf(signedErr3Pct);

    return {
      preset,
      exact,
      aR,
      bR,
      est,
      est2,
      est3,
      signedErr2Pct,
      absErr2Pct,
      signedErr3Pct,
      absErr3Pct,
      signedErrPct,
      relErrPct,
      dAPct,
      dBPct,
      firstOrderNetPct,
      domainPct,
      x2,
      x3,
      ov2,
      ov3,
      safeHalf: gapPct * 0.45,
      cautionHalf: gapPct * 0.85,
    };
  }, [presetIdx, sig, mode, gapPct]);

  const halfDomain = metrics.domainPct / 2;
  const ticks = useMemo(
    () => [-metrics.domainPct, -halfDomain, 0, halfDomain, metrics.domainPct],
    [metrics.domainPct, halfDomain],
  );

  // Rough.js 纸感双轨误差标尺（全部使用 CSS 变量，暗色切换即时生效）
  useEffect(() => {
    const g = roughRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    const safePxHalf = Math.min(
      AXIS_HALF_SPAN,
      (metrics.safeHalf / metrics.domainPct) * AXIS_HALF_SPAN,
    );
    const cautionPxHalf = Math.min(
      AXIS_HALF_SPAN,
      (metrics.cautionHalf / metrics.domainPct) * AXIS_HALF_SPAN,
    );

    // 黄灯临界带（左右各一段）
    if (cautionPxHalf > safePxHalf + 1) {
      const bandW = cautionPxHalf - safePxHalf;
      g.appendChild(
        rc.rectangle(AXIS_MID - cautionPxHalf, AXIS_Y - 17, bandW, 34, {
          seed: 31,
          roughness: 0.7,
          stroke: "var(--warning)",
          strokeWidth: 1,
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.05,
        }),
      );
      g.appendChild(
        rc.rectangle(AXIS_MID + safePxHalf, AXIS_Y - 17, bandW, 34, {
          seed: 32,
          roughness: 0.7,
          stroke: "var(--warning)",
          strokeWidth: 1,
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.05,
        }),
      );
    }

    // 绿灯安全走廊（中央 ±0.45 * gapPct）
    g.appendChild(
      rc.rectangle(AXIS_MID - safePxHalf, AXIS_Y - 19, safePxHalf * 2, 38, {
        seed: 21,
        roughness: 0.75,
        stroke: "var(--positive)",
        strokeWidth: 1.5,
        fill: "var(--riso-mint)",
        fillStyle: "hachure",
        hachureGap: 6,
        fillWeight: 1.15,
      }),
    );

    // 主水平数轴
    g.appendChild(
      rc.line(AXIS_LEFT, AXIS_Y, AXIS_RIGHT, AXIS_Y, {
        seed: 11,
        roughness: 0.8,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );

    // 0% 精确真值主线
    g.appendChild(
      rc.line(AXIS_MID, 18, AXIS_MID, 206, {
        seed: 12,
        roughness: 0.55,
        stroke: "var(--ink)",
        strokeWidth: 1.8,
      }),
    );

    // 警戒红线边界（±0.85 * gapPct，若位于视域内）
    if (metrics.cautionHalf <= metrics.domainPct) {
      for (const sign of [-1, 1] as const) {
        const bx = AXIS_MID + sign * cautionPxHalf;
        g.appendChild(
          rc.line(bx, AXIS_Y - 26, bx, AXIS_Y + 26, {
            seed: sign === -1 ? 41 : 42,
            roughness: 0.5,
            stroke: "var(--negative)",
            strokeWidth: 1.4,
            strokeLineDash: [4, 3],
          }),
        );
      }
    }

    // 对称去重刻度
    for (const t of ticks) {
      const tx = AXIS_MID + (t / metrics.domainPct) * AXIS_HALF_SPAN;
      if (t !== 0) {
        g.appendChild(
          rc.line(tx, AXIS_Y - 6, tx, AXIS_Y + 6, {
            seed: 50 + Math.round(t * 10),
            roughness: 0.4,
            stroke: "var(--line-strong)",
            strokeWidth: 1.4,
          }),
        );
      }
    }
  }, [metrics.domainPct, metrics.safeHalf, metrics.cautionHalf, ticks]);

  // GSAP 驱动双轨指针与误差跨度条位移（减动效直达无补间）
  useEffect(() => {
    const stage = stageRef.current;
    const pin3 = pin3Ref.current;
    const pin2 = pin2Ref.current;
    const bar3 = bar3Ref.current;
    const bar2 = bar2Ref.current;
    if (!stage || !pin3 || !pin2 || !bar3 || !bar2) return;

    const dx3 = metrics.x3 - AXIS_MID;
    const dx2 = metrics.x2 - AXIS_MID;
    const bar3X = Math.min(AXIS_MID, metrics.x3);
    const bar3W = Math.max(0, Math.abs(dx3));
    const bar2X = Math.min(AXIS_MID, metrics.x2);
    const bar2W = Math.max(0, Math.abs(dx2));

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set(pin3, { x: dx3 });
        gsap.set(pin2, { x: dx2 });
        gsap.set(bar3, { attr: { x: bar3X, width: bar3W } });
        gsap.set(bar2, { attr: { x: bar2X, width: bar2W } });
      } else {
        gsap.to(pin3, { x: dx3, duration: 0.35, ease: "power2.out" });
        gsap.to(pin2, { x: dx2, duration: 0.35, ease: "power2.out" });
        gsap.to(bar3, {
          attr: { x: bar3X, width: bar3W },
          duration: 0.35,
          ease: "power2.out",
        });
        gsap.to(bar2, {
          attr: { x: bar2X, width: bar2W },
          duration: 0.35,
          ease: "power2.out",
        });
      }
    }, stage);

    return () => {
      ctx.revert();
    };
  }, [metrics.x2, metrics.x3]);

  const badge2 = badgeForGap(metrics.absErr2Pct, gapPct);
  const badge3 = badgeForGap(metrics.absErr3Pct, gapPct);
  const activeBadge = sig === 2 ? badge2 : badge3;

  const label3Pos = calcAnchor(metrics.x3, metrics.ov3);
  const label2Pos = calcAnchor(metrics.x2, metrics.ov2);

  const label3Text =
    metrics.ov3 === "right"
      ? `截3位 > +${metrics.domainPct}%（${fmtSigned(metrics.signedErr3Pct, 1)}%）→`
      : metrics.ov3 === "left"
        ? `← 截3位 < −${metrics.domainPct}%（${fmtSigned(metrics.signedErr3Pct, 1)}%）`
        : `截3位 ${fmtSigned(metrics.signedErr3Pct, 2)}%`;

  const label2Text =
    metrics.ov2 === "right"
      ? `截2位 > +${metrics.domainPct}%（${fmtSigned(metrics.signedErr2Pct, 1)}%）→`
      : metrics.ov2 === "left"
        ? `← 截2位 < −${metrics.domainPct}%（${fmtSigned(metrics.signedErr2Pct, 1)}%）`
        : `截2位 ${fmtSigned(metrics.signedErr2Pct, 2)}%`;

  // 分子/分母修约抵消条比例映射
  const maxBarDelta = Math.max(
    4,
    Math.abs(metrics.dAPct),
    Math.abs(metrics.dBPct),
    Math.abs(metrics.firstOrderNetPct),
  );
  const barHalfPct = (v: number) => Math.min(50, (Math.abs(v) / maxBarDelta) * 50);
  const sameDirection =
    metrics.dAPct !== 0 &&
    metrics.dBPct !== 0 &&
    Math.sign(metrics.dAPct) === Math.sign(metrics.dBPct);
  const oppositeDirection =
    metrics.dAPct !== 0 &&
    metrics.dBPct !== 0 &&
    Math.sign(metrics.dAPct) !== Math.sign(metrics.dBPct);

  return (
    <section
      ref={stageRef}
      data-visual-lab="zlx-rounding-lab"
      className="riso-sheet space-y-3 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 截位直除误差数轴实验室
          </h3>
        </div>
        <span className="font-mono text-2xs text-subtle">
          直观对比「真值 vs 截 2 位 vs 截 3 位」与选项间距走廊
        </span>
      </div>

      {/* 预设选择 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="典型除法预设">
        {ROUNDING_PRESETS.map((p, idx) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={presetIdx === idx}
            onClick={() => setPresetIdx(idx)}
            className={cn(
              "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              presetIdx === idx
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* 三组控制项 */}
      <div className="grid gap-2.5 md:grid-cols-3">
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">① 当前重点观察位数</p>
          <div className="flex gap-1.5" role="group" aria-label="截位有效数字">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={sig === n}
                onClick={() => setSig(n)}
                className={cn(
                  "min-h-[44px] flex-1 rounded-control border px-2 py-1.5 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  sig === n
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                截 {n} 位
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">② 分子分母修约方向</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="修约方向">
            {(
              [
                ["nearest", "四舍五入"],
                ["same-up", "同向进位（抵消）"],
                ["opposite", "上进下舍（放大）"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={cn(
                  "min-h-[44px] rounded-control border px-2 py-1 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  mode === id
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <p className="text-2xs font-medium text-subtle">③ 模拟选项相对间距</p>
          <div className="flex gap-1.5" role="group" aria-label="模拟选项间距">
            {GAP_OPTIONS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={gapPct === g}
                onClick={() => setGapPct(g)}
                className={cn(
                  "min-h-[44px] min-w-[44px] flex-1 rounded-control border px-1.5 py-1.5 font-mono text-xs font-semibold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  gapPct === g
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {g}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 双轨 Rough.js + GSAP 误差数轴标尺 */}
      <div className="min-w-0 space-y-2 overflow-hidden rounded-control border-[1.5px] border-line-strong bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
          <span className="font-semibold text-ink">
            相对误差数轴标尺（<span className="num">±{metrics.domainPct}%</span> 视域 · 选项距{" "}
            <span className="font-mono num">{gapPct}%</span>）
          </span>
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <span className="inline-flex items-center gap-1 text-positive">
              <span className="inline-block size-2 rounded-full bg-positive" aria-hidden="true" />
              安全 ≤ ±<span className="font-mono num">{metrics.safeHalf.toFixed(2)}%</span>
            </span>
            <span className="inline-flex items-center gap-1 text-warning">
              <span className="inline-block size-2 rounded-full bg-warning" aria-hidden="true" />
              临界 ≤ ±<span className="font-mono num">{metrics.cautionHalf.toFixed(2)}%</span>
            </span>
            <span className="inline-flex items-center gap-1 text-negative">
              <span className="inline-block size-2 rounded-full bg-negative" aria-hidden="true" />
              红灯越界
            </span>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-control border border-line bg-surface-2/45">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label={`误差数轴标尺：截3位相对误差 ${fmtSigned(metrics.signedErr3Pct)}%（${badge3.text}），截2位相对误差 ${fmtSigned(metrics.signedErr2Pct)}%（${badge2.text}）`}
            className="block h-auto w-full"
          >
            {/* Rough.js 静态背景层（安全带 / 主轴 / 刻度 / 警戒红线） */}
            <g ref={roughRef} />

            {/* 中心真值标题 */}
            <text
              x={AXIS_MID}
              y={14}
              textAnchor="middle"
              fill="var(--ink)"
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-mono)"
            >
              真值 0%
            </text>

            {/* 轨道标签（固定左侧安全区，不与数值碰撞） */}
            <text
              x={14}
              y={56}
              fill={sig === 3 ? "var(--ink)" : "var(--subtle)"}
              fontSize={11}
              fontWeight={sig === 3 ? 700 : 500}
            >
              上轨·3位
            </text>
            <text
              x={14}
              y={170}
              fill={sig === 2 ? "var(--ink)" : "var(--subtle)"}
              fontSize={11}
              fontWeight={sig === 2 ? 700 : 500}
            >
              下轨·2位
            </text>

            {/* 刻度文字 */}
            {ticks.map((t) => {
              const tx = AXIS_MID + (t / metrics.domainPct) * AXIS_HALF_SPAN;
              return (
                <text
                  key={t}
                  x={tx}
                  y={AXIS_Y + 34}
                  textAnchor="middle"
                  fill={t === 0 ? "var(--ink)" : "var(--subtle)"}
                  fontSize={11}
                  fontWeight={t === 0 ? 700 : 500}
                  fontFamily="var(--font-mono)"
                  stroke="var(--surface-2)"
                  strokeWidth={t === 0 ? 5 : 0}
                  strokeLinejoin="round"
                  style={t === 0 ? { paintOrder: "stroke" } : undefined}
                >
                  {t === 0 ? "0%" : `${t > 0 ? "+" : "−"}${Math.abs(t)}%`}
                </text>
              );
            })}

            {/* 上轨误差跨度条（截 3 位） */}
            <rect
              ref={bar3Ref}
              x={AXIS_MID}
              y={58}
              width={0}
              height={10}
              rx={3}
              fill={badge3.varColor}
              fillOpacity={sig === 3 ? 0.55 : 0.3}
            />

            {/* 下轨误差跨度条（截 2 位） */}
            <rect
              ref={bar2Ref}
              x={AXIS_MID}
              y={158}
              width={0}
              height={10}
              rx={3}
              fill={badge2.varColor}
              fillOpacity={sig === 2 ? 0.55 : 0.3}
            />

            {/* 上轨指针（截 3 位） */}
            <g ref={pin3Ref}>
              <line
                x1={AXIS_MID}
                y1={50}
                x2={AXIS_MID}
                y2={AXIS_Y}
                stroke={badge3.varColor}
                strokeWidth={sig === 3 ? 2.6 : 1.8}
                strokeDasharray={metrics.ov3 ? "4 2" : undefined}
              />
              {metrics.ov3 === "right" ? (
                <polygon
                  points={`${AXIS_MID - 6},55 ${AXIS_MID + 6},63 ${AXIS_MID - 6},71`}
                  fill={badge3.varColor}
                />
              ) : metrics.ov3 === "left" ? (
                <polygon
                  points={`${AXIS_MID + 6},55 ${AXIS_MID - 6},63 ${AXIS_MID + 6},71`}
                  fill={badge3.varColor}
                />
              ) : (
                <circle
                  cx={AXIS_MID}
                  cy={63}
                  r={sig === 3 ? 7.5 : 6}
                  fill={badge3.varColor}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* 下轨指针（截 2 位） */}
            <g ref={pin2Ref}>
              <line
                x1={AXIS_MID}
                y1={AXIS_Y}
                x2={AXIS_MID}
                y2={176}
                stroke={badge2.varColor}
                strokeWidth={sig === 2 ? 2.6 : 1.8}
                strokeDasharray={metrics.ov2 ? "4 2" : undefined}
              />
              {metrics.ov2 === "right" ? (
                <polygon
                  points={`${AXIS_MID - 6},155 ${AXIS_MID + 6},163 ${AXIS_MID - 6},171`}
                  fill={badge2.varColor}
                />
              ) : metrics.ov2 === "left" ? (
                <polygon
                  points={`${AXIS_MID + 6},155 ${AXIS_MID - 6},163 ${AXIS_MID + 6},171`}
                  fill={badge2.varColor}
                />
              ) : (
                <circle
                  cx={AXIS_MID}
                  cy={163}
                  r={sig === 2 ? 7.5 : 6}
                  fill={badge2.varColor}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              )}
            </g>

            {/* 截 3 位数值标签（独立上轨，永不与下轨重叠，夹紧在 viewBox 安全区内） */}
            <text
              x={label3Pos.textX}
              y={39}
              textAnchor={label3Pos.anchor}
              fill={badge3.varColor}
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              stroke="var(--surface-2)"
              strokeWidth={5}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke" }}
            >
              {label3Text}
            </text>

            {/* 截 2 位数值标签（独立下轨，边界夹紧 + 箭头指示） */}
            <text
              x={label2Pos.textX}
              y={197}
              textAnchor={label2Pos.anchor}
              fill={badge2.varColor}
              fontSize={12}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              stroke="var(--surface-2)"
              strokeWidth={5}
              strokeLinejoin="round"
              style={{ paintOrder: "stroke" }}
            >
              {label2Text}
            </text>
          </svg>
        </div>

        {/* 分子 / 分母修约方向抵消条 */}
        <div
          aria-live="polite"
          className="rounded-control border border-line bg-surface-2/60 p-2.5 text-xs space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              分子 / 分母修约方向抵消条（当前截 {sig} 位）
            </span>
            <span
              className={cn(
                "rounded border px-2 py-0.5 font-mono text-2xs font-bold num",
                sameDirection
                  ? "border-positive/40 bg-positive-soft text-positive"
                  : oppositeDirection
                    ? "border-negative/40 bg-negative-soft text-negative"
                    : "border-line bg-surface text-muted",
              )}
            >
              {sameDirection
                ? "同号抵消"
                : oppositeDirection
                  ? "异号放大"
                  : "单边/零修约"}
              ：{fmtSigned(metrics.dAPct)}% − ({fmtSigned(metrics.dBPct)}%) ≈{" "}
              {fmtSigned(metrics.firstOrderNetPct)}%
            </span>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-2">
            {/* 分子条 */}
            <div className="space-y-1">
              <div className="flex justify-between font-mono text-2xs num">
                <span className="text-muted">分子 ΔA%</span>
                <span className="font-semibold text-accent">
                  {fmtSigned(metrics.dAPct)}%
                </span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full border border-line bg-surface">
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line-strong"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 bg-accent/80 motion-safe:transition-[left,width] motion-reduce:transition-none"
                  style={{
                    left: metrics.dAPct >= 0 ? "50%" : `${50 - barHalfPct(metrics.dAPct)}%`,
                    width: `${Math.max(metrics.dAPct === 0 ? 0 : 1.5, barHalfPct(metrics.dAPct))}%`,
                  }}
                />
              </div>
            </div>

            {/* 分母条 */}
            <div className="space-y-1">
              <div className="flex justify-between font-mono text-2xs num">
                <span className="text-muted">分母 ΔB%</span>
                <span className="font-semibold text-mark">
                  {fmtSigned(metrics.dBPct)}%
                </span>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full border border-line bg-surface">
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-line-strong"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-y-0 bg-mark/80 motion-safe:transition-[left,width] motion-reduce:transition-none"
                  style={{
                    left: metrics.dBPct >= 0 ? "50%" : `${50 - barHalfPct(metrics.dBPct)}%`,
                    width: `${Math.max(metrics.dBPct === 0 ? 0 : 1.5, barHalfPct(metrics.dBPct))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3 张指标卡（保留并同步双位数对照） */}
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-control border border-line bg-surface-2/40 p-3">
            <p className="text-2xs text-subtle">截 {sig} 位算式</p>
          <p className="mt-1 font-mono text-sm font-semibold num text-ink">
            {metrics.aR} ÷ {metrics.bR} = {metrics.est.toFixed(4)}
          </p>
          <p className="mt-0.5 font-mono text-2xs num text-subtle">
            精确值 {metrics.exact.toFixed(4)}
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface-2/40 p-3">
          <p className="text-2xs text-subtle">
            实际相对误差（<span className={cn("font-semibold", activeBadge.tone === "positive" ? "text-positive" : activeBadge.tone === "warning" ? "text-warning" : "text-negative")}>{activeBadge.text}</span>）
          </p>
          <p
            className={cn(
              "mt-1 font-mono text-lg font-bold num",
              activeBadge.tone === "positive"
                ? "text-positive"
                : activeBadge.tone === "warning"
                  ? "text-warning"
                  : "text-negative",
            )}
          >
            {metrics.relErrPct.toFixed(2)}%
          </p>
          <p className="mt-0.5 font-mono text-2xs num text-subtle">
            {metrics.est >= metrics.exact ? "估算偏大" : "估算偏小"} ｜ 3位 {metrics.absErr3Pct.toFixed(2)}% / 2位 {metrics.absErr2Pct.toFixed(2)}%
          </p>
        </div>

        <div className="space-y-1 rounded-control border border-line bg-surface-2/40 p-3">
          <p className="text-2xs text-subtle">不同选项间距下安全性（截 {sig} 位）</p>
          {[1, 3, 5].map((gap) => {
            const b = badgeForGap(metrics.relErrPct, gap);
            return (
              <div key={gap} className="flex items-center justify-between text-2xs">
                <span className="num text-muted">选项距 {gap}%</span>
                <span className={cn("rounded border px-1.5 py-0.5 font-medium", b.cls)}>
                  {b.text}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-xs leading-5 text-muted">
        结论：除法算式中，分子与分母<strong>同方向放缩</strong>误差互相抵消；<strong>一增一减（上进下舍）</strong>误差直接叠加。选项间距 ≤ 2% 时请切「截 3 位」或直接用「等比放缩」。
      </p>
    </section>
  );
}
