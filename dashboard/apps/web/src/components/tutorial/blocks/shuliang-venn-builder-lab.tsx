"use client";

import { useEffect, useId, useRef, useState } from "react";
import rough from "roughjs";
import {
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 6. 三集合容斥韦恩图动态填数器（sl-venn-builder）
// ============================================================================

type VennHighlight = "standard" | "nonstandard";

interface VennPreset {
  label: string;
  onlyA: number;
  onlyB: number;
  onlyC: number;
  onlyAB: number;
  onlyBC: number;
  onlyAC: number;
  abc: number;
  neither: number;
}

const VENN_PRESETS: readonly VennPreset[] = [
  {
    label: "经典标准型示例（I=100）",
    onlyA: 24,
    onlyB: 20,
    onlyC: 18,
    onlyAB: 8,
    onlyBC: 7,
    onlyAC: 6,
    abc: 5,
    neither: 12,
  },
  {
    label: "2025 非标准高频（仅两项=18）",
    onlyA: 30,
    onlyB: 22,
    onlyC: 16,
    onlyAB: 7,
    onlyBC: 6,
    onlyAC: 5,
    abc: 8,
    neither: 6,
  },
  {
    label: "无都不满覆盖（都不=0）",
    onlyA: 15,
    onlyB: 18,
    onlyC: 12,
    onlyAB: 10,
    onlyBC: 8,
    onlyAC: 7,
    abc: 10,
    neither: 0,
  },
];

type SetCount = "two" | "three";
type VennStep = 0 | 1 | 2 | 3;

const VENN_STD_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 3 · 全览",
    caption: "全览各互斥小块与三交中心，点击「播放」或「下一步」逐层看懂为什么标准型要 +1×ABC。",
  },
  {
    badge: "1 / 3 · 加总",
    caption: "先算 A + B + C：只A/只B/只C 算了 1 次；两两交集（斜线黄）算了 2 次；中心 ABC（斜线红）被算了 3 次！",
  },
  {
    badge: "2 / 3 · 减两两",
    caption: "减去 (AB + BC + AC)：两两交集从 ×2 降为 ×1 ✓，但中心 ABC 同时属于 AB、BC、AC，被减掉 3 次变成 ×0（漏算！）。",
  },
  {
    badge: "3 / 3 · 补三交",
    caption: "最后补回 +1×ABC（再加都不）：中心从 ×0 补回 ×1 ✓，全图所有有效区域恰好各算 1 次！",
  },
];

const VENN_NONSTD_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 3 · 全览",
    caption: "非标准型题目给的是「仅两项之和（不含三交中心）」，注意和标准型的差别！",
  },
  {
    badge: "1 / 3 · 加总",
    caption: "先算 A + B + C：仅两项区算了 2 次，中心 ABC 算了 3 次！",
  },
  {
    badge: "2 / 3 · 减仅两项",
    caption: "减去「仅两项」：仅两项区降为 ×1 ✓，但「仅两项」不包含中心 ABC，所以中心依然是 ×3（多算了 2 次！）。",
  },
  {
    badge: "3 / 3 · 减二倍三交",
    caption: "最后必须减去 2×ABC（再加都不）：中心从 ×3 降为 ×1 ✓，全图恰好各算 1 次！",
  },
];

const VENN_TWO_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 2 · 全览",
    caption: "二集合容斥基础：全集 I = 只A + 只B + AB + 都不。",
  },
  {
    badge: "1 / 2 · 加总 A+B",
    caption: "先算 A + B：只A、只B 各算 1 次，中间斜线交集 A∩B 被重复算了 2 次！",
  },
  {
    badge: "2 / 2 · 减交集",
    caption: "减去 1 次 A∩B（再加都不）：交集从 ×2 降为 ×1 ✓，恰好不重不漏！",
  },
];

function badgeStyle(state: "normal" | "x2" | "x3" | "x0" | "ok"): {
  fill: string;
  text: string;
} {
  if (state === "x2") return { fill: "var(--riso-butter)", text: "var(--riso-ink)" };
  if (state === "x3") return { fill: "var(--riso-coral)", text: "var(--riso-ink)" };
  if (state === "x0") return { fill: "var(--negative)", text: "var(--accent-ink)" };
  if (state === "ok") return { fill: "var(--riso-mint)", text: "var(--riso-ink)" };
  return { fill: "var(--surface)", text: "var(--ink)" };
}

