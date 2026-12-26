/**
 * 资料分析高频速算无限生成器（纯函数，支持可复现 seed）
 *
 * 覆盖考公资料分析 4 大高频速算题型：
 *   1. trunc_div       —— 截位直除（如 基期量 A/(1+r) 或 比重 A/B）
 *   2. interval_growth —— 间隔增长率 R = r1 + r2 + r1×r2（单位 %）
 *   3. mixed_growth    —— 混合增长率（部分 A/rA 与 B/rB 求总体增长率，单位 %）
 *   4. two_period_share —— 两期比重差 (A/B) × (a - b) / (1 + a)（单位 百分点）
 */

import { normalizeSuansuanNumber } from "./grading.ts";

export type InfiniteDrillKind =
  | "trunc_div"
  | "interval_growth"
  | "mixed_growth"
  | "two_period_share";

export type InfiniteDrillSelection = InfiniteDrillKind | "mixed";

export const INFINITE_DRILL_KINDS: readonly InfiniteDrillKind[] = [
  "trunc_div",
  "interval_growth",
  "mixed_growth",
  "two_period_share",
];

export const INFINITE_DRILL_LABELS: Record<InfiniteDrillSelection, string> = {
  mixed: "全部混合",
  trunc_div: "截位直除",
  interval_growth: "间隔增长率",
  mixed_growth: "混合增长率",
  two_period_share: "两期比重差",
};

export interface InfiniteDrillQuestion {
  id: string;
  kind: InfiniteDrillKind;
  title: string;
  prompt: string;
  subHint: string;
  unit: string;
  expected: number;
  tolerance: { mode: "relative" | "absolute"; value: number };
  explanation: string;
}

