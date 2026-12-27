"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import { AlertTriangle, CheckCircle2, Scale, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 2.3.2 等比放缩「同比例天平」交互沙盒
// 严禁复用同课盲测池原题数字（885/992、154/508、150/973、468/372×358/188、398/289-338/303、724/612-581/598）
// ============================================================================

interface ScalePreset {
  id: string;
  mode: "single" | "diff";
  label: string;
  tag: string;
  a: number;
  b: number;
  targetB: number;
  /** diff 模式下的左边分数（用于演示通分相减） */
  leftA?: number;
  leftB?: number;
  ratioHint: string;
  story: string;
}

const SCALE_PRESETS: readonly ScalePreset[] = [
  {
    id: "single-22pct",
    mode: "single",
    label: "214 ÷ 976 → 分母凑 1000（强烈建议先试错！）",
    tag: "看穿绝对数陷阱",
    a: 214,
    b: 976,
    targetB: 1000,
    ratioHint: "约 0.22 倍（约 1/5 多一点）",
    story: "分母 +24 凑 1000。先点一次「错法：也加 +24」，亲眼看天平怎么瞬间翻车；再切回「等比放缩 +5.3」！",
  },
  {
    id: "single-half",
    mode: "single",
    label: "262 ÷ 516 → 分母凑 500（约一半）",
    tag: "0.5 倍档",
    a: 262,
    b: 516,
    targetB: 500,
    ratioHint: "约 0.5 倍（分子刚好分母一半）",
    story: "分母 −16 凑 500。分子 262 约是分母 516 的一半，所以分子只要同步减一半（−8）变 254/500 = 50.8%！",
  },
  {
    id: "single-near1",
    mode: "single",
    label: "864 ÷ 988 → 分母凑 1000（约 0.9 倍）",
    tag: "接近 1 倍",
    a: 864,
    b: 988,
    targetB: 1000,
    ratioHint: "约 0.88 倍（略小于 1）",
    story: "分母 +12 凑 1000。分子略小于分母，跟着加比 12 略小一丁点的 +10.5，立刻得 874.5/1000 = 87.5%！",
  },
  {
    id: "single-double",
    mode: "single",
    label: "642 ÷ 309 → 分母凑 300（约 2 倍）",
    tag: "大于 1 档",
    a: 642,
    b: 309,
    targetB: 300,
    ratioHint: "约 2.08 倍（约 2 倍）",
    story: "分子大于分母也完全适用！分母 −9 凑 300，分子约是分母的 2 倍，同步减 9×2 = −18 变 624/300 = 2.08！",
  },
  {
    id: "diff-common",
    mode: "diff",
    label: "425/312 − 356/328 → 通分到 312",
    tag: "两分数通分",
    a: 356,
    b: 328,
    targetB: 312,
    leftA: 425,
    leftB: 312,
    ratioHint: "约 1.09 倍（略大于 1）",
    story: "两分数相减只差一点分母：把右边 328 减 16 变成 312，因 356 比 328 略大 1/12，分子同步减 17 变 339，一步减出 86/312！",
  },
];

type StrategyId = "only-denom" | "same-abs" | "proportional" | "custom";

function fmtSigned(v: number, digits = 1): string {
  const fixed = Number(v.toFixed(digits));
  if (fixed === 0) return "0";
  const str = Number.isInteger(fixed) ? String(fixed) : fixed.toFixed(digits);
  return fixed > 0 ? `+${str}` : str;
}

function fmtVal(v: number, isRatioGreaterThan1: boolean): string {
  return isRatioGreaterThan1 ? v.toFixed(3) : `${(v * 100).toFixed(2)}%`;
}