export function ShuliangVennBuilderLab() {
  const [setCount, setSetCount] = useState<SetCount>("three");
  const [onlyA, setOnlyA] = useState(24);
  const [onlyB, setOnlyB] = useState(20);
  const [onlyC, setOnlyC] = useState(18);
  const [onlyAB, setOnlyAB] = useState(8);
  const [onlyBC, setOnlyBC] = useState(7);
  const [onlyAC, setOnlyAC] = useState(6);
  const [abc, setAbc] = useState(5);
  const [neither, setNeither] = useState(12);
  const [viewMode, setViewMode] = useState<VennHighlight>("standard");
  const [step, setStep] = useState<VennStep>(0);
  const [playing, setPlaying] = useState(false);

  const roughRef = useRef<SVGSVGElement | null>(null);
  const clipBase = useId();
  const clipTwoA = `${clipBase}-2a`;
  const clipTwoB = `${clipBase}-2b`;
  const clipA = `${clipBase}-a`;
  const clipB = `${clipBase}-b`;
  const clipC = `${clipBase}-c`;

  const maxStep = setCount === "two" ? 2 : 3;
  const safeStep = Math.min(step, maxStep) as VennStep;

  useEffect(() => {
    if (!playing || prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      setStep((prev) => {
        if (prev >= maxStep) {
          setPlaying(false);
          return prev;
        }
        return (prev + 1) as VennStep;
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [playing, step, maxStep]);

  // Rough.js 纸墨手绘轮廓与交集 hachure 斜线填充
  useEffect(() => {
    const svg = roughRef.current;
    if (!svg) return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    svg.appendChild(
      rc.rectangle(10, 10, 360, 245, {
        seed: 500,
        roughness: 0.9,
        stroke: "var(--line-strong)",
        strokeWidth: 1.8,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    const makeHatch = (
      cx: number,
      cy: number,
      d: number,
      fill: string,
      clipIds: string[],
      seed: number,
      angle: number,
      gap = 6,
    ) => {
      const outer = document.createElementNS("http://www.w3.org/2000/svg", "g");
      let current = outer;
      clipIds.forEach((cid, idx) => {
        if (idx === 0) {
          outer.setAttribute("clip-path", `url(#${cid})`);
        } else {
          const inner = document.createElementNS("http://www.w3.org/2000/svg", "g");
          inner.setAttribute("clip-path", `url(#${cid})`);
          current.appendChild(inner);
          current = inner;
        }
      });
      current.appendChild(
        rc.circle(cx, cy, d, {
          seed,
          roughness: 0.9,
          stroke: "none",
          fill,
          fillStyle: "hachure",
          hachureAngle: angle,
          hachureGap: gap,
          fillWeight: 2,
        }),
      );
      return outer;
    };

    if (setCount === "two") {
      // 二集合手绘圈 + 交集斜线
      svg.appendChild(
        rc.circle(146, 134, 146, {
          seed: 511,
          roughness: 1.15,
          stroke: "var(--accent)",
          strokeWidth: 2.1,
          fill: safeStep >= 1 ? "var(--riso-mint)" : "var(--accent-soft)",
          fillStyle: safeStep === 2 ? "hachure" : "solid",
          hachureGap: 12,
          fillWeight: 0.9,
        }),
      );
      svg.appendChild(
        rc.circle(234, 134, 146, {
          seed: 512,
          roughness: 1.15,
          stroke: "var(--mark)",
          strokeWidth: 2.1,
          fill: safeStep >= 1 ? "var(--riso-mint)" : "var(--mark-soft)",
          fillStyle: safeStep === 2 ? "hachure" : "solid",
          hachureGap: 12,
          fillWeight: 0.9,
        }),
      );
      if (safeStep === 1) {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-butter)", [clipTwoA, clipTwoB], 513, -45, 5));
      } else if (safeStep === 2) {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-mint)", [clipTwoA, clipTwoB], 514, 45, 6));
      } else {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-butter)", [clipTwoA, clipTwoB], 515, -45, 8));
      }
      return;
    }

    // 三集合轮廓（圆心 A(190,98), B(148,162), C(232,162)，直径 128）
    const d3 = 128;
    const baseFill =
      safeStep === 3 ? "var(--riso-mint)" : "var(--surface-2)";
    svg.appendChild(
      rc.circle(190, 98, d3, {
        seed: 601,
        roughness: 1.1,
        stroke: "var(--accent)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--accent-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: -45,
        hachureGap: 11,
        fillWeight: 1,
      }),
    );
    svg.appendChild(
      rc.circle(148, 162, d3, {
        seed: 602,
        roughness: 1.1,
        stroke: "var(--mark)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--mark-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: 45,
        hachureGap: 11,
        fillWeight: 1,
      }),
    );
    svg.appendChild(
      rc.circle(232, 162, d3, {
        seed: 603,
        roughness: 1.1,
        stroke: "var(--positive)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--positive-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: 0,
        hachureGap: 12,
        fillWeight: 0.9,
      }),
    );

    // 两两交集精确嵌套裁剪斜线（hachure）
    const pairFill =
      safeStep === 1
        ? "var(--riso-butter)"
        : safeStep >= 2
          ? "var(--riso-mint)"
          : "var(--riso-butter)";
    const pairGap = safeStep === 1 ? 5 : 8;
    svg.appendChild(makeHatch(169, 130, 120, pairFill, [clipA, clipB], 611, -40, pairGap));
    svg.appendChild(makeHatch(211, 130, 120, pairFill, [clipA, clipC], 612, 40, pairGap));
    svg.appendChild(makeHatch(190, 162, 120, pairFill, [clipB, clipC], 613, 0, pairGap));

    // 三交中心精确三重交集裁剪斜线
    const centerFill =
      safeStep === 1
        ? "var(--riso-coral)"
        : safeStep === 2
          ? viewMode === "standard"
            ? "var(--negative)"
            : "var(--riso-coral)"
          : safeStep === 3
            ? "var(--riso-mint)"
            : "var(--riso-coral)";
    svg.appendChild(
      makeHatch(190, 140, 84, centerFill, [clipA, clipB, clipC], 621, 55, safeStep === 0 ? 7 : 4.5),
    );
  }, [setCount, safeStep, viewMode, clipTwoA, clipTwoB, clipA, clipB, clipC]);

  const applyPreset = (p: VennPreset) => {
    setOnlyA(p.onlyA);
    setOnlyB(p.onlyB);
    setOnlyC(p.onlyC);
    setOnlyAB(p.onlyAB);
    setOnlyBC(p.onlyBC);
    setOnlyAC(p.onlyAC);
    setAbc(p.abc);
    setNeither(p.neither);
  };

  const A = onlyA + onlyAB + onlyAC + abc;
  const B = onlyB + onlyAB + onlyBC + abc;
  const C = onlyC + onlyBC + onlyAC + abc;
  const AB = onlyAB + abc;
  const BC = onlyBC + abc;
  const AC = onlyAC + abc;
  const onlyTwo = onlyAB + onlyBC + onlyAC;
  const totalTrue = onlyA + onlyB + onlyC + onlyTwo + abc + neither;
  const totalStd = A + B + C - AB - BC - AC + abc + neither;
  const totalNonStd = A + B + C - onlyTwo - 2 * abc + neither;

  // 二集合映射（复用 onlyA, onlyB, onlyAB, neither）
  const twoA = onlyA + onlyAB;
  const twoB = onlyB + onlyAB;
  const twoTotal = onlyA + onlyB + onlyAB + neither;

  const stepList =
    setCount === "two"
      ? VENN_TWO_STEPS
      : viewMode === "standard"
        ? VENN_STD_STEPS
        : VENN_NONSTD_STEPS;
  const activeStepMeta = stepList[safeStep] ?? stepList[0]!;

  // 各区域当前步骤角标
  const singleLabel = safeStep === 1 ? "×1" : safeStep >= 2 ? "×1✓" : "";
  const singleTone = safeStep === 3 ? "ok" : "normal";
  const pairLabel = safeStep === 1 ? "×2" : safeStep >= 2 ? "×1✓" : "";
  const pairTone = safeStep === 1 ? "x2" : safeStep >= 2 ? "ok" : "normal";
  const centerLabel =
    safeStep === 1
      ? "×3!"
      : safeStep === 2
        ? viewMode === "standard"
          ? "×0 漏!"
          : "×3 多2!"
        : safeStep === 3
          ? "×1✓"
          : "";
  const centerTone =
    safeStep === 1
      ? "x3"
      : safeStep === 2
        ? viewMode === "standard"
          ? "x0"
          : "x3"
        : safeStep === 3
          ? "ok"
          : "normal";

  const handleTogglePlay = () => {
    if (prefersReducedMotion()) {
      setPlaying(false);
      setStep((prev) => ((prev >= maxStep ? 0 : prev + 1) as VennStep));
      return;
    }
    if (safeStep >= maxStep) {
      setStep(0);
      setPlaying(true);
    } else {
      setPlaying((v) => !v);
    }
  };

  return (
    <section
      data-visual-lab="sl-venn-builder"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <CircleDot className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 容斥韦恩图（Rough.js 手绘 + 分步去重高亮）
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSetCount("two");
              setStep(0);
              setPlaying(false);
            }}
            className={cn(
              "min-h-[44px] rounded-control border px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none",
              setCount === "two"
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            二集合基础
          </button>
          {(
            [
              ["standard", "三集合标准型"],
              ["nonstandard", "三集合非标准型"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSetCount("three");
                setViewMode(id);
                setPlaying(false);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none",
                setCount === "three" && viewMode === id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Presets */}
      {setCount === "three" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-2xs text-subtle">场景预设：</span>
          {VENN_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="min-h-[44px] rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-muted hover:border-mark hover:text-ink"
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* 分步去重播控条 */}
      <div className="rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink"
          >
            {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {playing ? "暂停" : "分步演示"}
          </button>
          <button
            type="button"
            aria-label="上一步"
            disabled={safeStep === 0}
            onClick={() => {
              setPlaying(false);
              setStep((prev) => Math.max(0, prev - 1) as VennStep);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="下一步"
            disabled={safeStep >= maxStep}
            onClick={() => {
              setPlaying(false);
              setStep((prev) => Math.min(maxStep, prev + 1) as VennStep);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="重置分步"
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1">
            {stepList.map((s, i) => (
              <button
                key={s.badge}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep(i as VennStep);
                }}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none",
                  safeStep === i
                    ? "border-line-strong bg-riso-mint text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs leading-5 text-ink">
          <span className="mr-1.5 rounded bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            {activeStepMeta.badge}
          </span>
          {activeStepMeta.caption}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Rough.js SVG Venn Diagram */}
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <div className="relative mx-auto aspect-[380/265] w-full max-w-[380px] touch-pan-y">
            {/* 共享 defs：确保 roughSvg 也能引用精确嵌套 clipPath */}
            <svg width="0" height="0" className="absolute" aria-hidden="true">
              <defs>
                <clipPath id={clipTwoA}>
                  <circle cx="146" cy="134" r="73" />
                </clipPath>
                <clipPath id={clipTwoB}>
                  <circle cx="234" cy="134" r="73" />
                </clipPath>
                <clipPath id={clipA}>
                  <circle cx="190" cy="98" r="64" />
                </clipPath>
                <clipPath id={clipB}>
                  <circle cx="148" cy="162" r="64" />
                </clipPath>
                <clipPath id={clipC}>
                  <circle cx="232" cy="162" r="64" />
                </clipPath>
              </defs>
            </svg>
            <svg
              ref={roughRef}
              viewBox="0 0 380 265"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            <svg
              viewBox="0 0 380 265"
              role="img"
              aria-label={setCount === "two" ? "二集合容斥手绘韦恩图" : "三集合容斥手绘韦恩图"}
              className="relative h-full w-full"
            >

              {/* 外框标签 */}
              <text x="24" y="30" fontSize="11.5" fontWeight="700" fill="var(--ink)">
                全集 I = {setCount === "two" ? twoTotal : totalTrue}
              </text>
              <text x="356" y="242" textAnchor="end" fontSize="11" fontWeight="600" fill="var(--subtle)">
                都不 = {neither}
              </text>

              {setCount === "two" ? (
                <g>
                  <text x="112" y="54" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                    A = {twoA}
                  </text>
                  <text x="268" y="54" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                    B = {twoB}
                  </text>
                  {/* 只A */}
                  <rect x="92" y="116" width="44" height="32" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="114" y="131" textAnchor="middle" fontSize="13" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyA}</text>
                  <text x="114" y="143" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只A"}</text>
                  {/* 只B */}
                  <rect x="244" y="116" width="44" height="32" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="266" y="131" textAnchor="middle" fontSize="13" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyB}</text>
                  <text x="266" y="143" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只B"}</text>
                  {/* 交集 AB */}
                  <rect x="164" y="114" width="52" height="38" rx="8" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.6" />
                  <text x="190" y="131" textAnchor="middle" fontSize="14" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAB}</text>
                  <text x="190" y="145" textAnchor="middle" fontSize="10" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "A∩B"}</text>
                </g>
              ) : (
                <g>
                  {/* Set headers */}
                  <text x="190" y="28" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--accent)">
                    A = {A}
                  </text>
                  <text x="58" y="218" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--mark)">
                    B = {B}
                  </text>
                  <text x="322" y="218" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--positive)">
                    C = {C}
                  </text>

                  {/* 只A / 只B / 只C 衬底药丸 */}
                  <rect x="169" y="54" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="190" y="68" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyA}</text>
                  <text x="190" y="80" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只A"}</text>

                  <rect x="102" y="156" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="123" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyB}</text>
                  <text x="123" y="182" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只B"}</text>

                  <rect x="236" y="156" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="257" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyC}</text>
                  <text x="257" y="182" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只C"}</text>

                  {/* 两两交集 */}
                  <rect x="131" y="109" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="151" y="122" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAB}</text>
                  <text x="151" y="132" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅AB"}</text>

                  <rect x="209" y="109" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="229" y="122" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAC}</text>
                  <text x="229" y="132" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅AC"}</text>

                  <rect x="170" y="172" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="190" y="185" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyBC}</text>
                  <text x="190" y="195" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅BC"}</text>

                  {/* 三交中心 */}
                  <circle
                    cx="190"
                    cy="141"
                    r="22"
                    fill={badgeStyle(centerTone).fill}
                    stroke="var(--line-strong)"
                    strokeWidth="2"
                  />
                  <text x="190" y="140" textAnchor="middle" fontSize="12.5" fontWeight="700" fill={badgeStyle(centerTone).text}>
                    {abc}
                  </text>
                  <text x="190" y="153" textAnchor="middle" fontSize="8.8" fontWeight="700" fill={badgeStyle(centerTone).text}>
                    {centerLabel || "ABC"}
                  </text>
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Sliders for key regions */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(setCount === "two"
            ? ([
                ["只 A", onlyA, setOnlyA, 50],
                ["只 B", onlyB, setOnlyB, 50],
                ["交集 A∩B", onlyAB, setOnlyAB, 25],
                ["都不满足", neither, setNeither, 30],
              ] as const)
            : ([
                ["只 A", onlyA, setOnlyA, 50],
                ["只 B", onlyB, setOnlyB, 50],
                ["只 C", onlyC, setOnlyC, 50],
                ["仅 AB", onlyAB, setOnlyAB, 25],
                ["仅 BC", onlyBC, setOnlyBC, 25],
                ["仅 AC", onlyAC, setOnlyAC, 25],
                ["三项 ABC（核心）", abc, setAbc, 25],
                ["都不满足", neither, setNeither, 30],
              ] as const)
          ).map(([label, val, setter, maxVal]) => (
            <label
              key={label}
              className={cn(
                "space-y-1 rounded-control border p-2",
                label.includes("ABC") || label.includes("交集")
                  ? "border-warning/50 bg-warning-soft/30"
                  : "border-line bg-surface-2/60",
              )}
            >
              <span className="flex justify-between text-muted">
                <span>{label}</span>
                <strong className="font-mono num text-ink">{val}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={maxVal}
                step={1}
                value={val}
                onChange={(e) => setter(Number(e.target.value))}
                aria-label={`调整 ${label}`}
                className="min-h-[44px] w-full accent-accent"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Live formula comparison */}
      {setCount === "two" ? (
        <div className="rounded-control border border-line-strong bg-surface-2 p-3 text-xs leading-5">
          <p className="font-semibold text-accent">二集合容斥公式</p>
          <p className="mt-1 font-mono num text-ink">
            I = A + B − A∩B + 都不 = ({twoA} + {twoB}) − {onlyAB} + {neither} ={" "}
            <strong>{twoTotal}</strong>
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs leading-5">
          <div
            className={cn(
              "rounded-control border p-3",
              viewMode === "standard"
                ? "border-accent bg-accent-soft/25"
                : "border-line bg-surface-2/40",
            )}
          >
            <p className="font-semibold text-accent">
              标准型（给两两交 AB={AB}、BC={BC}、AC={AC}）
            </p>
            <p className="mt-1 font-mono num text-ink">
              I = ({A}+{B}+{C}) − ({AB}+{BC}+{AC}) + {abc} + {neither} ={" "}
              <strong>{totalStd}</strong>
            </p>
            <p className="mt-1 text-2xs text-muted">
              中心三项被加 3 次、在两两交里减 3 次 ⇒ 最后必须 <strong>+1×ABC</strong> 补回！
            </p>
          </div>

          <div
            className={cn(
              "rounded-control border p-3",
              viewMode === "nonstandard"
                ? "border-warning bg-warning-soft/35"
                : "border-line bg-surface-2/40",
            )}
          >
            <p className="font-semibold text-warning">
              非标准型（给「仅两项」={onlyTwo}，不含三项！）
            </p>
            <p className="mt-1 font-mono num text-ink">
              I = ({A}+{B}+{C}) − {onlyTwo} − 2×{abc} + {neither} ={" "}
              <strong>{totalNonStd}</strong>
            </p>
            <p className="mt-1 text-2xs text-muted">
              高频死坑：「仅两项」没减过三项，中心三项在 A+B+C 里算了 3 次 ⇒ 必须{" "}
              <strong>−2×ABC</strong>！
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
