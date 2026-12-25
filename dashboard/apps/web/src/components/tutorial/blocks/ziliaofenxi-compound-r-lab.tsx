"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

// ============================================================================
// 复合增长率实验室（3.4 间隔增长率 + 3.5 占比杠杆与日历天数乘积）
// Rough.js 手绘纸感 + GSAP 3 步播控 + 考场先猜再揭晓 · 双主题 CSS 变量
// ============================================================================

export type ZlxCompoundRLabMode = "interval" | "ratio-product";

type IntervalView = "forward" | "inverse";
type RatioView = "share-lever" | "calendar-flip";
type CalendarPresetKey = "29-to-28" | "28-to-29" | "31-to-30" | "30-to-31";

interface CalendarOption {
  key: CalendarPresetKey;
  label: string;
  shortLabel: string;
  baseDays: number;
  curDays: number;
  baseName: string;
  curName: string;
  rDaysPct: number;
}

const CALENDAR_OPTIONS: readonly CalendarOption[] = [
  {
    key: "29-to-28",
    label: "闰→平 2月（29→28天）",
    shortLabel: "29→28 (-3.45%)",
    baseDays: 29,
    curDays: 28,
    baseName: "闰年2月",
    curName: "平年2月",
    rDaysPct: ((28 - 29) / 29) * 100,
  },
  {
    key: "28-to-29",
    label: "平→闰 2月（28→29天）",
    shortLabel: "28→29 (+3.57%)",
    baseDays: 28,
    curDays: 29,
    baseName: "平年2月",
    curName: "闰年2月",
    rDaysPct: ((29 - 28) / 28) * 100,
  },
  {
    key: "31-to-30",
    label: "大→小月（31→30天）",
    shortLabel: "31→30 (-3.23%)",
    baseDays: 31,
    curDays: 30,
    baseName: "大月",
    curName: "小月",
    rDaysPct: ((30 - 31) / 31) * 100,
  },
  {
    key: "30-to-31",
    label: "小→大月（30→31天）",
    shortLabel: "30→31 (+3.33%)",
    baseDays: 30,
    curDays: 31,
    baseName: "小月",
    curName: "大月",
    rDaysPct: ((31 - 30) / 30) * 100,
  },
];

// 原创无剧透预设（严禁撞 3.4 / 3.5 盲测题原数）
interface IntervalPreset {
  id: string;
  label: string;
  tag: string;
  view: IntervalView;
  r1: number;
  r2: number;
  rGap: number;
}

const INTERVAL_PRESETS: readonly IntervalPreset[] = [
  {
    id: "fwd-pos",
    label: "常规双正阶梯",
    tag: "+12% / +15%",
    view: "forward",
    r1: 12,
    r2: 15,
    rGap: 29,
  },
  {
    id: "fwd-neg-rebound",
    label: "双负得正回弹",
    tag: "−25% / −20%",
    view: "forward",
    r1: -25,
    r2: -20,
    rGap: -40,
  },
  {
    id: "inv-break",
    label: "逆算破界坑",
    tag: "R间+14% / r₁−10%",
    view: "inverse",
    rGap: 14,
    r1: -10,
    r2: 27,
  },
];

interface RatioPreset {
  id: string;
  label: string;
  tag: string;
  view: RatioView;
  rTotal: number;
  p0: number;
  deltaP: number;
  calendarKey: CalendarPresetKey;
  rDaily: number;
}

const RATIO_PRESETS: readonly RatioPreset[] = [
  {
    id: "share-low",
    label: "低基期占比杠杆",
    tag: "12.5% → 15.0%",
    view: "share-lever",
    rTotal: 6,
    p0: 12.5,
    deltaP: 2.5,
    calendarKey: "29-to-28",
    rDaily: 2.4,
  },
  {
    id: "share-high",
    label: "高基期占比对比",
    tag: "75.0% → 77.5%",
    view: "share-lever",
    rTotal: 6,
    p0: 75.0,
    deltaP: 2.5,
    calendarKey: "29-to-28",
    rDaily: 2.4,
  },
  {
    id: "calendar-leap",
    label: "闰年 2 月翻转坑",
    tag: "日均+2.4% / 29→28天",
    view: "calendar-flip",
    rTotal: 6,
    p0: 12.5,
    deltaP: 2.5,
    calendarKey: "29-to-28",
    rDaily: 2.4,
  },
];

interface GuessChoice {
  id: string;
  label: string;
  hint: string;
}

const SVG_W = 600;
const SVG_H = 220;
const MAX_STEP = 3;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtSigned(v: number, digits = 2): string {
  const fixed = Math.abs(v) < 0.0005 ? 0 : v;
  const s = fixed.toFixed(digits);
  if (Number(s) === 0) return `${(0).toFixed(digits)}%`;
  return `${fixed > 0 ? "+" : ""}${s}%`;
}

function fmtPp(v: number, digits = 2): string {
  const fixed = Math.abs(v) < 0.0005 ? 0 : v;
  const s = fixed.toFixed(digits);
  if (Number(s) === 0) return `${(0).toFixed(digits)}pp`;
  return `${fixed > 0 ? "+" : ""}${s}pp`;
}

function calcAnchor(
  rawX: number,
  leftBound = 18,
  rightBound = 582,
): { x: number; anchor: "start" | "middle" | "end" } {
  const clamped = clamp(rawX, leftBound, rightBound);
  if (clamped > rightBound - 78) {
    return { x: Math.min(rightBound, clamped), anchor: "end" };
  }
  if (clamped < leftBound + 78) {
    return { x: Math.max(leftBound, clamped), anchor: "start" };
  }
  return { x: clamped, anchor: "middle" };
}

function getCalendarOption(key: CalendarPresetKey): CalendarOption {
  return CALENDAR_OPTIONS.find((opt) => opt.key === key) ?? CALENDAR_OPTIONS[0];
}

