/**
 * 资料分析高频速算无限生成器（纯函数，支持可复现 seed）
 *
 * 覆盖考公资料分析 9 大高频速算题型：
 *   1. div_to_mul        —— 化除为乘（|R|≤10%，r' = r ± r²，双格填 A/X，X 精准容差 ±2.5%）
 *   2. method_415        —— 415 份数法（R 贴近 ±1/n，双格填 A/X）
 *   3. div_convert_route —— 除法转换选招 + 计算（两步式：先选招，再填 A/X）
 *   4. frac_convert      —— 百化分速背 / 小分互换（50% 互查 + 50% 口算应用）
 *   5. trunc_div         —— 截位直除（如 基期量 A/(1+r) 或 比重 A/B）
 *   6. interval_growth   —— 间隔增长率 R = r1 + r2 + r1×r2（单位 %）
 *   7. mixed_growth      —— 混合增长率（基期/现期口径区分，单位 %）
 *   8. two_period_share  —— 两期比重差 (A/B) × (a - b) / (1 + a)（单位 百分点）
 *   9. avg_growth        —— 平均数增长率 (a - b) / (1 + b)（单位 %）
 */

import { normalizeSuansuanNumber, parseSuansuanInteger } from "./grading.ts";
import { xmur3Seed } from "./session.ts";
import type { SuansuanPracticeMode } from "./types.ts";

export type InfiniteDrillKind =
  | "div_to_mul"
  | "method_415"
  | "div_convert_route"
  | "frac_convert"
  | "trunc_div"
  | "interval_growth"
  | "mixed_growth"
  | "two_period_share"
  | "avg_growth";

export type InfiniteDrillSelection = InfiniteDrillKind | "mixed";

export type InfiniteDrillAnswerMode =
  | "number"
  | "pair"
  | "route_pair"
  | "fraction";

export type DivConvertMethod = "div_to_mul" | "method_415" | "assume";

export const DIV_CONVERT_METHODS: readonly DivConvertMethod[] = [
  "div_to_mul",
  "method_415",
  "assume",
];

export const DIV_CONVERT_METHOD_LABELS: Record<DivConvertMethod, string> = {
  div_to_mul: "化除为乘",
  method_415: "415 份数法",
  assume: "假设分配",
};

export const DIV_CONVERT_METHOD_HINTS: Record<DivConvertMethod, string> = {
  div_to_mul: "|R| ≤ 10%，负增长首选，r' = r ± r²",
  method_415: "R 贴近 ±1/n，按 n : ±1 : (n±1) 分份",
  assume: "一般正增长（尤其不贴近 1/n），逐层抓整",
};

export const INFINITE_DRILL_KINDS: readonly InfiniteDrillKind[] = [
  "div_to_mul",
  "method_415",
  "div_convert_route",
  "frac_convert",
  "trunc_div",
  "interval_growth",
  "mixed_growth",
  "two_period_share",
  "avg_growth",
];

export const INFINITE_DRILL_LABELS: Record<InfiniteDrillSelection, string> = {
  mixed: "全部混合",
  div_to_mul: "化除为乘",
  method_415: "415 份数法",
  div_convert_route: "选招+计算",
  frac_convert: "百化分",
  trunc_div: "截位直除",
  interval_growth: "间隔增长率",
  mixed_growth: "混合增长率",
  two_period_share: "两期比重差",
  avg_growth: "平均数增长率",
};

export const INFINITE_DRILL_SHORT_DESCS: Record<InfiniteDrillSelection, string> = {
  mixed: "9 类高频题型轮转综合训练",
  div_to_mul: "|R|≤10% 负增长为主，双格 A/X（X ±2.5% 精准容差）",
  method_415: "R 贴近 ±1/n（含 ±0.3% 扰动），双格 A/X",
  div_convert_route: "先选化除为乘 / 415 / 假设分配，再算 A/X",
  frac_convert: "1/2~1/20 及高频倍数互查 + B×r 口算",
  trunc_div: "截位留三位求基期量或比重%",
  interval_growth: "R = r₁ + r₂ + r₁×r₂ 速算（±0.2pp）",
  mixed_growth: "基期/现期双口径线段法估算",
  two_period_share: "现期比重 − 基期比重（±0.2pp）",
  avg_growth: "(a − b) / (1 + b) 估算（±0.3pp）",
};

export interface InfiniteTutorialLink {
  label: string;
  href: string;
}

export const INFINITE_DRILL_TUTORIAL_LINKS: Record<
  InfiniteDrillKind,
  InfiniteTutorialLink