export interface InfiniteGradeResult {
  parsed: number | null;
  correct: boolean;
  expectedDisplay: string;
  explanation: string;
  detail: string;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function roundTo(val: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(val * factor) / factor;
}

function formatSignedPct(val: number): string {
  const fixed = val.toFixed(1);
  return val > 0 ? `+${fixed}%` : `${fixed}%`;
}

function buildTruncDiv(index: number, rng: () => number): InfiniteDrillQuestion {
  const numerator = randInt(rng, 18000, 96000);
  const pctDenominator = rng() < 0.6;

  if (pctDenominator) {
    const rPct = roundTo(randInt(rng, 65, 385) / 10, 1);
    const denom = 1 + rPct / 100;
    const expected = numerator / denom;
    const truncNum = Math.round(numerator / 100);
    const truncDen = Math.round(denom * 100);
    return {
      id: `inf-td-${index}`,
      kind: "trunc_div",
      title: "截位直除（求基期量）",
      prompt: `${numerator.toLocaleString("en-US")} ÷ (1 + ${rPct.toFixed(1)}%)`,
      subHint: `即 ${numerator} ÷ ${denom.toFixed(3)}，允许 ±1% 误差`,
      unit: "",
      expected,
      tolerance: { mode: "relative", value: 0.01 },
      explanation: `分母留三位截位：${numerator} ÷ ${denom.toFixed(3)} ≈ ${truncNum} ÷ ${truncDen / 100} ≈ ${expected.toFixed(1)}（截位后约 ${Math.round((truncNum / truncDen) * 10000)}）。`,
    };
  }

  const denominator = randInt(rng, 21000, 98000);
  const expected = (numerator / denominator) * 100;
  return {
    id: `inf-td-${index}`,
    kind: "trunc_div",
    title: "截位直除（求比重/倍数%）",
    prompt: `${numerator.toLocaleString("en-US")} ÷ ${denominator.toLocaleString("en-US")}`,
    subHint: "结果换算为百分数（%），允许 ±1% 相对误差",
    unit: "%",
    expected,
    tolerance: { mode: "relative", value: 0.01 },
    explanation: `分子分母同时截位留三位：${Math.round(numerator / 100)} ÷ ${Math.round(denominator / 100)} × 100% ≈ ${expected.toFixed(2)}%。`,
  };
}

function buildIntervalGrowth(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  const r1 = roundTo(randInt(rng, -120, 320) / 10, 1);
  const r2 = roundTo(randInt(rng, -80, 280) / 10, 1);
  const sum = r1 + r2;
  const prod = (r1 * r2) / 100;
  const expected = sum + prod;
  return {
    id: `inf-ig-${index}`,
    kind: "interval_growth",
    title: "间隔增长率",
    prompt: `2025 年增速 r₁ = ${formatSignedPct(r1)}，2024 年增速 r₂ = ${formatSignedPct(r2)}`,
    subHint: "求 2025 年相比 2023 年的间隔增长率（%），允许 ±0.2 个百分点",
    unit: "%",
    expected,
    tolerance: { mode: "absolute", value: 0.2 },
    explanation: `R = r₁ + r₂ + r₁×r₂ = ${r1.toFixed(1)}% + (${r2.toFixed(1)}%) + (${prod.toFixed(2)}%) = ${expected.toFixed(2)}%。`,
  };
}

function buildMixedGrowth(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  const amountA = randInt(rng, 120, 680);
  const amountB = randInt(rng, 120, 680);
  const rA = roundTo(randInt(rng, 20, 240) / 10, 1);
  const gap = roundTo(randInt(rng, 40, 160) / 10, 1);
  const rB = roundTo(rA + (rng() < 0.5 ? gap : -gap), 1);
  const isCurrentPeriod = rng() < 0.5;
  const mid = (rA + rB) / 2;

  if (!isCurrentPeriod) {
    // 题干明确给基期量：总体增速严格等于基期量加权平均
    const expected = (amountA * rA + amountB * rB) / (amountA + amountB);
    return {
      id: `inf-mg-${index}`,
      kind: "mixed_growth",
      title: "混合增长率估算（基期口径）",
      prompt: `A 部分基期量 ${amountA}（增速 ${formatSignedPct(rA)}），B 部分基期量 ${amountB}（增速 ${formatSignedPct(rB)}）`,
      subHint: "题干为基期量，求 A+B 总体混合增速（%），允许 ±0.5 个百分点",
      unit: "%",
      expected,
      tolerance: { mode: "absolute", value: 0.5 },
      explanation: `题干给基期量，直接按线段法基期量比 ${amountA}:${amountB} 加权（中点 ${mid.toFixed(1)}%，偏向基期更大一方）：(${amountA}×${rA.toFixed(1)}% + ${amountB}×${rB.toFixed(1)}%) ÷ (${amountA}+${amountB}) = ${expected.toFixed(2)}%。`,
    };
  }

  // 题干明确给现期量：先还原基期量算精确混合增速，并按现期替代误差给出合理动态容差
  const baseA = amountA / (1 + rA / 100);
  const baseB = amountB / (1 + rB / 100);
  const expected = ((amountA + amountB) / (baseA + baseB) - 1) * 100;
  const approxByCurrent = (amountA * rA + amountB * rB) / (amountA + amountB);
  const toleranceValue = roundTo(
    Math.max(0.5, Math.abs(approxByCurrent - expected) + 0.2),
    1,
  );
  return {
    id: `inf-mg-${index}`,
    kind: "mixed_growth",
    title: "混合增长率估算（现期口径）",
    prompt: `A 部分现期量 ${amountA}（增速 ${formatSignedPct(rA)}），B 部分现期量 ${amountB}（增速 ${formatSignedPct(rB)}）`,
    subHint: `题干为现期量，按基期精确值判分，求 A+B 总体混合增速（%），允许 ±${toleranceValue.toFixed(1)} 个百分点`,
    unit: "%",
    expected,
    tolerance: { mode: "absolute", value: toleranceValue },
    explanation: `题干给现期量，还原基期量得 A₀ ≈ ${baseA.toFixed(1)}、B₀ ≈ ${baseB.toFixed(1)}，精确总体增速 = (${amountA}+${amountB}) ÷ (${baseA.toFixed(1)}+${baseB.toFixed(1)}) − 1 ≈ ${expected.toFixed(2)}%（若用现期量比近似得 ${approxByCurrent.toFixed(2)}%，中点 ${mid.toFixed(1)}%，考场动态容差 ±${toleranceValue.toFixed(1)}pp）。`,
  };
}

function buildTwoPeriodShare(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  const part = randInt(rng, 180, 620);
  const whole = randInt(rng, Math.max(part + 200, 650), 1800);
  const a = roundTo(randInt(rng, -90, 260) / 10, 1);
  const b = roundTo(randInt(rng, -60, 220) / 10, 1);
  const share = part / whole;
  const expected = share * ((a - b) / (1 + a / 100));
  const dir = a > b ? "上升" : a < b ? "下降" : "持平";

  return {
    id: `inf-tps-${index}`,
    kind: "two_period_share",
    title: "两期比重差",
    prompt: `部分 A = ${part}（增速 a = ${formatSignedPct(a)}），整体 B = ${whole}（增速 b = ${formatSignedPct(b)}）`,
    subHint: "求现期比重 − 基期比重（单位：百分点，下降填负数），允许 ±0.2 百分点",
    unit: "百分点",
    expected,
    tolerance: { mode: "absolute", value: 0.2 },
    explanation: `a ${a > b ? ">" : "<"} b，比重${dir}；(A/B)×(a−b)/(1+a) ≈ ${(share * 100).toFixed(1)}% × ${(a - b).toFixed(1)} / ${(1 + a / 100).toFixed(2)} ≈ ${expected.toFixed(2)} 个百分点（绝对值小于 |a−b|=${Math.abs(a - b).toFixed(1)}）。`,
  };
}

export function generateInfiniteDrillSet(
  selection: InfiniteDrillSelection,
  count: number,
  seed: number = Date.now(),
): InfiniteDrillQuestion[] {
  const safeCount = Math.min(50, Math.max(1, Math.trunc(count)));
  const rng = mulberry32(seed);
  const list: InfiniteDrillQuestion[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const kind =
      selection === "mixed"
        ? INFINITE_DRILL_KINDS[i % INFINITE_DRILL_KINDS.length]!
        : selection;
    switch (kind) {
      case "trunc_div":
        list.push(buildTruncDiv(i + 1, rng));
        break;
      case "interval_growth":
        list.push(buildIntervalGrowth(i + 1, rng));
        break;
      case "mixed_growth":
        list.push(buildMixedGrowth(i + 1, rng));
        break;
      case "two_period_share":
        list.push(buildTwoPeriodShare(i + 1, rng));
        break;
    }
  }
  return list;
}

const EPSILON = 1e-9;

export function gradeInfiniteAnswer(
  q: InfiniteDrillQuestion,
  rawInput: string,
): InfiniteGradeResult {
  const expectedDisplay = `${q.expected.toFixed(2)}${q.unit ? ` ${q.unit}` : ""}`;
  if (rawInput.trim() === "") {
    return {
      parsed: null,
      correct: false,
      expectedDisplay,
      explanation: q.explanation,
      detail: "请输入估算数值",
    };
  }
  const parsed = normalizeSuansuanNumber(rawInput);
  if (parsed === null) {
    return {
      parsed: null,
      correct: false,
      expectedDisplay,
      explanation: q.explanation,
      detail: "格式不正确，请输入十进制数字（可用负号 -，不接受 1e3 / NaN）",
    };
  }

  let correct: boolean;
  if (q.tolerance.mode === "relative") {
    const denom = Math.max(1e-6, Math.abs(q.expected));
    correct =
      Math.abs(parsed - q.expected) / denom <= q.tolerance.value + EPSILON;
  } else {
    correct = Math.abs(parsed - q.expected) <= q.tolerance.value + EPSILON;
  }

  return {
    parsed,
    correct,
    expectedDisplay,
    explanation: q.explanation,
    detail: correct
      ? `命中！参考值 ${expectedDisplay}`
      : `偏差略大 · 参考值 ${expectedDisplay}`,
  };
}
