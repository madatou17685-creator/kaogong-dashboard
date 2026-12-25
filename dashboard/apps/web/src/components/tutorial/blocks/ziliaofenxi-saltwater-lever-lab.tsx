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
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

export type ZlxSaltwaterMode = "qualitative" | "find-ratio" | "error-fix";

const RATIOS = [
  { label: "1∶3", a1: 1, a2: 3, w1: 0.25 },
  { label: "1∶2", a1: 1, a2: 2, w1: 1 / 3 },
  { label: "1∶1", a1: 1, a2: 1, w1: 0.5 },
  { label: "2∶1", a1: 2, a2: 1, w1: 2 / 3 },
  { label: "3∶1", a1: 3, a2: 1, w1: 0.75 },
] as const;

// 5.1 定性三排序原创无剧透预设
const QUALITATIVE_PRESETS = [
  {
    id: "q-pos",
    label: "常规双正混合（6% 与 18%）",
    r1: 6,
    r2: 18,
    w1: 0.75,
    story: "A₁ 基期量是 A₂ 的 3 倍，整体增速必然严格夹在 6%～18% 之间且强烈偏向 6%（低于中点 12%）。",
  },
  {
    id: "q-zero",
    label: "跨零正负混合（−8% 与 +16%）",
    r1: -8,
    r2: 16,
    w1: 0.25,
    story: "一正一负混合照样居中偏大：中点为 +4%，A₂ 基期更大，整体稳落在 +4%～+16% 右半区。",
  },
  {
    id: "q-surplus",
    label: "顺差变式（进口 −4%、顺差 +28%）",
    r1: -4,
    r2: 28,
    w1: 0.67,
    story: "牢记「出口 = 进口 + 顺差」，居中当支点的是【出口】而非顺差！切忌把顺差放中间。",
  },
] as const;

// 5.2 已知三 R 求量比原创无剧透预设（避开 5.2 盲测 10/25/18、20/30/22 等）
const FIND_RATIO_PRESETS = [
  {
    id: "fr-growth-basic",
    label: "增速反比 1∶2（6% / 24% → 18%）",
    r1: 6,
    r2: 24,
    w1: 1 / 3,
    metric: "growth" as const,
    story: "距离 d₁ = 12、d₂ = 6 ⇒ 基期比 A₁∶A₂ = 6∶12 = 1∶2；若题问现期比，须再乘 1.06/1.24 缩水为 0.43。",
  },
  {
    id: "fr-growth-neg",
    label: "跨零大增速差（−12% / +18% → +8%）",
    r1: -12,
    r2: 18,
    w1: 1 / 3,
    metric: "growth" as const,
    story: "两增速差 30pp，距离反比 1∶2（0.50）是基期比；乘修正因子 0.88/1.18 后现期比骤降至 0.37！",
  },
  {
    id: "fr-avg-people",
    label: "人均求人数比（平均数模式：8 / 32 → 24）",
    r1: 8,
    r2: 32,
    w1: 1 / 3,
    metric: "average" as const,
    story: "看到「求人数、城乡人口比、男女比例」，平均数分母就是当年人数，距离反比 1∶2 直接就是现期人数比，无需修正！",
  },
] as const;

