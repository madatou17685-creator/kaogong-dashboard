"use client";

import { useId, useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Plot,
  Point,
  Text,
} from "mafs";
import "mafs/core.css";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Ruler,
  Scale,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

export type ZlxRatioCagrLabMode = "share-diff" | "avg-ratio" | "cagr" | "both";
export type ZlxExtraVisualLabKind = "zlx-ratio-cagr-lab";

type ActiveTab = "share-diff" | "avg-ratio" | "cagr";

const CAGR_RATES = [5, 10, 15, 20, 25, 30] as const;
const CAGR_N_OPTIONS = [2, 3, 4, 5] as const;
type CagrN = (typeof CAGR_N_OPTIONS)[number];

const RATIO_BOUNDS_BY_N: Record<CagrN, { min: number; max: number }> = {
  2: { min: 1.04, max: 1.85 },
  3: { min: 1.04, max: 2.35 },
  4: { min: 1.05, max: 3.1 },
  5: { min: 1.05, max: 3.95 },
};

const SHARE_PRESETS = [
  {
    id: "normal-pos",
    label: "常规正增速（必 < |a−b|）",
    sharePct: 42,
    aPct: 17,
    bPct: 9,
  },
  {
    id: "low-share",
    label: "低比重强压缩（A/B = 16%）",
    sharePct: 16,
    aPct: 24,
    bPct: 6,
  },
  {
    id: "neg-break",
    label: "⚠ 负增速破界演示（a = −26%）",
    sharePct: 82,
    aPct: -26,
    bPct: 4,
  },
] as const;

const AVG_PRESETS = [
  {
    id: "unit-price-break",
    label: "均价破界（160 元/件）",
    avgVal: 160,
    unit: "元/件",
    isShareContrast: false,
    aPct: 14,
    bPct: 6,
    story: "现期均价 A/B = 160 > 1，变化量 +11.23 元直接击穿 |a−b| = 8，严禁套用比重差秒杀！",
  },
  {
    id: "share-contrast",
    label: "同增速比重对照（0.42）",
    avgVal: 0.42,
    unit: "比重",
    isShareContrast: true,
    aPct: 14,
    bPct: 6,
    story: "同样 a=14%、b=6%，比重因 A/B = 0.42 < 1，变化量被压缩为 +2.95pp < 8pp。",
  },
  {
    id: "both-neg-rise",
    label: "⚠ 双负增速反升（−7% vs −19%）",
    avgVal: 85,
    unit: "元/单",
    isShareContrast: false,
    aPct: -7,
    bPct: -19,
    story: "分子分母都在降，但 −7% > −19%（分子降得更慢），人均反而上升 +10.97 元（+14.81%）！",
  },
  {
    id: "magnitude-abs",
    label: "变化幅度看绝对值（−18% vs +4%）",
    avgVal: 120,
    unit: "万元/项",
    isShareContrast: false,
    aPct: -18,
    bPct: 4,
    story: "平均数增长率 −21.15% 为负，若题问「变化幅度」必须取绝对值 21.15%！",
  },
] as const;

const CAGR_PRESETS = [
  {
    id: "small-est",
    label: "小增幅估小秒杀（n=5, 100→128）",
    n: 5 as CagrN,
    baseVal: 100,
    endVal: 128,
  },
  {
    id: "classic-n4",
    label: "经典四年格尺（n=4, 100→182）",
    n: 4 as CagrN,
    baseVal: 100,
    endVal: 182,
  },
  {
    id: "high-compound",
    label: "高增速复利巨偏（n=4, 100→264）",
    n: 4 as CagrN,
    baseVal: 100,
    endVal: 264,
  },
] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtSigned(v: number, digits = 2): string {
  const fixed = v.toFixed(digits);
  if (Number(fixed) === 0) return (0).toFixed(digits);
  return v > 0 ? `+${fixed}` : fixed;
}