> = {
  div_to_mul: {
    label: "回教程 2.4 化除为乘·假设分配·415",
    href: "/tutorials/ziliaofenxi/zlx-c2-p4",
  },
  method_415: {
    label: "回教程 2.4 化除为乘·假设分配·415",
    href: "/tutorials/ziliaofenxi/zlx-c2-p4",
  },
  div_convert_route: {
    label: "回教程 2.4 化除为乘·假设分配·415",
    href: "/tutorials/ziliaofenxi/zlx-c2-p4",
  },
  frac_convert: {
    label: "回教程 2.2 小分互换·百化分",
    href: "/tutorials/ziliaofenxi/zlx-c2-p2",
  },
  trunc_div: {
    label: "回教程 2.3 除法拆分·截位直除",
    href: "/tutorials/ziliaofenxi/zlx-c2-p3",
  },
  interval_growth: {
    label: "回教程 3.4 一般增长率与间隔增长率",
    href: "/tutorials/ziliaofenxi/zlx-c3-p4",
  },
  mixed_growth: {
    label: "回教程 5.1 混合增长率与盐水思想",
    href: "/tutorials/ziliaofenxi/zlx-c5-p1",
  },
  two_period_share: {
    label: "回教程 4.4 两期比重差与比值差",
    href: "/tutorials/ziliaofenxi/zlx-c4-p4",
  },
  avg_growth: {
    label: "回教程 3.5 比值增长率与乘积增长率",
    href: "/tutorials/ziliaofenxi/zlx-c3-p5",
  },
};

export interface InfiniteDrillQuestion {
  id: string;
  kind: InfiniteDrillKind;
  answerMode: InfiniteDrillAnswerMode;
  title: string;
  prompt: string;
  subHint: string;
  unit: string;
  expected: number;
  tolerance: { mode: "relative" | "absolute"; value: number };
  explanation: string;
  // 双格题（div_to_mul / method_415 / div_convert_route）字段
  current?: number;
  ratePct?: number;
  expectedA?: number;
  expectedX?: number;
  aTolerance?: number;
  xTolerance?: number;
  // 选招题（div_convert_route）字段
  recommendedMethod?: DivConvertMethod;
  methodReason?: string;
  // 分数互查题（frac_convert）字段
  expectedFraction?: { num: number; den: number };
}

export type InfiniteDrillSubmission =
  | { kind: "number"; value: string }
  | { kind: "pair"; a: string; x: string }
  | { kind: "route_pair"; method: DivConvertMethod | null; a: string; x: string }
  | { kind: "fraction"; value: string };

export interface InfiniteGradeResult {
  parsed: number | null;
  correct: boolean;
  expectedDisplay: string;
  userDisplay: string;
  explanation: string;
  detail: string;
  /** 仅 route_pair 返回 */
  methodCorrect?: boolean;
  /** 仅 pair / route_pair 返回 */
  aCorrect?: boolean;
  xCorrect?: boolean;
  /** 化除为乘检测到漏贴 ±r² 补丁 */
  patchHint?: string;
}

export interface FracEntry {
  num: number;
  den: number;
  pct: number;
}

/** 常用百化分表：1/2..1/20 + 高频分子非 1 分数 */
export const INFINITE_FRAC_TABLE: readonly FracEntry[] = [
  { num: 1, den: 2, pct: 50.0 },
  { num: 1, den: 3, pct: 33.3 },
  { num: 2, den: 3, pct: 66.7 },
  { num: 1, den: 4, pct: 25.0 },
  { num: 3, den: 4, pct: 75.0 },
  { num: 1, den: 5, pct: 20.0 },
  { num: 1, den: 6, pct: 16.7 },
  { num: 1, den: 7, pct: 14.3 },
  { num: 2, den: 7, pct: 28.6 },
  { num: 3, den: 7, pct: 42.9 },
  { num: 4, den: 7, pct: 57.1 },
  { num: 1, den: 8, pct: 12.5 },
  { num: 3, den: 8, pct: 37.5 },
  { num: 5, den: 8, pct: 62.5 },
  { num: 7, den: 8, pct: 87.5 },
  { num: 1, den: 9, pct: 11.1 },
  { num: 2, den: 9, pct: 22.2 },
  { num: 4, den: 9, pct: 44.4 },
  { num: 1, den: 10, pct: 10.0 },
  { num: 1, den: 11, pct: 9.1 },
  { num: 1, den: 12, pct: 8.3 },
  { num: 1, den: 13, pct: 7.7 },
  { num: 1, den: 14, pct: 7.1 },
  { num: 1, den: 15, pct: 6.7 },
  { num: 1, den: 16, pct: 6.25 },
  { num: 1, den: 17, pct: 5.9 },
  { num: 1, den: 18, pct: 5.6 },
  { num: 1, den: 19, pct: 5.3 },
  { num: 1, den: 20, pct: 5.0 },
];

const METHOD_415_BASES: ReadonlyArray<{ n: number; pct: number }> = [
  { n: 3, pct: 33.3 },
  { n: 4, pct: 25.0 },
  { n: 5, pct: 20.0 },
  { n: 6, pct: 16.7 },
  { n: 7, pct: 14.3 },
  { n: 8, pct: 12.5 },
  { n: 9, pct: 11.1 },
  { n: 10, pct: 10.0 },
  { n: 11, pct: 9.1 },
  { n: 12, pct: 8.3 },
  { n: 13, pct: 7.7 },
  { n: 14, pct: 7.1 },
  { n: 15, pct: 6.7 },
  { n: 16, pct: 6.25 },
];

