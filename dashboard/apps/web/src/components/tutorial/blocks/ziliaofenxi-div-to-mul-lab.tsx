"use client";

import { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calculator,
  CheckCircle2,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";

interface DivMulPreset {
  id: string;
  label: string;
  tag: string;
  b: number;
  rPct: number;
  story: string;
}

const DIV_MUL_PRESETS: readonly DivMulPreset[] = [
  {
    id: "intro-discount",
    label: "入门直觉：降价 5%",
    tag: "先看这个",
    b: 1000,
    rPct: -5.0,
    story: "原价衣服打 95 折后卖 1000 元，直接加回 5%（50 元）够不够？看 +r² 补丁怎么找回漏算的 2.5 元！",
  },
  {
    id: "neg-52",
    label: "负增长主力 -5.2%",
    tag: "负增长主力",
    b: 4280,
    rPct: -5.2,
    story: "负增长 [-10%, 0%] 是化除为乘的第一主场：r' = 5.2% + 0.27% ≈ 5.5%，拆成 5% + 0.5% 秒算。",
  },
  {
    id: "neg-77",
    label: "联动百化分 -7.7%",
    tag: "联动 1/12",
    b: 3720,
    rPct: -7.7,
    story: "r' = 7.7% + 0.59% = 8.29%，刚好撞上百化分 1/12（8.33%）！直接 3720 ÷ 12 = 310 一步出减少量。",
  },
  {
    id: "pos-64",
    label: "正增长对照 +6.4%",
    tag: "正增长对照",
    b: 6250,
    rPct: 6.4,
    story: "正增长现期比基期“胖”，直接 B×r 会多算一截！用 r' = 6.4% − 0.41% ≈ 6.0% 把溢出切回，直乘 6% 得 375。",
  },
  {
    id: "over-limit",
    label: "超界红灯 -14.2%",
    tag: "超 10% 红线",
    b: 4200,
    rPct: -14.2,
    story: "|R| 超过 10% 后，三阶尾巴 r³ 开始发胖，升级版误差也超过 1.5%——此时应立刻改用 415 份数法（≈ -1/7）！",
  },
];

interface FractionAnchor {
  n: number;
  pct: number;
  label: string;
}

const FRACTION_ANCHORS: readonly FractionAnchor[] = [
  { n: 6, pct: 16.67, label: "1/6" },
  { n: 7, pct: 14.29, label: "1/7" },
  { n: 8, pct: 12.5, label: "1/8" },
  { n: 9, pct: 11.11, label: "1/9" },
  { n: 10, pct: 10.0, label: "1/10" },
  { n: 11, pct: 9.09, label: "1/11" },
  { n: 12, pct: 8.33, label: "1/12" },
  { n: 13, pct: 7.69, label: "1/13" },
  { n: 14, pct: 7.14, label: "1/14" },
  { n: 15, pct: 6.67, label: "1/15" },
  { n: 16, pct: 6.25, label: "1/16" },
  { n: 20, pct: 5.0, label: "1/20" },
  { n: 25, pct: 4.0, label: "1/25" },
  { n: 40, pct: 2.5, label: "1/40" },
  { n: 50, pct: 2.0, label: "1/50" },
];

function fmt1(v: number): string {
  return Number.isInteger(Number(v.toFixed(1))) ? v.toFixed(0) : v.toFixed(1);
}

function fmt2(v: number): string {
  return v.toFixed(2);
}

function matchFractionAnchor(pct: number): FractionAnchor | null {
  // 若已贴近好算的整百分比（如 7.02% ≈ 7%、6.01% ≈ 6%），直接乘比百化分除 14/16 更顺手
  const nearestInt = Math.round(pct);
  if (
    nearestInt !== 5 &&
    nearestInt !== 10 &&
    nearestInt !== 4 &&
    nearestInt !== 2 &&
    Math.abs(pct - nearestInt) <= 0.08
  ) {
    return null;
  }
  let best: FractionAnchor | null = null;
  let bestDiff = Infinity;
  for (const a of FRACTION_ANCHORS) {
    const diff = Math.abs(pct - a.pct);
    if (diff <= 0.1 && diff < bestDiff) {
      best = a;
      bestDiff = diff;
    }
  }
  return best;
}

/** 自动生成「一增一减」口算 r² 的人话拆解 */
function buildRSquaredTrick(rAbsPct: number): {
  exactPct: number;
  roundedPct: number;
  trickText: string;
} {
  const exactPct = (rAbsPct * rAbsPct) / 100;
  const roundedPct = Number(exactPct.toFixed(2));
  const nearestInt = Math.round(rAbsPct);
  const diff = Math.abs(rAbsPct - nearestInt);

  if (rAbsPct === 0) {
    return { exactPct: 0, roundedPct: 0, trickText: "0%² = 0%" };
  }
  if (diff < 0.05) {
    return {
      exactPct,
      roundedPct,
      trickText: `${nearestInt} × ${nearestInt} = ${nearestInt * nearestInt} → 移两位小数得 ${fmt2(exactPct)}%`,
    };
  }
  const partner = Number((2 * rAbsPct - nearestInt).toFixed(1));
  const prod = Number((nearestInt * partner).toFixed(1));
  return {
    exactPct,
    roundedPct,
    trickText: `一增一减：${rAbsPct.toFixed(1)}² ≈ ${nearestInt} × ${partner.toFixed(1)} = ${prod} → 约 ${fmt2(prod / 100)}%（粗记 ${exactPct.toFixed(1)}%）`,
  };
}

/** 自动把 B × r' 拆成最顺手的两步口算 */
function buildSplitMulSteps(
  b: number,
  ratePct: number,
): {
  expr: string;
  calcLine: string;
  result: number;
} {
  const isQuarterStep = Math.abs(ratePct * 4 - Math.round(ratePct * 4)) < 0.04;
  const rVal = isQuarterStep ? Number(ratePct.toFixed(2)) : Number(ratePct.toFixed(1));
  if (rVal <= 0) {
    return { expr: `${b} × 0%`, calcLine: "0", result: 0 };
  }
  // 优先靠齐常见好算锚点：10%, 5%, 或整百分比
  const anchors = [10, 5, 15, 2, 1];
  let bestAnchor = Math.round(rVal);
  if (Math.abs(rVal - 10) <= 1.2) bestAnchor = 10;
  else if (Math.abs(rVal - 5) <= 1.2) bestAnchor = 5;
  else if (Math.abs(rVal - 15) <= 1.5) bestAnchor = 15;
  else if (anchors.includes(Math.round(rVal))) bestAnchor = Math.round(rVal);

  const rem = Number((rVal - bestAnchor).toFixed(2));
  const part1 = (b * bestAnchor) / 100;
  if (Math.abs(rem) < 0.04) {
    return {
      expr: `${b} × ${bestAnchor}%`,
      calcLine: `${fmt1(part1)}`,
      result: part1,
    };
  }
  const part2 = (b * Math.abs(rem)) / 100;
  const sign = rem > 0 ? "+" : "−";
  const total = rem > 0 ? part1 + part2 : part1 - part2;
  const remStr = isQuarterStep ? Math.abs(rem).toFixed(2) : Math.abs(rem).toFixed(1);
  return {
    expr: `${b} × (${bestAnchor}% ${sign} ${remStr}%)`,
    calcLine: `${fmt1(part1)} ${sign} ${fmt1(part2)} = ${fmt1(total)}`,
    result: total,
  };
}

export function DivToMulSandbox() {
  const bSliderId = useId();
  const rSliderId = useId();
  const patchSwitchLabelId = useId();

  const [b, setB] = useState<number>(DIV_MUL_PRESETS[0]!.b);
  const [rPct, setRPct] = useState<number>(DIV_MUL_PRESETS[0]!.rPct);
  const [patchOn, setPatchOn] = useState<boolean>(true);
  const [focusStep, setFocusStep] = useState<0 | 1 | 2 | 3>(0);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    DIV_MUL_PRESETS[0]!.id,
  );

  const applyPreset = (preset: DivMulPreset) => {
    setB(preset.b);
    setRPct(preset.rPct);
    setActivePresetId(preset.id);
    setPatchOn(true);
  };

  const handleRandom = () => {
    const nextB = Math.floor(12 + Math.random() * 78) * 100 + Math.floor(Math.random() * 9) * 10;
    // 70% 负增长主场 [-9.6%, -2.3%]，20% 正增长 [+2.3%, +9.6%]，10% 超界演练
    const roll = Math.random();
    let nextR: number;
    if (roll < 0.7) {
      nextR = -Number((2.3 + Math.random() * 7.3).toFixed(1));
    } else if (roll < 0.9) {
      nextR = Number((2.3 + Math.random() * 7.3).toFixed(1));
    } else {
      nextR = (Math.random() < 0.5 ? -1 : 1) * Number((11.2 + Math.random() * 3.5).toFixed(1));
    }
    setB(nextB);
    setRPct(nextR);
    setActivePresetId(null);
  };

  const handleFlipSign = () => {
    const next = rPct === 0 ? -5.0 : Number((-rPct).toFixed(1));
    setRPct(next);
    setActivePresetId(null);
  };

  const activePreset = useMemo(
    () => DIV_MUL_PRESETS.find((p) => p.id === activePresetId) ?? null,
    [activePresetId],
  );

  const isZero = Math.abs(rPct) < 0.05;
  const isNeg = rPct < 0;
  const rAbsPct = Math.abs(rPct);
  const r = rAbsPct / 100;

  // 精确值与各级估算
  const aExact = isZero ? b : b / (1 + rPct / 100);
  const xExact = Math.abs(b - aExact);
  const xCoarse = b * r;
  const xPatchAbs = b * r * r;
  const rPrimePct = isZero ? 0 : isNeg ? rAbsPct + (rAbsPct * rAbsPct) / 100 : rAbsPct - (rAbsPct * rAbsPct) / 100;
  const xUpgraded = b * (rPrimePct / 100);
  const xResidual = xExact - xUpgraded; // 始终 >= 0（三阶项 B·r³/(1±r)）

  const xShown = patchOn ? xUpgraded : xCoarse;
  const aShown = isZero ? b : isNeg ? b + xShown : b - xShown;
  const aCoarse = isZero ? b : isNeg ? b + xCoarse : b - xCoarse;
  const aUpgraded = isZero ? b : isNeg ? b + xUpgraded : b - xUpgraded;

  const coarseRelErrPct = xExact > 0 ? (Math.abs(xCoarse - xExact) / xExact) * 100 : 0;
  const upgradedRelErrPct = xExact > 0 ? (Math.abs(xUpgraded - xExact) / xExact) * 100 : 0;
  const activeRelErrPct = patchOn ? upgradedRelErrPct : coarseRelErrPct;
  const activeBaseRelErrPct = aExact > 0 ? (Math.abs(aShown - aExact) / aExact) * 100 : 0;

  const errorShrinkFactor =
    upgradedRelErrPct > 0.001 ? Math.round(coarseRelErrPct / upgradedRelErrPct) : 0;

  // 全景条形比例
  const macroMax = Math.max(aExact, b, 1);
  const aMacroPct = (aExact / macroMax) * 100;
  const bMacroPct = (b / macroMax) * 100;
  const diffMacroPct = Math.abs(aMacroPct - bMacroPct);

  // 增量放大镜比例：所有长度统一映射到 [0, magMax]
  const magMax = Math.max(xExact, xCoarse, 1) * 1.12;
  const exactPinPct = isZero ? 0 : (xExact / magMax) * 100;
  const coarseBarPct = isZero ? 0 : (xCoarse / magMax) * 100;
  const upgradedBarPct = isZero ? 0 : (xUpgraded / magMax) * 100;
  const patchWidthPct = Math.abs(upgradedBarPct - coarseBarPct);

  // 3 步口算拆解
  const r2Info = useMemo(() => buildRSquaredTrick(rAbsPct), [rAbsPct]);
  const activeRateForMul = patchOn ? rPrimePct : rAbsPct;
  const fractionHit = useMemo(
    () => (patchOn && !isZero ? matchFractionAnchor(rPrimePct) : null),
    [patchOn, isZero, rPrimePct],
  );
  const splitMul = useMemo(
    () => buildSplitMulSteps(b, activeRateForMul),
    [b, activeRateForMul],
  );

  // 红绿灯状态
  const zoneStatus: "sweet" | "safe" | "danger" =
    rAbsPct > 10 ? "danger" : rAbsPct > 5 ? "sweet" : "safe";

  return (
    <section
      data-visual-lab="zlx-div-to-mul"
      className="riso-sheet space-y-4 p-4 sm:p-5"
    >
      {/* 顶部标题栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
              <Calculator className="size-3.5" aria-hidden="true" />
              互动教具 · 化除为乘可视化补丁沙盒
            </span>
            {zoneStatus === "danger" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-negative/50 bg-negative-soft px-2 py-0.5 text-2xs font-semibold text-negative">
                <AlertTriangle className="size-3" aria-hidden="true" />
                超 10% 红线 · 建议换招
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-positive/45 bg-positive-soft px-2 py-0.5 text-2xs font-semibold text-positive">
                <CheckCircle2 className="size-3" aria-hidden="true" />
                {zoneStatus === "safe" ? "|r| ≤ 5% 极准区" : "5% < |r| ≤ 10% 黄金补丁区"}
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            拖动现期 <strong className="font-mono text-ink">B</strong> 与增长率{" "}
            <strong className="font-mono text-ink">R</strong>，亲手开关{" "}
            <strong className="font-mono text-ink">±r² 补丁</strong>，一眼看清为什么负增长要「加零头」、正增长要「切溢出」。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleFlipSign}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-line-strong bg-surface-2 px-3 py-1.5 text-2xs font-semibold text-ink transition-colors hover:bg-surface-3 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ArrowLeftRight className="size-3.5 text-accent" aria-hidden="true" />
            {isZero
              ? "切到 −5.0%"
              : isNeg
                ? `一键翻正 (+${rAbsPct.toFixed(1)}%)`
                : `一键翻负 (−${rAbsPct.toFixed(1)}%)`}
          </button>
          <button
            type="button"
            onClick={handleRandom}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-accent/45 bg-accent-soft px-3 py-1.5 text-2xs font-semibold text-accent transition-colors hover:bg-accent/20 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            随机出题
          </button>
        </div>
      </div>

      {/* 场景预设按钮组 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="典型例题预设">
        {DIV_MUL_PRESETS.map((preset) => {
          const active = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => applyPreset(preset)}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                active
                  ? "border-accent bg-accent-soft font-semibold text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              <span>{preset.label}</span>
              <span
                className={cn(
                  "rounded px-1 py-0.25 text-2xs",
                  active
                    ? "bg-accent/15 text-accent"
                    : "bg-surface-3/70 text-subtle",
                )}
              >
                {preset.tag}
              </span>
            </button>
          );
        })}
      </div>

      {activePreset ? (
        <p className="rounded-control border border-line bg-today-surface px-3 py-2 text-xs leading-5 text-today-ink">
          <strong className="text-accent">场景直觉：</strong>
          {activePreset.story}
        </p>
      ) : null}

      {/* 参数滑杆 + 一键贴/撕 r² 补丁开关 */}
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <div className="rounded-control border border-line bg-surface-2/65 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor={bSliderId} className="font-medium text-ink">
              现期量 B（今年 / 现价）
            </label>
            <span className="font-mono text-sm font-bold num text-ink">{b}</span>
          </div>
          <input
            id={bSliderId}
            type="range"
            min={100}
            max={9500}
            step={10}
            value={Math.min(9500, Math.max(100, b))}
            aria-valuetext={`现期 ${b}`}
            onChange={(e) => {
              setB(Number(e.target.value));
              setActivePresetId(null);
            }}
            className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <div className="flex justify-between font-mono text-[11px] text-subtle">
            <span>100</span>
            <span>5000</span>
            <span>9500</span>
          </div>
        </div>

        <div className="rounded-control border border-line bg-surface-2/65 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor={rSliderId} className="font-medium text-ink">
              增长率 R（拖过 ±10% 看红灯）
            </label>
            <span
              className={cn(
                "font-mono text-sm font-bold num",
                isZero
                  ? "text-muted"
                  : isNeg
                    ? "text-negative"
                    : "text-positive",
              )}
            >
              {rPct > 0 ? `+${rPct.toFixed(1)}%` : `${rPct.toFixed(1)}%`}
            </span>
          </div>
          <input
            id={rSliderId}
            type="range"
            min={-15}
            max={15}
            step={0.1}
            value={rPct}
            aria-valuetext={
              isZero
                ? "增长率 0%"
                : isNeg
                  ? `同比下降 ${rAbsPct.toFixed(1)}%`
                  : `同比增长 ${rAbsPct.toFixed(1)}%`
            }
            onChange={(e) => {
              setRPct(Number(Number(e.target.value).toFixed(1)));
              setActivePresetId(null);
            }}
            className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <div className="flex justify-between font-mono text-[11px] text-subtle">
            <span className="text-negative">−15%</span>
            <span>−10%</span>
            <span>0%</span>
            <span>+10%</span>
            <span className="text-positive">+15%</span>
          </div>
        </div>

        {/* 贴上 / 撕掉 ±r² 补丁开关 */}
        <div className="flex flex-col justify-between gap-2 rounded-control border border-line-strong bg-surface p-3 md:min-w-[200px]">
          <div className="space-y-0.5">
            <p id={patchSwitchLabelId} className="text-xs font-bold text-ink">
              {isZero
                ? "±r² 误差补丁开关"
                : isNeg
                  ? "+r² 零头补丁"
                  : "−r² 溢出切回"}
            </p>
            <p className="text-[11px] leading-4 text-muted">
              {patchOn
                ? isZero
                  ? "当前增速为 0%，无需修正"
                  : isNeg
                    ? `已贴上 +${fmt2(r2Info.exactPct)}% 补丁`
                    : `已切回 −${fmt2(r2Info.exactPct)}% 溢出`
                : "已关闭：仅用传统粗算 B × r"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={patchOn}
            aria-labelledby={patchSwitchLabelId}
            onClick={() => setPatchOn((v) => !v)}
            className={cn(
              "inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-full border-2 border-line-strong px-3 py-1.5 text-xs font-bold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              patchOn
                ? "bg-riso-mint text-riso-ink"
                : "bg-surface-2 text-muted",
            )}
          >
            <span>{patchOn ? "已贴上补丁" : "已撕掉补丁"}</span>
            <span
              aria-hidden="true"
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-line-strong bg-surface p-0.5 motion-safe:transition-colors",
              )}
            >
              <span
                className={cn(
                  "block size-3.5 rounded-full border border-line-strong bg-line-strong motion-safe:transition-transform",
                  patchOn ? "translate-x-3.5 bg-mark" : "translate-x-0 bg-subtle",
                )}
              />
            </span>
          </button>
        </div>
      </div>

      {/* 双视图可视化区：左/上 全景条形图 + 右/下 增量放大镜 */}
      <div className="grid gap-3 lg:grid-cols-12">
        {/* 视图 1：全景条（基期 A vs 现期 B 谁胖谁瘦） */}
        <div className="rounded-card border border-line bg-surface p-3.5 space-y-3 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h4 className="text-xs font-bold text-ink">
              ① 全景条：基期 A vs 现期 B
            </h4>
            <span
              className={cn(
                "shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold",
                isZero
                  ? "bg-surface-2 text-muted"
                  : isNeg
                    ? "bg-negative-soft text-negative"
                    : "bg-positive-soft text-positive",
              )}
            >
              {isZero ? "A = B" : isNeg ? "A > B（现期瘦了）" : "A < B（现期胖了）"}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            {/* 基期 A 条 */}
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-ink">基期 A（原价 / 去年）</span>
                <span className="font-mono font-bold num text-ink">
                  {fmt1(aExact)}
                </span>
              </div>
              <div className="relative h-6 w-full overflow-hidden rounded-control border border-line bg-surface-2">
                {isNeg ? (
                  <div className="flex h-full w-full">
                    <div
                      className="h-full bg-mark/25 border-r border-dashed border-line-strong motion-safe:transition-[width]"
                      style={{ width: `${bMacroPct}%` }}
                    />
                    <div
                      className="flex h-full items-center justify-center bg-riso-butter/85 text-2xs leading-none font-bold text-riso-ink motion-safe:transition-[width]"
                      style={{ width: `${diffMacroPct}%` }}
                    >
                      {diffMacroPct >= 7 ? "|X|" : ""}
                    </div>
                  </div>
                ) : (
                  <div
                    className="h-full bg-mark/30 motion-safe:transition-[width]"
                    style={{ width: `${aMacroPct}%` }}
                  />
                )}
              </div>
            </div>

            {/* 现期 B 条 */}
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-ink">现期 B（现价 / 今年）</span>
                <span className="font-mono font-bold num text-accent">{b}</span>
              </div>
              <div className="relative h-6 w-full overflow-hidden rounded-control border border-line bg-surface-2">
                {!isNeg && !isZero ? (
                  <div className="flex h-full w-full">
                    <div
                      className="h-full bg-accent/25 border-r border-dashed border-line-strong motion-safe:transition-[width]"
                      style={{ width: `${aMacroPct}%` }}
                    />
                    <div
                      className="flex h-full items-center justify-center bg-riso-coral/75 text-2xs leading-none font-bold text-riso-ink motion-safe:transition-[width]"
                      style={{ width: `${diffMacroPct}%` }}
                    >
                      {diffMacroPct >= 7 ? "X" : ""}
                    </div>
                  </div>
                ) : (
                  <div
                    className="h-full bg-accent/30 motion-safe:transition-[width]"
                    style={{ width: `${bMacroPct}%` }}
                  />
                )}
              </div>
            </div>
          </div>

          <p className="rounded-control border border-line bg-surface-2/70 px-2.5 py-2 text-[11px] leading-5 text-muted">
            {isZero ? (
              "增长率为 0% 时，现期与基期完全相等；把上方 R 滑杆往左或往右拖，观察哪一条更长。"
            ) : isNeg ? (
              <>
                真正的减少量是 <strong className="text-ink">基期 A × {rAbsPct.toFixed(1)}%</strong>。
                因为现期 B 比 A <strong className="text-negative">瘦了一截</strong>，拿 B 直接乘 {rAbsPct.toFixed(1)}%{" "}
                一定<strong className="text-ink">算少了</strong>——漏掉的正是「被扣掉那截 |X| 本身的 {rAbsPct.toFixed(1)}%」，也就是{" "}
                <strong className="font-mono text-mark">+r²</strong>！
              </>
            ) : (
              <>
                真正的增长量是 <strong className="text-ink">基期 A × {rAbsPct.toFixed(1)}%</strong>。
                因为现期 B 比 A <strong className="text-positive">胖了一截</strong>，拿 B 直接乘 {rAbsPct.toFixed(1)}%{" "}
                一定<strong className="text-ink">算多了</strong>——多算的正是「多涨出来那截 X 本身的 {rAbsPct.toFixed(1)}%」，也就是{" "}
                <strong className="font-mono text-negative">−r²</strong>！
              </>
            )}
          </p>
        </div>

        {/* 视图 2：增量放大镜（|X| 特写，清晰展示 B×r、±B×r² 补丁与精确真值标线） */}
        <div className="rounded-card border-2 border-line-strong bg-surface p-3.5 space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <Search className="size-3.5 text-accent" aria-hidden="true" />
              ② 增量放大镜：把差额 {isNeg ? "|X|" : "X"} 放大 10 倍看补丁
            </h4>
            <span className="font-mono text-[11px] num text-muted">
              真值标线 = <strong className="text-ink">{fmt2(xExact)}</strong>
            </span>
          </div>

          {isZero ? (
            <div className="flex h-28 items-center justify-center rounded-control border border-dashed border-line bg-surface-2/50 text-xs text-subtle">
              当前 R = 0%，增量为 0，请拖动 R 滑杆或点选上方预设。
            </div>
          ) : (
            <div className="space-y-3">
              {/* 主放大条容器 */}
              <div className="relative pt-7 pb-7">
                {/* 精确真值垂直标线（止于柱底，不遮挡下方落点徽章；w-0 防窄屏右侧溢出） */}
                <div
                  className="pointer-events-none absolute top-0 bottom-7 z-20 flex w-0 flex-col items-center motion-safe:transition-[left]"
                  style={{ left: `${Math.min(96, Math.max(4, exactPinPct))}%` }}
                >
                  <span
                    className={cn(
                      "whitespace-nowrap rounded border border-line-strong bg-ink px-1.5 py-0.5 font-mono text-2xs leading-tight font-bold num text-canvas",
                      exactPinPct > 70
                        ? "self-start -translate-x-full"
                        : exactPinPct < 26
                          ? "self-start"
                          : "",
                    )}
                  >
                    真值 {fmt1(xExact)}
                  </span>
                  <span className="w-0.5 flex-1 bg-ink" />
                </div>

                {/* 放大条轨道 */}
                <div className="relative h-10 w-full overflow-hidden rounded-control border border-line bg-surface-2">
                  {isNeg ? (
                    <>
                      {/* 负增长：左侧主体 B×r */}
                      <div
                        className="absolute inset-y-0 left-0 flex items-center justify-center bg-accent/25 border-r border-accent/60 font-mono text-[11px] font-bold num text-ink motion-safe:transition-[width]"
                        style={{ width: `${coarseBarPct}%` }}
                      >
                        {coarseBarPct >= 26 ? `粗算 B×r = ${fmt1(xCoarse)}` : ""}
                      </div>

                      {/* 负增长：+B×r² 补丁块（开关控制实体贴上 vs 虚线缺口） */}
                      <div
                        className={cn(
                          "absolute inset-y-0 flex items-center justify-center font-mono text-2xs leading-none font-bold motion-safe:transition-[left,width]",
                          patchOn
                            ? "border-r border-line-strong bg-riso-mint text-riso-ink"
                            : "border-2 border-dashed border-negative bg-negative-soft/75 text-negative",
                        )}
                        style={{
                          left: `${coarseBarPct}%`,
                          width: `${Math.max(patchWidthPct, 2.2)}%`,
                        }}
                        title={
                          patchOn
                            ? `+r² 补丁：+${fmt2(xPatchAbs)}`
                            : `未补缺口：少算约 ${fmt2(xExact - xCoarse)}`
                        }
                      >
                        {patchWidthPct >= 7 ? (patchOn ? "+r²" : "缺!") : ""}
                      </div>

                      {/* 负增长：剩余极小三阶尾巴 r³（仅在开启补丁且可看见时渲染） */}
                      {patchOn && exactPinPct > upgradedBarPct + 0.35 ? (
                        <div
                          className={cn(
                            "absolute inset-y-0 motion-safe:transition-[left,width]",
                            zoneStatus === "danger"
                              ? "bg-negative/45"
                              : "bg-riso-butter/70",
                          )}
                          style={{
                            left: `${upgradedBarPct}%`,
                            width: `${Math.max(0, exactPinPct - upgradedBarPct)}%`,
                          }}
                          title={`三阶余项 r³ ≈ +${fmt2(xResidual)}`}
                        />
                      ) : null}
                    </>
                  ) : (
                    <>
                      {/* 正增长：开补丁时以升级版为界展示 −r² 切回；关补丁时以真值标线为界高亮珊瑚色多算溢出 */}
                      <div
                        className="absolute inset-y-0 left-0 flex items-center justify-center bg-mark/28 border-r border-mark/65 font-mono text-[11px] font-bold num text-ink motion-safe:transition-[width]"
                        style={{ width: `${patchOn ? upgradedBarPct : exactPinPct}%` }}
                      >
                        {(patchOn ? upgradedBarPct : exactPinPct) >= 26
                          ? patchOn
                            ? `升级版 B×(r−r²) = ${fmt1(xUpgraded)}`
                            : `真值以内主体`
                          : ""}
                      </div>

                      <div
                        className={cn(
                          "absolute inset-y-0 flex items-center justify-center font-mono text-2xs leading-none font-bold motion-safe:transition-[left,width]",
                          patchOn
                            ? "border-2 border-dashed border-mark bg-surface-2/85 text-mark line-through"
                            : "border-r border-negative bg-riso-coral/85 text-riso-ink",
                        )}
                        style={{
                          left: `${patchOn ? upgradedBarPct : exactPinPct}%`,
                          width: `${Math.max(
                            patchOn ? patchWidthPct : Math.max(0, coarseBarPct - exactPinPct),
                            2.2,
                          )}%`,
                        }}
                        title={
                          patchOn
                            ? `已切回 −r² 多算溢出：−${fmt2(xPatchAbs)}`
                            : `未切回的溢出多算：约 +${fmt2(xCoarse - xExact)}`
                        }
                      >
                        {(patchOn ? patchWidthPct : coarseBarPct - exactPinPct) >= 7
                          ? patchOn
                            ? "−r²"
                            : "多算!"
                          : ""}
                      </div>
                    </>
                  )}
                </div>

                {/* 当前落点下角标（w-0 防窄屏边界溢出） */}
                <div
                  className="pointer-events-none absolute bottom-0 z-30 flex w-0 justify-center whitespace-nowrap font-mono text-[11px] font-bold num motion-safe:transition-[left]"
                  style={{
                    left: `${Math.min(96, Math.max(4, patchOn ? upgradedBarPct : coarseBarPct))}%`,
                  }}
                >
                  <span
                    className={cn(
                      "rounded border px-1.5 py-0.5",
                      (patchOn ? upgradedBarPct : coarseBarPct) > 70
                        ? "-translate-x-1/2"
                        : (patchOn ? upgradedBarPct : coarseBarPct) < 26
                          ? "translate-x-1/2"
                          : "",
                      patchOn
                        ? zoneStatus === "danger"
                          ? "border-warning/60 bg-warning-soft text-warning"
                          : "border-positive/60 bg-positive-soft text-positive"
                        : "border-negative/60 bg-negative-soft text-negative",
                    )}
                  >
                    {patchOn ? "▲ 升级版" : "▲ 粗算"} {fmt1(xShown)}
                  </span>
                </div>
              </div>

              {/* 三段构成芯片：不管 r 多小都能清晰读出精准拆解 */}
              <div className="grid gap-2 sm:grid-cols-3 text-[11px]">
                <div
                  className={cn(
                    "rounded-control border p-2 transition-[border-color,background-color,opacity] motion-reduce:transition-none",
                    focusStep === 2
                      ? "border-2 border-line-strong bg-today-surface"
                      : focusStep === 1 || focusStep === 3
                        ? "border-line bg-surface-2/60 opacity-65"
                        : "border-line bg-surface-2/60",
                  )}
                >
                  <p className="text-subtle">① 粗算主体 B × r</p>
                  <p className="mt-0.5 font-mono text-xs font-bold num text-ink">
                    {fmt2(xCoarse)}
                  </p>
                  <p className="text-2xs leading-4 text-muted">
                    {isNeg ? "偏小" : "偏大"} {fmt2(Math.abs(xCoarse - xExact))}（相对误差 {coarseRelErrPct.toFixed(1)}%）
                  </p>
                </div>

                <div
                  className={cn(
                    "rounded-control border p-2 transition-[border-color,background-color,opacity] motion-reduce:transition-none",
                    focusStep === 1 || focusStep === 2
                      ? "border-2 border-line-strong bg-today-surface"
                      : focusStep === 3
                        ? "border-line bg-surface-2/60 opacity-65"
                        : patchOn
                          ? "border-mark/55 bg-mark-soft/45"
                          : "border-dashed border-negative/60 bg-negative-soft/35",
                  )}
                >
                  <p className="text-subtle">
                    ② 零头补丁 {isNeg ? "+ B × r²" : "− B × r²"}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 font-mono text-xs font-bold num",
                      patchOn ? "text-mark" : "text-negative line-through",
                    )}
                  >
                    {isNeg ? "+" : "−"}
                    {fmt2(xPatchAbs)}
                  </p>
                  <p className="text-2xs leading-4 text-muted">
                    {patchOn
                      ? isNeg
                        ? "已填平绝大部分缺口！"
                        : "已切掉多算出来的溢出！"
                      : "点右上角开关贴回看看"}
                  </p>
                </div>

                <div
                  className={cn(
                    "rounded-control border p-2",
                    zoneStatus === "danger"
                      ? "border-negative/55 bg-negative-soft/45"
                      : "border-line bg-surface-2/60",
                  )}
                >
                  <p className="text-subtle">③ 三阶尾巴 B × r³</p>
                  <p
                    className={cn(
                      "mt-0.5 font-mono text-xs font-bold num",
                      zoneStatus === "danger" ? "text-negative" : "text-ink",
                    )}
                  >
                    +{fmt2(xResidual)}
                  </p>
                  <p className="text-2xs leading-4 text-muted">
                    {zoneStatus === "danger"
                      ? `占增量 ${upgradedRelErrPct.toFixed(2)}%，超 1% 别硬撑！`
                      : `仅占增量 ${upgradedRelErrPct.toFixed(2)}%，考场直接扔`}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 下半区：3 步落地口算流水线 */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-ink">
            ③ 考场 3 步口算流水线（实时跟着你的参数走）
          </h4>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="分步高亮引导">
            {(
              [
                [0, "全览"],
                [1, "① 算 r²"],
                [2, "② 合 r′"],
                [3, "③ 乘 B"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={focusStep === id}
                onClick={() => setFocusStep(id)}
                className={cn(
                  "inline-flex min-h-[44px] items-center rounded-control border px-2.5 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  focusStep === id
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {fractionHit ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-[11px] font-bold text-riso-ink">
              <Sparkles className="size-3" aria-hidden="true" />
              惊喜联动百化分：r′ ≈ {fractionHit.pct}% = {fractionHit.label} → 可直接 {b} ÷ {fractionHit.n} ≈ {fmt1(b / fractionHit.n)}！
            </span>
          ) : null}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
          {/* Step 1 */}
          <div
            className={cn(
              "space-y-1 rounded-control border p-3 transition-[border-color,background-color,opacity] motion-reduce:transition-none",
              focusStep === 1
                ? "border-2 border-line-strong bg-today-surface"
                : focusStep === 0
                  ? "border-line bg-surface-2/55"
                  : "border-line bg-surface-2/55 opacity-65",
            )}
          >
            <p className="text-[11px] font-semibold text-subtle">
              第 1 步 · 1 秒口算 r²
            </p>
            <p className="font-mono text-sm font-bold num text-ink">
              ({rAbsPct.toFixed(1)}%)² ≈ {fmt2(r2Info.exactPct)}%
            </p>
            <p className="text-[11px] leading-4 text-muted">{r2Info.trickText}</p>
          </div>

          {/* Step 2 */}
          <div
            className={cn(
              "space-y-1 rounded-control border p-3 transition-[border-color,background-color,opacity] motion-reduce:transition-none",
              focusStep === 2
                ? "border-2 border-line-strong bg-today-surface"
                : focusStep === 0
                  ? "border-accent/35 bg-accent-soft/30"
                  : "border-accent/35 bg-accent-soft/30 opacity-65",
            )}
          >
            <p className="text-[11px] font-semibold text-subtle">
              第 2 步 · 合成修正率 r′（{isNeg ? "负加" : "正减"}）
            </p>
            <p className="font-mono text-sm font-bold num text-accent">
              {isZero
                ? "r′ = 0%"
                : patchOn
                  ? `r′ = ${rAbsPct.toFixed(1)}% ${isNeg ? "+" : "−"} ${fmt2(r2Info.exactPct)}% = ${fmt2(rPrimePct)}%`
                  : `未贴补丁：r = ${rAbsPct.toFixed(1)}%`}
            </p>
            <p className="text-[11px] leading-4 text-muted">
              {isZero
                ? "无增减"
                : isNeg
                  ? "口诀「负加」：现期瘦了，修正率要比原 r 更大"
                  : "口诀「正减」：现期胖了，修正率要比原 r 更小"}
            </p>
          </div>

          {/* Step 3 */}
          <div
            className={cn(
              "space-y-1 rounded-control border p-3 transition-[border-color,background-color,opacity] motion-reduce:transition-none",
              focusStep === 3
                ? "border-2 border-line-strong bg-today-surface"
                : focusStep === 0
                  ? "border-positive/40 bg-positive-soft/35"
                  : "border-positive/40 bg-positive-soft/35 opacity-65",
            )}
          >
            <p className="text-[11px] font-semibold text-subtle">
              第 3 步 · 拆分乘 B 得 {isNeg ? "|X|" : "X"}，顺手出 A
            </p>
            <p className="font-mono text-xs font-bold num text-ink">
              {fractionHit
                ? `${b} ÷ ${fractionHit.n} ≈ ${fmt1(b / fractionHit.n)}（百化分秒杀）`
                : `${splitMul.expr}`}
            </p>
            <p className="font-mono text-xs font-bold num text-positive">
              {fractionHit
                ? `拆分核对：${splitMul.calcLine}`
                : `= ${splitMul.calcLine}`}
            </p>
            <p className="font-mono text-[11px] num text-muted">
              基期 A = {b} {isNeg ? "+" : "−"} {fmt1(xShown)} ≈{" "}
              <strong className="text-ink">{fmt1(aShown)}</strong>（精算 {fmt1(aExact)}）
            </p>
          </div>
        </div>
      </div>

      {/* 底部：三方误差红绿灯对照栏 */}
      <div
        className={cn(
          "rounded-control border p-3 text-xs transition-[border-color,background-color] motion-reduce:transition-none",
          focusStep === 3
            ? "border-2 border-line-strong bg-today-surface"
            : zoneStatus === "danger"
              ? "border-negative/55 bg-negative-soft/35"
              : patchOn
                ? "border-positive/45 bg-positive-soft/30"
                : "border-warning/55 bg-warning-soft/35",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] num">
            <span className="text-muted">
              粗算 B×r：<strong className="text-ink">{fmt1(xCoarse)}</strong>
              （基期 {fmt1(aCoarse)}，增量误差{" "}
              <strong className="text-negative">{coarseRelErrPct.toFixed(2)}%</strong>）
            </span>
            <span className="text-muted">
              升级版 B×r′：<strong className="text-ink">{fmt1(xUpgraded)}</strong>
              （基期 {fmt1(aUpgraded)}，增量误差{" "}
              <strong className={zoneStatus === "danger" ? "text-negative" : "text-positive"}>
                {upgradedRelErrPct.toFixed(2)}%
              </strong>）
            </span>
            <span className="text-muted">
              硬除真值：<strong className="text-ink">{fmt1(xExact)}</strong>
              （基期 {fmt1(aExact)}）
            </span>
          </div>

          <span className="font-mono text-[11px] font-bold num text-ink">
            当前求基期误差：{activeBaseRelErrPct.toFixed(3)}%
          </span>
        </div>

        <p className="mt-1.5 text-[11px] leading-5 text-muted">
          {isZero ? (
            "拖动 R 滑杆对比「粗算 B×r」与「升级版 B×(r±r²)」的误差差距。"
          ) : zoneStatus === "danger" ? (
            <>
              <strong className="text-negative">超界红灯（|R| = {rAbsPct.toFixed(1)}% &gt; 10%）：</strong>
              即使贴了 ±r² 补丁，增量相对误差也达到 <strong className="font-mono text-negative">{upgradedRelErrPct.toFixed(2)}%</strong>。
              考场看到 |R| &gt; 10%，请果断切到下方 <strong>415 份数法</strong>（若贴近 ±1/n）或 <strong>假设分配</strong>！
            </>
          ) : patchOn ? (
            <>
              <strong className="text-positive">绿灯放行：</strong>
              贴上 ±r² 补丁后，增量误差从 {coarseRelErrPct.toFixed(2)}% 压到{" "}
              <strong className="font-mono text-positive">{upgradedRelErrPct.toFixed(2)}%</strong>
              {errorShrinkFactor >= 2 ? `（精度暴涨约 ${errorShrinkFactor} 倍！）` : ""}，
              求基期 A 的相对误差更是只有 <strong className="font-mono text-positive">{activeBaseRelErrPct.toFixed(3)}%</strong>（远小于千分之一），放心直选！
            </>
          ) : (
            <>
              <strong className="text-warning">未贴补丁提醒：</strong>
              只算 B × r 时增量误差高达 <strong className="font-mono text-negative">{activeRelErrPct.toFixed(2)}%</strong>
              {rAbsPct > 5 ? "（|r| > 5% 时极易掉进选项误差坑！）" : "（|r| ≤ 5% 且选项很散时可凑合，贴补丁更稳）"}
              ——点一下右上角开关把 ±r² 补丁贴上，看看误差缩水多少！
            </>
          )}
        </p>
      </div>
    </section>
  );
}

export const ZiliaofenxiDivToMulLab = DivToMulSandbox;
