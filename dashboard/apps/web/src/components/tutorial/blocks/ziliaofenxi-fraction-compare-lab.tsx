"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Text,
  Vector,
} from "mafs";
import "mafs/core.css";
import gsap from "gsap";
import rough from "roughjs";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";
import "./mafs-risograph.css";

// ============================================================================
// 比值大小比较同源射线与双线淘汰实验室（6.1 专属教具）
// Tab 1: Mafs 第一象限（趋势 · 差分 · 基准线/王者荣耀 三合一 + 盲判试错）
// Tab 2: Rough.js + GSAP 5 年双线收拢淘汰台（亲手点击淘汰 + 趋势终决）
// ============================================================================

type LabTab = "ray" | "double-line";
type BenchmarkKey = "1/2" | "1/3" | "1/4" | "30%" | "10%";
type GuessWinner = "p1" | "p2" | "equal";
type StrategyKey = "reverse" | "benchmark" | "trend" | "diff";

interface BenchmarkDef {
  key: BenchmarkKey;
  label: string;
  shortLabel: string;
  value: number;
  num: number;
  den: number;
}

const BENCHMARKS: readonly BenchmarkDef[] = [
  { key: "1/2", label: "1/2 (50%)", shortLabel: "1/2", value: 0.5, num: 1, den: 2 },
  { key: "1/3", label: "1/3 (33.3%)", shortLabel: "1/3", value: 1 / 3, num: 1, den: 3 },
  { key: "1/4", label: "1/4 (25%)", shortLabel: "1/4", value: 0.25, num: 1, den: 4 },
  { key: "30%", label: "30%", shortLabel: "30%", value: 0.3, num: 3, den: 10 },
  { key: "10%", label: "10%", shortLabel: "10%", value: 0.1, num: 1, den: 10 },
];

interface RayPreset {
  id: string;
  label: string;
  tag: string;
  a1: number;
  b1: number;
  a2: number;
  b2: number;
  benchmark: BenchmarkKey;
  showDiffVector: boolean;
  showBenchmark: boolean;
  story: string;
}

// 全部预设均经全库盲测数值扫描确认零撞题（96/260 已修正 84/260 < 1/3 的笔误）
const RAY_PRESETS: readonly RayPreset[] = [
  {
    id: "bench-cut",
    label: "基准线一刀切",
    tag: "96/260 vs 112/410",
    a1: 96,
    b1: 260,
    a2: 112,
    b2: 410,
    benchmark: "1/3",
    showDiffVector: false,
    showBenchmark: true,
    story: "基准斜线 1/3（33.3%）刚好把两条射线上下隔开：P₁ 在线上方、P₂ 在线下方，零除法一刀分高下。",
  },
  {
    id: "diff-close",
    label: "趋势/差分近距决胜",
    tag: "318/642 vs 376/754",
    a1: 318,
    b1: 642,
    a2: 376,
    b2: 754,
    benchmark: "1/2",
    showDiffVector: true,
    showBenchmark: true,
    story: "两分数都贴近 50% 肉眼难辨。连接 P₁→P₂ 的差分向量 ΔA/ΔB = 58/112（51.8%）斜率更陡，把整体向上拉高 ⇒ 右大。",
  },
  {
    id: "anti-intuition",
    label: "⚠ 反直觉增量大反输坑",
    tag: "145/410 vs 208/650",
    a1: 145,
    b1: 410,
    a2: 208,
    b2: 650,
    benchmark: "1/3",
    showDiffVector: true,
    showBenchmark: true,
    story: "右侧分子足足多 +63，但分母暴涨 +240；连接 P₁→P₂ 的差分斜率仅 26.3%，反而把整体斜率拖到 1/3 以下 ⇒ 左大！",
  },
];

interface YearPoint {
  year: number;
  x: number;
  a: number;
}

interface DoubleLinePreset {
  id: string;
  label: string;
  tag: string;
  story: string;
  series: readonly YearPoint[];
}

// 全部 3 套 5 年序列均满足 A_{t+1} = A_t + X_t 且零盲测撞题
const DOUBLE_LINE_PRESETS: readonly DoubleLinePreset[] = [
  {
    id: "dl-surge",
    label: "后浪反超（留 2 年终决）",
    tag: "2022 逆袭 2019",
    story: "基期蓝线单调上行，先以 2019 年为擂主扫清 2020/2021；2022 年分子大涨张开留存，2023 收拢淘汰，最终 2019 vs 2022 趋势终决。",
    series: [
      { year: 2019, x: 248, a: 1620 },
      { year: 2020, x: 196, a: 1868 },
      { year: 2021, x: 234, a: 2064 },
      { year: 2022, x: 372, a: 2298 },
      { year: 2023, x: 326, a: 2670 },
    ],
  },
  {
    id: "dl-trap",
    label: "⚠ 虚胖反转（早年守擂）",
    tag: "2019 险胜 2022",
    story: "2022 年增量 286 是全场最高，最容易被误当冠军！淘汰收拢年后进入趋势终决：分子只涨 33.6%，远慢于基期涨 47.0%，早年擂主 2019 守擂成功。",
    series: [
      { year: 2019, x: 214, a: 1280 },
      { year: 2020, x: 182, a: 1494 },
      { year: 2021, x: 206, a: 1676 },
      { year: 2022, x: 286, a: 1882 },
      { year: 2023, x: 242, a: 2168 },
    ],
  },
  {
    id: "dl-sweep",
    label: "一战封王（全收拢秒杀）",
    tag: "2019 零除法夺冠",
    story: "2019 年同时坐拥全场最大增量 318 与最小基期 1460，后续 4 年分子全更低、分母全更高，双线全面收拢，零除法一刀封王！",
    series: [
      { year: 2019, x: 318, a: 1460 },
      { year: 2020, x: 262, a: 1778 },
      { year: 2021, x: 296, a: 2040 },
      { year: 2022, x: 244, a: 2336 },
      { year: 2023, x: 274, a: 2580 },
    ],
  },
];

const STRATEGY_LABELS: Record<StrategyKey, string> = {
  reverse: "反向秒杀",
  benchmark: "基准线·王者荣耀",
  trend: "趋势法",
  diff: "差分法",
};

const B_MIN = 40;
const B_MAX = 900;
const A_MIN = 20;
const A_MAX = 500;

const DL_SVG_W = 600;
const DL_SVG_H = 240;
const DL_MAX_STEP = 3;
const DL_NODE_XS = [76, 188, 300, 412, 524] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtPct(ratio: number, digits = 2): string {
  return `${(ratio * 100).toFixed(digits)}%`;
}