const ROUTE_415_BASES: ReadonlyArray<{ n: number; pct: number }> =
  METHOD_415_BASES.filter((b) => b.n >= 3 && b.n <= 9);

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

function formatPctCompact(val: number): string {
  return Number.isInteger(val * 10) ? val.toFixed(1) : String(val);
}

function nearestUnitFraction(absPct: number): { n: number; pct: number; gap: number } {
  let best = { n: 10, pct: 10, gap: Infinity };
  for (let n = 3; n <= 16; n += 1) {
    const pct = 100 / n;
    const gap = Math.abs(absPct - pct);
    if (gap < best.gap) best = { n, pct, gap };
  }
  return best;
}

function divToMulExplanation(
  current: number,
  ratePct: number,
  expectedA: number,
  expectedX: number,
): string {
  const isNeg = ratePct < 0;
  const rAbs = Math.abs(ratePct);
  const rSq = roundTo((rAbs * rAbs) / 100, 2);
  const rPrime = roundTo(isNeg ? rAbs + rSq : rAbs - rSq, 2);
  const absXApprox = (current * rPrime) / 100;
  const roughX = (current * rAbs) / 100;
  const aApprox = isNeg ? current + absXApprox : current - absXApprox;
  const signWord = isNeg ? "负加" : "正减";
  const op = isNeg ? "+" : "−";
  return [
    `① 算 r²：(${rAbs.toFixed(1)}%)² ≈ ${rSq.toFixed(2)}%；`,
    `② 合 r′（${signWord}）：r′ = ${rAbs.toFixed(1)}% ${op} ${rSq.toFixed(2)}% = ${rPrime.toFixed(2)}%（粗算 B×r ≈ ${Math.round(roughX)}）；`,
    `③ 乘 B 出 |X|：${current} × ${rPrime.toFixed(2)}% ≈ ${Math.round(absXApprox)} → X ≈ ${isNeg ? "-" : ""}${Math.round(absXApprox)}，A ≈ ${Math.round(aApprox)}（精算 A=${expectedA.toFixed(1)}，X=${expectedX.toFixed(1)}）。`,
  ].join("");
}

function method415Explanation(
  current: number,
  ratePct: number,
  n: number,
  expectedA: number,
  expectedX: number,
): string {
  const isNeg = ratePct < 0;
  const denomParts = isNeg ? n - 1 : n + 1;
  const onePart = current / denomParts;
  const xApprox = isNeg ? -onePart : onePart;
  const aApprox = current - xApprox;
  return [
    `R = ${formatSignedPct(ratePct)} ≈ ${isNeg ? "-" : "+"}1/${n}；`,
    `A : X : B = ${n} : ${isNeg ? "-1" : "+1"} : ${denomParts}；`,
    `1 份 = ${current} ÷ ${denomParts} ≈ ${onePart.toFixed(1)} → X ≈ ${Math.round(xApprox)}，A ≈ ${Math.round(aApprox)}`,
    `（精算 A=${expectedA.toFixed(1)}，X=${expectedX.toFixed(1)}）。`,
  ].join("");
}

function assumeExplanation(
  current: number,
  ratePct: number,
  expectedA: number,
  expectedX: number,
): string {
  const step = expectedA >= 1000 ? 1000 : expectedA >= 100 ? 100 : 10;
  const a1 = Math.max(step, Math.round(expectedA / step) * step);
  const x1 = Math.round((a1 * ratePct) / 100);
  const rem = current - a1 - x1;
  return `抓整 A₁ = ${a1}，X₁ = ${a1} × ${ratePct.toFixed(1)}% ≈ ${x1}；余数 B′ = ${current} − (${a1} + ${x1}) = ${rem} 继续分配（精算 A=${expectedA.toFixed(1)}，X=${expectedX.toFixed(1)}）。`;
}

function buildDivToMul(index: number, rng: () => number): InfiniteDrillQuestion {
  const isNeg = rng() < 0.7;
  const absR = roundTo(randInt(rng, 15, 100) / 10, 1);
  const ratePct = isNeg ? -absR : absR;
  const current = randInt(rng, 1200, 96000);
  const expectedA = current / (1 + ratePct / 100);
  const expectedX = current - expectedA;
  const aTolerance = Math.max(1, Math.abs(expectedA) * 0.01);
  const xTolerance = Math.max(1, Math.abs(expectedX) * 0.025);

  return {
    id: `inf-d2m-${index}`,
    kind: "div_to_mul",
    answerMode: "pair",
    title: isNeg ? "化除为乘（负增长主力）" : "化除为乘（正增长对照）",
    prompt: `本期 B = ${current.toLocaleString("en-US")}，增长率 R = ${formatSignedPct(ratePct)}`,
    subHint: `用 r′ = r ${isNeg ? "+ r²（负加）" : "− r²（正减）"} 求基期 A 与变化量 X（整数）`,
    unit: "",
    expected: expectedA,
    tolerance: { mode: "absolute", value: aTolerance },
    explanation: divToMulExplanation(current, ratePct, expectedA, expectedX),
    current,
    ratePct,
    expectedA,
    expectedX,
    aTolerance,
    xTolerance,
    recommendedMethod: "div_to_mul",
  };
}