// 5.3 误差修正原创无剧透预设
const ERROR_FIX_PRESETS = [
  {
    id: "ef-safe",
    label: "微差安全区（6% 与 14%）",
    r1: 6,
    r2: 14,
    w1: 0.5,
    solveDir: "overall" as const,
    story: "两增速仅差 8pp，现期量代基期量误差不到 0.15pp，选项不极近时放心直估。",
  },
  {
    id: "ef-big-drift",
    label: "⚠ 高增速大漂移（−6% 与 +36%）",
    r1: -6,
    r2: 36,
    w1: 0.5,
    solveDir: "overall" as const,
    story: "增速差达 42pp！现期估偏高 +3.82pp——正求整体时，真值永远更偏向增速小的一方（R真 < R现期估）。",
  },
  {
    id: "ef-surplus",
    label: "顺差出口居中（进口 −8%、顺差 +28%）",
    r1: -8,
    r2: 28,
    w1: 0.67,
    solveDir: "overall" as const,
    story: "出口 = 进口 + 顺差：顺差高增速导致现期“虚胖”，用现期占比算出口增速会明显偏高。",
  },
  {
    id: "ef-reverse-part",
    label: "⚠ 反求部分对偶（知整体+部分1求部分2）",
    r1: 4,
    r2: 32,
    w1: 2 / 3,
    solveDir: "reverse" as const,
    story: "反求另一部分 R₂ 时规律反转：因为高增速项现期虚胖拉小了 B₁/B₂，用现期比反推的 R₂ 永远偏小（R₂真 > R₂现期估）！",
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

export function ZiliaofenxiSaltwaterLeverLab({
  mode = "error-fix",
}: {
  mode?: ZlxSaltwaterMode;
} = {}) {
  const initPreset =
    mode === "qualitative"
      ? QUALITATIVE_PRESETS[0]
      : mode === "find-ratio"
        ? FIND_RATIO_PRESETS[0]
        : ERROR_FIX_PRESETS[1];

  const [r1, setR1] = useState<number>(initPreset.r1);
  const [r2, setR2] = useState<number>(initPreset.r2);
  const [w1, setW1] = useState<number>(initPreset.w1);
  const [story, setStory] = useState<string>(initPreset.story);

  // 5.2 专属：增长率（基期→现期修正） vs 平均数/比重（直出当期人数比）
  const [metricKind, setMetricKind] = useState<"growth" | "average">("growth");

  // 5.3 专属：正求整体混合 R vs 反求另一部分 R₂；以及误差点开关
  const [solveDir, setSolveDir] = useState<"overall" | "reverse">("overall");
  const [showPresentTrap, setShowPresentTrap] = useState<boolean>(
    mode === "error-fix",
  );

  // 试错自测开关（5.1 判半区 / 5.2 判反比方向）
  const [quizMode, setQuizMode] = useState(false);
  const [quizPick, setQuizPick] = useState<string | null>(null);

  const r1Id = useId();
  const r2Id = useId();
  const rMixId = useId();

  const handleR1 = (next: number) => {
    let safe = clamp(Math.round(next), -20, 40);
    if (Math.abs(safe - r2) < 2) {
      safe = r2 - 2 >= -20 ? r2 - 2 : r2 + 2;
    }
    setR1(safe);
    setQuizPick(null);
  };

  const handleR2 = (next: number) => {
    let safe = clamp(Math.round(next), -20, 40);
    if (Math.abs(safe - r1) < 2) {
      safe = r1 + 2 <= 40 ? r1 + 2 : r1 - 2;
    }
    setR2(safe);
    setQuizPick(null);
  };

  const w2 = 1 - w1;
  const rTrue = w1 * r1 + w2 * r2;
  const midPoint = (r1 + r2) / 2;

  // 现期量 B1, B2（仅增长率口径受 1+r 缩放）
  const b1 = w1 * (1 + r1 / 100);
  const b2 = w2 * (1 + r2 / 100);
  const baseRatioVal = w1 / w2;
  const presentRatioVal = b1 / b2;

  // 5.3 误差计算：
  // 正求整体：用现期比 B1:B2 错代基期比算出的 R_trap
  const rTrapOverall = (b1 * r1 + b2 * r2) / (b1 + b2);
  const driftOverall = rTrapOverall - rTrue; // 恒 >= 0（R_真 <= R_现期估）

  // 反求部分 R2：已知真实整体 R = rTrue、部分1增速 r1、现期比 B1/B2，若误用现期比反推 R2
  // r2_trap = rTrue + (B1/B2) * (rTrue - r1)
  const r2TrapReverse = rTrue + presentRatioVal * (rTrue - r1);
  const driftReverse = r2TrapReverse - r2; // 恒 <= 0（R2_真 >= R2_现期估）

  const loR = Math.min(r1, r2);
  const hiR = Math.max(r1, r2);
  const span = Math.max(2, hiR - loR);
  const mixMin = Number((loR + span * 0.1).toFixed(1));
  const mixMax = Number((hiR - span * 0.1).toFixed(1));

  const setRFromFulcrum = (x: number) => {
    const clampedX = clamp(x, mixMin, mixMax);
    const nextW1 = clamp((r2 - clampedX) / (r2 - r1), 0.1, 0.9);
    setW1(nextW1);
    setQuizPick(null);
  };

  // 平滑连续视域（消除 span=19→20 缩放跳变 + 充足边距防边缘文字裁切）
  const activeTrapX =
    mode === "error-fix" && showPresentTrap
      ? solveDir === "overall"
        ? rTrapOverall
        : r2TrapReverse
      : rTrue;
  const minKeyX = Math.min(loR, activeTrapX);
  const maxKeyX = Math.max(hiR, activeTrapX);
  const keySpan = Math.max(6, maxKeyX - minKeyX);
  const padRaw = Math.max(4, Math.ceil(keySpan * 0.24));
  const axisMin = clamp(Math.floor((minKeyX - padRaw) / 5) * 5, -80, 35);
  const axisMax = clamp(Math.ceil((maxKeyX + padRaw) / 5) * 5, -15, 45);
  const viewSpan = Math.max(10, axisMax - axisMin);
  const xPad = Math.max(2.5, viewSpan * 0.12);
  const tickStep = useMemo(() => {
    if (viewSpan <= 16) return 2;
    if (viewSpan <= 35) return 5;
    if (viewSpan <= 70) return 10;
    return 20;
  }, [viewSpan]);
  const triHalf = Math.max(0.45, viewSpan * 0.022);

  // 安全标签 x 夹紧（永不贴边被 SVG 裁切）
  const clampLabelX = (x: number) =>
    clamp(x, axisMin + viewSpan * 0.06, axisMax - viewSpan * 0.06);

  const matchedPreset = RATIOS.find((p) => Math.abs(p.w1 - w1) < 0.015);
  const arm1 = Math.abs(rTrue - r1);
  const arm2 = Math.abs(r2 - rTrue);
  const narrowArm = Math.min(arm1, arm2) < viewSpan * 0.24;

  const xTicks = useMemo(() => {
    const out: number[] = [];
    const start = Math.ceil(axisMin / tickStep) * tickStep;
    for (let v = start; v <= axisMax; v += tickStep) {
      out.push(v);
    }
    return out;
  }, [axisMin, axisMax, tickStep]);

  const unitSuffix = mode === "find-ratio" && metricKind === "average" ? "" : "%";

  // 5.1 自测正确答案：落于中点左/中/右
  const qualAnswer: "left" | "mid" | "right" =
    Math.abs(rTrue - midPoint) < 0.2
      ? "mid"
      : rTrue < midPoint
        ? "left"
        : "right";

  // 5.2 自测正确答案：反比 d2:d1
  const findRatioAnswer = "inverse";

  const showLeverAnswer = !quizMode || quizPick !== null;

  return (
    <section
      data-visual-lab="zlx-saltwater-lever"
      className="riso-sheet space-y-3.5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            {mode === "qualitative"
              ? "互动教具 · 盐水三排序定性跷跷板（居中偏大）"
              : mode === "find-ratio"
                ? "互动教具 · 线段反比求量比（基期比 vs 现期比）"
                : "互动教具 · 盐水动态杠杆 &「现期代基期」误差验证"}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "find-ratio" ? (
            <div
              role="group"
              aria-label="指标分母口径切换"
              className="inline-flex rounded-control border border-line-strong bg-surface-2 p-0.5 text-2xs"
            >
              <button
                type="button"
                aria-pressed={metricKind === "growth"}
                onClick={() => {
                  setMetricKind("growth");
                  setQuizPick(null);
                }}
                className={cn(
                  "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  metricKind === "growth"
                    ? "bg-riso-butter text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                增长率（需修正现期）
              </button>
              <button
                type="button"
                aria-pressed={metricKind === "average"}
                onClick={() => {
                  setMetricKind("average");
                  setQuizPick(null);
                }}
                className={cn(
                  "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  metricKind === "average"
                    ? "bg-riso-mint text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                平均数/人数（直出）
              </button>
            </div>
          ) : null}

          {mode === "error-fix" ? (
            <>
              <div
                role="group"
                aria-label="求解方向切换"
                className="inline-flex rounded-control border border-line-strong bg-surface-2 p-0.5 text-2xs"
              >
                <button
                  type="button"
                  aria-pressed={solveDir === "overall"}
                  onClick={() => setSolveDir("overall")}
                  className={cn(
                    "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    solveDir === "overall"
                      ? "bg-riso-butter text-riso-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  正求整体 R
                </button>
                <button
                  type="button"
                  aria-pressed={solveDir === "reverse"}
                  onClick={() => setSolveDir("reverse")}
                  className={cn(
                    "min-h-[44px] rounded-control px-2.5 py-1 font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    solveDir === "reverse"
                      ? "bg-riso-coral text-riso-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  反求部分 R₂
                </button>
              </div>
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-1 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={showPresentTrap}
                  onChange={(e) => setShowPresentTrap(e.target.checked)}
                  className="tap-expand size-4 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                />
                叠加现期近似偏移点
              </label>
            </>
          ) : (
            <button
              type="button"
              aria-pressed={quizMode}
              onClick={() => {
                setQuizMode((v) => !v);
                setQuizPick(null);
              }}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                quizMode
                  ? "border-line-strong bg-riso-butter text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {quizMode ? (
                <EyeOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Eye className="size-3.5" aria-hidden="true" />
              )}
              {quizMode
                ? "退出自测"
                : mode === "qualitative"
                  ? "先猜落点半区"
                  : "口算距离反比"}
            </button>
          )}
        </div>
      </div>

      {/* 场景化预设按钮组 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="典型考场场景预设">
        {mode === "qualitative"
          ? QUALITATIVE_PRESETS.map((p) => {
              const active = r1 === p.r1 && r2 === p.r2 && Math.abs(w1 - p.w1) < 0.02;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setR1(p.r1);
                    setR2(p.r2);
                    setW1(p.w1);
                    setStory(p.story);
                    setQuizPick(null);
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
            })
          : mode === "find-ratio"
            ? FIND_RATIO_PRESETS.map((p) => {
                const active =
                  r1 === p.r1 &&
                  r2 === p.r2 &&
                  Math.abs(w1 - p.w1) < 0.02 &&
                  metricKind === p.metric;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setR1(p.r1);
                      setR2(p.r2);
                      setW1(p.w1);
                      setMetricKind(p.metric);
                      setStory(p.story);
                      setQuizPick(null);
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
              })
            : ERROR_FIX_PRESETS.map((p) => {
                const active =
                  r1 === p.r1 &&
                  r2 === p.r2 &&
                  Math.abs(w1 - p.w1) < 0.02 &&
                  solveDir === p.solveDir;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setR1(p.r1);
                      setR2(p.r2);
                      setW1(p.w1);
                      setSolveDir(p.solveDir);
                      setShowPresentTrap(true);
                      setStory(p.story);
                    }}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2.5 py-1 text-2xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      active
                        ? p.id === "ef-reverse-part"
                          ? "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
      </div>

      <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
        <strong className="text-accent">场景直觉：</strong>
        {story}
      </p>

      {/* 交互滑杆 */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={r1Id}>
              {metricKind === "average" && mode === "find-ratio"
                ? "部分 1 均值 r₁"
                : "部分 1 增速 R₁"}
            </label>
            <strong className="font-mono num text-accent">
              {r1}
              {unitSuffix}
            </strong>
          </div>
          <input
            id={r1Id}
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r1}
            onChange={(e) => handleR1(Number(e.target.value))}
            aria-label="调整部分 1 数值 R1"
            className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>

        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={r2Id}>
              {metricKind === "average" && mode === "find-ratio"
                ? "部分 2 均值 r₂"
                : "部分 2 增速 R₂"}
            </label>
            <strong className="font-mono num text-positive">
              {r2}
              {unitSuffix}
            </strong>
          </div>
          <input
            id={r2Id}
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r2}
            onChange={(e) => handleR2(Number(e.target.value))}
            aria-label="调整部分 2 数值 R2"
            className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>

        <div className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={rMixId}>混合支点 R</label>
            <strong className="font-mono num text-warning">
              {showLeverAnswer ? `${rTrue.toFixed(1)}${unitSuffix}` : "？"}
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
            aria-label="调整混合支点 R"
            className="min-h-[44px] w-full accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>
      </div>

      {/* 量比预设行（5.1 用定性大小按钮；5.2/5.3 用精确比值预设） */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">
          {mode === "qualitative"
            ? "调节哪边基期量更大："
            : metricKind === "average" && mode === "find-ratio"
              ? "当期人数比 C₁∶C₂："
              : "基期量之比 A₁∶A₂："}
        </span>
        {mode === "qualitative"
          ? (
              [
                { label: "A₁ 更大（偏向左）", w1: 0.75 },
                { label: "A₁ = A₂（正中点）", w1: 0.5 },
                { label: "A₂ 更大（偏向右）", w1: 0.25 },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                aria-pressed={Math.abs(w1 - opt.w1) < 0.03}
                onClick={() => {
                  setW1(opt.w1);
                  setQuizPick(null);
                }}
                className={cn(
                  "min-h-[44px] rounded-control border px-3 py-1 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  Math.abs(w1 - opt.w1) < 0.03
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))
          : RATIOS.map((rt) => (
              <button
                key={rt.label}
                type="button"
                aria-pressed={matchedPreset?.label === rt.label}
                onClick={() => {
                  setW1(rt.w1);
                  setQuizPick(null);
                }}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border px-3 py-1 font-mono text-xs font-medium num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  matchedPreset?.label === rt.label
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {rt.label}
              </button>
            ))}
      </div>

      {/* 自测问答条（5.1 / 5.2） */}
      {quizMode && quizPick === null ? (
        <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-today-surface p-3.5 text-xs">
          {mode === "qualitative" ? (
            <>
              <p className="font-semibold text-today-ink">
                两端为 <span className="font-mono num">{r1}%</span> 与{" "}
                <span className="font-mono num">{r2}%</span>（中点{" "}
                <span className="font-mono num">{midPoint.toFixed(1)}%</span>），当前{" "}
                <strong>
                  {w1 > 0.52 ? "部分 1 基期更大" : w1 < 0.48 ? "部分 2 基期更大" : "两基期相等"}
                </strong>
                。整体混合增速 R 落在哪个区间？
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["left", `左半区（${loR}% ～ ${midPoint.toFixed(1)}%）`],
                    ["mid", `恰好中点（${midPoint.toFixed(1)}%）`],
                    ["right", `右半区（${midPoint.toFixed(1)}% ～ ${hiR}%）`],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setQuizPick(k)}
                    className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold text-today-ink">
                已知距离 d₁ = <span className="font-mono num">{arm1.toFixed(1)}</span>、d₂ ={" "}
                <span className="font-mono num">{arm2.toFixed(1)}</span>。对应量之比{" "}
                {metricKind === "average" ? "C₁ ∶ C₂" : "基期 A₁ ∶ A₂"} 等于？
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setQuizPick("inverse")}
                  className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-medium num text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  d₂ ∶ d₁ = {arm2.toFixed(1)} ∶ {arm1.toFixed(1)}（约 {baseRatioVal.toFixed(2)}）
                </button>
                <button
                  type="button"
                  onClick={() => setQuizPick("direct-trap")}
                  className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-medium num text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  d₁ ∶ d₂ = {arm1.toFixed(1)} ∶ {arm2.toFixed(1)}（约 {(1 / baseRatioVal).toFixed(2)}）
                </button>
                <button
                  type="button"
                  onClick={() => setQuizPick("ratio-trap")}
                  className="min-h-[44px] rounded-control border border-line-strong bg-surface px-3 py-2 font-mono text-xs font-medium num text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  直接 R₁ ∶ R₂
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {quizMode && quizPick !== null ? (
        <div
          aria-live="polite"
          className={cn(
            "flex items-center gap-2 rounded-control border px-3 py-2 text-xs",
            (mode === "qualitative" ? quizPick === qualAnswer : quizPick === findRatioAnswer)
              ? "border-positive/50 bg-positive-soft text-positive"
              : "border-negative/50 bg-negative-soft text-negative",
          )}
        >
          {(mode === "qualitative" ? quizPick === qualAnswer : quizPick === findRatioAnswer) ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="text-ink">
            {mode === "qualitative"
              ? quizPick === qualAnswer
                ? `正确！混合支点 R = ${rTrue.toFixed(1)}%，偏向基期量大的一侧。`
                : `看反偏向了：中点为 ${midPoint.toFixed(1)}%，哪边基期量更大，支点就越靠近哪边（实际 R = ${rTrue.toFixed(1)}%）。`
              : quizPick === findRatioAnswer
                ? `正确！量与距离成反比（离谁近谁量大），故比值为 d₂ ∶ d₁ ≈ ${baseRatioVal.toFixed(2)}。`
                : `踩进写反坑！杠杆原理「距离越短、重量越重」，必须是交叉反比 d₂ ∶ d₁ = ${arm2.toFixed(1)} ∶ ${arm1.toFixed(1)}。`}
          </span>
        </div>
      ) : null}

      {/* Mafs 可拖数轴杠杆（平滑缩放 + 边缘夹紧防裁切） */}
      <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
          <span className="text-subtle">
            直接拖动红点 R₁、绿点 R₂ 与黄点支点 R，观察杠杆实时联动
          </span>
          <span className="rounded border border-mark/40 bg-mark-soft px-1.5 py-0.5 font-mono num text-mark">
            视域 {axisMin}
            {unitSuffix} ～ {axisMax}
            {unitSuffix}
          </span>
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

          {xTicks.map((tick) => (
            <Text key={tick} x={tick} y={-0.98} size={10} color="var(--subtle)">
              {`${tick}${unitSuffix}`}
            </Text>
          ))}

          {/* 活跃杠杆主线段 */}
          <Line.Segment
            point1={[r1, 0]}
            point2={[r2, 0]}
            color="var(--ink)"
            weight={4.2}
          />

          {/* 5.1 定性中点参考虚线 */}
          {mode === "qualitative" ? (
            <>
              <Line.Segment
                point1={[midPoint, -0.5]}
                point2={[midPoint, 1.35]}
                color="var(--subtle)"
                style="dashed"
                weight={1.5}
              />
              <Text
                x={clampLabelX(midPoint)}
                y={1.68}
                size={10}
                color="var(--subtle)"
              >
                {`中点 ${midPoint.toFixed(1)}%`}
              </Text>
            </>
          ) : null}

          {/* 5.2 & 5.3 显示臂长标尺 d1, d2 */}
          {mode !== "qualitative" && showLeverAnswer ? (
            <>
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
                x={clampLabelX((r1 + rTrue) / 2)}
                y={narrowArm ? 1.52 : 1.32}
                size={10}
                color="var(--accent)"
              >
                {`d₁=${arm1.toFixed(1)}`}
              </Text>
              <Text
                x={clampLabelX((rTrue + r2) / 2)}
                y={narrowArm ? 0.45 : 1.32}
                size={10}
                color="var(--positive)"
              >
                {`d₂=${arm2.toFixed(1)}`}
              </Text>
            </>
          ) : null}

          {/* 端点标签（边缘夹紧） */}
          <Text x={clampLabelX(r1)} y={2.25} size={10} color="var(--accent)">
            {`R₁=${r1}${unitSuffix}`}
          </Text>
          <Text x={clampLabelX(r2)} y={2.25} size={10} color="var(--positive)">
            {`R₂=${r2}${unitSuffix}`}
          </Text>

          {/* 真实支点三角形 */}
          {showLeverAnswer ? (
            <>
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
              <Text
                x={clampLabelX(rTrue)}
                y={-1.58}
                size={10.5}
                color="var(--warning)"
              >
                {`真 R=${rTrue.toFixed(1)}${unitSuffix}`}
              </Text>
            </>
          ) : null}

          {/* 5.3 现期近似偏移点（正求整体 vs 反求部分） */}
          {mode === "error-fix" &&
          showPresentTrap &&
          Math.abs(solveDir === "overall" ? driftOverall : driftReverse) >= 0.05 ? (
            solveDir === "overall" ? (
              <>
                <Line.Segment
                  point1={[rTrue, -0.02]}
                  point2={[rTrapOverall, -0.02]}
                  color="var(--negative)"
                  weight={3}
                />
                <Line.Segment
                  point1={[rTrapOverall, 0.55]}
                  point2={[rTrapOverall, -2.0]}
                  color="var(--negative)"
                  style="dashed"
                  weight={1.8}
                />
                <Point x={rTrapOverall} y={0} color="var(--negative)" />
                <Text
                  x={clampLabelX(rTrapOverall)}
                  y={-2.36}
                  size={10}
                  color="var(--negative)"
                >
                  {`现期估 ${rTrapOverall.toFixed(1)}%`}
                </Text>
              </>
            ) : (
              <>
                <Line.Segment
                  point1={[r2, -0.02]}
                  point2={[r2TrapReverse, -0.02]}
                  color="var(--negative)"
                  weight={3}
                />
                <Line.Segment
                  point1={[r2TrapReverse, 0.55]}
                  point2={[r2TrapReverse, -2.0]}
                  color="var(--negative)"
                  style="dashed"
                  weight={1.8}
                />
                <Point x={r2TrapReverse} y={0} color="var(--negative)" />
                <Text
                  x={clampLabelX(r2TrapReverse)}
                  y={-2.36}
                  size={10}
                  color="var(--negative)"
                >
                  {`反推估 ${r2TrapReverse.toFixed(1)}%`}
                </Text>
              </>
            )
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
          {showLeverAnswer ? (
            <MovablePoint
              point={[rTrue, 0]}
              color="var(--warning)"
              constrain={([x]) => [clamp(x, mixMin, mixMax), 0]}
              onMove={([x]) => setRFromFulcrum(x)}
            />
          ) : null}
        </Mafs>
      </div>

      {/* 底部实时读数与结论面板（分模式精准呈现，全部 aria-live="polite"） */}
      {showLeverAnswer ? (
        <div aria-live="polite" className="grid gap-2 text-xs sm:grid-cols-2">
          {mode === "qualitative" ? (
            <>
              <div className="rounded-control border border-line bg-surface-2/55 px-3 py-2.5">
                <span className="text-subtle">① 第一层定性（居中）：</span>
                <strong className="font-mono num text-ink">
                  {loR}% &lt; {rTrue.toFixed(1)}% &lt; {hiR}%
                </strong>
              </div>
              <div className="rounded-control border border-line bg-surface-2/55 px-3 py-2.5 text-ink num">
                <span className="text-subtle">② 第二层定性（偏向）：</span>
                {Math.abs(rTrue - midPoint) < 0.2
                  ? `两基期相等 ⇒ 恰好落在中点 ${midPoint.toFixed(1)}%。`
                  : rTrue < midPoint
                    ? `落在左半区（< 中点 ${midPoint.toFixed(1)}%），偏向左侧更大量。`
                    : `落在右半区（> 中点 ${midPoint.toFixed(1)}%），偏向右侧更大量。`}
              </div>
            </>
          ) : mode === "find-ratio" ? (
            <>
              <div className="space-y-1.5 rounded-control border border-line bg-surface-2/55 px-3 py-2.5">
                <p className="text-subtle">
                  {metricKind === "average"
                    ? "距离反比 ＝ 当期人数/整体比（直接出答案！）"
                    : "① 距离反比 ＝ 基期量之比 A₁∶A₂"}
                </p>
                <p className="font-mono text-sm font-bold num text-ink">
                  d₂∶d₁ = {arm2.toFixed(1)}∶{arm1.toFixed(1)} ≈{" "}
                  {matchedPreset ? matchedPreset.label : `${baseRatioVal.toFixed(2)}∶1`}
                  （比值 {baseRatioVal.toFixed(2)}）
                </p>
                <div className="h-2.5 w-full overflow-hidden rounded-full border border-line bg-surface">
                  <div
                    className="h-full bg-accent/80 motion-safe:transition-[width] motion-reduce:transition-none"
                    style={{ width: `${clamp(w1 * 100, 8, 92)}%` }}
                  />
                </div>
              </div>

              <div
                className={cn(
                  "space-y-1.5 rounded-control border px-3 py-2.5",
                  metricKind === "growth" && Math.abs(r1 - r2) >= 10
                    ? "border-warning/60 bg-warning-soft/35"
                    : "border-line bg-surface-2/55",
                )}
              >
                {metricKind === "average" ? (
                  <>
                    <p className="font-semibold text-positive">
                      ② 平均数/比重模式：无需乘 (1+r₁)/(1+r₂)！
                    </p>
                    <p className="text-2xs leading-5 text-muted">
                      因为平均数分母就是当年总人数/天数，交叉反比 {baseRatioVal.toFixed(2)} 直接就是当期人数比。
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-subtle">
                      ② 若题问现期比 B₁∶B₂（须乘 (1+r₁)/(1+r₂)）：
                    </p>
                    <p className="font-mono text-sm font-bold num text-accent">
                      {baseRatioVal.toFixed(2)} × {(1 + r1 / 100).toFixed(2)} /{" "}
                      {(1 + r2 / 100).toFixed(2)} = {presentRatioVal.toFixed(2)}
                      <span className="ml-1 text-2xs font-normal text-muted">
                        （{presentRatioVal < baseRatioVal ? "比基期更小" : "比基期更大"}）
                      </span>
                    </p>
                    <div className="h-2.5 w-full overflow-hidden rounded-full border border-line bg-surface">
                      <div
                        className="h-full bg-mark/80 motion-safe:transition-[width] motion-reduce:transition-none"
                        style={{
                          width: `${clamp((b1 / (b1 + b2)) * 100, 8, 92)}%`,
                        }}
                      />
                    </div>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="rounded-control border border-line bg-surface-2/55 px-3 py-2.5">
                <span className="text-subtle">反比核验：</span>
                <span className="font-mono num text-ink">
                  d₁ = {arm1.toFixed(1)}% ｜ d₂ = {arm2.toFixed(1)}% ⇒ A₁∶A₂ ={" "}
                  {matchedPreset ? matchedPreset.label : `${baseRatioVal.toFixed(2)}∶1`}
                </span>
              </div>
              <div
                className={cn(
                  "rounded-control border px-3 py-2.5 num",
                  Math.abs(solveDir === "overall" ? driftOverall : driftReverse) >= 0.3
                    ? "border-negative/45 bg-negative-soft/30 text-ink"
                    : "border-line bg-surface-2/55 text-muted",
                )}
              >
                {solveDir === "overall" ? (
                  Math.abs(driftOverall) < 0.3 ? (
                    `增速差 ${Math.abs(r2 - r1)}pp 较小，现期代基期仅偏 ${fmtSigned(driftOverall)}pp（安全）。`
                  ) : (
                    <>
                      <strong>正求整体偏移：</strong>现期估{" "}
                      <span className="font-mono">{rTrapOverall.toFixed(1)}%</span> 比真值{" "}
                      <span className="font-mono">{rTrue.toFixed(1)}%</span> 偏高{" "}
                      <strong className="font-mono text-negative">
                        {fmtSigned(driftOverall)}pp
                      </strong>
                      （真值更偏向增速小者！）
                    </>
                  )
                ) : (
                  <>
                    <strong>反求部分 R₂ 对偶偏移：</strong>现期比反推{" "}
                    <span className="font-mono">{r2TrapReverse.toFixed(1)}%</span> 比真值{" "}
                    <span className="font-mono">{r2}%</span> 偏低{" "}
                    <strong className="font-mono text-negative">
                      {fmtSigned(driftReverse)}pp
                    </strong>
                    （反求部分时真值恒大于现期估！）
                  </>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}

      <p className="rounded-control border border-line bg-surface-2/45 px-3 py-2 text-2xs leading-5 text-muted">
        <strong className="text-ink">考场一句话口诀：</strong>
        {mode === "qualitative"
          ? "整体居中、偏向基期量大者；先卡中点排两项，70% 混合增速题 5 秒秒杀！"
          : mode === "find-ratio"
            ? "量与距离成反比（离谁近谁量大）；平均数交叉直出当期人数比，增长率交叉出基期比（问现期必乘 (1+r₁)/(1+r₂)）！"
            : "增速差 > 15pp 时警惕虚胖：正求整体时真值偏小（向低增速靠），反求部分时真值恒偏大（高于现期估）！"}
      </p>
    </section>
  );
}