export function ZiliaofenxiCompoundRLab({
  mode = "interval",
}: {
  mode?: ZlxCompoundRLabMode;
}) {
  const isInterval = mode === "interval";

  // ── 交互状态 ──
  const [intervalView, setIntervalView] = useState<IntervalView>("forward");
  const [ratioView, setRatioView] = useState<RatioView>("share-lever");
  const [activePresetId, setActivePresetId] = useState<string>(
    isInterval ? "fwd-pos" : "share-low",
  );

  // interval 参数
  const [r1, setR1] = useState<number>(12);
  const [r2, setR2] = useState<number>(15);
  const [rGapInput, setRGapInput] = useState<number>(14);

  // ratio-product 参数
  const [rTotal, setRTotal] = useState<number>(6);
  const [p0, setP0] = useState<number>(12.5);
  const [deltaP, setDeltaP] = useState<number>(2.5);
  const [calendarKey, setCalendarKey] = useState<CalendarPresetKey>("29-to-28");
  const [rDaily, setRDaily] = useState<number>(2.4);

  // 挑战模式（先猜再揭晓）
  const [challengeMode, setChallengeMode] = useState<boolean>(false);
  const [submittedGuess, setSubmittedGuess] = useState<string | null>(null);

  // GSAP 播控状态
  const [step, setStep] = useState<number>(MAX_STEP);
  const [playing, setPlaying] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(100);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const roughRef = useRef<SVGGElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const desiredStepRef = useRef<number>(MAX_STEP);

  const activeViewKey = isInterval
    ? `interval/${intervalView}`
    : `ratio-product/${ratioView}`;
  const showAnswer = !challengeMode || submittedGuess !== null;

  // ── 核心数学计算 ──
  const fwdMath = useMemo(() => {
    const sum = r1 + r2;
    const prod = (r1 * r2) / 100;
    const gap = sum + prod;
    const signKind =
      Math.abs(prod) < 0.2 ? "tiny" : prod > 0 ? "larger" : "smaller";
    const dualNeg = r1 < 0 && r2 < 0;
    const dualPos = r1 > 0 && r2 > 0;
    return { sum, prod, gap, signKind, dualNeg, dualPos };
  }, [r1, r2]);

  const invMath = useMemo(() => {
    const diff = rGapInput - r1;
    const denom = 1 + r1 / 100;
    const exactR2 = denom > 0 ? diff / denom : 0;
    const absDiff = Math.abs(diff);
    const absR2 = Math.abs(exactR2);
    const relation =
      Math.abs(diff) < 0.01 || r1 === 0
        ? "equal"
        : r1 > 0
          ? "shrink"
          : "breakout";
    const isBreakout = r1 < 0 && Math.abs(diff) > 0.01;
    return { diff, denom, exactR2, absDiff, absR2, relation, isBreakout };
  }, [rGapInput, r1]);

  const shareMath = useMemo(() => {
    const p1 = clamp(Number((p0 + deltaP).toFixed(2)), 1, 99);
    const effectiveDelta = p1 - p0;
    const rShare = (effectiveDelta / p0) * 100;
    const rPart = rTotal + rShare + (rTotal * rShare) / 100;
    const leverage = 100 / p0;
    const absRShare = Math.abs(rShare);
    const band =
      absRShare > 10 ? "strong" : absRShare >= 5 ? "medium" : "weak";
    const wrongDiff = Math.abs(rShare - effectiveDelta);
    return {
      p1,
      effectiveDelta,
      rShare,
      rPart,
      leverage,
      absRShare,
      band,
      wrongDiff,
    };
  }, [p0, deltaP, rTotal]);

  const calMath = useMemo(() => {
    const opt = getCalendarOption(calendarKey);
    const rDays = opt.rDaysPct;
    const rMonth = rDaily + rDays + (rDaily * rDays) / 100;
    const isFlipped =
      Math.abs(rMonth) > 0.05 &&
      Math.sign(rDaily) !== 0 &&
      Math.sign(rMonth) !== Math.sign(rDaily);
    const outcome =
      Math.abs(rMonth) <= 0.2 ? "flat" : rMonth > 0 ? "pos" : "neg";
    return { opt, rDays, rMonth, isFlipped, outcome };
  }, [calendarKey, rDaily]);

  // ── 挑战题配置与判分 ──
  const challenge = useMemo(() => {
    if (isInterval && intervalView === "forward") {
      const choices: GuessChoice[] = [
        {
          id: "larger",
          label: "比 r₁ + r₂ 更大",
          hint: "乘积项 r₁·r₂ > 0",
        },
        {
          id: "smaller",
          label: "比 r₁ + r₂ 更小",
          hint: "乘积项 r₁·r₂ < 0",
        },
        {
          id: "tiny",
          label: "几乎相等",
          hint: "|r₁·r₂| < 0.2pp",
        },
      ];
      const correctId = fwdMath.signKind;
      const mnemonic = fwdMath.dualNeg
        ? "双负相乘得正！重叠跌幅被扣了两次，必须把 +r₁r₂ 加回来。"
        : "同号乘积项必为正（拉高真实值），异号乘积项必为负（压低真实值）。";
      const feedback = `单加 r₁+r₂ = ${fmtSigned(fwdMath.sum, 1)}，乘积项 r₁·r₂ = ${fmtPp(fwdMath.prod)}，真实 R间 = ${fmtSigned(fwdMath.gap)}（相差 ${fmtPp(fwdMath.prod)}）。`;
      return {
        question: "先不看右侧条形图：真实间隔增速 R间 与直接相加 r₁ + r₂ 相比会怎样？",
        choices,
        correctId,
        mnemonic,
        feedback,
      };
    }

    if (isInterval && intervalView === "inverse") {
      const choices: GuessChoice[] = [
        {
          id: "shrink",
          label: "|r₂| < |R间 − r₁|",
          hint: "r₁ > 0 秒杀上界成立",
        },
        {
          id: "breakout",
          label: "|r₂| > |R间 − r₁|",
          hint: "r₁ < 0 破界放大",
        },
        {
          id: "equal",
          label: "|r₂| = |R间 − r₁|",
          hint: "r₁ = 0 或 R间 = r₁（Δ = 0）",
        },
      ];
      const correctId = invMath.relation;
      const mnemonic =
        invMath.relation === "breakout"
          ? "警报！r₁ < 0 时分母 1+r₁ < 1，商反而被放大，绝不能套 |r₂| < |Δ|。"
          : invMath.relation === "equal"
            ? Math.abs(invMath.diff) < 0.01
              ? "当 R间 = r₁ 时分子 Δ = 0，直接得 r₂ = 0%，与 |R间 − r₁| 严格相等。"
              : "r₁ = 0 时分母 1+r₁ 恰好为 1，|r₂| 与 |R间 − r₁| 严格相等。"
            : "r₁ > 0 时分母大于 1，|r₂| 一定小于 |R间 − r₁|；当 r₁ = 0 或 R间 = r₁ 时两者严格相等。";
      const feedback = `差值 Δ = ${fmtSigned(invMath.diff, 1)}，分母 1+r₁ = ${invMath.denom.toFixed(2)}，精算 r₂ = ${fmtSigned(invMath.exactR2)}（绝对值差 ${(invMath.absR2 - invMath.absDiff).toFixed(2)}pp）。`;
      return {
        question: `当 R间 = ${fmtSigned(rGapInput, 0)}、r₁ = ${fmtSigned(r1, 0)} 时，r₂ 的绝对值与 |R间 − r₁| 谁大？`,
        choices,
        correctId,
        mnemonic,
        feedback,
      };
    }

    if (!isInterval && ratioView === "share-lever") {
      const choices: GuessChoice[] = [
        {
          id: "strong",
          label: "|R占比| > 10%",
          hint: "低基期强杠杆放大",
        },
        {
          id: "medium",
          label: "5% ≤ |R占比| ≤ 10%",
          hint: "中度杠杆放大",
        },
        {
          id: "weak",
          label: "|R占比| < 5%",
          hint: "高基期弱杠杆",
        },
      ];
      const correctId = shareMath.band;
      const mnemonic = "有占比、想乘积：百分点变化必须先除以基期占比 p₀，基期越小杠杆越炸裂！";
      const feedback = `Δp = ${fmtPp(shareMath.effectiveDelta, 1)}，杠杆 = ${shareMath.leverage.toFixed(2)}×，真占比增速 R占比 = ${fmtSigned(shareMath.rShare)}（若误当 Δp 会偏差 ${shareMath.wrongDiff.toFixed(2)}pp），最终 R部分 = ${fmtSigned(shareMath.rPart)}。`;
      return {
        question: `占比从 ${p0.toFixed(1)}% 变为 ${shareMath.p1.toFixed(1)}%（${fmtPp(shareMath.effectiveDelta, 1)}），占比自身增速 |R占比| 落哪档？`,
        choices,
        correctId,
        mnemonic,
        feedback,
      };
    }

    const choices: GuessChoice[] = [
      {
        id: "pos",
        label: "月总量仍为正增长",
        hint: "R月总 > +0.2%",
      },
      {
        id: "neg",
        label: "月总量翻转为负增长",
        hint: "R月总 < −0.2%",
      },
      {
        id: "flat",
        label: "几乎持平",
        hint: "|R月总| ≤ 0.2%",
      },
    ];
    const correctId = calMath.outcome;
    const mnemonic = "有日均、问总量 ⇒ 想乘积！29→28 天约 −3.45%，31→30 天约 −3.23%，最易把小幅正增长打成负！";
    const feedback = `日均 ${fmtSigned(rDaily, 1)} 叠加天数变化 ${fmtSigned(calMath.rDays)}，真实月总量增速 R月总 = ${fmtSigned(calMath.rMonth)}${calMath.isFlipped ? "（已触发正负翻转！）" : ""}。`;
    return {
      question: `${calMath.opt.label} 且日均增速 ${fmtSigned(rDaily, 1)}，当月总产量同比/环比最终是？`,
      choices,
      correctId,
      mnemonic,
      feedback,
    };
  }, [
    isInterval,
    intervalView,
    ratioView,
    fwdMath,
    invMath,
    shareMath,
    calMath,
    rGapInput,
    r1,
    p0,
    rDaily,
  ]);

  // ── 3 步讲解文案 ──
  const stepMetas = useMemo(() => {
    if (isInterval && intervalView === "forward") {
      return [
        {
          badge: "0 / 3 · 基准 1×1 方块",
          caption: `初始基准量设为 1×1 正方形，准备叠加 r₁ = ${fmtSigned(r1, 0)} 与 r₂ = ${fmtSigned(r2, 0)}。`,
        },
        {
          badge: "1 / 3 · 展开双条 r₁ 与 r₂",
          caption: `先只算两条直条之和：r₁ + r₂ = ${fmtSigned(fwdMath.sum, 1)}（最容易漏掉右上角）。`,
        },
        {
          badge: "2 / 3 · 点亮角块 r₁·r₂",
          caption: showAnswer
            ? `角块面积 = ${fmtPp(fwdMath.prod)}${fwdMath.dualNeg ? "（负负得正回弹！）" : ""}，决定真值偏大还是偏小。`
            : "挑战中：先判断右上角乘积项是拉高还是压低真实增速。",
        },
        {
          badge: "3 / 3 · 合成真实 R间",
          caption: showAnswer
            ? `最终 R间 = ${fmtSigned(fwdMath.sum, 1)} ${fwdMath.prod >= 0 ? "+" : "−"} ${Math.abs(fwdMath.prod).toFixed(2)}% = ${fmtSigned(fwdMath.gap)}。`
            : "提交你的判断后揭晓右侧对照条与精确值。",
        },
      ];
    }
    if (isInterval && intervalView === "inverse") {
      return [
        {
          badge: "0 / 3 · 锁定差值 Δ",
          caption: `先做分子减法：Δ = R间 − r₁ = ${fmtSigned(rGapInput, 0)} − (${fmtSigned(r1, 0)}) = ${fmtSigned(invMath.diff, 1)}。`,
        },
        {
          badge: "1 / 3 · 看分母 1 + r₁",
          caption: `当前分母 1 + r₁ = ${invMath.denom.toFixed(2)}${r1 < 0 ? "（< 1，准备放大破界！）" : r1 > 0 ? "（> 1，常规缩小）" : "（= 1，不缩放）"}。`,
        },
        {
          badge: "2 / 3 · 对比边界虚线",
          caption: showAnswer
            ? `差值界线在 ${fmtSigned(invMath.diff, 1)}，分母缩放后落点将${invMath.isBreakout ? "越界冲出！" : "收拢在内。"}`
            : "挑战中：先判断落点在虚线 Δ 内侧还是冲破外侧。",
        },
        {
          badge: "3 / 3 · 揭晓精确 r₂",
          caption: showAnswer
            ? `精算 r₂ = ${fmtSigned(invMath.diff, 1)} ÷ ${invMath.denom.toFixed(2)} = ${fmtSigned(invMath.exactR2)}。`
            : "提交你的判断后揭晓 r₂ 落点与差值。",
        },
      ];
    }
    if (!isInterval && ratioView === "share-lever") {
      return [
        {
          badge: "0 / 3 · 定位基期占比 p₀",
          caption: `基期占比 p₀ = ${p0.toFixed(1)}%，决定了 1pp 变化被放大 1/p₀ = ${shareMath.leverage.toFixed(2)} 倍。`,
        },
        {
          badge: "1 / 3 · 标出变化量 Δp",
          caption: `占比变动 Δp = ${fmtPp(shareMath.effectiveDelta, 1)}，若错把它直接当增速会失真。`,
        },
        {
          badge: "2 / 3 · 计算杠杆 R占比",
          caption: showAnswer
            ? `真实占比增速 R占比 = ${fmtPp(shareMath.effectiveDelta, 1)} ÷ ${p0.toFixed(1)}% = ${fmtSigned(shareMath.rShare)}。`
            : "挑战中：先估算 Δp / p₀ 落在哪个量级档位。",
        },
        {
          badge: "3 / 3 · 合成部分增速",
          caption: showAnswer
            ? `套乘积公式：R部分 = ${fmtSigned(rTotal, 1)} + (${fmtSigned(shareMath.rShare)}) + 乘积项 = ${fmtSigned(shareMath.rPart)}。`
            : "提交你的判断后揭晓杠杆对照条与精确值。",
        },
      ];
    }
    return [
      {
        badge: "0 / 3 · 对比两期天数",
        caption: `${calMath.opt.baseName} ${calMath.opt.baseDays} 天 → ${calMath.opt.curName} ${calMath.opt.curDays} 天，天数增速 R₂ = ${fmtSigned(calMath.rDays)}。`,
      },
      {
        badge: "1 / 3 · 标出日均陷阱点",
        caption: `日均增速 R₁ = ${fmtSigned(rDaily, 1)}，漏算天数就会直接误选这个位置。`,
      },
      {
        badge: "2 / 3 · 警戒带拉扯",
        caption: showAnswer
          ? `天数偏移把落点向左/右拖动约 ${Math.abs(calMath.rDays).toFixed(2)}pp${calMath.isFlipped ? "，跨过 0% 发生翻转！" : "。"}`
          : "挑战中：先判断拖动后是否会跨过 0% 发生正负翻转。",
      },
      {
        badge: "3 / 3 · 锁定月总增速",
        caption: showAnswer
          ? `最终月总增速 R月总 = ${fmtSigned(calMath.rMonth)}（${calMath.outcome === "pos" ? "正增长" : calMath.outcome === "neg" ? "负增长" : "近乎持平"}）。`
          : "提交你的判断后揭晓真实月总落点。",
      },
    ];
  }, [
    isInterval,
    intervalView,
    ratioView,
    r1,
    r2,
    rGapInput,
    rTotal,
    p0,
    rDaily,
    fwdMath,
    invMath,
    shareMath,
    calMath,
    showAnswer,
  ]);

  // ── Rough.js 纸感舞台绘制（全 CSS 变量，双主题即时切换） ──
  useEffect(() => {
    const g = roughRef.current;
    const svg = g?.ownerSVGElement;
    if (!g || !svg) return;
    g.replaceChildren();
    const rc = rough.svg(svg);

    if (isInterval && intervalView === "forward") {
      const BX = 80;
      const BY = 86;
      const SQ = 90;
      const d1 = (r1 / 100) * SQ;
      const d2 = (r2 / 100) * SQ;

      // Step 0: 1×1 基准块
      g.appendChild(
        rc.rectangle(BX, BY, SQ, SQ, {
          seed: 11,
          roughness: 0.75,
          stroke: "var(--line-strong)",
          strokeWidth: 2,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );

      // Step 1: r1 / r2 条带
      const g1 = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g1.setAttribute("data-stage-step", "1");
      if (Math.abs(d1) >= 1.5) {
        const x = r1 >= 0 ? BX + SQ : BX + SQ + d1;
        g1.appendChild(
          rc.rectangle(x, BY, Math.abs(d1), SQ, {
            seed: 21,
            roughness: 0.7,
            stroke: r1 >= 0 ? "var(--mark)" : "var(--negative)",
            strokeWidth: 1.6,
            strokeLineDash: r1 < 0 ? [4, 3] : undefined,
            fill: r1 >= 0 ? "var(--accent-soft)" : "var(--riso-coral)",
            fillStyle: "hachure",
            hachureGap: 6,
            fillWeight: 1.1,
          }),
        );
      }
      if (Math.abs(d2) >= 1.5) {
        const y = r2 >= 0 ? BY - d2 : BY;
        g1.appendChild(
          rc.rectangle(BX, y, SQ, Math.abs(d2), {
            seed: 22,
            roughness: 0.7,
            stroke: r2 >= 0 ? "var(--accent)" : "var(--negative)",
            strokeWidth: 1.6,
            strokeLineDash: r2 < 0 ? [4, 3] : undefined,
            fill: r2 >= 0 ? "var(--riso-butter)" : "var(--riso-coral)",
            fillStyle: "hachure",
            hachureGap: 6,
            fillWeight: 1.05,
          }),
        );
      }
      g.appendChild(g1);

      // Step 2: 右上角 r1·r2 乘积角块
      const g2 = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g2.setAttribute("data-stage-step", "2");
      if (Math.abs(d1) >= 1.5 && Math.abs(d2) >= 1.5) {
        const cx = r1 >= 0 ? BX + SQ : BX + SQ + d1;
        const cy = r2 >= 0 ? BY - d2 : BY;
        const cornerPositive = fwdMath.prod > 0;
        g2.appendChild(
          rc.rectangle(cx, cy, Math.abs(d1), Math.abs(d2), {
            seed: 31,
            roughness: 0.8,
            stroke: !showAnswer
              ? "var(--line-strong)"
              : cornerPositive
                ? "var(--positive)"
                : "var(--negative)",
            strokeWidth: 2,
            fill: !showAnswer
              ? "var(--surface-3)"
              : cornerPositive
                ? "var(--riso-mint)"
                : "var(--riso-coral)",
            fillStyle: "solid",
          }),
        );
      }
      g.appendChild(g2);

      // 右侧对比条坐标轴
      const rxL = 296;
      const rxR = 576;
      const maxSpan = Math.max(30, Math.abs(fwdMath.sum), Math.abs(fwdMath.gap)) * 1.18;
      const zeroX = (rxL + rxR) / 2;
      const halfW = (rxR - rxL) / 2;
      const xOf = (v: number) => zeroX + (clamp(v, -maxSpan, maxSpan) / maxSpan) * halfW;

      g.appendChild(
        rc.line(zeroX, 50, zeroX, 174, {
          seed: 41,
          roughness: 0.45,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      );

      // 单加条（Step 1）
      const g1Bar = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g1Bar.setAttribute("data-stage-step", "1");
      const sEnd = xOf(fwdMath.sum);
      g1Bar.appendChild(
        rc.rectangle(
          Math.min(zeroX, sEnd),
          72,
          Math.max(3, Math.abs(sEnd - zeroX)),
          24,
          {
            seed: 42,
            roughness: 0.65,
            stroke: "var(--muted)",
            strokeWidth: 1.4,
            strokeLineDash: [4, 3],
            fill: "var(--surface-2)",
            fillStyle: "hachure",
            hachureGap: 6,
          },
        ),
      );
      g.appendChild(g1Bar);

      // 真实 R间 条（Step 3）
      if (showAnswer) {
        const g3 = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g3.setAttribute("data-stage-step", "3");
        const rEnd = xOf(fwdMath.gap);
        g3.appendChild(
          rc.rectangle(
            Math.min(zeroX, rEnd),
            128,
            Math.max(3, Math.abs(rEnd - zeroX)),
            26,
            {
              seed: 43,
              roughness: 0.7,
              stroke: fwdMath.gap >= 0 ? "var(--positive)" : "var(--negative)",
              strokeWidth: 1.8,
              fill: fwdMath.gap >= 0 ? "var(--riso-mint)" : "var(--riso-coral)",
              fillStyle: "solid",
            },
          ),
        );
        g.appendChild(g3);
      }
      return;
    }

    if (isInterval && intervalView === "inverse") {
      const AL = 48;
      const AR = 552;
      const AM = (AL + AR) / 2;
      const AH = (AR - AL) / 2;
      const maxSpan = Math.max(
        28,
        Math.abs(invMath.diff),
        showAnswer ? Math.abs(invMath.exactR2) : Math.abs(invMath.diff) * 1.45,
      ) * 1.18;
      const xOf = (v: number) => AM + (clamp(v, -maxSpan, maxSpan) / maxSpan) * AH;

      // 主标尺 + 0 线
      g.appendChild(
        rc.line(AL, 78, AR, 78, {
          seed: 101,
          roughness: 0.6,
          stroke: "var(--line-strong)",
          strokeWidth: 2,
        }),
      );
      g.appendChild(
        rc.line(AM, 28, AM, 118, {
          seed: 102,
          roughness: 0.4,
          stroke: "var(--ink)",
          strokeWidth: 1.8,
        }),
      );

      // Δ 虚线界（Step 0 -> 2）：收拢在 [52, 98]，避免穿切上下文字
      const xDiff = xOf(invMath.diff);
      g.appendChild(
        rc.line(xDiff, 52, xDiff, 98, {
          seed: 103,
          roughness: 0.45,
          stroke: "var(--accent)",
          strokeWidth: 1.8,
          strokeLineDash: [5, 3],
        }),
      );

      // 破界 / 收拢高亮带（Step 2 & 3）
      if (showAnswer) {
        const g3 = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g3.setAttribute("data-stage-step", "3");
        const xR2 = xOf(invMath.exactR2);
        const bw = Math.max(4, Math.abs(xR2 - xDiff));
        g3.appendChild(
          rc.rectangle(Math.min(xDiff, xR2), 62, bw, 32, {
            seed: 104,
            roughness: 0.7,
            stroke: invMath.isBreakout ? "var(--negative)" : "var(--positive)",
            strokeWidth: 1.8,
            fill: invMath.isBreakout ? "var(--riso-coral)" : "var(--riso-mint)",
            fillStyle: "solid",
          }),
        );
        g3.appendChild(
          rc.circle(xR2, 78, 13, {
            seed: 105,
            roughness: 0.5,
            stroke: "var(--ink)",
            strokeWidth: 1.8,
            fill: invMath.isBreakout ? "var(--negative)" : "var(--positive)",
            fillStyle: "solid",
          }),
        );
        g.appendChild(g3);
      }

      // 分母缩放杠杆条（Step 1）
      const g1 = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g1.setAttribute("data-stage-step", "1");
      const dL = 136;
      const dW = 360;
      const dMin = 0.5;
      const dMax = 1.6;
      const dxOf = (val: number) => dL + ((clamp(val, dMin, dMax) - dMin) / (dMax - dMin)) * dW;
      const xOne = dxOf(1.0);
      const xDen = dxOf(invMath.denom);
      g1.appendChild(
        rc.rectangle(dL, 152, dW, 20, {
          seed: 111,
          roughness: 0.55,
          stroke: "var(--line-strong)",
          strokeWidth: 1.4,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );
      g1.appendChild(
        rc.rectangle(dL, 154, Math.max(4, xDen - dL), 16, {
          seed: 112,
          roughness: 0.65,
          stroke: r1 < 0 ? "var(--negative)" : "var(--positive)",
          strokeWidth: 1.6,
          fill: r1 < 0 ? "var(--riso-coral)" : "var(--riso-mint)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1.1,
        }),
      );
      g1.appendChild(
        rc.line(xOne, 144, xOne, 180, {
          seed: 113,
          roughness: 0.4,
          stroke: "var(--ink)",
          strokeWidth: 2,
        }),
      );
      g.appendChild(g1);
      return;
    }

    if (!isInterval && ratioView === "share-lever") {
      // 左侧 100% 占比底座
      const sX = 26;
      const sY = 74;
      const sW = 228;
      g.appendChild(
        rc.rectangle(sX, sY, sW, 34, {
          seed: 201,
          roughness: 0.65,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
          fill: "var(--surface-2)",
          fillStyle: "solid",
        }),
      );
      const p0W = Math.max(6, (p0 / 100) * sW);
      g.appendChild(
        rc.rectangle(sX, sY + 2, p0W, 30, {
          seed: 202,
          roughness: 0.65,
          stroke: "var(--accent)",
          strokeWidth: 1.6,
          fill: "var(--accent-soft)",
          fillStyle: "hachure",
          hachureGap: 6,
        }),
      );

      // Step 1: Δp 变化条
      const g1 = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g1.setAttribute("data-stage-step", "1");
      const dW = Math.max(4, (Math.abs(shareMath.effectiveDelta) / 100) * sW);
      const dX = shareMath.effectiveDelta >= 0 ? sX + p0W : Math.max(sX, sX + p0W - dW);
      g1.appendChild(
        rc.rectangle(dX, sY + 2, dW, 30, {
          seed: 203,
          roughness: 0.7,
          stroke: shareMath.effectiveDelta >= 0 ? "var(--positive)" : "var(--negative)",
          strokeWidth: 1.8,
          fill: shareMath.effectiveDelta >= 0 ? "var(--riso-mint)" : "var(--riso-coral)",
          fillStyle: "solid",
        }),
      );
      g.appendChild(g1);

      // 右侧对比条
      const rxL = 290;
      const rxR = 574;
      const maxSpan =
        Math.max(
          16,
          Math.abs(shareMath.effectiveDelta),
          showAnswer ? Math.max(Math.abs(shareMath.rShare), Math.abs(shareMath.rPart)) : 20,
        ) * 1.24;
      const zeroX = rxL + (rxR - rxL) * 0.34;
      const posW = rxR - zeroX - 42;
      const negW = zeroX - rxL - 12;
      const xOf = (v: number) =>
        v >= 0
          ? zeroX + (clamp(v, 0, maxSpan) / maxSpan) * posW
          : zeroX - (clamp(Math.abs(v), 0, maxSpan) / maxSpan) * negW;

      g.appendChild(
        rc.line(zeroX, 42, zeroX, 192, {
          seed: 211,
          roughness: 0.45,
          stroke: "var(--line-strong)",
          strokeWidth: 1.8,
        }),
      );

      // 错把 Δp 当增速
      const g1Right = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g1Right.setAttribute("data-stage-step", "1");
      const wEnd = xOf(shareMath.effectiveDelta);
      g1Right.appendChild(
        rc.rectangle(
          Math.min(zeroX, wEnd),
          60,
          Math.max(4, Math.abs(wEnd - zeroX)),
          22,
          {
            seed: 212,
            roughness: 0.65,
            stroke: "var(--negative)",
            strokeWidth: 1.5,
            strokeLineDash: [4, 3],
            fill: "var(--negative-soft)",
            fillStyle: "hachure",
            hachureGap: 6,
          },
        ),
      );
      g.appendChild(g1Right);

      if (showAnswer) {
        const g2 = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g2.setAttribute("data-stage-step", "2");
        const rsEnd = xOf(shareMath.rShare);
        g2.appendChild(
          rc.rectangle(
            Math.min(zeroX, rsEnd),
            110,
            Math.max(4, Math.abs(rsEnd - zeroX)),
            22,
            {
              seed: 213,
              roughness: 0.7,
              stroke: shareMath.rShare >= 0 ? "var(--mark)" : "var(--negative)",
              strokeWidth: 1.6,
              fill: shareMath.rShare >= 0 ? "var(--riso-butter)" : "var(--riso-coral)",
              fillStyle: "solid",
            },
          ),
        );
        g.appendChild(g2);

        const g3 = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g3.setAttribute("data-stage-step", "3");
        const rpEnd = xOf(shareMath.rPart);
        g3.appendChild(
          rc.rectangle(
            Math.min(zeroX, rpEnd),
            160,
            Math.max(4, Math.abs(rpEnd - zeroX)),
            22,
            {
              seed: 214,
              roughness: 0.7,
              stroke: shareMath.rPart >= 0 ? "var(--positive)" : "var(--negative)",
              strokeWidth: 1.8,
              fill: shareMath.rPart >= 0 ? "var(--riso-mint)" : "var(--riso-coral)",
              fillStyle: "solid",
            },
          ),
        );
        g.appendChild(g3);
      }
      return;
    }

    // ratio-product / calendar-flip
    // 左侧双日历页
    g.appendChild(
      rc.rectangle(20, 44, 72, 82, {
        seed: 301,
        roughness: 0.7,
        stroke: "var(--line-strong)",
        strokeWidth: 1.8,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    g.appendChild(
      rc.rectangle(20, 44, 72, 18, {
        seed: 302,
        roughness: 0.55,
        stroke: "var(--line-strong)",
        strokeWidth: 1.5,
        fill: "var(--surface-3)",
        fillStyle: "solid",
      }),
    );
    g.appendChild(
      rc.rectangle(116, 44, 72, 82, {
        seed: 303,
        roughness: 0.7,
        stroke: calMath.rDays < 0 ? "var(--negative)" : "var(--positive)",
        strokeWidth: 1.8,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    g.appendChild(
      rc.rectangle(116, 44, 72, 18, {
        seed: 304,
        roughness: 0.55,
        stroke: calMath.rDays < 0 ? "var(--negative)" : "var(--positive)",
        strokeWidth: 1.5,
        fill: calMath.rDays < 0 ? "var(--riso-coral)" : "var(--riso-mint)",
        fillStyle: "solid",
      }),
    );

    // 右侧数轴（-10% ~ +12% 自适应扩展）
    const axL = 228;
    const axR = 574;
    const minDom = Math.min(-10, Math.floor(Math.min(rDaily, calMath.rMonth) - 2));
    const maxDom = Math.max(12, Math.ceil(Math.max(rDaily, calMath.rMonth) + 2));
    const xOf = (v: number) => axL + ((clamp(v, minDom, maxDom) - minDom) / (maxDom - minDom)) * (axR - axL);
    const xZero = xOf(0);

    // 正负翻转警戒带
    const dangerEnd = -calMath.rDays;
    if (dangerEnd > 0) {
      g.appendChild(
        rc.rectangle(xZero, 78, Math.max(4, xOf(dangerEnd) - xZero), 42, {
          seed: 311,
          roughness: 0.65,
          stroke: "var(--negative)",
          strokeWidth: 1.2,
          fill: "var(--riso-coral)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1,
        }),
      );
    } else {
      g.appendChild(
        rc.rectangle(xOf(dangerEnd), 78, Math.max(4, xZero - xOf(dangerEnd)), 42, {
          seed: 312,
          roughness: 0.65,
          stroke: "var(--positive)",
          strokeWidth: 1.2,
          fill: "var(--riso-mint)",
          fillStyle: "hachure",
          hachureGap: 6,
          fillWeight: 1,
        }),
      );
    }

    g.appendChild(
      rc.line(axL, 99, axR, 99, {
        seed: 313,
        roughness: 0.55,
        stroke: "var(--line-strong)",
        strokeWidth: 2,
      }),
    );
    g.appendChild(
      rc.line(xZero, 48, xZero, 128, {
        seed: 314,
        roughness: 0.45,
        stroke: "var(--ink)",
        strokeWidth: 2,
      }),
    );

    // 日均陷阱点（Step 1）
    const g1 = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g1.setAttribute("data-stage-step", "1");
    const xDaily = xOf(rDaily);
    g1.appendChild(
      rc.circle(xDaily, 99, 13, {
        seed: 315,
        roughness: 0.45,
        stroke: "var(--muted)",
        strokeWidth: 2,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );
    g.appendChild(g1);

    // 真实月总落点与拖拽箭头（Step 3）
    if (showAnswer) {
      const g3 = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g3.setAttribute("data-stage-step", "3");
      const xMonth = xOf(calMath.rMonth);
      g3.appendChild(
        rc.line(xDaily, 99, xMonth, 99, {
          seed: 316,
          roughness: 0.5,
          stroke: calMath.isFlipped ? "var(--negative)" : "var(--accent)",
          strokeWidth: 2.8,
        }),
      );
      g3.appendChild(
        rc.circle(xMonth, 99, 14, {
          seed: 317,
          roughness: 0.45,
          stroke: "var(--ink)",
          strokeWidth: 1.8,
          fill: calMath.rMonth >= 0 ? "var(--positive)" : "var(--negative)",
          fillStyle: "solid",
        }),
      );
      g.appendChild(g3);
    }
  }, [
    isInterval,
    intervalView,
    ratioView,
    r1,
    r2,
    rGapInput,
    rTotal,
    p0,
    deltaP,
    calendarKey,
    rDaily,
    showAnswer,
    fwdMath,
    invMath,
    shareMath,
    calMath,
  ]);

  // ── GSAP 3 步时间线（严格 useEffect + gsap.context() + cleanup revert） ──
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          setProgress(tl.progress() * 100);
          setStep(Math.min(MAX_STEP, Math.floor(tl.time() + 0.08)));
        },
        onComplete: () => {
          setPlaying(false);
          setStep(MAX_STEP);
          setProgress(100);
          desiredStepRef.current = MAX_STEP;
        },
      });

      tl.addLabel("s0", 0);
      tl.fromTo(
        "[data-stage-step='1']",
        { opacity: 0 },
        { opacity: 1, duration: 0.45, ease: "power2.out" },
        0.1,
      ).addLabel("s1", 1);

      tl.fromTo(
        "[data-stage-step='2']",
        { opacity: 0 },
        { opacity: 1, duration: 0.45, ease: "power2.out" },
        1.1,
      ).addLabel("s2", 2);

      tl.fromTo(
        "[data-stage-step='3']",
        { opacity: 0 },
        { opacity: 1, duration: 0.45, ease: "power2.out" },
        2.1,
      ).addLabel("s3", 3);

      const target = clamp(desiredStepRef.current, 0, MAX_STEP);
      tl.pause(target);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [activeViewKey, r1, r2, rGapInput, rTotal, p0, deltaP, calendarKey, rDaily, showAnswer]);

  // ── 播控与重置辅助 ──
  const resetGuess = () => {
    setSubmittedGuess(null);
  };

  const jumpToStep = (next: number) => {
    const clamped = clamp(next, 0, MAX_STEP);
    desiredStepRef.current = clamped;
    setStep(clamped);
    setPlaying(false);
    setProgress((clamped / MAX_STEP) * 100);
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.4, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      setPlaying(false);
      jumpToStep(step >= MAX_STEP ? 0 : step + 1);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
      return;
    }
    if (tl.time() >= MAX_STEP - 0.02) {
      desiredStepRef.current = 0;
      tl.pause(0);
      setStep(0);
      setProgress(0);
    }
    setPlaying(true);
    tl.play();
  };

  const handleSeek = (pct: number) => {
    const clamped = clamp(pct, 0, 100);
    setPlaying(false);
    setProgress(clamped);
    const sec = (clamped / 100) * MAX_STEP;
    desiredStepRef.current = sec;
    setStep(Math.min(MAX_STEP, Math.round(sec)));
    tlRef.current?.pause(sec);
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    desiredStepRef.current = 0;
    setStep(0);
    setProgress(0);
    if (prefersReducedMotion()) {
      setPlaying(false);
      tl.pause(0);
      return;
    }
    setPlaying(true);
    tl.restart();
  };

  const applyIntervalPreset = (preset: IntervalPreset) => {
    setActivePresetId(preset.id);
    setIntervalView(preset.view);
    setR1(preset.r1);
    setR2(preset.r2);
    setRGapInput(preset.rGap);
    resetGuess();
    desiredStepRef.current = challengeMode ? 1 : 0;
    setPlaying(false);
    setStep(challengeMode ? 1 : 0);
    setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 0);
  };

  const applyRatioPreset = (preset: RatioPreset) => {
    setActivePresetId(preset.id);
    setRatioView(preset.view);
    setRTotal(preset.rTotal);
    setP0(preset.p0);
    setDeltaP(preset.deltaP);
    setCalendarKey(preset.calendarKey);
    setRDaily(preset.rDaily);
    resetGuess();
    desiredStepRef.current = challengeMode ? 1 : 0;
    setPlaying(false);
    setStep(challengeMode ? 1 : 0);
    setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 0);
  };

  const handleSliderMutation = (fn: () => void) => {
    setActivePresetId("custom");
    resetGuess();
    desiredStepRef.current = challengeMode ? 1 : MAX_STEP;
    setPlaying(false);
    setStep(challengeMode ? 1 : MAX_STEP);
    setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 100);
    fn();
  };

  const handleChallengeToggle = (enable: boolean) => {
    setChallengeMode(enable);
    setSubmittedGuess(null);
    const target = enable ? 1 : MAX_STEP;
    desiredStepRef.current = target;
    setPlaying(false);
    setStep(target);
    setProgress((target / MAX_STEP) * 100);
  };

  const handleSubmitGuess = (choiceId: string) => {
    setSubmittedGuess(choiceId);
    desiredStepRef.current = MAX_STEP;
    setPlaying(false);
    setStep(MAX_STEP);
    setProgress(100);
  };

  // ── SVG 动态文字锚点 ──
  const fwdLabels = useMemo(() => {
    const rxL = 296;
    const rxR = 576;
    const maxSpan = Math.max(30, Math.abs(fwdMath.sum), Math.abs(fwdMath.gap)) * 1.18;
    const zeroX = (rxL + rxR) / 2;
    const halfW = (rxR - rxL) / 2;
    const xOf = (v: number) => zeroX + (clamp(v, -maxSpan, maxSpan) / maxSpan) * halfW;
    return {
      sum: calcAnchor(xOf(fwdMath.sum), 296, 578),
      gap: calcAnchor(xOf(fwdMath.gap), 296, 578),
      zeroX,
    };
  }, [fwdMath]);

  const invLabels = useMemo(() => {
    const AL = 48;
    const AR = 552;
    const AM = (AL + AR) / 2;
    const AH = (AR - AL) / 2;
    const maxSpan = Math.max(
      28,
      Math.abs(invMath.diff),
      showAnswer ? Math.abs(invMath.exactR2) : Math.abs(invMath.diff) * 1.45,
    ) * 1.18;
    const xOf = (v: number) => AM + (clamp(v, -maxSpan, maxSpan) / maxSpan) * AH;
    return {
      zeroX: AM,
      diff: calcAnchor(xOf(invMath.diff), 26, 574),
      r2: calcAnchor(xOf(invMath.exactR2), 26, 574),
    };
  }, [invMath, showAnswer]);

  const shareLabels = useMemo(() => {
    const rxL = 290;
    const rxR = 574;
    const maxSpan =
      Math.max(
        16,
        Math.abs(shareMath.effectiveDelta),
        showAnswer ? Math.max(Math.abs(shareMath.rShare), Math.abs(shareMath.rPart)) : 20,
      ) * 1.24;
    const zeroX = rxL + (rxR - rxL) * 0.34;
    const posW = rxR - zeroX - 42;
    const negW = zeroX - rxL - 12;
    const xOf = (v: number) =>
      v >= 0
        ? zeroX + (clamp(v, 0, maxSpan) / maxSpan) * posW
        : zeroX - (clamp(Math.abs(v), 0, maxSpan) / maxSpan) * negW;
    const barLabel = (v: number): { x: number; anchor: "start" | "end" } => {
      const endX = xOf(v);
      if (v >= 0) {
        return { x: Math.min(578, Math.max(zeroX + 8, endX + 8)), anchor: endX > 516 ? "end" : "start" };
      }
      return { x: Math.max(292, Math.min(zeroX - 8, endX - 8)), anchor: "end" };
    };
    return {
      zeroX,
      wrong: barLabel(shareMath.effectiveDelta),
      rShare: barLabel(shareMath.rShare),
      rPart: barLabel(shareMath.rPart),
    };
  }, [shareMath, showAnswer]);

  const calLabels = useMemo(() => {
    const axL = 228;
    const axR = 574;
    const minDom = Math.min(-10, Math.floor(Math.min(rDaily, calMath.rMonth) - 2));
    const maxDom = Math.max(12, Math.ceil(Math.max(rDaily, calMath.rMonth) + 2));
    const xOf = (v: number) => axL + ((clamp(v, minDom, maxDom) - minDom) / (maxDom - minDom)) * (axR - axL);
    return {
      xZero: xOf(0),
      daily: calcAnchor(xOf(rDaily), 218, 578),
      month: calcAnchor(xOf(calMath.rMonth), 218, 578),
    };
  }, [rDaily, calMath]);

  const curMeta = stepMetas[clamp(step, 0, MAX_STEP)] ?? stepMetas[0];
  const isGuessCorrect = submittedGuess !== null && submittedGuess === challenge.correctId;

  return (
    <section
      ref={rootRef}
      data-visual-lab="zlx-compound-r-lab"
      className="riso-sheet min-w-0 p-4 sm:p-5"
      aria-label={
        isInterval
          ? "间隔增长率面积与逆算破界实验室"
          : "占比杠杆与日历天数乘积实验室"
      }
    >
      {/* 顶栏：标题 + 模式切换 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-2xs tracking-wide text-subtle uppercase">
            {isInterval ? "3.4 · 复合增长率实验室" : "3.5 · 乘积增长率实验室"}
          </p>
          <h3 className="font-display text-base font-semibold text-ink sm:text-lg">
            {isInterval
              ? "间隔增长率面积块与逆算破界标尺"
              : "占比百分点放大器与日历天数翻转器"}
          </h3>
          <p className="text-xs leading-relaxed text-muted">
            {isInterval
              ? "看清双负相乘为何反拉跌幅、以及 r₁ < 0 时为何会冲破 |R间 − r₁| 上界。"
              : "亲手感受低基期占比的杠杆放大，以及大小月/闰年如何把正增速翻成负。"}
          </p>
        </div>

        {/* 自由探索 / 先猜再揭晓 切换 */}
        <div className="flex shrink-0 flex-wrap gap-1.5" role="group" aria-label="练习模式切换">
          <button
            type="button"
            onClick={() => handleChallengeToggle(false)}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              !challengeMode
                ? "border-line-strong bg-accent text-accent-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>自由探索</span>
          </button>
          <button
            type="button"
            onClick={() => handleChallengeToggle(true)}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              challengeMode
                ? "border-line-strong bg-riso-butter text-riso-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>先猜再揭晓</span>
          </button>
        </div>
      </div>

      {/* 子视图 Tab */}
      <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="子视图切换">
        {isInterval ? (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={intervalView === "forward"}
              onClick={() => {
                setIntervalView("forward");
                resetGuess();
                desiredStepRef.current = challengeMode ? 1 : MAX_STEP;
                setStep(challengeMode ? 1 : MAX_STEP);
                setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 100);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-3.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                intervalView === "forward"
                  ? "border-line-strong bg-surface-2 text-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              正算面积块（r₁·r₂ 角块）
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={intervalView === "inverse"}
              onClick={() => {
                setIntervalView("inverse");
                resetGuess();
                desiredStepRef.current = challengeMode ? 1 : MAX_STEP;
                setStep(challengeMode ? 1 : MAX_STEP);
                setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 100);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-3.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                intervalView === "inverse"
                  ? "border-line-strong bg-surface-2 text-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              逆算破界标尺（r₁ 跨 0%）
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={ratioView === "share-lever"}
              onClick={() => {
                setRatioView("share-lever");
                resetGuess();
                desiredStepRef.current = challengeMode ? 1 : MAX_STEP;
                setStep(challengeMode ? 1 : MAX_STEP);
                setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 100);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-3.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                ratioView === "share-lever"
                  ? "border-line-strong bg-surface-2 text-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              占比百分点放大器
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={ratioView === "calendar-flip"}
              onClick={() => {
                setRatioView("calendar-flip");
                resetGuess();
                desiredStepRef.current = challengeMode ? 1 : MAX_STEP;
                setStep(challengeMode ? 1 : MAX_STEP);
                setProgress(challengeMode ? (1 / MAX_STEP) * 100 : 100);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-3.5 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                ratioView === "calendar-flip"
                  ? "border-line-strong bg-surface-2 text-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              日历天数翻转器
            </button>
          </>
        )}
      </div>

      {/* 原创无剧透预设胶囊 */}
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="典型场景预设">
        {isInterval
          ? INTERVAL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyIntervalPreset(preset)}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  activePresetId === preset.id
                    ? "border-line-strong bg-riso-mint text-riso-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <span>{preset.label}</span>
                <span className="num text-2xs opacity-80">{preset.tag}</span>
              </button>
            ))
          : RATIO_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyRatioPreset(preset)}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  activePresetId === preset.id
                    ? "border-line-strong bg-riso-mint text-riso-ink"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <span>{preset.label}</span>
                <span className="num text-2xs opacity-80">{preset.tag}</span>
              </button>
            ))}
      </div>

      {/* 先猜再揭晓挑战面板 */}
      {challengeMode && (
        <div className="mt-3 rounded-panel border border-line-strong bg-today-surface p-3.5">
          <p className="text-xs font-semibold text-ink">{challenge.question}</p>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {challenge.choices.map((choice) => {
              const selected = submittedGuess === choice.id;
              const isCorrect = choice.id === challenge.correctId;
              return (
                <button
                  key={choice.id}
                  type="button"
                  onClick={() => handleSubmitGuess(choice.id)}
                  className={cn(
                    "flex min-h-[44px] flex-col items-start justify-center rounded-control border px-3 py-2 text-left transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    submittedGuess === null
                      ? "border-line-strong bg-surface hover:bg-surface-2"
                      : isCorrect
                        ? "border-positive bg-positive-soft text-positive"
                        : selected
                          ? "border-negative bg-negative-soft text-negative"
                          : "border-line bg-surface text-muted opacity-75",
                  )}
                >
                  <span className="num text-xs font-semibold">{choice.label}</span>
                  <span className="text-2xs opacity-85">{choice.hint}</span>
                </button>
              );
            })}
          </div>
          <div aria-live="polite" className="mt-2.5">
            {submittedGuess !== null && (
              <div
                className={cn(
                  "flex items-start gap-2 rounded-control border px-3 py-2 text-xs leading-relaxed",
                  isGuessCorrect
                    ? "border-positive/40 bg-positive-soft text-positive"
                    : "border-negative/40 bg-negative-soft text-negative",
                )}
              >
                {isGuessCorrect ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <div className="space-y-1 text-ink">
                  <p className="font-semibold">
                    {isGuessCorrect ? "判断准确 ✓ " : "猜反/偏了 · "}
                    <span className="num font-normal">{challenge.feedback}</span>
                  </p>
                  <p className="text-2xs text-muted">口诀：{challenge.mnemonic}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 核心 Rough.js + SVG 交互舞台 */}
      <div className="mt-3 overflow-hidden rounded-panel border border-line-strong bg-surface p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={
            isInterval
              ? intervalView === "forward"
                ? "间隔增长率 1×1 面积拆分与角块对照图"
                : "间隔增长率逆算上界标尺与分母缩放图"
              : ratioView === "share-lever"
                ? "占比百分点基期杠杆放大对照图"
                : "日历天数变化对月总量增速的翻转数轴"
          }
        >
          {/* Rough.js 动态图层 */}
          <g ref={roughRef} />

          {/* 静态与动态语义标注层（全 CSS 变量 + 防裁切锚点） */}
          {isInterval && intervalView === "forward" && (
            <g className="num">
              <text
                x="125"
                y="24"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--muted)"
              >
                1 × 1 面积模型（r₁={fmtSigned(r1, 0)}, r₂={fmtSigned(r2, 0)}）
              </text>
              <text
                x="125"
                y="135"
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--ink)"
              >
                基准 1
              </text>
              <text
                x="125"
                y="204"
                textAnchor="middle"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                {fwdMath.dualNeg
                  ? "双负重叠处扣了 2 次 → 必须加回 +r₁r₂"
                  : "角块面积 = r₁ × r₂"}
              </text>
              <g data-stage-step="2">
                <text
                  x="228"
                  y="40"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={
                    !showAnswer
                      ? "var(--muted)"
                      : fwdMath.prod > 0
                        ? "var(--positive)"
                        : "var(--negative)"
                  }
                >
                  {!showAnswer
                    ? "角块 ?%"
                    : fwdMath.dualNeg
                      ? `回弹 ${fmtPp(fwdMath.prod)}`
                      : `角块 ${fmtPp(fwdMath.prod)}`}
                </text>
              </g>

              {/* 右侧对照条文字 */}
              <text
                x={fwdLabels.zeroX}
                y="40"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--muted)"
              >
                单加 vs 真实（0%）
              </text>
              <text
                x="298"
                y="65"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                单加 r₁ + r₂
              </text>
              <g data-stage-step="1">
                <text
                  x={fwdLabels.sum.x}
                  y="110"
                  textAnchor={fwdLabels.sum.anchor}
                  fontSize="11"
                  fontWeight="600"
                  fill="var(--ink)"
                >
                  {fmtSigned(fwdMath.sum, 1)}
                </text>
              </g>
              <text
                x="298"
                y="123"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                真实 R间
              </text>
              <g data-stage-step="3">
                <text
                  x={fwdLabels.gap.x}
                  y="168"
                  textAnchor={fwdLabels.gap.anchor}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={
                    !showAnswer
                      ? "var(--muted)"
                      : fwdMath.gap >= 0
                        ? "var(--positive)"
                        : "var(--negative)"
                  }
                >
                  {showAnswer ? fmtSigned(fwdMath.gap) : "?%（待揭晓）"}
                </text>
              </g>
              <text
                x="436"
                y="204"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--muted)"
              >
                {showAnswer
                  ? `差额 r₁·r₂ = ${fmtPp(fwdMath.prod)}`
                  : "提交猜测后揭晓真实条形"}
              </text>
            </g>
          )}

          {isInterval && intervalView === "inverse" && (
            <g className="num">
              <text
                x={invLabels.zeroX}
                y="22"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--muted)"
              >
                0%
              </text>
              <text
                x={invLabels.diff.x}
                y="46"
                textAnchor={invLabels.diff.anchor}
                fontSize="11"
                fontWeight="700"
                fill="var(--accent)"
              >
                差 Δ = {fmtSigned(invMath.diff, 1)}
              </text>
              <g data-stage-step="3">
                <text
                  x={invLabels.r2.x}
                  y="118"
                  textAnchor={invLabels.r2.anchor}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={
                    !showAnswer
                      ? "var(--muted)"
                      : invMath.isBreakout
                        ? "var(--negative)"
                        : "var(--positive)"
                  }
                >
                  {!showAnswer
                    ? "r₂ = ?%"
                    : `r₂ = ${fmtSigned(invMath.exactR2)}${invMath.isBreakout ? "（破界！）" : ""}`}
                </text>
              </g>
              <g data-stage-step="1">
                <text
                  x="28"
                  y="166"
                  textAnchor="start"
                  fontSize="11"
                  fontWeight="600"
                  fill="var(--ink)"
                >
                  分母 1 + r₁
                </text>
                <text
                  x="316"
                  y="196"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={r1 < 0 ? "var(--negative)" : "var(--positive)"}
                >
                  1 + r₁ = {invMath.denom.toFixed(2)}（
                  {r1 < 0
                    ? "分母 < 1 → 放大破界！"
                    : r1 > 0
                      ? "分母 > 1 → 常规秒杀成立"
                      : "分母 = 1 → 严格相等"}
                  ）
                </text>
              </g>
            </g>
          )}

          {!isInterval && ratioView === "share-lever" && (
            <g className="num">
              <text
                x="140"
                y="40"
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="var(--muted)"
              >
                总占比 100% 刻度条
              </text>
              <text
                x="28"
                y="64"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--accent)"
                fontWeight="600"
              >
                p₀ = {p0.toFixed(1)}%
              </text>
              <g data-stage-step="1">
                <text
                  x="252"
                  y="64"
                  textAnchor="end"
                  fontSize="10.5"
                  fill={shareMath.effectiveDelta >= 0 ? "var(--positive)" : "var(--negative)"}
                  fontWeight="700"
                >
                  Δp = {fmtPp(shareMath.effectiveDelta, 1)}
                </text>
              </g>
              <text
                x="140"
                y="148"
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill="var(--ink)"
              >
                放大杠杆 = {shareMath.leverage.toFixed(2)}×
              </text>
              <text
                x="140"
                y="170"
                textAnchor="middle"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                基期占比越小，同 Δp 越炸裂
              </text>
              <text
                x="140"
                y="194"
                textAnchor="middle"
                fontSize="10.5"
                fill="var(--muted)"
              >
                整体增速 R总 = {fmtSigned(rTotal, 1)}
              </text>

              {/* 右侧对照文字 */}
              <text
                x={shareLabels.zeroX}
                y="34"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="600"
                fill="var(--muted)"
              >
                0%
              </text>
              <text
                x="292"
                y="54"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--negative)"
              >
                误把 Δp 当增速
              </text>
              <g data-stage-step="1">
                <text
                  x={shareLabels.wrong.x}
                  y="75"
                  textAnchor={shareLabels.wrong.anchor}
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--negative)"
                >
                  {fmtSigned(shareMath.effectiveDelta, 1)}
                </text>
              </g>
              <text
                x="292"
                y="104"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                占比真增速 R占比 = Δp/p₀
              </text>
              <g data-stage-step="2">
                <text
                  x={shareLabels.rShare.x}
                  y="125"
                  textAnchor={shareLabels.rShare.anchor}
                  fontSize="11"
                  fontWeight="700"
                  fill={showAnswer ? "var(--ink)" : "var(--muted)"}
                >
                  {showAnswer ? fmtSigned(shareMath.rShare) : "?%"}
                </text>
              </g>
              <text
                x="292"
                y="154"
                textAnchor="start"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                部分真增速 R部分
              </text>
              <g data-stage-step="3">
                <text
                  x={shareLabels.rPart.x}
                  y="175"
                  textAnchor={shareLabels.rPart.anchor}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={
                    !showAnswer
                      ? "var(--muted)"
                      : shareMath.rPart >= 0
                        ? "var(--positive)"
                        : "var(--negative)"
                  }
                >
                  {showAnswer ? fmtSigned(shareMath.rPart) : "?%（待揭晓）"}
                </text>
              </g>
            </g>
          )}

          {!isInterval && ratioView === "calendar-flip" && (
            <g className="num">
              <text
                x="56"
                y="57"
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--ink)"
              >
                {calMath.opt.baseName}
              </text>
              <text
                x="56"
                y="104"
                textAnchor="middle"
                fontSize="24"
                fontWeight="700"
                fill="var(--ink)"
              >
                {calMath.opt.baseDays}
              </text>
              <text
                x="104"
                y="94"
                textAnchor="middle"
                fontSize="16"
                fontWeight="700"
                fill="var(--muted)"
              >
                →
              </text>
              <text
                x="152"
                y="57"
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--riso-ink)"
              >
                {calMath.opt.curName}
              </text>
              <text
                x="152"
                y="104"
                textAnchor="middle"
                fontSize="24"
                fontWeight="700"
                fill={calMath.rDays < 0 ? "var(--negative)" : "var(--positive)"}
              >
                {calMath.opt.curDays}
              </text>
              <text
                x="104"
                y="156"
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill={calMath.rDays < 0 ? "var(--negative)" : "var(--positive)"}
              >
                R天数 = {fmtSigned(calMath.rDays)}
              </text>
              <text
                x="104"
                y="176"
                textAnchor="middle"
                fontSize="10.5"
                fill="var(--subtle)"
              >
                （{calMath.opt.curDays - calMath.opt.baseDays > 0 ? "+1" : "−1"} 天）
              </text>

              {/* 数轴标注 */}
              <text
                x={calLabels.xZero}
                y="38"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="var(--ink)"
              >
                0% 翻转线
              </text>
              <g data-stage-step="1">
                <text
                  x={calLabels.daily.x}
                  y="70"
                  textAnchor={calLabels.daily.anchor}
                  fontSize="10.5"
                  fontWeight="600"
                  fill="var(--muted)"
                >
                  日均 {fmtSigned(rDaily, 1)}
                </text>
              </g>
              <g data-stage-step="3">
                <text
                  x={calLabels.month.x}
                  y="148"
                  textAnchor={calLabels.month.anchor}
                  fontSize="11.5"
                  fontWeight="700"
                  fill={
                    !showAnswer
                      ? "var(--muted)"
                      : calMath.rMonth >= 0
                        ? "var(--positive)"
                        : "var(--negative)"
                  }
                >
                  {showAnswer ? `月总 ${fmtSigned(calMath.rMonth)}` : "月总 ?%"}
                </text>
              </g>
              <text
                x="401"
                y="192"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={
                  !showAnswer
                    ? "var(--muted)"
                    : calMath.isFlipped
                      ? "var(--negative)"
                      : "var(--positive)"
                }
              >
                {!showAnswer
                  ? "虚线斜纹区 = 正负翻转警戒带"
                  : calMath.isFlipped
                    ? "⚠ 正负翻转警报！漏算天数必选反方向"
                    : "天数拖拽后方向未翻转"}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* GSAP 3 步播控条 */}
      <div className="mt-3 rounded-panel border border-line bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => jumpToStep(step - 1)}
            disabled={step <= 0}
            aria-label="上一步"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? "暂停推演" : "播放推演"}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-line-strong bg-accent px-3 text-xs font-semibold text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {playing ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{playing ? "暂停" : "播放"}</span>
          </button>
          <button
            type="button"
            onClick={() => jumpToStep(step + 1)}
            disabled={step >= MAX_STEP}
            aria-label="下一步"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleReplay}
            aria-label="重播推演"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="min-w-[120px] flex-1 px-1">
            <label className="sr-only" htmlFor={`compound-seek-${mode}`}>
              推演进度
            </label>
            <input
              id={`compound-seek-${mode}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(progress)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>

          <span className="num rounded-full border border-line-strong bg-surface px-2.5 py-1 text-2xs font-semibold text-ink">
            {curMeta.badge}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted" aria-live="polite">
          {curMeta.caption}
        </p>
      </div>

      {/* 参数滑杆控制区 */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {isInterval && intervalView === "forward" && (
          <>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>第一段增速 r₁</span>
                <span className="num font-semibold text-ink">{fmtSigned(r1, 0)}</span>
              </span>
              <input
                type="range"
                min={-40}
                max={50}
                step={1}
                value={r1}
                onChange={(e) => handleSliderMutation(() => setR1(Number(e.target.value)))}
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>第二段增速 r₂</span>
                <span className="num font-semibold text-ink">{fmtSigned(r2, 0)}</span>
              </span>
              <input
                type="range"
                min={-40}
                max={50}
                step={1}
                value={r2}
                onChange={(e) => handleSliderMutation(() => setR2(Number(e.target.value)))}
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
          </>
        )}

        {isInterval && intervalView === "inverse" && (
          <>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>已知间隔增速 R间</span>
                <span className="num font-semibold text-ink">{fmtSigned(rGapInput, 0)}</span>
              </span>
              <input
                type="range"
                min={-40}
                max={50}
                step={1}
                value={rGapInput}
                onChange={(e) =>
                  handleSliderMutation(() => setRGapInput(Number(e.target.value)))
                }
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>拖动 r₁ 跨过 0% 看破界</span>
                <span
                  className={cn(
                    "num font-semibold",
                    r1 < 0 ? "text-negative" : "text-positive",
                  )}
                >
                  {fmtSigned(r1, 0)}
                </span>
              </span>
              <input
                type="range"
                min={-35}
                max={50}
                step={1}
                value={r1}
                onChange={(e) => handleSliderMutation(() => setR1(Number(e.target.value)))}
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
          </>
        )}

        {!isInterval && ratioView === "share-lever" && (
          <>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>整体增速 R总</span>
                <span className="num font-semibold text-ink">{fmtSigned(rTotal, 1)}</span>
              </span>
              <input
                type="range"
                min={-15}
                max={30}
                step={0.5}
                value={rTotal}
                onChange={(e) =>
                  handleSliderMutation(() => setRTotal(Number(e.target.value)))
                }
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>基期占比 p₀（越小杠杆越猛）</span>
                <span className="num font-semibold text-ink">{p0.toFixed(1)}%</span>
              </span>
              <input
                type="range"
                min={5}
                max={85}
                step={0.5}
                value={p0}
                onChange={(e) => handleSliderMutation(() => setP0(Number(e.target.value)))}
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
            <label className="block rounded-control border border-line bg-surface p-3 sm:col-span-2">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>占比百分点变化 Δp</span>
                <span className="num font-semibold text-ink">
                  {fmtPp(shareMath.effectiveDelta, 1)}（现期 {shareMath.p1.toFixed(1)}%）
                </span>
              </span>
              <input
                type="range"
                min={-5}
                max={5}
                step={0.5}
                value={deltaP}
                onChange={(e) =>
                  handleSliderMutation(() => setDeltaP(Number(e.target.value)))
                }
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </label>
          </>
        )}

        {!isInterval && ratioView === "calendar-flip" && (
          <>
            <div className="rounded-control border border-line bg-surface p-3">
              <span className="block text-xs text-muted">选择日历天数场景</span>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {CALENDAR_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSliderMutation(() => setCalendarKey(opt.key))}
                    className={cn(
                      "min-h-[44px] rounded-control border px-2 text-2xs font-semibold num transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                      calendarKey === opt.key
                        ? "border-line-strong bg-riso-butter text-riso-ink"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>
            <label className="block rounded-control border border-line bg-surface p-3">
              <span className="flex items-center justify-between text-xs text-muted">
                <span>日均增速 R₁</span>
                <span className="num font-semibold text-ink">{fmtSigned(rDaily, 1)}</span>
              </span>
              <input
                type="range"
                min={-8}
                max={10}
                step={0.2}
                value={rDaily}
                onChange={(e) =>
                  handleSliderMutation(() => setRDaily(Number(e.target.value)))
                }
                className="mt-1 min-h-[44px] w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
              <span className="text-2xs text-subtle">
                把滑杆拖进 0% ~ {fmtSigned(Math.max(0, -calMath.rDays), 2)} 可亲眼触发翻转
              </span>
            </label>
          </>
        )}
      </div>

      {/* 底部 3 指标读数卡（挑战未提交时遮罩最终结果） */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" aria-live="polite">
        {isInterval && intervalView === "forward" && (
          <>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">直接相加 r₁ + r₂</p>
              <p className="num mt-0.5 text-sm font-semibold text-ink">
                {fmtSigned(fwdMath.sum, 1)}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">角块乘积项 r₁ · r₂</p>
              <p
                className={cn(
                  "num mt-0.5 text-sm font-semibold",
                  !showAnswer
                    ? "text-muted"
                    : fwdMath.prod > 0
                      ? "text-positive"
                      : "text-negative",
                )}
              >
                {showAnswer ? fmtPp(fwdMath.prod) : "?%"}
              </p>
            </div>
            <div className="rounded-control border border-line-strong bg-surface px-3 py-2.5">
              <p className="text-2xs text-subtle">真实间隔增速 R间</p>
              <p className="num mt-0.5 text-sm font-bold text-ink">
                {showAnswer ? fmtSigned(fwdMath.gap) : "?%"}
              </p>
            </div>
          </>
        )}

        {isInterval && intervalView === "inverse" && (
          <>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">分子差值 Δ = R间 − r₁</p>
              <p className="num mt-0.5 text-sm font-semibold text-accent">
                {fmtSigned(invMath.diff, 1)}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">分母缩放因子 1 + r₁</p>
              <p
                className={cn(
                  "num mt-0.5 text-sm font-semibold",
                  r1 < 0 ? "text-negative" : "text-positive",
                )}
              >
                {invMath.denom.toFixed(2)}
              </p>
            </div>
            <div className="rounded-control border border-line-strong bg-surface px-3 py-2.5">
              <p className="text-2xs text-subtle">反求 r₂</p>
              <p
                className={cn(
                  "num mt-0.5 text-sm font-bold",
                  !showAnswer
                    ? "text-muted"
                    : invMath.isBreakout
                      ? "text-negative"
                      : "text-ink",
                )}
              >
                {showAnswer ? fmtSigned(invMath.exactR2) : "?%"}
              </p>
            </div>
          </>
        )}

        {!isInterval && ratioView === "share-lever" && (
          <>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">杠杆倍数 1 / p₀</p>
              <p className="num mt-0.5 text-sm font-semibold text-ink">
                {shareMath.leverage.toFixed(2)}×
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">占比真增速 R占比</p>
              <p className="num mt-0.5 text-sm font-semibold text-ink">
                {showAnswer ? fmtSigned(shareMath.rShare) : "?%"}
              </p>
            </div>
            <div className="rounded-control border border-line-strong bg-surface px-3 py-2.5">
              <p className="text-2xs text-subtle">部分真增速 R部分</p>
              <p className="num mt-0.5 text-sm font-bold text-ink">
                {showAnswer ? fmtSigned(shareMath.rPart) : "?%"}
              </p>
            </div>
          </>
        )}

        {!isInterval && ratioView === "calendar-flip" && (
          <>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">日均增速 R₁</p>
              <p className="num mt-0.5 text-sm font-semibold text-ink">
                {fmtSigned(rDaily, 1)}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-2xs text-subtle">天数增速 R₂</p>
              <p
                className={cn(
                  "num mt-0.5 text-sm font-semibold",
                  calMath.rDays < 0 ? "text-negative" : "text-positive",
                )}
              >
                {fmtSigned(calMath.rDays)}
              </p>
            </div>
            <div className="rounded-control border border-line-strong bg-surface px-3 py-2.5">
              <p className="text-2xs text-subtle">月总增速 R月总</p>
              <p
                className={cn(
                  "num mt-0.5 text-sm font-bold",
                  !showAnswer
                    ? "text-muted"
                    : calMath.rMonth < 0
                      ? "text-negative"
                      : "text-positive",
                )}
              >
                {showAnswer ? fmtSigned(calMath.rMonth) : "?%"}
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