function buildMethod415(index: number, rng: () => number): InfiniteDrillQuestion {
  const base = METHOD_415_BASES[randInt(rng, 0, METHOD_415_BASES.length - 1)]!;
  const isNeg = rng() < 0.3;
  const jitter = randInt(rng, -3, 3) / 10;
  let absR = roundTo(base.pct + jitter, 1);
  if (absR < 1.0) absR = roundTo(base.pct, 1);
  const ratePct = isNeg ? -absR : absR;
  const current = randInt(rng, 1200, 92000);
  const expectedA = current / (1 + ratePct / 100);
  const expectedX = current - expectedA;
  const aTolerance = Math.max(1, Math.abs(expectedA) * 0.01);

  return {
    id: `inf-415-${index}`,
    kind: "method_415",
    answerMode: "pair",
    title: "415 份数法",
    prompt: `本期 B = ${current.toLocaleString("en-US")}，增长率 R = ${formatSignedPct(ratePct)}`,
    subHint: `先找贴近的百化分 ±1/n，再按 n : ±1 : (n±1) 求整数 A 与 X（±1%×A 容差）`,
    unit: "",
    expected: expectedA,
    tolerance: { mode: "absolute", value: aTolerance },
    explanation: method415Explanation(current, ratePct, base.n, expectedA, expectedX),
    current,
    ratePct,
    expectedA,
    expectedX,
    aTolerance,
    xTolerance: aTolerance,
    recommendedMethod: "method_415",
  };
}

function pickRouteRate(
  method: DivConvertMethod,
  rng: () => number,
): { ratePct: number; nearN?: number; methodReason: string } {
  if (method === "div_to_mul") {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const absR = roundTo(randInt(rng, 20, 98) / 10, 1);
      const nearest = nearestUnitFraction(absR);
      // 避开紧贴 1/n（n=10..16）的窄区间，确保化除为乘是明确最优解
      if (absR <= 5.8 || nearest.gap >= 0.25) {
        return {
          ratePct: -absR,
          methodReason: `负增长且 |R| = ${absR.toFixed(1)}% ≤ 10%（且未紧贴 1/n），首选化除为乘（r′ = r + r²）。`,
        };
      }
    }
    return {
      ratePct: -4.6,
      methodReason: "负增长且 |R| = 4.6% ≤ 10%，首选化除为乘（r′ = r + r²）。",
    };
  }

  if (method === "method_415") {
    const base = ROUTE_415_BASES[randInt(rng, 0, ROUTE_415_BASES.length - 1)]!;
    const jitter = randInt(rng, -2, 2) / 10;
    const ratePct = roundTo(base.pct + jitter, 1);
    return {
      ratePct,
      nearN: base.n,
      methodReason: `正增长 ${ratePct.toFixed(1)}% 紧贴 1/${base.n}（≈${base.pct.toFixed(1)}%），直接用 415 份数法（1 份 = B÷${base.n + 1}）。`,
    };
  }

  // assume：正增长 [10.5%, 23.8%]，远离常见 1/n（≥0.7pp）
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const ratePct = roundTo(randInt(rng, 105, 238) / 10, 1);
    const nearest = nearestUnitFraction(ratePct);
    if (nearest.gap >= 0.7) {
      return {
        ratePct,
        methodReason: `正增长 ${ratePct.toFixed(1)}% 超过 10% 且远离常见 1/n，首选假设分配（逐层抓整）。`,
      };
    }
  }
  return {
    ratePct: 18.4,
    methodReason: "正增长 18.4% 超过 10% 且远离常见 1/n，首选假设分配（逐层抓整）。",
  };
}

function buildDivConvertRoute(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  const method = DIV_CONVERT_METHODS[randInt(rng, 0, DIV_CONVERT_METHODS.length - 1)]!;
  const picked = pickRouteRate(method, rng);
  const current = randInt(rng, 1200, 96000);
  const expectedA = current / (1 + picked.ratePct / 100);
  const expectedX = current - expectedA;
  const aTolerance = Math.max(1, Math.abs(expectedA) * 0.01);
  const xTolerance =
    method === "div_to_mul"
      ? Math.max(1, Math.abs(expectedX) * 0.025)
      : aTolerance;

  const calcExplanation =
    method === "div_to_mul"
      ? divToMulExplanation(current, picked.ratePct, expectedA, expectedX)
      : method === "method_415"
        ? method415Explanation(
            current,
            picked.ratePct,
            picked.nearN ?? 5,
            expectedA,
            expectedX,
          )
        : assumeExplanation(current, picked.ratePct, expectedA, expectedX);

  return {
    id: `inf-route-${index}`,
    kind: "div_convert_route",
    answerMode: "route_pair",
    title: "除法转换 · 选招 + 计算",
    prompt: `本期 B = ${current.toLocaleString("en-US")}，增长率 R = ${formatSignedPct(picked.ratePct)}`,
    subHint: "第 1 步先选最优招式，第 2 步填整数 A 与 X",
    unit: "",
    expected: expectedA,
    tolerance: { mode: "absolute", value: aTolerance },
    explanation: `推荐招式：${DIV_CONVERT_METHOD_LABELS[method]}。${picked.methodReason} ${calcExplanation}`,
    current,
    ratePct: picked.ratePct,
    expectedA,
    expectedX,
    aTolerance,
    xTolerance,
    recommendedMethod: method,
    methodReason: picked.methodReason,
  };
}