function fmtSignedPct(ratio: number, digits = 1): string {
  const pct = ratio * 100;
  if (Math.abs(pct) < 0.05) return "0.0%";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(digits)}%`;
}

function formatKingSplit(a: number, b: number, bench: BenchmarkDef): string {
  const unit = Math.max(10, Math.round(b / (bench.den * 20)) * 10);
  const baseDen = Math.max(bench.den * 10, Math.round(b / unit) * unit);
  const alignedDen = Math.round(baseDen / bench.den) * bench.den;
  const alignedNum = Math.round((alignedDen * bench.num) / bench.den);
  const remA = a - alignedNum;
  const remB = b - alignedDen;
  const signA = remA >= 0 ? "+" : "−";
  const signB = remB >= 0 ? "+" : "−";
  const absA = Math.abs(remA);
  const absB = Math.abs(remB);
  if (remB === 0) {
    const note =
      remA > 0
        ? `分子多 ${absA}，必 > ${bench.shortLabel}`
        : remA < 0
          ? `分子少 ${absA}，必 < ${bench.shortLabel}`
          : `恰好等于 ${bench.shortLabel}`;
    return `(${alignedNum} ${signA} ${absA}) / ${alignedDen}：${note}`;
  }
  if (remB < 0) {
    const compare =
      absA / absB > bench.value ? "少扣过多，整体被拉低" : "少扣偏少，整体被拉高";
    return `(${alignedNum} ${signA} ${absA}) / (${alignedDen} ${signB} ${absB})：扣掉 ${absA}/${absB}（${((absA / absB) * 100).toFixed(1)}%），${compare}`;
  }
  const remRatio = remA / remB;
  return `(${alignedNum} ${signA} ${absA}) / (${alignedDen} ${signB} ${absB})：零头 ${remA}/${remB} = ${(remRatio * 100).toFixed(1)}% ${remRatio > bench.value ? ">" : "<"} ${bench.shortLabel}`;
}

function getNiceStep(span: number): number {
  if (span <= 160) return 40;
  if (span <= 280) return 50;
  if (span <= 520) return 100;
  return 200;
}

export function ZiliaofenxiFractionCompareLab() {
  const [activeTab, setActiveTab] = useState<LabTab>("ray");

  // ── Tab 1: 射线同源台状态 ──
  const [activePresetId, setActivePresetId] = useState<string>(RAY_PRESETS[0].id);
  const [a1, setA1] = useState<number>(RAY_PRESETS[0].a1);
  const [b1, setB1] = useState<number>(RAY_PRESETS[0].b1);
  const [a2, setA2] = useState<number>(RAY_PRESETS[0].a2);
  const [b2, setB2] = useState<number>(RAY_PRESETS[0].b2);
  const [story, setStory] = useState<string>(RAY_PRESETS[0].story);
  const [showDiffVector, setShowDiffVector] = useState<boolean>(RAY_PRESETS[0].showDiffVector);
  const [showBenchmark, setShowBenchmark] = useState<boolean>(RAY_PRESETS[0].showBenchmark);
  const [benchmarkKey, setBenchmarkKey] = useState<BenchmarkKey>(RAY_PRESETS[0].benchmark);

  // 盲判试错模式
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [guessWinner, setGuessWinner] = useState<GuessWinner | null>(null);
  const [guessStrategy, setGuessStrategy] = useState<StrategyKey | null>(null);
  const [revealed, setRevealed] = useState<boolean>(false);

  const a1Id = useId();
  const b1Id = useId();
  const a2Id = useId();
  const b2Id = useId();

  // ── Tab 2: 双线法 5 年淘汰台状态 ──
  const [dlPresetId, setDlPresetId] = useState<string>(DOUBLE_LINE_PRESETS[0].id);
  const [eliminatedYears, setEliminatedYears] = useState<number[]>([]);
  const [dlFeedback, setDlFeedback] = useState<{
    tone: "positive" | "negative" | "info";
    text: string;
  } | null>(null);
  const [dlStep, setDlStep] = useState<number>(0);
  const [dlPlaying, setDlPlaying] = useState<boolean>(false);
  const dlSeekId = useId();

  const dlStageRef = useRef<HTMLDivElement | null>(null);
  const dlRoughRef = useRef<SVGGElement | null>(null);
  const dlPlayheadRef = useRef<{ step: number }>({ step: 0 });
  const dlTweenRef = useRef<gsap.core.Tween | null>(null);
  const dlElimRef = useRef<Set<number>>(new Set());

  const activeBench = useMemo(
    () => BENCHMARKS.find((b) => b.key === benchmarkKey) ?? BENCHMARKS[0],
    [benchmarkKey],
  );

  const showRayAnswers = !blindMode || revealed;

  // ── Tab 1 几何与三招数学计算 ──
  const rayAnalysis = useMemo(() => {
    const r1 = a1 / b1;
    const r2 = a2 / b2;
    const diffEps = 0.0005;
    const winner: GuessWinner =
      Math.abs(r1 - r2) < diffEps ? "equal" : r1 > r2 ? "p1" : "p2";

    // 是否反向（一大一小直接秒杀）
    const p1Dominates = a1 >= a2 && b1 <= b2 && (a1 > a2 || b1 < b2);
    const p2Dominates = a2 >= a1 && b2 <= b1 && (a2 > a1 || b2 < b1);
    const isReverse = p1Dominates || p2Dominates;

    // 基准线是否切割
    const currentCuts =
      (r1 >= activeBench.value && r2 < activeBench.value) ||
      (r2 >= activeBench.value && r1 < activeBench.value);
    const cuttingBench = BENCHMARKS.find(
      (b) => (r1 >= b.value && r2 < b.value) || (r2 >= b.value && r1 < b.value),
    );

    // 大小分数与差分数（同向且不全相等）
    const p1IsBig = a1 >= a2 && b1 >= b2 && !isReverse && !(a1 === a2 && b1 === b2);
    const p2IsBig = a2 >= a1 && b2 >= b1 && !isReverse && !(a1 === a2 && b1 === b2);
    const hasSameDirDiff = (p1IsBig || p2IsBig) && a1 !== a2 && b1 !== b2;

    const small = p1IsBig
      ? { label: "P₂", a: a2, b: b2, r: r2 }
      : { label: "P₁", a: a1, b: b1, r: r1 };
    const big = p1IsBig
      ? { label: "P₁", a: a1, b: b1, r: r1 }
      : { label: "P₂", a: a2, b: b2, r: r2 };

    const dA = big.a - small.a;
    const dB = big.b - small.b;
    const diffSlope = hasSameDirDiff ? dA / dB : null;
    const diffLifts = diffSlope !== null ? diffSlope > small.r : false;

    const numGrowth = small.a > 0 ? dA / small.a : 0;
    const denGrowth = small.b > 0 ? dB / small.b : 0;

    // 最省力招式自动推荐
    let recommended: StrategyKey = "trend";
    let recommendReason = "两分数同向且增速差明显，趋势法直接对比 ΔA/A 与 ΔB/B 最快。";
    if (isReverse) {
      recommended = "reverse";
      recommendReason = "一侧分子更大且分母更小（反向），无需任何计算直接秒杀！";
    } else if (currentCuts || cuttingBench) {
      const cutLabel = currentCuts ? activeBench.shortLabel : cuttingBench!.shortLabel;
      recommended = "benchmark";
      recommendReason = `基准线 ${cutLabel} 恰好把两条射线上下隔开，王者荣耀/基准线一刀切最省力！`;
    } else if (hasSameDirDiff && Math.abs(r1 - r2) <= 0.03) {
      recommended = "diff";
      recommendReason = "两分数极为接近且无整分数隔开，差分向量 ΔA/ΔB 替代大分数一眼定方向！";
    }

    // 自适应第一象限视域（保证原点可见且留充足边距）
    const maxB = Math.max(b1, b2, 260);
    const maxA = Math.max(a1, a2, 120);
    const xMax = clamp(Math.ceil((maxB * 1.18) / 50) * 50, 320, 1060);
    const yMax = clamp(Math.ceil((maxA * 1.24) / 40) * 40, 160, 620);
    const xMin = -Math.round(xMax * 0.07);
    const yMin = -Math.round(yMax * 0.11);

    // 基准线终点裁剪到第一象限安全区
    const benchXEnd = Math.min(xMax * 0.94, (yMax * 0.9) / activeBench.value);
    const benchYEnd = benchXEnd * activeBench.value;

    // 标签防碰撞与边缘夹紧
    const normDist = Math.hypot((b1 - b2) / xMax, (a1 - a2) / yMax);
    const crowded = normDist < 0.22;
    const p1Higher = a1 >= a2;
    const clampLabelX = (x: number) => clamp(x, xMax * 0.09, xMax * 0.87);
    const clampLabelY = (y: number) => clamp(y, yMax * 0.08, yMax * 0.9);
    const p1LabelPos: [number, number] = [
      clampLabelX(b1),
      clampLabelY(a1 + (crowded ? (p1Higher ? yMax * 0.095 : -yMax * 0.095) : yMax * 0.065)),
    ];
    const p2LabelPos: [number, number] = [
      clampLabelX(b2),
      clampLabelY(a2 + (crowded ? (p1Higher ? -yMax * 0.095 : yMax * 0.095) : yMax * 0.065)),
    ];

    return {
      r1,
      r2,
      winner,
      isReverse,
      currentCuts,
      cuttingBench,
      hasSameDirDiff,
      small,
      big,
      dA,
      dB,
      diffSlope,
      diffLifts,
      numGrowth,
      denGrowth,
      recommended,
      recommendReason,
      xMin,
      xMax,
      yMin,
      yMax,
      xTickStep: getNiceStep(xMax),
      yTickStep: getNiceStep(yMax),
      benchXEnd,
      benchYEnd,
      p1LabelPos,
      p2LabelPos,
      kingP1: formatKingSplit(a1, b1, activeBench),
      kingP2: formatKingSplit(a2, b2, activeBench),
    };
  }, [a1, b1, a2, b2, activeBench]);

  // ── Tab 2 双线法数据与收拢关系分析 ──
  const dlData = useMemo(() => {
    const preset =
      DOUBLE_LINE_PRESETS.find((p) => p.id === dlPresetId) ?? DOUBLE_LINE_PRESETS[0];
    const items = preset.series.map((pt, idx) => {
      let killer: YearPoint | null = null;
      for (let j = 0; j < idx; j += 1) {
        const earlier = preset.series[j];
        if (earlier.x >= pt.x && earlier.a < pt.a) {
          if (!killer || earlier.x > killer.x) {
            killer = earlier;
          }
        }
      }
      return {
        ...pt,
        idx,
        rate: pt.x / pt.a,
        killer,
        isConverge: killer !== null,
      };
    });

    const convergeYears = items.filter((i) => i.isConverge).map((i) => i.year);
    const survivors = items.filter((i) => !i.isConverge);
    let champion = items[0];
    for (const it of items) {
      if (it.rate > champion.rate) champion = it;
    }

    // 坐标映射（上轨增量 X，下轨基期 A）
    const xs = items.map((i) => i.x);
    const xMinVal = Math.min(...xs);
    const xMaxVal = Math.max(...xs);
    const xPad = Math.max(18, (xMaxVal - xMinVal) * 0.2);

    const as = items.map((i) => i.a);
    const aMinVal = Math.min(...as);
    const aMaxVal = Math.max(...as);
    const aPad = Math.max(120, (aMaxVal - aMinVal) * 0.14);

    const mapped = items.map((it, idx) => {
      const cx = DL_NODE_XS[idx] ?? 76 + idx * 112;
      const xNorm =
        (it.x - (xMinVal - xPad)) / Math.max(1, xMaxVal + xPad - (xMinVal - xPad));
      const aNorm =
        (it.a - (aMinVal - aPad)) / Math.max(1, aMaxVal + aPad - (aMinVal - aPad));
      // 上轨 y: 102(底) .. 38(顶)
      const yX = Math.round(102 - xNorm * 62);
      // 下轨 y: 204(底) .. 144(顶)
      const yA = Math.round(204 - aNorm * 56);
      return { ...it, cx, yX, yA };
    });

    // 趋势终决信息（幸存 2 年）
    const duel =
      survivors.length >= 2
        ? {
            left: survivors[0],
            right: survivors[survivors.length - 1],
            dxPct:
              (survivors[survivors.length - 1].x - survivors[0].x) / survivors[0].x,
            daPct:
              (survivors[survivors.length - 1].a - survivors[0].a) / survivors[0].a,
          }
        : null;

    return {
      preset,
      items: mapped,
      convergeYears,
      survivors,
      champion,
      duel,
    };
  }, [dlPresetId]);

  const allConvergeEliminated = useMemo(
    () => dlData.convergeYears.every((y) => eliminatedYears.includes(y)),
    [dlData.convergeYears, eliminatedYears],
  );

  // ── Tab 2 步骤说明 ──
  const dlStepMetas = useMemo(() => {
    const firstYr = dlData.items[0]?.year ?? 2019;
    const convText = dlData.convergeYears.join("、");
    return [
      {
        badge: "0 / 3 · 双轨铺开",
        caption: "上轨红线画分子（增量 X），下轨青线画分母（基期 A）。基期蓝线单调上行，只看增量谁能守住或向上冲。",
      },
      {
        badge: "1 / 3 · 锁定早年擂主",
        caption: `先以 ${firstYr} 年（X=${dlData.items[0]?.x}, A=${dlData.items[0]?.a}）为擂主；后续任何增量 ≤ 它且基期更高的年份都会双线收拢。`,
      },
      {
        badge: "2 / 3 · 扫清收拢年",
        caption: `${convText} 年相对更早擂主呈现「红平/降 + 蓝升」收拢形态，可直接淘汰（已淘汰 ${eliminatedYears.length}/${dlData.convergeYears.length} 个）。`,
      },
      {
        badge: "3 / 3 · 幸存者终局对决",
        caption:
          dlData.duel === null
            ? `仅 ${dlData.champion.year} 年幸存，零除法直接夺冠（${fmtPct(dlData.champion.rate)}）！`
            : `幸存 ${dlData.duel.left.year} 与 ${dlData.duel.right.year} 趋势终决：分子 ${fmtSignedPct(dlData.duel.dxPct)} vs 分母 ${fmtSignedPct(dlData.duel.daPct)} ⇒ ${dlData.champion.year} 年夺冠！`,
      },
    ];
  }, [dlData, eliminatedYears.length]);

  // ── Rough.js 绘制 Tab 2 双轨纸感折线 ──
  useEffect(() => {
    if (activeTab !== "double-line") return;
    const g = dlRoughRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    // 分隔虚线
    g.appendChild(
      rc.line(30, 122, 570, 122, {
        seed: 5,
        roughness: 0.65,
        stroke: "var(--line)",
        strokeWidth: 1.2,
        strokeLineDash: [6, 5],
      }),
    );

    // 上轨折线：增量 X
    const xPts: Array<[number, number]> = dlData.items.map((it) => [it.cx, it.yX]);
    g.appendChild(
      rc.linearPath(xPts, {
        seed: 13,
        roughness: 0.75,
        stroke: "var(--accent)",
        strokeWidth: 2.4,
      }),
    );

    // 下轨折线：基期 A
    const aPts: Array<[number, number]> = dlData.items.map((it) => [it.cx, it.yA]);
    g.appendChild(
      rc.linearPath(aPts, {
        seed: 29,
        roughness: 0.75,
        stroke: "var(--mark)",
        strokeWidth: 2.4,
      }),
    );
  }, [activeTab, dlData]);

  // ── GSAP 管理 Tab 2 步骤淡入/淡出与自动播控 ──
  useEffect(() => {
    if (activeTab !== "double-line") return;
    const root = dlStageRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const reduced = prefersReducedMotion();
      const applyOp = (selector: string, opacity: number) => {
        if (reduced) {
          gsap.set(selector, { opacity });
        } else {
          gsap.to(selector, {
            opacity,
            duration: 0.28,
            ease: "power2.out",
            overwrite: true,
          });
        }
      };

      applyOp('[data-dl-layer="anchor"]', dlStep >= 1 ? 1 : 0);
      applyOp('[data-dl-layer="converge-mark"]', dlStep >= 2 ? 1 : 0);
      applyOp('[data-dl-layer="final"]', dlStep >= 3 ? 1 : 0);

      for (const it of dlData.items) {
        const isOut =
          eliminatedYears.includes(it.year) || (dlStep >= 2 && it.isConverge);
        applyOp(`[data-dl-node="${it.year}"]`, isOut ? 0.3 : 1);
      }
    }, root);

    return () => {
      ctx.revert();
    };
  }, [activeTab, dlStep, eliminatedYears, dlData.items]);

  // 自动播放时间线（减动效开启时禁止连续循环；播放按钮已拦截减动效，这里再兜底跳过）
  useEffect(() => {
    if (!dlPlaying || activeTab !== "double-line") return;
    if (prefersReducedMotion()) return;

    dlPlayheadRef.current.step = dlStep;
    const remaining = Math.max(0.2, DL_MAX_STEP - dlStep);
    const tween = gsap.to(dlPlayheadRef.current, {
      step: DL_MAX_STEP,
      duration: remaining * 1.15,
      ease: "none",
      onUpdate: () => {
        const snapped = Math.min(DL_MAX_STEP, Math.round(dlPlayheadRef.current.step));
        setDlStep((prev) => (prev === snapped ? prev : snapped));
      },
      onComplete: () => {
        setDlStep(DL_MAX_STEP);
        setDlPlaying(false);
      },
    });
    dlTweenRef.current = tween;

    return () => {
      tween.kill();
      dlTweenRef.current = null;
    };
  }, [dlPlaying, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── 交互处理函数 ──
  const resetBlindGuess = () => {
    setGuessWinner(null);
    setGuessStrategy(null);
    setRevealed(false);
  };

  const applyRayPreset = (preset: RayPreset) => {
    setActivePresetId(preset.id);
    setA1(preset.a1);
    setB1(preset.b1);
    setA2(preset.a2);
    setB2(preset.b2);
    setBenchmarkKey(preset.benchmark);
    setShowDiffVector(preset.showDiffVector);
    setShowBenchmark(preset.showBenchmark);
    setStory(preset.story);
    resetBlindGuess();
  };

  const updatePoint = (
    which: "p1" | "p2",
    nextA: number,
    nextB: number,
  ) => {
    const safeA = clamp(Math.round(nextA), A_MIN, A_MAX);
    const safeB = clamp(Math.round(nextB), B_MIN, B_MAX);
    if (which === "p1") {
      setA1(safeA);
      setB1(safeB);
    } else {
      setA2(safeA);
      setB2(safeB);
    }
    setActivePresetId("");
    resetBlindGuess();
  };

  const handleToggleBlind = () => {
    setBlindMode((prev) => !prev);
    resetBlindGuess();
  };

  const applyDlPreset = (preset: DoubleLinePreset) => {
    dlTweenRef.current?.kill();
    setDlPlaying(false);
    setDlPresetId(preset.id);
    dlElimRef.current = new Set();
    setEliminatedYears([]);
    setDlFeedback(null);
    setDlStep(0);
    dlPlayheadRef.current.step = 0;
  };

  const handleEliminateYear = (year: number) => {
    const item = dlData.items.find((i) => i.year === year);
    if (!item) return;

    if (dlElimRef.current.has(year)) {
      setDlFeedback({
        tone: "info",
        text: `${year} 年已淘汰（相对 ${item.killer?.year ?? ""} 年收拢）。可继续淘汰剩余年份或点击「重播」再练。`,
      });
      return;
    }

    if (!item.isConverge) {
      const isChamp = year === dlData.champion.year;
      setDlFeedback({
        tone: "negative",
        text: isChamp
          ? `误杀真冠军！${year} 年（${item.x}/${item.a} = ${fmtPct(item.rate)}）是全场增速最高，绝不能被淘汰！`
          : `不可淘汰！${year} 年分子（${item.x}）高于更早所有年份，双线向上张开，必须保留进终局趋势对决。`,
      });
      return;
    }

    dlElimRef.current.add(year);
    const nextElim = Array.from(dlElimRef.current);
    setEliminatedYears(nextElim);
    const allDone = dlData.convergeYears.every((y) => dlElimRef.current.has(y));
    if (allDone) {
      setDlPlaying(false);
      setDlStep(DL_MAX_STEP);
      dlPlayheadRef.current.step = DL_MAX_STEP;
      setDlFeedback({
        tone: "positive",
        text: `全部 ${dlData.convergeYears.length} 个收拢年已扫清！已自动推进至终局：${dlData.duel === null ? `${dlData.champion.year} 年零除法直接夺冠！` : `对比幸存 ${dlData.duel.left.year} 与 ${dlData.duel.right.year}，${dlData.champion.year} 年胜出！`}`,
      });
    } else {
      setDlStep((prev) => (prev < 2 ? 2 : prev));
      setDlFeedback({
        tone: "positive",
        text: `精准淘汰 ${year} 年！${item.killer?.year} 年以更大增量（${item.killer?.x} ≥ ${item.x}）和更小基期（${item.killer?.a} < ${item.a}）双向压制。`,
      });
    }
  };

  const handleDlSeek = (next: number) => {
    dlTweenRef.current?.kill();
    setDlPlaying(false);
    const clamped = clamp(Math.round(next), 0, DL_MAX_STEP);
    setDlStep(clamped);
    dlPlayheadRef.current.step = clamped;
  };

  const handleDlPlayToggle = () => {
    if (prefersReducedMotion()) {
      // 减动效模式：禁用自动播放循环，单次点击直接离散推进至下一步
      handleDlSeek(dlStep >= DL_MAX_STEP ? 0 : dlStep + 1);
      return;
    }
    if (dlPlaying) {
      dlTweenRef.current?.kill();
      setDlPlaying(false);
      return;
    }
    if (dlStep >= DL_MAX_STEP) {
      setDlStep(0);
      dlPlayheadRef.current.step = 0;
    }
    setDlPlaying(true);
  };

  const handleDlReplay = () => {
    dlTweenRef.current?.kill();
    setDlPlaying(false);
    dlElimRef.current = new Set();
    setEliminatedYears([]);
    setDlFeedback(null);
    setDlStep(0);
    dlPlayheadRef.current.step = 0;
  };

  const winnerText =
    rayAnalysis.winner === "equal"
      ? "P₁ = P₂（斜率相等）"
      : rayAnalysis.winner === "p1"
        ? `P₁ 更大（高出 ${Math.abs((rayAnalysis.r1 - rayAnalysis.r2) * 100).toFixed(2)}pp）`
        : `P₂ 更大（高出 ${Math.abs((rayAnalysis.r2 - rayAnalysis.r1) * 100).toFixed(2)}pp）`;

  const currentDlMeta = dlStepMetas[dlStep] ?? dlStepMetas[0];

  return (
    <section
      data-visual-lab="zlx-fraction-compare-lab"
      className="riso-sheet space-y-4 p-4"
    >
      {/* 标题与双 Tab 主导航 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <Compass className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            交互教具 · 比值大小比较同源射线与双线淘汰实验室
          </h3>
        </div>
        <div
          role="tablist"
          aria-label="比值比较教具模式切换"
          className="inline-flex flex-wrap gap-1 rounded-control border border-line-strong bg-surface-2 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ray"}
            onClick={() => {
              setDlPlaying(false);
              setActiveTab("ray");
            }}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              activeTab === "ray"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <TrendingUp className="size-3.5 shrink-0" aria-hidden="true" />
            射线同源台（趋势·差分·基准线）
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "double-line"}
            onClick={() => setActiveTab("double-line")}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              activeTab === "double-line"
                ? "bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <Layers className="size-3.5 shrink-0" aria-hidden="true" />
            双线法 5 年淘汰台
          </button>
        </div>
      </div>

      {activeTab === "ray" ? (
        <div className="space-y-3.5">
          {/* 3 套原创无剧透预设 + 盲判开关 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="典型比值比较预设">
              {RAY_PRESETS.map((p) => {
                const active = activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => applyRayPreset(p)}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2.5 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? p.id === "anti-intuition"
                          ? "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    <span>{p.label}</span>
                    <span className="ml-1 font-mono font-normal num opacity-85">
                      {p.tag}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={blindMode}
              onClick={handleToggleBlind}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                blindMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {blindMode ? (
                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              {blindMode ? "退出盲判模式" : "盲判试错模式"}
            </button>
          </div>

          <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
            <strong className="text-accent">几何同源直觉：</strong>
            {blindMode && !revealed
              ? "已隐藏商值与斜率差！观察两条从原点出发的射线陡缓，先猜谁更大与首选招式，再点揭晓。"
              : story}
          </p>

          {/* 图层开关 + 5 档基准线胶囊 */}
          <div className="flex flex-wrap items-center gap-2 text-2xs">
            <button
              type="button"
              aria-pressed={showDiffVector}
              onClick={() => setShowDiffVector((v) => !v)}
              className={cn(
                "min-h-[44px] rounded-control border px-3 py-1.5 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                showDiffVector
                  ? "border-positive bg-positive-soft text-positive"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              叠显差分向量 ΔA/ΔB
            </button>

            <button
              type="button"
              aria-pressed={showBenchmark}
              onClick={() => setShowBenchmark((v) => !v)}
              className={cn(
                "min-h-[44px] rounded-control border px-3 py-1.5 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                showBenchmark
                  ? "border-warning bg-warning-soft text-warning"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              叠显基准/王者荣耀斜线
            </button>

            {showBenchmark ? (
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="基准斜率档位"
              >
                {BENCHMARKS.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    aria-pressed={benchmarkKey === b.key}
                    onClick={() => setBenchmarkKey(b.key)}
                    className={cn(
                      "min-h-[44px] min-w-[44px] rounded-control border px-2.5 py-1 font-mono font-semibold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      benchmarkKey === b.key
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Mafs 第一象限画布 */}
          <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
              <span className="text-subtle">
                拖动红点 P₁ 与绿点 P₂：斜率 A/B 越陡，比值越大（横轴分母 B，纵轴分子 A）
              </span>
              <span className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono num text-muted">
                P₁({b1},{a1}) · P₂({b2},{a2})
              </span>
            </div>

            <Mafs
              height={250}
              pan={false}
              zoom={false}
              preserveAspectRatio={false}
              viewBox={{
                x: [rayAnalysis.xMin, rayAnalysis.xMax],
                y: [rayAnalysis.yMin, rayAnalysis.yMax],
              }}
            >
              <Coordinates.Cartesian
                subdivisions={false}
                xAxis={{ lines: rayAnalysis.xTickStep, labels: (n) => (n >= 0 ? String(n) : "") }}
                yAxis={{ lines: rayAnalysis.yTickStep, labels: (n) => (n >= 0 ? String(n) : "") }}
              />

              {/* 基准 / 王者荣耀斜线 */}
              {showBenchmark ? (
                <>
                  <Line.Segment
                    point1={[0, 0]}
                    point2={[rayAnalysis.benchXEnd, rayAnalysis.benchYEnd]}
                    color="var(--warning)"
                    style="dashed"
                    weight={2}
                  />
                  <Text
                    x={Math.max(rayAnalysis.xMax * 0.14, rayAnalysis.benchXEnd * 0.88)}
                    y={Math.min(rayAnalysis.yMax * 0.9, rayAnalysis.benchYEnd * 0.92 + rayAnalysis.yMax * 0.05)}
                    size={10}
                    color="var(--warning)"
                  >
                    {`基准 ${activeBench.shortLabel}`}
                  </Text>
                </>
              ) : null}

              {/* 原点射线 P1 / P2 */}
              <Line.Segment
                point1={[0, 0]}
                point2={[b1, a1]}
                color="var(--accent)"
                weight={2.8}
              />
              <Line.Segment
                point1={[0, 0]}
                point2={[b2, a2]}
                color="var(--mark)"
                weight={2.8}
              />

              {/* 差分向量 P小 → P大 */}
              {showDiffVector && rayAnalysis.hasSameDirDiff ? (
                <>
                  <Vector
                    tail={[rayAnalysis.small.b, rayAnalysis.small.a]}
                    tip={[rayAnalysis.big.b, rayAnalysis.big.a]}
                    color={
                      showRayAnswers
                        ? rayAnalysis.diffLifts
                          ? "var(--positive)"
                          : "var(--negative)"
                        : "var(--muted)"
                    }
                    weight={2.2}
                    style="dashed"
                  />
                  {showRayAnswers && rayAnalysis.diffSlope !== null ? (
                    <Text
                      x={
                        clamp(
                          (rayAnalysis.small.b + rayAnalysis.big.b) / 2,
                          rayAnalysis.xMax * 0.12,
                          rayAnalysis.xMax * 0.84,
                        )
                      }
                      y={
                        clamp(
                          (rayAnalysis.small.a + rayAnalysis.big.a) / 2 +
                            rayAnalysis.yMax * 0.06,
                          rayAnalysis.yMax * 0.1,
                          rayAnalysis.yMax * 0.9,
                        )
                      }
                      size={10}
                      color={
                        rayAnalysis.diffLifts ? "var(--positive)" : "var(--negative)"
                      }
                    >
                      {`Δ ${rayAnalysis.dA}/${rayAnalysis.dB}`}
                    </Text>
                  ) : null}
                </>
              ) : null}

              {/* 夹紧防碰撞坐标标签 */}
              <Text
                x={rayAnalysis.p1LabelPos[0]}
                y={rayAnalysis.p1LabelPos[1]}
                size={10}
                color="var(--accent)"
              >
                {showRayAnswers
                  ? `P₁ ${fmtPct(rayAnalysis.r1, 1)}`
                  : `P₁(${b1},${a1})`}
              </Text>
              <Text
                x={rayAnalysis.p2LabelPos[0]}
                y={rayAnalysis.p2LabelPos[1]}
                size={10}
                color="var(--mark)"
              >
                {showRayAnswers
                  ? `P₂ ${fmtPct(rayAnalysis.r2, 1)}`
                  : `P₂(${b2},${a2})`}
              </Text>

              {/* 可拖动点 */}
              <MovablePoint
                point={[b1, a1]}
                color="var(--accent)"
                constrain={([x, y]) => [
                  clamp(Math.round(x), B_MIN, B_MAX),
                  clamp(Math.round(y), A_MIN, A_MAX),
                ]}
                onMove={([x, y]) => updatePoint("p1", y, x)}
              />
              <MovablePoint
                point={[b2, a2]}
                color="var(--mark)"
                constrain={([x, y]) => [
                  clamp(Math.round(x), B_MIN, B_MAX),
                  clamp(Math.round(y), A_MIN, A_MAX),
                ]}
                onMove={([x, y]) => updatePoint("p2", y, x)}
              />
            </Mafs>
          </div>

          {/* 窄屏友好步进微调面板 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "p1" as const,
                  title: "左分数 P₁ = A₁ / B₁",
                  colorClass: "text-accent",
                  a: a1,
                  b: b1,
                  aLabelId: a1Id,
                  bLabelId: b1Id,
                },
                {
                  key: "p2" as const,
                  title: "右分数 P₂ = A₂ / B₂",
                  colorClass: "text-mark",
                  a: a2,
                  b: b2,
                  aLabelId: a2Id,
                  bLabelId: b2Id,
                },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="space-y-2 rounded-control border border-line bg-surface-2/55 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className={item.colorClass}>{item.title}</strong>
                  <span className="font-mono font-semibold num text-ink">
                    {item.a} / {item.b}
                    {showRayAnswers
                      ? ` = ${fmtPct(item.a / item.b)}`
                      : ""}
                  </span>
                </div>

                {/* 分子 A */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-2xs text-muted">
                    <label htmlFor={item.aLabelId}>分子 A（步长 ±5）</label>
                    <span className="font-mono num text-ink">{item.a}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${item.key === "p1" ? "P1" : "P2"} 分子减 5`}
                      onClick={() => updatePoint(item.key, item.a - 5, item.b)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={item.aLabelId}
                      type="range"
                      min={A_MIN}
                      max={A_MAX}
                      step={1}
                      value={item.a}
                      onChange={(e) =>
                        updatePoint(item.key, Number(e.target.value), item.b)
                      }
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${item.key === "p1" ? "P1" : "P2"} 分子加 5`}
                      onClick={() => updatePoint(item.key, item.a + 5, item.b)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* 分母 B */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-2xs text-muted">
                    <label htmlFor={item.bLabelId}>分母 B（步长 ±10）</label>
                    <span className="font-mono num text-ink">{item.b}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${item.key === "p1" ? "P1" : "P2"} 分母减 10`}
                      onClick={() => updatePoint(item.key, item.a, item.b - 10)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      −
                    </button>
                    <input
                      id={item.bLabelId}
                      type="range"
                      min={B_MIN}
                      max={B_MAX}
                      step={1}
                      value={item.b}
                      onChange={(e) =>
                        updatePoint(item.key, item.a, Number(e.target.value))
                      }
                      className="min-h-[44px] min-w-0 flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    />
                    <button
                      type="button"
                      aria-label={`${item.key === "p1" ? "P1" : "P2"} 分母加 10`}
                      onClick={() => updatePoint(item.key, item.a, item.b + 10)}
                      className="min-h-[44px] min-w-[44px] rounded-control border border-line-strong bg-surface font-mono text-sm font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 盲判试错提交区 */}
          {blindMode && !revealed ? (
            <div className="space-y-3 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
              <div className="space-y-1.5">
                <p className="font-semibold text-today-ink">
                  第 1 问：比较 <span className="font-mono num">{a1}/{b1}</span> 与{" "}
                  <span className="font-mono num">{a2}/{b2}</span>，谁更大？
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ["p1", `左 P₁ 更大（${a1}/${b1}）`],
                      ["p2", `右 P₂ 更大（${a2}/${b2}）`],
                      ["equal", "两者几乎相等"],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={guessWinner === k}
                      onClick={() => setGuessWinner(k)}
                      className={cn(
                        "min-h-[44px] rounded-control border px-3 py-2 font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                        guessWinner === k
                          ? "border-line-strong bg-riso-butter text-riso-ink"
                          : "border-line bg-surface text-ink hover:bg-surface-2",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-today-ink">
                  第 2 问：考场首选最省力招式是？
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    ["reverse", "benchmark", "trend", "diff"] as const
                  ).map((sk) => (
                    <button
                      key={sk}
                      type="button"
                      aria-pressed={guessStrategy === sk}
                      onClick={() => setGuessStrategy(sk)}
                      className={cn(
                        "min-h-[44px] rounded-control border px-2.5 py-2 font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                        guessStrategy === sk
                          ? "border-line-strong bg-riso-mint text-riso-ink"
                          : "border-line bg-surface text-ink hover:bg-surface-2",
                      )}
                    >
                      {STRATEGY_LABELS[sk]}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!guessWinner || !guessStrategy}
                onClick={() => setRevealed(true)}
                className="min-h-[44px] w-full rounded-control border-[1.5px] border-line-strong bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition-opacity motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                揭晓斜率与选招点评
              </button>
            </div>
          ) : null}

          {/* 盲判反馈面板 */}
          {blindMode && revealed ? (
            <div
              aria-live="polite"
              className={cn(
                "space-y-1 rounded-control border px-3.5 py-2.5 text-xs",
                guessWinner === rayAnalysis.winner
                  ? "border-positive/55 bg-positive-soft text-ink"
                  : "border-negative/55 bg-negative-soft text-ink",
              )}
            >
              <div className="flex items-center gap-2 font-semibold">
                {guessWinner === rayAnalysis.winner ? (
                  <CheckCircle2 className="size-4 shrink-0 text-positive" aria-hidden="true" />
                ) : (
                  <XCircle className="size-4 shrink-0 text-negative" aria-hidden="true" />
                )}
                <span>
                  大小判断：
                  {guessWinner === rayAnalysis.winner ? "准确！" : "判断有误。"}
                  {" "}实测 {winnerText}
                </span>
              </div>
              <p className="pl-6 text-2xs leading-5 text-muted">
                选招点评：你选了【{guessStrategy ? STRATEGY_LABELS[guessStrategy] : "未选"}】，
                {guessStrategy === rayAnalysis.recommended
                  ? "恰好是最优秒杀招！"
                  : `本题最省力推荐【${STRATEGY_LABELS[rayAnalysis.recommended]}】。`}
                {" "}
                {rayAnalysis.recommendReason}
              </p>
            </div>
          ) : null}

          {/* 三招同源对照算式卡 */}
          {showRayAnswers ? (
            <div aria-live="polite" className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {/* 趋势法 */}
              <div
                className={cn(
                  "space-y-1.5 rounded-control border p-3 text-xs",
                  rayAnalysis.recommended === "trend" || rayAnalysis.recommended === "reverse"
                    ? "border-accent bg-accent-soft/20"
                    : "border-line bg-surface-2/50",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-ink">① 趋势法</strong>
                  {rayAnalysis.recommended === "trend" || rayAnalysis.recommended === "reverse" ? (
                    <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-riso-butter px-1.5 py-0.5 text-2xs font-semibold text-riso-ink">
                      <Sparkles className="size-3" aria-hidden="true" />
                      最省力推荐
                    </span>
                  ) : null}
                </div>
                {rayAnalysis.isReverse ? (
                  <p className="leading-5 text-ink">
                    反向一大一小直接秒杀：<span className="font-mono num font-semibold">{winnerText}</span>（分子大且分母小必更大）。
                  </p>
                ) : rayAnalysis.hasSameDirDiff ? (
                  <div className="space-y-1 font-mono text-2xs num text-muted">
                    <p>
                      {rayAnalysis.small.label} → {rayAnalysis.big.label}：
                    </p>
                    <p>
                      分子 ΔA/A = +{rayAnalysis.dA}/{rayAnalysis.small.a} ={" "}
                      <strong className="text-ink">{fmtSignedPct(rayAnalysis.numGrowth)}</strong>
                    </p>
                    <p>
                      分母 ΔB/B = +{rayAnalysis.dB}/{rayAnalysis.small.b} ={" "}
                      <strong className="text-ink">{fmtSignedPct(rayAnalysis.denGrowth)}</strong>
                    </p>
                    <p className="font-sans font-semibold text-ink">
                      {rayAnalysis.numGrowth > rayAnalysis.denGrowth
                        ? "分子长得更快 ⇒ 大分数斜率更高！"
                        : rayAnalysis.numGrowth < rayAnalysis.denGrowth
                          ? "分母长得更快 ⇒ 大分数斜率反降！"
                          : "分子分母同速 ⇒ 斜率相等。"}
                    </p>
                  </div>
                ) : (
                  <p className="font-mono text-2xs num text-muted">
                    {winnerText}（同分子或同分母，直接比较另一项即可）。
                  </p>
                )}
              </div>

              {/* 差分法 */}
              <div
                className={cn(
                  "space-y-1.5 rounded-control border p-3 text-xs",
                  rayAnalysis.recommended === "diff"
                    ? "border-accent bg-accent-soft/20"
                    : "border-line bg-surface-2/50",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-ink">② 差分法（向量拉扯）</strong>
                  {rayAnalysis.recommended === "diff" ? (
                    <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-riso-butter px-1.5 py-0.5 text-2xs font-semibold text-riso-ink">
                      <Sparkles className="size-3" aria-hidden="true" />
                      最省力推荐
                    </span>
                  ) : null}
                </div>
                {rayAnalysis.hasSameDirDiff && rayAnalysis.diffSlope !== null ? (
                  <div className="space-y-1 font-mono text-2xs num text-muted">
                    <p>
                      小分数 {rayAnalysis.small.label} = {rayAnalysis.small.a}/{rayAnalysis.small.b} (
                      {fmtPct(rayAnalysis.small.r)})
                    </p>
                    <p>
                      差分数 Δ = {rayAnalysis.dA}/{rayAnalysis.dB} ={" "}
                      <strong
                        className={
                          rayAnalysis.diffLifts ? "text-positive" : "text-negative"
                        }
                      >
                        {fmtPct(rayAnalysis.diffSlope)}
                      </strong>
                    </p>
                    <p className="font-sans font-semibold text-ink">
                      差分数 {rayAnalysis.diffLifts ? "> 小分数，向量向上拉升" : "< 小分数，向量向下拖低"} ⇒{" "}
                      {rayAnalysis.diffLifts ? rayAnalysis.big.label : rayAnalysis.small.label} 更大。
                    </p>
                  </div>
                ) : (
                  <p className="text-2xs leading-5 text-muted">
                    差分法仅用于分子分母同向递增的极近分数；当前两分数反向或含等值项，无需作差直接判胜负。
                  </p>
                )}
              </div>

              {/* 基准线 / 王者荣耀 */}
              <div
                className={cn(
                  "space-y-1.5 rounded-control border p-3 text-xs",
                  rayAnalysis.recommended === "benchmark"
                    ? "border-accent bg-accent-soft/20"
                    : "border-line bg-surface-2/50",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-ink">③ 基准线 / 王者荣耀</strong>
                  {rayAnalysis.recommended === "benchmark" ? (
                    <span className="inline-flex items-center gap-1 rounded border border-line-strong bg-riso-butter px-1.5 py-0.5 text-2xs font-semibold text-riso-ink">
                      <Sparkles className="size-3" aria-hidden="true" />
                      最省力推荐
                    </span>
                  ) : null}
                </div>
                <p className="text-2xs font-semibold text-ink">
                  {rayAnalysis.currentCuts
                    ? `当前斜线 ${activeBench.shortLabel} 一刀上下切割！免除精确除法。`
                    : rayAnalysis.cuttingBench
                      ? `切至基准线 ${rayAnalysis.cuttingBench.shortLabel} 即可一刀上下分离！`
                      : `两条射线均在 ${activeBench.shortLabel} 同侧，需切换基准线或改用趋势/差分。`}
                </p>
                <div className="space-y-0.5 font-mono text-2xs leading-4 num text-muted">
                  <p>P₁：{rayAnalysis.kingP1}</p>
                  <p>P₂：{rayAnalysis.kingP2}</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        /* ── Tab 2: 双线法 5 年淘汰台 ── */
        <div className="space-y-3.5">
          {/* 3 套自洽 5 年序列预设 */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="双线法 5 年情景预设">
            {DOUBLE_LINE_PRESETS.map((preset) => {
              const active = dlPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyDlPreset(preset)}
                  className={cn(
                    "min-h-[44px] rounded-control border px-2.5 py-1.5 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    active
                      ? preset.id === "dl-trap"
                        ? "border-line-strong bg-riso-coral text-riso-ink"
                        : "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  <span>{preset.label}</span>
                  <span className="ml-1 font-mono font-normal num opacity-85">
                    {preset.tag}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
            <strong className="text-accent">双线口诀：</strong>
            {dlData.preset.story}
          </p>

          {/* Rough.js + GSAP 双轨舞台 */}
          <div
            ref={dlStageRef}
            className="space-y-2 rounded-control border border-line bg-surface-2/40 p-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 font-semibold text-accent">
                  <span className="inline-block size-2.5 rounded-full bg-accent" aria-hidden="true" />
                  上轨：增量 X（分子）
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-mark">
                  <span className="inline-block size-2.5 rounded-full bg-mark" aria-hidden="true" />
                  下轨：基期 A（分母）
                </span>
              </div>
              <span className="font-mono num text-subtle">
                注：满足 Aₜ₊₁ = Aₜ + Xₜ 自洽序列
              </span>
            </div>

            <svg
              viewBox={`0 0 ${DL_SVG_W} ${DL_SVG_H}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="5 年增量与基期双线走势对照图"
            >
              {/* Rough.js 手绘分隔线与双折线 */}
              <g ref={dlRoughRef} />

              {/* 左轨语义标注 */}
              <text x={14} y={24} fontSize={11} fontWeight={700} fill="var(--accent)">
                增量 X
              </text>
              <text x={14} y={140} fontSize={11} fontWeight={700} fill="var(--mark)">
                基期 A
              </text>

              {/* Step 1: 首年擂主竖向虚线锚 */}
              <g data-dl-layer="anchor" style={{ opacity: dlStep >= 1 ? 1 : 0 }}>
                <line
                  x1={DL_NODE_XS[0]}
                  y1={28}
                  x2={DL_NODE_XS[0]}
                  y2={214}
                  stroke="var(--warning)"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />
                <rect
                  x={DL_NODE_XS[0] - 28}
                  y={6}
                  width={56}
                  height={18}
                  rx={4}
                  fill="var(--riso-butter)"
                  stroke="var(--line-strong)"
                  strokeWidth={1}
                />
                <text
                  x={DL_NODE_XS[0]}
                  y={18}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill="var(--riso-ink)"
                >
                  早年擂主
                </text>
              </g>

              {/* 5 个年份节点与标签 */}
              {dlData.items.map((it) => {
                const isElim = eliminatedYears.includes(it.year);
                const isSurv = !it.isConverge;
                const isChamp = it.year === dlData.champion.year;
                const showConvergeBadge =
                  (isElim || dlStep >= 2) && it.isConverge;

                return (
                  <g key={it.year} data-dl-node={it.year}>
                    {/* Step 3 幸存高亮带 */}
                    {isSurv ? (
                      <g
                        data-dl-layer="final"
                        style={{ opacity: dlStep >= 3 ? 1 : 0 }}
                      >
                        <rect
                          x={it.cx - 32}
                          y={26}
                          width={64}
                          height={190}
                          rx={6}
                          fill={isChamp ? "var(--positive-soft)" : "var(--warning-soft)"}
                          stroke={isChamp ? "var(--positive)" : "var(--warning)"}
                          strokeWidth={isChamp ? 2 : 1.4}
                          strokeDasharray={isChamp ? undefined : "4 3"}
                        />
                        <text
                          x={it.cx}
                          y={18}
                          textAnchor="middle"
                          fontSize={10}
                          fontWeight={700}
                          fill={isChamp ? "var(--positive)" : "var(--warning)"}
                        >
                          {isChamp ? `冠军 ${fmtPct(it.rate, 1)}` : `亚军 ${fmtPct(it.rate, 1)}`}
                        </text>
                      </g>
                    ) : null}

                    {/* 上轨增量点 */}
                    <circle
                      cx={it.cx}
                      cy={it.yX}
                      r={5.5}
                      fill="var(--accent)"
                      stroke="var(--surface)"
                      strokeWidth={1.8}
                    />
                    <text
                      x={it.cx}
                      y={it.yX - 11}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={700}
                      fill="var(--accent)"
                    >
                      {it.x}
                    </text>

                    {/* 下轨基期点 */}
                    <circle
                      cx={it.cx}
                      cy={it.yA}
                      r={5.5}
                      fill="var(--mark)"
                      stroke="var(--surface)"
                      strokeWidth={1.8}
                    />
                    <text
                      x={it.cx}
                      y={it.yA - 10}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontWeight={600}
                      fill="var(--mark)"
                    >
                      {it.a}
                    </text>

                    {/* 收拢淘汰标志 */}
                    {showConvergeBadge ? (
                      <g
                        data-dl-layer="converge-mark"
                        style={{ opacity: showConvergeBadge ? 1 : 0 }}
                      >
                        <line
                          x1={it.cx - 20}
                          y1={it.yX + 2}
                          x2={it.cx + 20}
                          y2={it.yX + 12}
                          stroke="var(--negative)"
                          strokeWidth={1.8}
                        />
                        <text
                          x={it.cx}
                          y={116}
                          textAnchor="middle"
                          fontSize={9.5}
                          fontWeight={700}
                          fill="var(--negative)"
                        >
                          收拢淘汰
                        </text>
                      </g>
                    ) : null}

                    {/* 底部年份 */}
                    <text
                      x={it.cx}
                      y={232}
                      textAnchor="middle"
                      fontSize={11.5}
                      fontWeight={700}
                      fill="var(--ink)"
                    >
                      {it.year}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* 完整 GSAP 播控条 */}
            <div className="space-y-2 border-t border-line pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                <span className="rounded border border-line-strong bg-riso-butter px-2 py-0.5 font-mono font-semibold num text-riso-ink">
                  {currentDlMeta.badge}
                </span>
                <span className="min-w-0 flex-1 text-right text-muted sm:text-left">
                  {currentDlMeta.caption}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDlPlayToggle}
                  aria-label={dlPlaying ? "暂停推演" : "播放推演"}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-control border border-line-strong bg-riso-butter px-3 text-xs font-semibold text-riso-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {dlPlaying ? (
                    <Pause className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="size-3.5" aria-hidden="true" />
                  )}
                  {dlPlaying ? "暂停" : "播放"}
                </button>
                <button
                  type="button"
                  aria-label="上一步"
                  disabled={dlStep <= 0}
                  onClick={() => handleDlSeek(dlStep - 1)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="下一步"
                  disabled={dlStep >= DL_MAX_STEP}
                  onClick={() => handleDlSeek(dlStep + 1)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>

                <label htmlFor={dlSeekId} className="sr-only">
                  拖动推演步骤进度
                </label>
                <input
                  id={dlSeekId}
                  type="range"
                  min={0}
                  max={DL_MAX_STEP}
                  step={1}
                  value={dlStep}
                  onChange={(e) => handleDlSeek(Number(e.target.value))}
                  aria-label="推演步骤进度条"
                  className="min-h-[44px] min-w-[100px] flex-1 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />

                <button
                  type="button"
                  onClick={handleDlReplay}
                  aria-label="重播并清空已淘汰年份"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-control border border-line bg-surface px-2.5 text-2xs font-semibold text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  重播
                </button>
              </div>
            </div>
          </div>

          {/* 亲手点击淘汰互动按钮行 */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <strong className="text-ink">
                动手演练：请点击淘汰所有「红平/降 + 蓝升」的双线收拢年份
              </strong>
              <span className="font-mono text-2xs num text-muted">
                已淘汰 {eliminatedYears.length} / {dlData.convergeYears.length} 个收拢年
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {dlData.items.map((it) => {
                const isElim = eliminatedYears.includes(it.year);
                const showWinnerCrown =
                  (allConvergeEliminated || dlStep >= 3) &&
                  it.year === dlData.champion.year;
                return (
                  <button
                    key={it.year}
                    type="button"
                    aria-pressed={isElim}
                    onClick={() => handleEliminateYear(it.year)}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2 py-2 text-center transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      isElim
                        ? "border-line bg-surface-3/60 text-subtle line-through opacity-65"
                        : showWinnerCrown
                          ? "border-positive bg-positive-soft text-ink"
                          : "border-line-strong bg-surface text-ink hover:bg-riso-butter hover:text-riso-ink",
                    )}
                  >
                    <div className="font-mono text-xs font-bold num">
                      {it.year}
                      {showWinnerCrown ? " ★" : ""}
                    </div>
                    <div className="font-mono text-2xs num text-muted">
                      {it.x} / {it.a}
                    </div>
                    {isElim ? (
                      <div className="text-2xs font-semibold text-negative no-underline">
                        已淘汰
                      </div>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 实时淘汰反馈 */}
          {dlFeedback ? (
            <div
              aria-live="polite"
              className={cn(
                "flex items-start gap-2 rounded-control border px-3 py-2.5 text-xs",
                dlFeedback.tone === "positive"
                  ? "border-positive/50 bg-positive-soft text-ink"
                  : dlFeedback.tone === "negative"
                    ? "border-negative/50 bg-negative-soft text-ink"
                    : "border-line bg-surface-2 text-muted",
              )}
            >
              {dlFeedback.tone === "positive" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
              ) : dlFeedback.tone === "negative" ? (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden="true" />
              ) : (
                <Compass className="mt-0.5 size-4 shrink-0 text-mark" aria-hidden="true" />
              )}
              <span className="leading-5">{dlFeedback.text}</span>
            </div>
          ) : null}

          {/* 趋势法终决卡 */}
          {allConvergeEliminated || dlStep >= 3 ? (
            <div
              aria-live="polite"
              className="space-y-1.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs"
            >
              {dlData.duel === null ? (
                <>
                  <p className="font-semibold text-positive">
                    终局结论：一战封王！零除法直接锁定 {dlData.champion.year} 年
                  </p>
                  <p className="text-2xs leading-5 text-today-ink num">
                    {dlData.champion.year} 年（{dlData.champion.x} / {dlData.champion.a} ={" "}
                    {fmtPct(dlData.champion.rate)}）坐拥全场最大增量与最小基期，后续 4 年全数收拢，连一次趋势法都不用做！
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-today-ink">
                    幸存 2 年趋势法终决：{dlData.duel.left.year} vs {dlData.duel.right.year}
                  </p>
                  <div className="grid grid-cols-1 gap-2 font-mono text-2xs num sm:grid-cols-3">
                    <div className="rounded-control border border-line bg-surface px-2.5 py-1.5">
                      <span className="text-muted">分子 X：</span>
                      {dlData.duel.left.x} → {dlData.duel.right.x}（
                      <strong className="text-accent">
                        {fmtSignedPct(dlData.duel.dxPct)}
                      </strong>
                      ）
                    </div>
                    <div className="rounded-control border border-line bg-surface px-2.5 py-1.5">
                      <span className="text-muted">分母 A：</span>
                      {dlData.duel.left.a} → {dlData.duel.right.a}（
                      <strong className="text-mark">
                        {fmtSignedPct(dlData.duel.daPct)}
                      </strong>
                      ）
                    </div>
                    <div className="rounded-control border border-positive bg-positive-soft px-2.5 py-1.5 font-sans font-semibold text-ink">
                      {dlData.champion.year} 年夺冠（{fmtPct(dlData.champion.rate)}）
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>
      )}

      <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
        <strong className="text-ink">考场一句话口诀：</strong>
        {activeTab === "ray"
          ? "同源一线看斜率：反向一大一小直接秒，能切 1/2·1/3·30% 一刀分上下，极近分数画差分向量！"
          : "基期递增看增量：先找早年高增量当擂主，凡「红平/降 + 蓝升」收拢必淘汰，幸存 2 年再用趋势法终决！"}
      </p>
    </section>
  );
}