export function ZiliaofenxiRatioCagrLab({
  mode = "both",
}: {
  mode?: ZlxRatioCagrLabMode;
} = {}) {
  const [tab, setTab] = useState<ActiveTab>(
    mode === "cagr" ? "cagr" : mode === "avg-ratio" ? "avg-ratio" : "share-diff",
  );
  const activeTab: ActiveTab = mode === "both" ? tab : mode;

  // ① 两期比重差交互参数（4.4）
  const [sharePct, setSharePct] = useState<number>(SHARE_PRESETS[0].sharePct);
  const [aPct, setAPct] = useState<number>(SHARE_PRESETS[0].aPct);
  const [bPct, setBPct] = useState<number>(SHARE_PRESETS[0].bPct);
  const [shareQuizMode, setShareQuizMode] = useState(false);
  const [shareQuizPick, setShareQuizPick] = useState<"up-safe" | "down-safe" | "neg-caution" | null>(null);

  // ② 两期平均数变化量 vs 增长率参数（7.1）
  const [avgVal, setAvgVal] = useState<number>(AVG_PRESETS[0].avgVal);
  const [avgUnit, setAvgUnit] = useState<string>(AVG_PRESETS[0].unit);
  const [avgIsShare, setAvgIsShare] = useState<boolean>(AVG_PRESETS[0].isShareContrast);
  const [avgAPct, setAvgAPct] = useState<number>(AVG_PRESETS[0].aPct);
  const [avgBPct, setAvgBPct] = useState<number>(AVG_PRESETS[0].bPct);
  const [avgStory, setAvgStory] = useState<string>(AVG_PRESETS[0].story);
  const [avgQuizMode, setAvgQuizMode] = useState(false);
  const [avgQuizPick, setAvgQuizPick] = useState<"rise" | "fall" | "flat" | null>(null);

  // ③ 年均增长率格尺参数（7.4，支持 n = 2 / 3 / 4 / 5）
  const [cagrN, setCagrN] = useState<CagrN>(4);
  const [baseVal, setBaseVal] = useState<number>(100);
  const [endVal, setEndVal] = useState<number>(182);
  const [trialRate, setTrialRate] = useState<number | null>(15);

  const shareSliderId = useId();
  const aSliderId = useId();
  const bSliderId = useId();
  const avgValId = useId();
  const avgAId = useId();
  const avgBId = useId();
  const cagrBaseId = useId();
  const cagrEndId = useId();

  // ── ① 两期比重差计算 ───────────────────────────────────────────────────────
  const diffAB = aPct - bPct;
  const denomFactor = 1 + aPct / 100;
  const scaleFactor = sharePct / 100 / Math.max(0.01, denomFactor);
  const exactPP = scaleFactor * diffAB;
  const absBound = Math.abs(diffAB);
  const absExact = Math.abs(exactPP);
  const breaksBound = aPct < 0 && scaleFactor >= 1 && absBound > 0;
  const shareCorrectKey: "up-safe" | "down-safe" | "neg-caution" =
    aPct < 0 ? "neg-caution" : diffAB >= 0 ? "up-safe" : "down-safe";

  // 比重差标尺图几何（分离顶行 |a−b| 标签与柱条数值，零碰线）
  const rulerMax = Math.max(12, absBound, absExact) * 1.25;
  const barLeft = 64;
  const barRight = 528;
  const barSpan = barRight - barLeft;
  const xOf = (val: number) =>
    barLeft + clamp(val / Math.max(0.1, rulerMax), 0, 1) * barSpan;
  const xBound = xOf(absBound);
  const xExact = xOf(absExact);
  const barWidth = Math.max(2, xExact - barLeft);
  const fitsInsideBar = barWidth >= 88;
  // 若柱外右侧会碰 |a−b| 虚线，将数值置于独立下方行（y=92），彻底消除碰撞
  const rightOutsideWouldCollide =
    !fitsInsideBar &&
    ((xExact <= xBound && xExact + 74 >= xBound - 4) || xExact + 74 > barRight);

  // ── ② 两期平均数计算 ───────────────────────────────────────────────────────
  const avgDiff = avgAPct - avgBPct;
  const avgDenomA = 1 + avgAPct / 100;
  const avgDenomB = 1 + avgBPct / 100;
  const avgDelta = (avgVal * (avgDiff / 100)) / Math.max(0.01, avgDenomA);
  const avgGrowthPct = (avgDiff / Math.max(0.01, avgDenomB));
  const avgMagnitudePct = Math.abs(avgGrowthPct);
  const avgBreaksBound = !avgIsShare && Math.abs(avgDelta) > Math.abs(avgDiff);
  const avgCorrectTrend: "rise" | "fall" | "flat" =
    avgDiff > 0 ? "rise" : avgDiff < 0 ? "fall" : "flat";

  // ── ③ 年均增长率计算（动态 n 与无脱轨坐标域） ─────────────────────────────
  const ratioBounds = RATIO_BOUNDS_BY_N[cagrN];
  const rawRatio = endVal / Math.max(1, baseVal);
  const ratio = clamp(rawRatio, ratioBounds.min, ratioBounds.max);
  const exactCagrPct = (Math.pow(ratio, 1 / cagrN) - 1) * 100;
  const linearEstPct = ((ratio - 1) / cagrN) * 100;
  const overEstGap = linearEstPct - exactCagrPct;

  const cagrRulerMarks = CAGR_RATES.map((r) => ({
    r,
    ratio: Number(Math.pow(1 + r / 100, cagrN).toFixed(3)),
  }));

  // 动态扩展横轴域，确保 (linearEstPct, ratio) 永不夹紧、永远精确落在 y = 1 + n·r 虚线上
  const xDomainMax = Math.max(
    34,
    Math.ceil((Math.max(linearEstPct, exactCagrPct) + 5) / 5) * 5,
  );
  const xTickStep = xDomainMax > 45 ? 10 : 5;
  const xTicks: number[] = [];
  for (let v = 0; v <= xDomainMax - 2; v += xTickStep) xTicks.push(v);

  const yDomainMax = Number((ratioBounds.max + 0.25).toFixed(2));
  const yDomainMin = 0.62;
  const ySpan = yDomainMax - yDomainMin;
  const yTickStep = yDomainMax > 3.2 ? 0.5 : yDomainMax > 2.2 ? 0.5 : 0.2;

  const trialRatio =
    trialRate !== null ? Math.pow(1 + trialRate / 100, cagrN) : null;

  const handleCagrNChange = (nextN: CagrN) => {
    setCagrN(nextN);
    const bounds = RATIO_BOUNDS_BY_N[nextN];
    const clampedRatio = clamp(endVal / Math.max(1, baseVal), bounds.min, bounds.max);
    setEndVal(Math.round(baseVal * clampedRatio));
  };

  const handleDragRatio = (point: [number, number]) => {
    const nextRatio = clamp(point[1], ratioBounds.min, ratioBounds.max);
    const maxEnd = Math.round(baseVal * ratioBounds.max);
    const minEnd = Math.max(52, Math.round(baseVal * ratioBounds.min));
    setEndVal(clamp(Math.round(baseVal * nextRatio), minEnd, maxEnd));
  };

  // 安全标注坐标（避免低比值时 r=... 与 估大+... 重叠）
  const exactLabelX = clamp(exactCagrPct, 4, xDomainMax - 8);
  const exactLabelY = Math.min(yDomainMax - ySpan * 0.08, ratio + ySpan * 0.085);
  const gapLabelX = clamp(
    linearEstPct + (linearEstPct > xDomainMax - 12 ? -5 : 1.8),
    6,
    xDomainMax - 8,
  );
  const gapLabelY = Math.max(1.06, ratio - ySpan * 0.11);

  return (
    <section
      data-visual-lab="zlx-ratio-cagr-lab"
      className="riso-sheet space-y-4 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {activeTab === "share-diff" ? (
              <Calculator className="size-3.5" aria-hidden="true" />
            ) : activeTab === "avg-ratio" ? (
              <Scale className="size-3.5" aria-hidden="true" />
            ) : (
              <Ruler className="size-3.5" aria-hidden="true" />
            )}
            {mode === "share-diff"
              ? "交互教具 · 两期比重差滑杆与上界标尺"
              : mode === "avg-ratio"
                ? "交互教具 · 两期平均数变化量与增长率对比台"
                : mode === "cagr"
                  ? "交互教具 · 年均增长率 Mafs 复利曲线与格尺"
                  : "交互教具 · 比重差·平均数·年均格尺实验室"}
          </span>
          <h3 className="mt-2 font-display text-base font-bold text-ink sm:text-lg">
            {activeTab === "share-diff"
              ? "两期比重差：定升降 + 秒杀上界 < |a − b| pp"
              : activeTab === "avg-ratio"
                ? "平均数三问同屏对照：升降趋势 · 变化量（元） · 增长率（%）"
                : `年均增长率格尺法（n = ${cagrN} 复利曲线 vs 线性近似）`}
          </h3>
        </div>

        {mode === "both" ? (
          <div
            role="tablist"
            aria-label="切换实验模式"
            className="inline-flex flex-wrap rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs"
          >
            {(
              [
                ["share-diff", "两期比重差", "bg-riso-butter"],
                ["avg-ratio", "两期平均数", "bg-riso-coral"],
                ["cagr", "年均格尺法", "bg-riso-mint"],
              ] as const
            ).map(([key, label, activeBg]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  activeTab === key
                    ? `${activeBg} text-riso-ink`
                    : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* ==================================================================== */}
      {/* MODE 1: 两期比重差（4.4）                                             */}
      {/* ==================================================================== */}
      {activeTab === "share-diff" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="对比场景预设">
              <span className="text-2xs text-subtle">场景预设：</span>
              {SHARE_PRESETS.map((p) => {
                const active =
                  sharePct === p.sharePct && aPct === p.aPct && bPct === p.bPct;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSharePct(p.sharePct);
                      setAPct(p.aPct);
                      setBPct(p.bPct);
                      setShareQuizPick(null);
                    }}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-control border px-3 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? p.id === "neg-break"
                          ? "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-line-strong bg-riso-mint text-riso-ink"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={shareQuizMode}
              onClick={() => {
                setShareQuizMode((v) => !v);
                setShareQuizPick(null);
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                shareQuizMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {shareQuizMode ? (
                <EyeOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5" aria-hidden="true" />
              )}
              {shareQuizMode ? "退出秒杀自测" : "考场先猜再揭晓"}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={shareSliderId} className="text-subtle">
                  现期比重 A/B
                </label>
                <span className="font-mono font-bold num text-ink">{sharePct}%</span>
              </div>
              <input
                id={shareSliderId}
                type="range"
                min={5}
                max={95}
                value={sharePct}
                onChange={(e) => {
                  setSharePct(Number(e.target.value));
                  setShareQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={aSliderId} className="text-subtle">
                  部分增速 a
                </label>
                <span className="font-mono font-bold num text-accent">
                  {aPct > 0 ? `+${aPct}%` : `${aPct}%`}
                </span>
              </div>
              <input
                id={aSliderId}
                type="range"
                min={-30}
                max={60}
                value={aPct}
                onChange={(e) => {
                  setAPct(Number(e.target.value));
                  setShareQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={bSliderId} className="text-subtle">
                  整体增速 b
                </label>
                <span className="font-mono font-bold num text-mark">
                  {bPct > 0 ? `+${bPct}%` : `${bPct}%`}
                </span>
              </div>
              <input
                id={bSliderId}
                type="range"
                min={-30}
                max={60}
                value={bPct}
                onChange={(e) => {
                  setBPct(Number(e.target.value));
                  setShareQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </div>

          {shareQuizMode && shareQuizPick === null ? (
            <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
              <p className="font-semibold text-today-ink">
                先看参数（A/B = <span className="font-mono num">{sharePct}%</span>，a ={" "}
                <span className="font-mono num">{aPct}%</span>，b ={" "}
                <span className="font-mono num">{bPct}%</span>），3 秒判断第一步秒杀策略：
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["up-safe", `上升且必 < ${absBound.toFixed(0)} pp`],
                    ["down-safe", `下降且必 < ${absBound.toFixed(0)} pp`],
                    ["neg-caution", "a < 0 分母 < 1，须防破界精算"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setShareQuizPick(k)}
                    className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {shareQuizMode && shareQuizPick !== null ? (
            <div
              aria-live="polite"
              className={cn(
                "flex items-center gap-2 rounded-control border px-3 py-2 text-xs",
                shareQuizPick === shareCorrectKey
                  ? "border-positive/50 bg-positive-soft text-positive"
                  : "border-negative/50 bg-negative-soft text-negative",
              )}
            >
              {shareQuizPick === shareCorrectKey ? (
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="text-ink">
                {shareQuizPick === shareCorrectKey
                  ? `判断精准！精确结果 ${fmtSigned(exactPP)} pp，缩放系数 ${scaleFactor.toFixed(2)}。`
                  : aPct < 0
                    ? `注意红线！当 a = ${aPct}% < 0 时分母 1+a = ${denomFactor.toFixed(2)} < 1，缩放系数高达 ${scaleFactor.toFixed(2)}，不能直接无脑套「< |a−b|」。`
                    : `方向看反了：a − b = ${fmtSigned(diffAB, 1)} pp，且 a ≥ 0 时分母 ≥ 1，实际必 ${diffAB >= 0 ? "上升" : "下降"} 且小于 ${absBound.toFixed(1)} pp。`}
              </span>
            </div>
          ) : null}

          {/* 上界标尺图（自测未选前隐藏答案标尺） */}
          {!shareQuizMode || shareQuizPick !== null ? (
            <>
              <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                  <span className="font-bold text-ink">
                    比重变化 |Δ比重| 与 |a − b| 上界标尺
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border border-line-strong px-2 py-0.5 font-mono font-bold num",
                      breaksBound
                        ? "bg-riso-coral text-riso-ink"
                        : aPct < 0
                          ? "bg-riso-butter text-riso-ink"
                          : "bg-riso-mint text-riso-ink",
                    )}
                  >
                    {aPct < 0 ? (
                      <AlertTriangle className="size-3" aria-hidden="true" />
                    ) : null}
                    缩放系数 (A/B)÷(1+a) = {scaleFactor.toFixed(2)}
                    {breaksBound
                      ? "（已突破上界！）"
                      : aPct < 0
                        ? "（分母 < 1 预警）"
                        : " < 1"}
                  </span>
                </div>

                <div className="min-w-0 overflow-hidden rounded-control border border-line bg-surface">
                  <svg
                    viewBox="0 0 560 148"
                    role="img"
                    aria-label={`两期比重差上界标尺：实际变化 ${absExact.toFixed(2)} 个百分点，|a−b| 上界 ${absBound.toFixed(1)} 个百分点`}
                    className="block h-auto w-full"
                  >
                    <line
                      x1={barLeft}
                      y1={98}
                      x2={barRight}
                      y2={98}
                      stroke="var(--line-strong)"
                      strokeWidth="1.8"
                    />
                    <line
                      x1={barLeft}
                      y1={36}
                      x2={barLeft}
                      y2={104}
                      stroke="var(--line-strong)"
                      strokeWidth="1.8"
                    />
                    <text
                      x={barLeft}
                      y={118}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--ink)"
                    >
                      0
                    </text>
                    <text
                      x={barRight}
                      y={118}
                      textAnchor="end"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--subtle)"
                    >
                      {rulerMax.toFixed(0)} pp
                    </text>

                    {/* 安全区背景 */}
                    <rect
                      x={barLeft}
                      y={42}
                      width={Math.max(0, xBound - barLeft)}
                      height={36}
                      rx="4"
                      fill="var(--riso-mint)"
                      fillOpacity="0.22"
                    />

                    {/* 实际 |Δ比重| 柱条 */}
                    <rect
                      x={barLeft}
                      y={49}
                      width={barWidth}
                      height={22}
                      rx="4"
                      fill={
                        breaksBound
                          ? "var(--riso-coral)"
                          : diffAB >= 0
                            ? "var(--mark)"
                            : "var(--accent)"
                      }
                      stroke="var(--line-strong)"
                      strokeWidth="1.4"
                    />

                    {/* |a - b| 虚线上界标线（先画线，避免穿过下方数值标签） */}
                    <line
                      x1={xBound}
                      y1={28}
                      x2={xBound}
                      y2={104}
                      stroke="var(--warning)"
                      strokeWidth="2.4"
                      strokeDasharray="5 3"
                    />
                    <rect
                      x={clamp(xBound - 46, barLeft, barRight - 92)}
                      y={6}
                      width="92"
                      height="20"
                      rx="5"
                      fill="var(--riso-butter)"
                      stroke="var(--line-strong)"
                      strokeWidth="1.1"
                    />
                    <text
                      x={clamp(xBound, barLeft + 46, barRight - 46)}
                      y={20}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                      fill="var(--riso-ink)"
                    >
                      |a−b| = {absBound.toFixed(1)}
                    </text>

                    {/* 实际值标注：柱内优先；柱外有碰线风险时独立落到下方安全槽 y=91 */}
                    {fitsInsideBar ? (
                      <text
                        x={barLeft + 10}
                        y={64}
                        textAnchor="start"
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill={
                          breaksBound
                            ? "var(--riso-ink)"
                            : diffAB >= 0
                              ? "var(--mark-ink)"
                              : "var(--accent-ink)"
                        }
                      >
                        {absExact.toFixed(2)} pp
                      </text>
                    ) : rightOutsideWouldCollide ? (
                      <>
                        <line
                          x1={xExact}
                          y1={71}
                          x2={xExact}
                          y2={80}
                          stroke="var(--ink)"
                          strokeWidth="1.2"
                        />
                        <text
                          x={clamp(xExact, barLeft + 38, barRight - 38)}
                          y={91}
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                          fill="var(--ink)"
                          stroke="var(--surface)"
                          strokeWidth="4"
                          strokeLinejoin="round"
                          style={{ paintOrder: "stroke" }}
                        >
                          实值 {absExact.toFixed(2)} pp
                        </text>
                      </>
                    ) : (
                      <text
                        x={xExact + 8}
                        y={64}
                        textAnchor="start"
                        fontSize="11"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                        fill="var(--ink)"
                      >
                        {absExact.toFixed(2)} pp
                      </text>
                    )}

                    <text
                      x="280"
                      y="138"
                      textAnchor="middle"
                      fontSize="10.5"
                      fill={breaksBound ? "var(--negative)" : "var(--muted)"}
                    >
                      {breaksBound
                        ? "柱条已越过 |a−b| 虚线！a < 0 致分母 1+a < 1，严禁直接秒选“小于 |a−b|”"
                        : aPct < 0
                          ? `注意：a < 0 使分母 1+a = ${denomFactor.toFixed(2)} < 1，现期比重偏大时可能破界`
                          : "a ≥ 0 时分母 1+a ≥ 1 且 A/B < 1，实际变化量严格落在 |a−b| 虚线左侧"}
                    </text>
                  </svg>
                </div>
              </div>

              <div aria-live="polite" className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-control border border-line bg-surface-2/55 p-3.5">
                  <p className="text-2xs text-subtle">① 趋势秒判（比 a 与 b）</p>
                  <p className="mt-1 font-display text-base font-bold text-ink">
                    {diffAB > 0 ? "比重上升 ↑" : diffAB < 0 ? "比重下降 ↓" : "比重不变 —"}
                  </p>
                  <p className="mt-0.5 font-mono text-2xs num text-muted">
                    a − b = {fmtSigned(diffAB, 1)} pp
                  </p>
                </div>
                <div
                  className={cn(
                    "rounded-control border p-3.5",
                    aPct < 0
                      ? "border-negative/55 bg-negative-soft/35"
                      : "border-line bg-surface-2/55",
                  )}
                >
                  <p className="text-2xs text-subtle">② 绝对值上界（当 a ≥ 0）</p>
                  <p className="mt-1 font-mono text-base font-bold num text-ink">
                    {aPct >= 0
                      ? `< ${absBound.toFixed(1)} 个百分点`
                      : `分母 1+a = ${denomFactor.toFixed(2)} < 1`}
                  </p>
                  <p className="mt-0.5 text-2xs text-muted">
                    {aPct >= 0
                      ? "因 A/B < 1 且 1+a ≥ 1，必小于 |a−b|"
                      : "a < 0 且 A/B 较大时可能突破 |a−b|！"}
                  </p>
                </div>
                <div className="rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-today-ink">
                  <p className="text-2xs text-today-muted">③ 精确结果</p>
                  <p className="mt-1 font-mono text-lg font-bold num text-today-ink">
                    {fmtSigned(exactPP)} pp
                  </p>
                  <p className="mt-0.5 font-mono text-2xs num text-today-muted">
                    {sharePct}% × ({diffAB}%) ÷ {denomFactor.toFixed(2)}
                  </p>
                </div>
              </div>
            </>
          ) : null}

          <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
            <strong className="text-ink">考场一句话口诀：</strong>
            先看 a − b 判升降秒排两项 → 只要 a ≥ 0 必满足 |Δ比重| &lt; |a−b| → 若 a &lt; 0 且现期比重大，立刻改用花生公式 A₀/B × (a−b) 精算防破界。
          </p>
        </div>
      ) : activeTab === "avg-ratio" ? (
        /* ================================================================== */
        /* MODE 2: 两期平均数变化量 vs 平均数增长率（7.1 新增复用模式）          */
        /* ================================================================== */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="平均数典型对比场景">
              {AVG_PRESETS.map((p) => {
                const active =
                  avgVal === p.avgVal &&
                  avgAPct === p.aPct &&
                  avgBPct === p.bPct &&
                  avgIsShare === p.isShareContrast;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setAvgVal(p.avgVal);
                      setAvgUnit(p.unit);
                      setAvgIsShare(p.isShareContrast);
                      setAvgAPct(p.aPct);
                      setAvgBPct(p.bPct);
                      setAvgStory(p.story);
                      setAvgQuizPick(null);
                    }}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? p.id === "both-neg-rise"
                          ? "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-line-strong bg-riso-mint text-riso-ink"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={avgQuizMode}
              onClick={() => {
                setAvgQuizMode((v) => !v);
                setAvgQuizPick(null);
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                avgQuizMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {avgQuizMode ? (
                <EyeOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5" aria-hidden="true" />
              )}
              {avgQuizMode ? "退出趋势自测" : "先判升降再揭晓"}
            </button>
          </div>

          <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
            <strong className="text-accent">场景直觉：</strong>
            {avgStory}
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between gap-2">
                <label htmlFor={avgValId} className="text-subtle">
                  现期平均数 A/B
                </label>
                <span className="font-mono font-bold num text-ink">
                  {avgIsShare ? `${(avgVal * 100).toFixed(0)}% (0.${Math.round(avgVal * 100)})` : `${avgVal} ${avgUnit}`}
                </span>
              </div>
              <input
                id={avgValId}
                type="range"
                min={5}
                max={240}
                step={5}
                value={avgIsShare ? 5 : clamp(avgVal, 5, 240)}
                onChange={(e) => {
                  setAvgIsShare(false);
                  setAvgUnit("元/件");
                  setAvgVal(Number(e.target.value));
                  setAvgStory("拖动现期均价 A/B，观察变化量 Δx̄ 如何随 A/B 成正比放大（远超 |a−b|）！");
                  setAvgQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between gap-2">
                <label htmlFor={avgAId} className="text-subtle">
                  分子增速 a（总量）
                </label>
                <span className="font-mono font-bold num text-accent">
                  {avgAPct > 0 ? `+${avgAPct}%` : `${avgAPct}%`}
                </span>
              </div>
              <input
                id={avgAId}
                type="range"
                min={-30}
                max={50}
                value={avgAPct}
                onChange={(e) => {
                  setAvgAPct(Number(e.target.value));
                  setAvgQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between gap-2">
                <label htmlFor={avgBId} className="text-subtle">
                  分母增速 b（份数）
                </label>
                <span className="font-mono font-bold num text-mark">
                  {avgBPct > 0 ? `+${avgBPct}%` : `${avgBPct}%`}
                </span>
              </div>
              <input
                id={avgBId}
                type="range"
                min={-30}
                max={50}
                value={avgBPct}
                onChange={(e) => {
                  setAvgBPct(Number(e.target.value));
                  setAvgQuizPick(null);
                }}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </div>

          {avgQuizMode && avgQuizPick === null ? (
            <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
              <p className="font-semibold text-today-ink">
                分子增速 a = <span className="font-mono num">{avgAPct}%</span>，分母增速 b ={" "}
                <span className="font-mono num">{avgBPct}%</span>（注意带符号比较！）。现期平均数比基期：
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["rise", "上升 ↑（a > b）"],
                    ["fall", "下降 ↓（a < b）"],
                    ["flat", "持平 —（a = b）"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setAvgQuizPick(k)}
                    className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-riso-butter hover:text-riso-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {avgQuizMode && avgQuizPick !== null ? (
            <div
              aria-live="polite"
              className={cn(
                "flex items-center gap-2 rounded-control border px-3 py-2 text-xs",
                avgQuizPick === avgCorrectTrend
                  ? "border-positive/50 bg-positive-soft text-positive"
                  : "border-negative/50 bg-negative-soft text-negative",
              )}
            >
              {avgQuizPick === avgCorrectTrend ? (
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="text-ink">
                {avgQuizPick === avgCorrectTrend
                  ? `判对！a − b = ${fmtSigned(avgDiff, 1)} 个百分点，平均数${avgDiff > 0 ? "上升" : avgDiff < 0 ? "下降" : "不变"}。`
                  : `小心负号陷阱！带符号比较：(${avgAPct}%) − (${avgBPct}%) = ${fmtSigned(avgDiff, 1)} 个百分点，真实趋势是「${avgDiff > 0 ? "上升" : avgDiff < 0 ? "下降" : "持平"}」。`}
              </span>
            </div>
          ) : null}

          {/* 双轨对比核心区：变化量（分母 1+a） vs 增长率（分母 1+b） */}
          {!avgQuizMode || avgQuizPick !== null ? (
            <div aria-live="polite" className="grid gap-3 md:grid-cols-2">
              {/* 左卡：两期平均数变化量（带单位，分母 1+a） */}
              <div
                className={cn(
                  "space-y-2 rounded-control border-[1.5px] p-3.5 text-xs",
                  avgBreaksBound
                    ? "border-negative bg-negative-soft/25"
                    : "border-line-strong bg-surface-2/50",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-ink">
                    ① 题干问「增减多少{avgIsShare ? "个百分点" : avgUnit}」（变化量）
                  </span>
                  <span
                    className={cn(
                      "rounded-full border border-line-strong px-2 py-0.5 font-mono text-2xs font-bold",
                      avgBreaksBound
                        ? "bg-riso-coral text-riso-ink"
                        : "bg-riso-mint text-riso-ink",
                    )}
                  >
                    {avgBreaksBound
                      ? "⚠ 击穿 |a−b| 红线！"
                      : avgIsShare
                        ? "比重 A/B < 1 压缩区"
                        : "必须带 A/B 精算"}
                  </span>
                </div>

                <p className="font-mono text-lg font-bold num text-ink">
                  Δ ={" "}
                  {avgIsShare
                    ? `${fmtSigned(avgDelta * 100)} 个百分点`
                    : `${fmtSigned(avgDelta)} ${avgUnit}`}
                </p>

                <div className="rounded-control border border-line bg-surface px-2.5 py-2 font-mono text-2xs num text-muted">
                  公式：(A/B) × (a − b) ÷ <strong className="text-accent">(1 + a)</strong>
                  <br />={" "}
                  {avgIsShare ? `${(avgVal * 100).toFixed(0)}%` : avgVal} × ({fmtSigned(avgDiff, 1)}%) ÷{" "}
                  <strong className="text-accent">{avgDenomA.toFixed(2)}</strong>
                </div>

                <p className="text-2xs leading-5 text-muted">
                  {avgBreaksBound
                    ? `|Δ| = ${Math.abs(avgDelta).toFixed(2)} 已远超 |a−b| = ${Math.abs(avgDiff)}！因现期均价 ${avgVal} > 1，严禁把比重差“< |a−b|”误用到平均数变化量。`
                    : avgIsShare
                      ? "比重场景中 A/B < 1 起到强压缩作用，故变化量严格小于 |a−b|。"
                      : "带单位变化量随 A/B 缩放，须算准 (A/B) 与分母 (1+a)。"}
                </p>
              </div>

              {/* 右卡：平均数增长率（%，分母 1+b） */}
              <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs text-today-ink">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold">
                    ② 题干问「增长 / 变化百分之几」（增长率）
                  </span>
                  <span className="rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-2xs font-bold text-riso-ink">
                    分母换 1 + b！
                  </span>
                </div>

                <p className="font-mono text-lg font-bold num">
                  r = {fmtSigned(avgGrowthPct * 100)}%
                  <span className="ml-2 text-xs font-medium text-today-muted">
                    （变化幅度 { (avgMagnitudePct * 100).toFixed(2) }%）
                  </span>
                </p>

                <div className="rounded-control border border-line bg-surface px-2.5 py-2 font-mono text-2xs num text-muted">
                  公式：(a − b) ÷ <strong className="text-mark">(1 + b)</strong>
                  <br />= ({fmtSigned(avgDiff, 1)}%) ÷{" "}
                  <strong className="text-mark">{avgDenomB.toFixed(2)}</strong>
                </div>

                <p className="text-2xs leading-5 text-today-muted">
                  与现期均价 A/B 无关！注意两处高频雷：① 分母是<strong>份数增速 1 + b</strong>（不是 1 + a）；② 若 b &lt; 0，分母 &lt; 1 会使 |r| 大于 |a − b|。
                </p>
              </div>
            </div>
          ) : null}

          <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
            <strong className="text-ink">考场一句话口诀：</strong>
            看后缀一秒定生死——问「元/吨/万元」走变化量 (A/B)·(a−b)/(1+a) 且严禁套 &lt; |a−b|；问「%」走平均数增长率 (a−b)/(1+b)，问「幅度」取绝对值。
          </p>
        </div>
      ) : (
        /* ================================================================== */
        /* MODE 3: 年均增长率格尺法（7.4，扩 n=2/3/4/5 + 修复脱轨 + 代入试错）   */
        /* ================================================================== */
        <div className="space-y-4">
          {/* 期数 n 切换 + 场景预设 */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="年份间隔 n 选择">
              <span className="text-2xs font-medium text-subtle">间隔年数 n：</span>
              {CAGR_N_OPTIONS.map((nVal) => (
                <button
                  key={nVal}
                  type="button"
                  aria-pressed={cagrN === nVal}
                  onClick={() => handleCagrNChange(nVal)}
                  className={cn(
                    "min-h-[44px] min-w-[44px] rounded-control border px-2.5 py-1 font-mono text-xs font-bold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    cagrN === nVal
                      ? "border-line-strong bg-riso-butter text-riso-ink"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  n = {nVal}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="年均增长率典型预设">
              {CAGR_PRESETS.map((p) => {
                const active =
                  cagrN === p.n && baseVal === p.baseVal && endVal === p.endVal;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCagrN(p.n);
                      setBaseVal(p.baseVal);
                      setEndVal(p.endVal);
                      setTrialRate(p.n === 5 ? 5 : p.endVal > 220 ? 25 : 15);
                    }}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2.5 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={cagrBaseId} className="text-subtle">
                  基期量 A（第 0 年）
                </label>
                <span className="font-mono font-bold num text-ink">{baseVal}</span>
              </div>
              <input
                id={cagrBaseId}
                type="range"
                min={50}
                max={200}
                value={baseVal}
                onChange={(e) => setBaseVal(Number(e.target.value))}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>

            <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
              <div className="flex justify-between">
                <label htmlFor={cagrEndId} className="text-subtle">
                  末期量 B（{cagrN} 年后）
                </label>
                <span className="font-mono font-bold num text-accent">{endVal}</span>
              </div>
              <input
                id={cagrEndId}
                type="range"
                min={Math.max(52, Math.round(baseVal * ratioBounds.min))}
                max={Math.round(baseVal * ratioBounds.max)}
                value={clamp(
                  endVal,
                  Math.max(52, Math.round(baseVal * ratioBounds.min)),
                  Math.round(baseVal * ratioBounds.max),
                )}
                onChange={(e) => setEndVal(Number(e.target.value))}
                className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-control border border-line bg-surface-2/50 p-3.5 sm:p-4">
            <div
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono font-bold num text-ink">
                末/基 = {endVal} ÷ {baseVal} = {ratio.toFixed(3)}（n = {cagrN}）
              </span>
              <span className="font-mono text-2xs num text-muted">
                真实年均 r ={" "}
                <strong className="text-accent">{exactCagrPct.toFixed(2)}%</strong>
                {" · "}线性估大 ={" "}
                <strong className="text-mark">{linearEstPct.toFixed(1)}%</strong>
                {" · "}偏大{" "}
                <strong className="text-negative">+{overEstGap.toFixed(2)} pp</strong>
              </span>
            </div>

            {/* Mafs 复利曲线 vs 线性近似直线（动态横轴域，绿点永不脱轨） */}
            <div className="kg-mafs-host space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
                <span>上下拖动左侧黄点（y = 末/基 检索线），直观对比复利与线性交点</span>
                <span className="font-mono">
                  <span className="font-bold text-accent">― 真实 y=(1+r)^{cagrN}</span>
                  {"  "}
                  <span className="font-bold text-mark">╌ 线性 y=1+{cagrN}r</span>
                </span>
              </div>
              <Mafs
                height={275}
                pan={false}
                zoom={false}
                preserveAspectRatio={false}
                viewBox={{
                  x: [-xDomainMax * 0.08, xDomainMax],
                  y: [yDomainMin, yDomainMax],
                }}
              >
                <Coordinates.Cartesian
                  subdivisions={false}
                  xAxis={{ lines: xTickStep, labels: false }}
                  yAxis={{
                    lines: yTickStep,
                    labels: (n) =>
                      n >= 1.35 && n <= yDomainMax - 0.1 ? n.toFixed(1) : "",
                  }}
                />
                <Text x={-xDomainMax * 0.045} y={1.03} size={9.5} color="var(--subtle)">
                  1.0
                </Text>
                {xTicks.map((tick) => (
                  <Text
                    key={tick}
                    x={tick}
                    y={yDomainMin + ySpan * 0.05}
                    size={9.5}
                    color="var(--subtle)"
                  >
                    {`${tick}%`}
                  </Text>
                ))}

                {/* 真实复利曲线 y = (1 + r)^n */}
                <Plot.OfX
                  y={(x) => Math.pow(1 + Math.max(0, x) / 100, cagrN)}
                  color="var(--accent)"
                  weight={3}
                  domain={[0, 32]}
                />

                {/* 线性近似直线 y = 1 + n·r */}
                <Plot.OfX
                  y={(x) => 1 + (cagrN * Math.max(0, x)) / 100}
                  color="var(--mark)"
                  weight={2.2}
                  style="dashed"
                  domain={[0, xDomainMax - 0.5]}
                />

                {/* 6 个必背格尺桩子 */}
                {cagrRulerMarks.map((m) => (
                  <Point
                    key={m.r}
                    x={m.r}
                    y={m.ratio}
                    color={
                      trialRate === m.r
                        ? "var(--warning)"
                        : Math.abs(exactCagrPct - m.r) <= 2.5
                          ? "var(--positive)"
                          : "var(--accent)"
                    }
                  />
                ))}

                {/* 居中代入试错竖线（若选中试代 r） */}
                {trialRate !== null && trialRatio !== null ? (
                  <Line.Segment
                    point1={[trialRate, 1]}
                    point2={[trialRate, Math.min(yDomainMax - 0.05, trialRatio)]}
                    color="var(--warning)"
                    weight={1.8}
                    style="dashed"
                  />
                ) : null}

                {/* 水平检索线 y = 末/基 */}
                <Line.Segment
                  point1={[0, ratio]}
                  point2={[xDomainMax - 1, ratio]}
                  color="var(--warning)"
                  weight={1.8}
                  style="dashed"
                />

                {/* 真实交点垂线 */}
                <Line.Segment
                  point1={[exactCagrPct, ratio]}
                  point2={[exactCagrPct, 1]}
                  color="var(--accent)"
                  weight={2}
                  style="dashed"
                />
                {/* 线性交点垂线（精确坐标，永不脱离虚线） */}
                <Line.Segment
                  point1={[linearEstPct, ratio]}
                  point2={[linearEstPct, 1]}
                  color="var(--mark)"
                  weight={1.8}
                  style="dashed"
                />
                {/* 估大误差高亮横段 */}
                <Line.Segment
                  point1={[exactCagrPct, ratio]}
                  point2={[linearEstPct, ratio]}
                  color="var(--negative)"
                  weight={4}
                />

                <Point x={exactCagrPct} y={ratio} color="var(--accent)" />
                <Point x={linearEstPct} y={ratio} color="var(--mark)" />

                <Text
                  x={exactLabelX}
                  y={exactLabelY}
                  size={10}
                  color="var(--accent)"
                >
                  {`r=${exactCagrPct.toFixed(1)}%`}
                </Text>

                <Text
                  x={gapLabelX}
                  y={gapLabelY}
                  size={10}
                  color="var(--negative)"
                >
                  {`估大 +${overEstGap.toFixed(1)}pp`}
                </Text>

                {/* 可拖动检索线手柄 */}
                <MovablePoint
                  point={[0, ratio]}
                  constrain={([, y]) => [0, clamp(y, ratioBounds.min, ratioBounds.max)]}
                  onMove={handleDragRatio}
                  color="var(--warning)"
                />
              </Mafs>
            </div>

            {/* 居中代入试错格尺按钮 */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                <span className="font-semibold text-ink">
                  居中代入试错（点任一整数桩子，对比 (1+r)^{cagrN} 与目标 {ratio.toFixed(3)}）：
                </span>
                <span className="text-subtle">双击或点下方卡位可同步吸附</span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {cagrRulerMarks.map((mark) => {
                  const isTrial = trialRate === mark.r;
                  return (
                    <button
                      key={mark.r}
                      type="button"
                      aria-pressed={isTrial}
                      onClick={() => setTrialRate(mark.r)}
                      className={cn(
                        "min-h-[44px] rounded-control border-[1.5px] p-2 text-center font-mono num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                        isTrial
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      <div className="text-xs">试 {mark.r}%</div>
                      <div className="mt-0.5 text-2xs">{mark.ratio.toFixed(3)}</div>
                    </button>
                  );
                })}
              </div>

              {trialRate !== null && trialRatio !== null ? (
                <div
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line-strong bg-today-surface px-3 py-2 text-xs text-today-ink"
                >
                  <span className="font-mono num">
                    试代 <strong>r = {trialRate}%</strong> ⇒ (1 + {trialRate}%)^{cagrN} ={" "}
                    <strong>{trialRatio.toFixed(3)}</strong>{" "}
                    {Math.abs(trialRatio - ratio) < 0.015 ? (
                      <strong className="text-positive">
                        ≈ 目标 {ratio.toFixed(3)} ⇒ 精准锁死 r ≈ {trialRate}%！
                      </strong>
                    ) : trialRatio < ratio ? (
                      <strong className="text-accent">
                        &lt; 目标 {ratio.toFixed(3)} ⇒ 真实 r 必大于 {trialRate}%（秒排 ≤ {trialRate}% 选项）
                      </strong>
                    ) : (
                      <strong className="text-mark">
                        &gt; 目标 {ratio.toFixed(3)} ⇒ 真实 r 必小于 {trialRate}%（秒排 ≥ {trialRate}% 选项）
                      </strong>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEndVal(Math.round(baseVal * trialRatio))}
                    className="min-h-[44px] shrink-0 rounded-control border border-line bg-surface px-2.5 text-2xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    吸附到此桩子
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
            <strong className="text-ink">考场一句话口诀：</strong>
            复利曲线永远在直线之上，先算线性上界 (末/基 − 1)/n 排大项；排不完就挑选项居中整数 r 试代 (1+r)ⁿ 夹逼锁定！
          </p>
        </div>
      )}
    </section>
  );
}