function buildFracConvert(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  const entry =
    INFINITE_FRAC_TABLE[randInt(rng, 0, INFINITE_FRAC_TABLE.length - 1)]!;
  const roll = rng();

  // 25%：百分数 → 分数
  if (roll < 0.25) {
    const pctLabel = formatPctCompact(entry.pct);
    return {
      id: `inf-fc-p2f-${index}`,
      kind: "frac_convert",
      answerMode: "fraction",
      title: "百化分 · 百分数转分数",
      prompt: `${pctLabel}% ≈ ?`,
      subHint:
        entry.num === 1
          ? "输入分数（如 1/7），或直接填分母整数（如 7）"
          : "输入最简分数（如 3/8）",
      unit: "",
      expected: entry.num / entry.den,
      tolerance: { mode: "relative", value: 0.01 },
      expectedFraction: { num: entry.num, den: entry.den },
      explanation: `牢记高频百化分：${pctLabel}% ≈ ${entry.num}/${entry.den}（精确 ${(entry.num / entry.den * 100).toFixed(2)}%）。`,
    };
  }

  // 25%：分数 → 百分数
  if (roll < 0.5) {
    const pctLabel = formatPctCompact(entry.pct);
    const exactPct = (entry.num / entry.den) * 100;
    return {
      id: `inf-fc-f2p-${index}`,
      kind: "frac_convert",
      answerMode: "number",
      title: "百化分 · 分数转百分数",
      prompt: `${entry.num}/${entry.den} ≈ ? %`,
      subHint: "填百分数数值（不用写 %），允许 ±0.2pp",
      unit: "%",
      expected: exactPct,
      tolerance: { mode: "absolute", value: 0.2 },
      explanation: `${entry.num}/${entry.den} = ${exactPct.toFixed(2)}%（速记 ${pctLabel}%）。`,
    };
  }

  // 50%：口算应用 B × r% → B × (num/den)
  const baseFactor = randInt(rng, 40, 600);
  const b = Math.max(120, Math.min(9600, baseFactor * entry.den + randInt(rng, -entry.den, entry.den)));
  const pctLabel = formatPctCompact(entry.pct);
  const expected = (b * entry.pct) / 100;
  const quick = (b * entry.num) / entry.den;
  return {
    id: `inf-fc-mul-${index}`,
    kind: "frac_convert",
    answerMode: "number",
    title: "百化分 · 口算应用",
    prompt: `${b.toLocaleString("en-US")} × ${pctLabel}%`,
    subHint: `转化为 ${entry.num}/${entry.den} 秒算，允许 ±1.5% 相对误差`,
    unit: "",
    expected,
    tolerance: { mode: "relative", value: 0.015 },
    explanation: `${pctLabel}% ≈ ${entry.num}/${entry.den}，转为 ${b} ${entry.num === 1 ? `÷ ${entry.den}` : `× ${entry.num} ÷ ${entry.den}`} ≈ ${quick.toFixed(1)}（按 ${pctLabel}% 精算为 ${expected.toFixed(1)}）。`,
  };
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
      answerMode: "number",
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
    answerMode: "number",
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
    answerMode: "number",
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
    const expected = (amountA * rA + amountB * rB) / (amountA + amountB);
    return {
      id: `inf-mg-${index}`,
      kind: "mixed_growth",
      answerMode: "number",
      title: "混合增长率估算（基期口径）",
      prompt: `A 部分基期量 ${amountA}（增速 ${formatSignedPct(rA)}），B 部分基期量 ${amountB}（增速 ${formatSignedPct(rB)}）`,
      subHint: "题干为基期量，求 A+B 总体混合增速（%），允许 ±0.5 个百分点",
      unit: "%",
      expected,
      tolerance: { mode: "absolute", value: 0.5 },
      explanation: `题干给基期量，直接按线段法基期量比 ${amountA}:${amountB} 加权（中点 ${mid.toFixed(1)}%，偏向基期更大一方）：(${amountA}×${rA.toFixed(1)}% + ${amountB}×${rB.toFixed(1)}%) ÷ (${amountA}+${amountB}) = ${expected.toFixed(2)}%。`,
    };
  }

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
    answerMode: "number",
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
    answerMode: "number",
    title: "两期比重差",
    prompt: `部分 A = ${part}（增速 a = ${formatSignedPct(a)}），整体 B = ${whole}（增速 b = ${formatSignedPct(b)}）`,
    subHint: "求现期比重 − 基期比重（单位：百分点，下降填负数），允许 ±0.2 百分点",
    unit: "百分点",
    expected,
    tolerance: { mode: "absolute", value: 0.2 },
    explanation: `a ${a > b ? ">" : "<"} b，比重${dir}；(A/B)×(a−b)/(1+a) ≈ ${(share * 100).toFixed(1)}% × ${(a - b).toFixed(1)} / ${(1 + a / 100).toFixed(2)} ≈ ${expected.toFixed(2)} 个百分点（绝对值小于 |a−b|=${Math.abs(a - b).toFixed(1)}）。`,
  };
}