export function ZiliaofenxiRatioScaleLab() {
  const sliderId = useId();
  const [presetIdx, setPresetIdx] = useState(0);
  const [strategy, setStrategy] = useState<StrategyId>("proportional");
  const [customDeltaA, setCustomDeltaA] = useState<number>(5.3);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const roughBaseRef = useRef<SVGGElement | null>(null);
  const beamRef = useRef<SVGGElement | null>(null);

  const preset = SCALE_PRESETS[presetIdx] ?? SCALE_PRESETS[0];
  const deltaB = preset.targetB - preset.b;
  const exactDeltaA = Number((deltaB * (preset.a / preset.b)).toFixed(1));

  const sliderBounds = useMemo(() => {
    const absMax = Math.max(
      12,
      Math.ceil(Math.max(Math.abs(deltaB), Math.abs(exactDeltaA)) * 1.35),
    );
    return { min: -absMax, max: absMax };
  }, [deltaB, exactDeltaA]);

  const activeDeltaA = useMemo(() => {
    if (strategy === "only-denom") return 0;
    if (strategy === "same-abs") return deltaB;
    if (strategy === "proportional") return exactDeltaA;
    return customDeltaA;
  }, [strategy, deltaB, exactDeltaA, customDeltaA]);

  const handlePresetChange = (idx: number) => {
    const next = SCALE_PRESETS[idx] ?? SCALE_PRESETS[0];
    const nextDeltaB = next.targetB - next.b;
    const nextExactDeltaA = Number((nextDeltaB * (next.a / next.b)).toFixed(1));
    setPresetIdx(idx);
    setStrategy("proportional");
    setCustomDeltaA(nextExactDeltaA);
  };

  const handleStrategyClick = (nextStrat: StrategyId) => {
    setStrategy(nextStrat);
    if (nextStrat === "only-denom") setCustomDeltaA(0);
    else if (nextStrat === "same-abs") setCustomDeltaA(deltaB);
    else if (nextStrat === "proportional") setCustomDeltaA(exactDeltaA);
  };

  const metrics = useMemo(() => {
    const exactSingle = preset.a / preset.b;
    const newA = Number((preset.a + activeDeltaA).toFixed(1));
    const estSingle = newA / preset.targetB;
    const signedErrPct = ((estSingle - exactSingle) / exactSingle) * 100;
    const absErrPct = Math.abs(signedErrPct);

    const isGreaterThanOne = exactSingle >= 1.2 && preset.mode === "single";

    // 若为 diff 模式，同步算两分数之差
    const exactDiff =
      preset.mode === "diff" && preset.leftA && preset.leftB
        ? preset.leftA / preset.leftB - exactSingle
        : null;
    const estDiff =
      preset.mode === "diff" && preset.leftA && preset.leftB
        ? (preset.leftA - newA) / preset.targetB
        : null;

    // 相对误差映射到天平倾角（±14 deg 内，左盘=原值、右盘=新值：新值更大则右盘压低/顺时针倾）
    const tiltDeg = Math.max(-14, Math.min(14, signedErrPct * 2.4));

    const status =
      absErrPct <= 0.4
        ? {
            tone: "positive" as const,
            label: "天平稳平 · 误差可忽略",
            badgeCls: "border-positive/40 bg-positive-soft text-positive",
            beamColor: "var(--positive)",
          }
        : absErrPct <= 2.0
          ? {
              tone: "warning" as const,
              label: "略微倾斜 · 近选项会偏",
              badgeCls: "border-warning/40 bg-warning-soft text-warning",
              beamColor: "var(--warning)",
            }
          : {
              tone: "negative" as const,
              label: "严重倾覆 · 直接算错选项！",
              badgeCls: "border-negative/40 bg-negative-soft text-negative",
              beamColor: "var(--negative)",
            };

    const deltaBPct = (deltaB / preset.b) * 100;
    const deltaAPct = (activeDeltaA / preset.a) * 100;

    return {
      exactSingle,
      newA,
      estSingle,
      signedErrPct,
      absErrPct,
      isGreaterThanOne,
      exactDiff,
      estDiff,
      tiltDeg,
      status,
      deltaBPct,
      deltaAPct,
    };
  }, [preset, activeDeltaA, deltaB]);

  // Rough.js 静态天平底座与刻度
  useEffect(() => {
    const g = roughBaseRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    // 底座横条
    g.appendChild(
      rc.line(210, 186, 390, 186, {
        seed: 71,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 2.4,
      }),
    );
    // 中心支点三角
    g.appendChild(
      rc.polygon(
        [
          [300, 110],
          [272, 186],
          [328, 186],
        ],
        {
          seed: 72,
          roughness: 0.75,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
          fill: "var(--riso-butter)",
          fillStyle: "hachure",
          hachureGap: 6,
        },
      ),
    );
    // 水平参考虚线
    g.appendChild(
      rc.line(90, 108, 510, 108, {
        seed: 73,
        roughness: 0.4,
        stroke: "var(--line)",
        strokeWidth: 1.2,
        strokeLineDash: [4, 4],
      }),
    );
  }, []);

  // GSAP 驱动天平旋转（遵守 prefersReducedMotion）
  useEffect(() => {
    const stage = stageRef.current;
    const beam = beamRef.current;
    if (!stage || !beam) return;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion()) {
        gsap.set(beam, {
          rotation: metrics.tiltDeg,
          transformOrigin: "300px 108px",
        });
      } else {
        gsap.to(beam, {
          rotation: metrics.tiltDeg,
          transformOrigin: "300px 108px",
          duration: 0.42,
          ease: "power2.out",
        });
      }
    }, stage);

    return () => {
      ctx.revert();
    };
  }, [metrics.tiltDeg]);

  return (
    <section
      ref={stageRef}
      data-visual-lab="zlx-ratio-scale-lab"
      className="riso-sheet space-y-3.5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Scale className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 等比放缩「同比例天平」交互沙盒
          </h3>
        </div>
        <span className="font-mono text-2xs text-subtle">
          一眼对比「加绝对数翻车」vs「按比例同步缩放纹丝不动」
        </span>
      </div>

      {/* 预设算式 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="等比放缩典型算式">
        {SCALE_PRESETS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={presetIdx === idx}
            onClick={() => handlePresetChange(idx)}
            className={cn(
              "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              presetIdx === idx
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            <span className="font-mono num">{item.label}</span>
          </button>
        ))}
      </div>

      <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
        <span className="font-semibold text-ink">动手实验：</span>
        {preset.story}
      </p>

      {/* 三种放缩策略一键对比 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/45 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">
            ① 分母已锁定变化：
            <span className="font-mono text-accent num">
              {preset.b} → {preset.targetB}（{fmtSigned(deltaB, 0)}，即{" "}
              {fmtSigned(metrics.deltaBPct, 1)}%）
            </span>
            ，选一种分子改法看看天平怎么歪：
          </p>
          <span className="font-mono text-2xs text-muted">
            分子/分母 ≈ <strong className="text-ink">{preset.ratioHint}</strong>
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="分子调整策略对照">
          <button
            type="button"
            aria-pressed={strategy === "only-denom"}
            onClick={() => handleStrategyClick("only-denom")}
            className={cn(
              "min-h-[44px] rounded-control border p-2.5 text-left text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              strategy === "only-denom"
                ? "border-warning bg-warning-soft font-semibold text-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <span className="block font-semibold text-warning">✗ 错法 1：忘改分子</span>
            <span className="mt-0.5 block font-mono text-2xs num">分子 ΔA = 0（只改分母）</span>
          </button>

          <button
            type="button"
            aria-pressed={strategy === "same-abs"}
            onClick={() => handleStrategyClick("same-abs")}
            className={cn(
              "min-h-[44px] rounded-control border p-2.5 text-left text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              strategy === "same-abs"
                ? "border-negative bg-negative-soft font-semibold text-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <span className="block font-semibold text-negative">✗ 错法 2：加减绝对数</span>
            <span className="mt-0.5 block font-mono text-2xs num">
              分子也跟着 {fmtSigned(deltaB, 0)}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={strategy === "proportional"}
            onClick={() => handleStrategyClick("proportional")}
            className={cn(
              "min-h-[44px] rounded-control border p-2.5 text-left text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              strategy === "proportional"
                ? "border-positive bg-positive-soft font-semibold text-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <span className="block font-semibold text-positive">✓ 正解：按比例同向变</span>
            <span className="mt-0.5 block font-mono text-2xs num">
              分子 ΔA = {fmtSigned(exactDeltaA)}（≈ {fmtSigned(metrics.deltaBPct, 1)}%）
            </span>
          </button>
        </div>

        {/* 自由微调滑杆 */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label htmlFor={sliderId} className="text-2xs font-medium text-muted">
            ② 或者自己拖动分子 ΔA 找平：
          </label>
          <input
            id={sliderId}
            type="range"
            min={sliderBounds.min}
            max={sliderBounds.max}
            step={0.5}
            value={activeDeltaA}
            aria-valuetext={`分子变化量 ${fmtSigned(activeDeltaA)}，相对变化 ${fmtSigned(metrics.deltaAPct, 1)}%`}
            onChange={(e) => {
              setStrategy("custom");
              setCustomDeltaA(Number(e.target.value));
            }}
            className="h-10 min-w-[160px] flex-1 cursor-pointer accent-mark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <span className="font-mono text-xs font-bold num text-ink">
            ΔA = {fmtSigned(activeDeltaA)}（{fmtSigned(metrics.deltaAPct, 1)}%）
          </span>
        </div>
      </div>

      {/* Rough.js + GSAP 天平可视化舞台 */}
      <div className="min-w-0 space-y-2.5 overflow-hidden rounded-control border-[1.5px] border-line-strong bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-ink">
            等比天平实时校验（左盘 = 原分数真值，右盘 = 放缩后新分数）
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-2xs font-bold num",
              metrics.status.badgeCls,
            )}
          >
            {metrics.status.tone === "positive" ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-3.5" aria-hidden="true" />
            )}
            {metrics.status.label}
          </span>
        </div>

        <div className="min-w-0 overflow-hidden rounded-control border border-line bg-surface-2/45">
          <svg
            viewBox="0 0 600 205"
            role="img"
            aria-label={`等比放缩天平：原分数 ${preset.a}/${preset.b} 等于 ${fmtVal(metrics.exactSingle, metrics.isGreaterThanOne)}，放缩后 ${metrics.newA}/${preset.targetB} 等于 ${fmtVal(metrics.estSingle, metrics.isGreaterThanOne)}，相对误差 ${fmtSigned(metrics.signedErrPct, 2)}%`}
            className="block h-auto w-full"
          >
            {/* Rough.js 静态支点与水平基准线 */}
            <g ref={roughBaseRef} />

            {/* GSAP 旋转天平横梁组 */}
            <g ref={beamRef}>
              <line
                x1={120}
                y1={108}
                x2={480}
                y2={108}
                stroke={metrics.status.beamColor}
                strokeWidth={5}
                strokeLinecap="round"
              />
              <circle
                cx={300}
                cy={108}
                r={7}
                fill="var(--surface)"
                stroke="var(--line-strong)"
                strokeWidth={2.5}
              />

              {/* 左盘：原分数 */}
              <line
                x1={145}
                y1={108}
                x2={145}
                y2={74}
                stroke="var(--line-strong)"
                strokeWidth={2}
              />
              <rect
                x={62}
                y={22}
                width={166}
                height={54}
                rx={10}
                fill="var(--surface)"
                stroke="var(--line-strong)"
                strokeWidth={2}
              />
              <text
                x={145}
                y={43}
                textAnchor="middle"
                fill="var(--subtle)"
                fontSize={11}
                fontWeight={600}
              >
                原分数（真值）
              </text>
              <text
                x={145}
                y={64}
                textAnchor="middle"
                fill="var(--ink)"
                fontSize={14}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                {preset.a} / {preset.b} = {fmtVal(metrics.exactSingle, metrics.isGreaterThanOne)}
              </text>

              {/* 右盘：放缩后分数 */}
              <line
                x1={455}
                y1={108}
                x2={455}
                y2={74}
                stroke="var(--line-strong)"
                strokeWidth={2}
              />
              <rect
                x={372}
                y={22}
                width={166}
                height={54}
                rx={10}
                fill="var(--surface)"
                stroke={metrics.status.beamColor}
                strokeWidth={2.4}
              />
              <text
                x={455}
                y={43}
                textAnchor="middle"
                fill={metrics.status.beamColor}
                fontSize={11}
                fontWeight={700}
              >
                放缩后新分数
              </text>
              <text
                x={455}
                y={64}
                textAnchor="middle"
                fill="var(--ink)"
                fontSize={14}
                fontWeight={700}
                fontFamily="var(--font-mono)"
              >
                {metrics.newA} / {preset.targetB} ={" "}
                {fmtVal(metrics.estSingle, metrics.isGreaterThanOne)}
              </text>
            </g>

            {/* 底部百分比对比条 */}
            <text
              x={300}
              y={200}
              textAnchor="middle"
              fill="var(--muted)"
              fontSize={11}
              fontFamily="var(--font-mono)"
            >
              分子变化 {fmtSigned(metrics.deltaAPct, 1)}% vs 分母变化{" "}
              {fmtSigned(metrics.deltaBPct, 1)}% ｜ 商相对误差{" "}
              {fmtSigned(metrics.signedErrPct, 2)}%
            </text>
          </svg>
        </div>

        {/* 诊断结论与通分模式联动 */}
        <div
          aria-live="polite"
          className="grid gap-2 sm:grid-cols-2 text-xs"
        >
          <div className="rounded-control border border-line bg-surface-2/50 p-2.5">
            <p className="text-2xs text-subtle">为什么天平现在是这个状态？</p>
            <p className="mt-1 leading-relaxed text-ink">
              {metrics.status.tone === "positive" ? (
                <>
                  分子变化率（<strong className="font-mono num">{fmtSigned(metrics.deltaAPct, 1)}%</strong>）与分母变化率（
                  <strong className="font-mono num">{fmtSigned(metrics.deltaBPct, 1)}%</strong>）几乎一致，就像给糖水按原配方同时加水加糖，商值纹丝不动！
                </>
              ) : strategy === "same-abs" ? (
                <>
                  踩进经典坑！分母变了{" "}
                  <strong className="font-mono num">{fmtSigned(metrics.deltaBPct, 1)}%</strong>，分子跟着加减同一个绝对数却变了{" "}
                  <strong className="font-mono text-negative num">{fmtSigned(metrics.deltaAPct, 1)}%</strong>，比例失衡导致商直接偏离{" "}
                  <strong className="font-mono text-negative num">{fmtSigned(metrics.signedErrPct, 2)}%</strong>！
                </>
              ) : (
                <>
                  分子变化率（<strong className="font-mono num">{fmtSigned(metrics.deltaAPct, 1)}%</strong>）跟不上分母变化率（
                  <strong className="font-mono num">{fmtSigned(metrics.deltaBPct, 1)}%</strong>），造成结果{" "}
                  <strong className="font-mono text-warning num">
                    {metrics.signedErrPct > 0 ? "偏高" : "偏低"} {metrics.absErrPct.toFixed(2)}%
                  </strong>
                  。
                </>
              )}
            </p>
          </div>

          <div className="rounded-control border border-line bg-surface-2/50 p-2.5 flex flex-col justify-between gap-2">
            {preset.mode === "diff" && metrics.exactDiff !== null && metrics.estDiff !== null ? (
              <div>
                <p className="text-2xs text-subtle">通分相减最终结果对照</p>
                <p className="mt-1 font-mono font-bold num text-ink">
                  ({preset.leftA} − {metrics.newA}) / {preset.targetB} ={" "}
                  <span className="text-accent">{(metrics.estDiff * 100).toFixed(2)}%</span>
                </p>
                <p className="mt-0.5 font-mono text-2xs num text-subtle">
                  精确差值 {(metrics.exactDiff * 100).toFixed(2)}%
                </p>
              </div>
            ) : (
              <div>
                <p className="text-2xs text-subtle">考场 2 秒心算配方</p>
                <p className="mt-1 font-mono font-semibold num text-ink">
                  分母 {fmtSigned(deltaB, 0)} × ({preset.ratioHint}) ≈ 分子{" "}
                  <span className="text-positive">{fmtSigned(exactDeltaA)}</span>
                </p>
                <p className="mt-0.5 text-2xs text-muted">
                  哪怕口算把 {fmtSigned(exactDeltaA)} 取整成{" "}
                  <span className="font-mono font-semibold num">
                    {fmtSigned(Math.round(exactDeltaA), 0)}
                  </span>
                  ，误差也远小于 0.1%！
                </p>
              </div>
            )}

            {strategy !== "proportional" ? (
              <button
                type="button"
                onClick={() => handleStrategyClick("proportional")}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-positive/50 bg-positive-soft px-3 py-1.5 text-2xs font-semibold text-positive hover:bg-positive-soft/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                一键对齐等比放缩（ΔA = {fmtSigned(exactDeltaA)}）
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