function buildAvgGrowth(
  index: number,
  rng: () => number,
): InfiniteDrillQuestion {
  let a = 12;
  let b = 4;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    a = roundTo(randInt(rng, -120, 320) / 10, 1);
    b = roundTo(randInt(rng, -100, 280) / 10, 1);
    if (Math.abs(a - b) >= 1.5 && 1 + b / 100 >= 0.8) break;
  }
  const diff = a - b;
  const denom = 1 + b / 100;
  const expected = diff / denom;
  const dir = diff > 0 ? "上升" : "下降";

  return {
    id: `inf-avg-${index}`,
    kind: "avg_growth",
    answerMode: "number",
    title: "平均数增长率",
    prompt: `分子总量增速 a = ${formatSignedPct(a)}，分母份数增速 b = ${formatSignedPct(b)}`,
    subHint: "求平均数增长率 (a − b) / (1 + b)（%，下降填负数），允许 ±0.3 个百分点",
    unit: "%",
    expected,
    tolerance: { mode: "absolute", value: 0.3 },
    explanation: `a ${diff > 0 ? ">" : "<"} b，平均数${dir}；(a−b)/(1+b) = (${a.toFixed(1)}−${b.toFixed(1)}) ÷ ${denom.toFixed(3)} = ${diff.toFixed(1)} ÷ ${denom.toFixed(3)} ≈ ${expected.toFixed(2)}%。`,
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
      case "div_to_mul":
        list.push(buildDivToMul(i + 1, rng));
        break;
      case "method_415":
        list.push(buildMethod415(i + 1, rng));
        break;
      case "div_convert_route":
        list.push(buildDivConvertRoute(i + 1, rng));
        break;
      case "frac_convert":
        list.push(buildFracConvert(i + 1, rng));
        break;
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
      case "avg_growth":
        list.push(buildAvgGrowth(i + 1, rng));
        break;
    }
  }
  return list;
}

const EPSILON = 1e-9;

export function parseFractionInput(
  raw: string,
  expectedNum: number,
): { num: number; den: number } | null {
  let text = raw.trim();
  if (text.length === 0) return null;
  const fullWidth = "０１２３４５６７８９";
  text = text.replace(/[０-９]/g, (c) => String(fullWidth.indexOf(c)));
  text = text.replace(/[／÷]/g, "/").replace(/\s+/g, "");

  if (text.includes("/")) {
    const parts = text.split("/");
    if (parts.length !== 2) return null;
    if (!/^\d+$/.test(parts[0]!) || !/^\d+$/.test(parts[1]!)) return null;
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den === 0) {
      return null;
    }
    return { num, den };
  }

  // 当分子为 1 时允许直接输入分母整数（如 "7" 等价于 "1/7"）
  if (expectedNum === 1 && /^\d+$/.test(text)) {
    const den = Number(text);
    if (Number.isSafeInteger(den) && den > 0) {
      return { num: 1, den };
    }
  }

  return null;
}

export function expectedInfiniteDisplay(q: InfiniteDrillQuestion): string {
  if (q.answerMode === "pair" || q.answerMode === "route_pair") {
    const a = Math.round(q.expectedA ?? q.expected);
    const x = Math.round(q.expectedX ?? 0);
    if (q.answerMode === "route_pair" && q.recommendedMethod) {
      return `${DIV_CONVERT_METHOD_LABELS[q.recommendedMethod]} · A=${a}，X=${x}`;
    }
    return `A=${a}，X=${x}`;
  }
  if (q.answerMode === "fraction" && q.expectedFraction) {
    return `${q.expectedFraction.num}/${q.expectedFraction.den}`;
  }
  return `${q.expected.toFixed(2)}${q.unit ? ` ${q.unit}` : ""}`;
}

export function gradeInfiniteAnswer(
  q: InfiniteDrillQuestion,
  rawInput: string,
): InfiniteGradeResult {
  const expectedDisplay = expectedInfiniteDisplay(q);
  if (rawInput.trim() === "") {
    return {
      parsed: null,
      correct: false,
      expectedDisplay,
      userDisplay: "",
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
      userDisplay: rawInput.trim(),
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
    userDisplay: `${parsed}${q.unit ? ` ${q.unit}` : ""}`,
    explanation: q.explanation,
    detail: correct
      ? `命中！参考值 ${expectedDisplay}`
      : `偏差略大 · 参考值 ${expectedDisplay}`,
  };
}

function detectMissingPatchHint(
  q: InfiniteDrillQuestion,
  userX: number,
  xOk: boolean,
): string | undefined {
  if (xOk) return undefined;
  const usesDivToMul =
    q.kind === "div_to_mul" ||
    (q.kind === "div_convert_route" && q.recommendedMethod === "div_to_mul");
  if (!usesDivToMul) return undefined;
  if (q.current === undefined || q.ratePct === undefined) return undefined;
  if (Math.abs(q.ratePct) < 4) return undefined;

  const roughX =
    Math.sign(q.ratePct) * q.current * (Math.abs(q.ratePct) / 100);
  const absRough = Math.max(1, Math.abs(roughX));
  if (Math.abs(userX - roughX) / absRough <= 0.03) {
    const patchOp = q.ratePct < 0 ? "+r²" : "-r²";
    return `你算出的 X 接近粗算值 B×r（≈${Math.round(roughX)}），别忘了贴 ${patchOp} 补丁！`;
  }
  return undefined;
}

export function gradeInfiniteSubmission(
  q: InfiniteDrillQuestion,
  submission: InfiniteDrillSubmission,
): InfiniteGradeResult {
  const expectedDisplay = expectedInfiniteDisplay(q);

  if (q.answerMode === "fraction") {
    if (submission.kind !== "fraction") {
      return {
        parsed: null,
        correct: false,
        expectedDisplay,
        userDisplay: "",
        explanation: q.explanation,
        detail: "请输入百化分对应的分数。",
      };
    }
    const exp = q.expectedFraction ?? { num: 1, den: 1 };
    const frac = parseFractionInput(submission.value, exp.num);
    if (frac === null) {
      return {
        parsed: null,
        correct: false,
        expectedDisplay,
        userDisplay: submission.value.trim(),
        explanation: q.explanation,
        detail:
          exp.num === 1
            ? "格式不正确，请输入分数（如 1/7）或分母整数（如 7）。"
            : "格式不正确，请输入分数（如 3/8）。",
      };
    }
    const correct = frac.num * exp.den === frac.den * exp.num;
    return {
      parsed: frac.num / frac.den,
      correct,
      expectedDisplay,
      userDisplay: `${frac.num}/${frac.den}`,
      explanation: q.explanation,
      detail: correct
        ? `命中！对应分数 ${expectedDisplay}`
        : `未命中，你答 ${frac.num}/${frac.den} · 应为 ${expectedDisplay}`,
    };
  }

  if (q.answerMode === "pair" || q.answerMode === "route_pair") {
    if (submission.kind !== "pair" && submission.kind !== "route_pair") {
      return {
        parsed: null,
        correct: false,
        expectedDisplay,
        userDisplay: "",
        explanation: q.explanation,
        detail: "需要填写前期 A 与变化量 X 两个整数。",
      };
    }
    const method =
      q.answerMode === "route_pair" && submission.kind === "route_pair"
        ? submission.method
        : null;
    if (q.answerMode === "route_pair" && method === null) {
      return {
        parsed: null,
        correct: false,
        expectedDisplay,
        userDisplay: "",
        explanation: q.explanation,
        detail: "第 1 步请先点选最优招式（化除为乘 / 415 份数法 / 假设分配）。",
      };
    }
    const a = parseSuansuanInteger(submission.a);
    const x = parseSuansuanInteger(submission.x);
    if (a === null || x === null) {
      return {
        parsed: null,
        correct: false,
        expectedDisplay,
        userDisplay: `A=${submission.a.trim()}，X=${submission.x.trim()}`,
        explanation: q.explanation,
        detail: "A、X 都要用整数作答（负增长时 X 可为负）。",
      };
    }
    const expectedA = q.expectedA ?? q.expected;
    const expectedX = q.expectedX ?? 0;
    const aTol = q.aTolerance ?? Math.max(1, Math.abs(expectedA) * 0.01);
    const xTol = q.xTolerance ?? aTol;

    const aOk = Math.abs(a - expectedA) <= aTol + EPSILON;
    const xOk = Math.abs(x - expectedX) <= xTol + EPSILON;
    const methodOk =
      q.answerMode === "route_pair"
        ? method === q.recommendedMethod
        : undefined;
    const correct = aOk && xOk && (methodOk ?? true);
    const patchHint = detectMissingPatchHint(q, x, xOk);

    const aLow = Math.ceil(expectedA - aTol - EPSILON);
    const aHigh = Math.floor(expectedA + aTol + EPSILON);
    const xLow = Math.ceil(expectedX - xTol - EPSILON);
    const xHigh = Math.floor(expectedX + xTol + EPSILON);

    const parts: string[] = [];
    if (q.answerMode === "route_pair" && q.recommendedMethod) {
      parts.push(
        methodOk
          ? `招式正确（${DIV_CONVERT_METHOD_LABELS[q.recommendedMethod]}）`
          : `招式偏了：选了${method ? DIV_CONVERT_METHOD_LABELS[method] : "未选"}，推荐${DIV_CONVERT_METHOD_LABELS[q.recommendedMethod]}`,
      );
    }
    if (aOk && xOk) {
      parts.push(`A、X 均命中（A ${aLow}–${aHigh}；X ${xLow}–${xHigh}）`);
    } else {
      parts.push(aOk ? "A 在容差内" : `A=${a} 超出 ${aLow}–${aHigh}`);
      parts.push(xOk ? "X 在容差内" : `X=${x} 超出 ${xLow}–${xHigh}`);
    }
    if (patchHint) parts.push(patchHint);

    const userMethodPrefix =
      q.answerMode === "route_pair" && method
        ? `${DIV_CONVERT_METHOD_LABELS[method]} · `
        : "";

    return {
      parsed: a,
      correct,
      expectedDisplay,
      userDisplay: `${userMethodPrefix}A=${a}，X=${x}`,
      explanation: q.explanation,
      detail: `${parts.join("；")}。`,
      ...(methodOk !== undefined ? { methodCorrect: methodOk } : {}),
      aCorrect: aOk,
      xCorrect: xOk,
      ...(patchHint ? { patchHint } : {}),
    };
  }

  if (submission.kind !== "number") {
    return {
      parsed: null,
      correct: false,
      expectedDisplay,
      userDisplay: "",
      explanation: q.explanation,
      detail: "请输入数值。",
    };
  }
  return gradeInfiniteAnswer(q, submission.value);
}

// ---------------------------------------------------------------------------
// URL 参数解析与链接构造
// ---------------------------------------------------------------------------

export interface InfiniteDrillConfig {
  mode: "practice" | "review";
  kind: InfiniteDrillSelection;
  practiceMode: SuansuanPracticeMode;
  count: number;
  seed: string;
}

export type InfiniteDrillConfigResult =
  | { ok: true; config: InfiniteDrillConfig }
  | { ok: false; error: string };

type SearchParamsLike =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParam(params: SearchParamsLike, key: string): string | null {
  if (params instanceof URLSearchParams) return params.get(key);
  const value = params[key];
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function isInfiniteSelection(
  value: string | null,
): value is InfiniteDrillSelection {
  if (value === null) return false;
  if (value === "mixed") return true;
  return (INFINITE_DRILL_KINDS as readonly string[]).includes(value);
}

export function resolveInfiniteSeedNumber(seed: string): number {
  if (/^\d+$/.test(seed)) {
    const parsed = Number(seed);
    if (Number.isSafeInteger(parsed)) return parsed >>> 0;
  }
  return xmur3Seed(seed)();
}

export function parseInfiniteDrillConfig(
  params: SearchParamsLike,
): InfiniteDrillConfigResult {
  const modeRaw = readParam(params, "mode") ?? "practice";
  if (modeRaw !== "practice" && modeRaw !== "review") {
    return { ok: false, error: "mode 必须是 practice 或 review" };
  }

  const practiceRaw = readParam(params, "practice") ?? "practice";
  if (practiceRaw !== "practice" && practiceRaw !== "timed") {
    return { ok: false, error: "practice 必须是 practice 或 timed" };
  }

  const kindRaw = readParam(params, "kind") ?? "mixed";
  if (!isInfiniteSelection(kindRaw)) {
    return {
      ok: false,
      error: `kind 必须是 mixed 或 ${INFINITE_DRILL_KINDS.join(" / ")}`,
    };
  }

  const countRaw = readParam(params, "count");
  let count = 10;
  if (countRaw !== null) {
    if (!/^\d+$/.test(countRaw)) {
      return { ok: false, error: "count 必须是 1–50 的整数" };
    }
    count = Number(countRaw);
    if (!Number.isInteger(count) || count < 1 || count > 50) {
      return { ok: false, error: "count 必须是 1–50 的整数" };
    }
  }

  const seedRaw = readParam(params, "seed");
  const seed =
    seedRaw === null || seedRaw.length === 0 ? "random" : seedRaw.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(seed)) {
    return {
      ok: false,
      error: "seed 只允许 1–64 位字母、数字、下划线或连字符",
    };
  }

  return {
    ok: true,
    config: {
      mode: modeRaw,
      kind: kindRaw,
      practiceMode: practiceRaw,
      count,
      seed,
    },
  };
}

export function infiniteDrillHref(
  config: Partial<InfiniteDrillConfig> & { mode?: "practice" | "review" },
): string {
  const params = new URLSearchParams();
  if (config.mode === "review") {
    params.set("mode", "review");
    params.set("practice", config.practiceMode ?? "practice");
    if (config.kind && config.kind !== "mixed") params.set("kind", config.kind);
    return `/suansuan/infinite?${params.toString()}`;
  }
  params.set("kind", config.kind ?? "mixed");
  params.set("count", String(config.count ?? 10));
  params.set("practice", config.practiceMode ?? "practice");
  if (config.seed) params.set("seed", config.seed);
  return `/suansuan/infinite?${params.toString()}`;
}

export function infiniteConfigLabel(config: InfiniteDrillConfig): string {
  const suffix = config.practiceMode === "timed" ? " · 计时" : "";
  if (config.mode === "review") {
    const scope =
      config.kind === "mixed" ? "" : ` · ${INFINITE_DRILL_LABELS[config.kind]}`;
    return `高频无限练错题重练${scope}${suffix}`;
  }
  return `高频无限练 · ${INFINITE_DRILL_LABELS[config.kind]} · ${config.count} 题${suffix}`;
}
