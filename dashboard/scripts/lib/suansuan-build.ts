/**
 * 速算题库构建器（M20 SS1）— 纯函数层
 *
 * 输入：scripts/lib/suansuan/extract.py 产出的 raw.json + 源文件清单
 * 输出：bank.json / manifest.json / review.md 的内存对象
 *
 * 本文件不读写磁盘、不调用 Python；IO 在 scripts/build-suansuan.ts。
 */
import type {
  SuansuanBank,
  SuansuanCohort,
  SuansuanManifest,
  SuansuanManifestSourceFile,
  SuansuanQuestion,
  SuansuanQuestionBase,
  SuansuanType,
} from "../../packages/suansuan/src/types.ts";
import { computeBankHash } from "../../packages/suansuan/src/bank.ts";

export const SUANS_BANK_LABEL = "四海速算提升训练营 61/62期";
export const BUILD_COMMAND =
  'npm run suansuan:build -- --source "/Users/faust/Downloads/考公资料/速算练习"';

export const EXPECTED = {
  sets: 28,
  questions: 1316,
  responses: 1736,
  keyed: 1269,
  missing: 47,
  perCohort: { questions: 658, responses: 868 },
  perSet: { questions: 47, responses: 62 },
  byType: {
    sum: 2,
    subtract: 4,
    multiply: 8,
    divide: 14,
    compare: 4,
    assume: 15,
  } satisfies Record<SuansuanType, number>,
} as const;

const ALL_TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];

export interface RawEvidence {
  page: number;
  y: number;
  x?: number[];
}

export interface RawFraction {
  numerator: number;
  denominator: number;
}

export interface RawSum {
  operands: number[];
  evidence?: RawEvidence;
}
export interface RawSubtract {
  left: number;
  right: number;
  evidence?: RawEvidence;
}
export interface RawMultiply {
  base: number;
  ratePct: number;
  evidence?: RawEvidence;
}
export interface RawDivide {
  numerator: number;
  denominator: number;
  evidence?: RawEvidence;
}
export interface RawCompare {
  left: RawFraction;
  right: RawFraction;
  evidence?: RawEvidence;
}
export interface RawAssume {
  current: number;
  ratePct: number;
  evidence?: RawEvidence;
}

export interface RawSumKey {
  value: number;
  operands: number[];
  evidence?: RawEvidence;
}
export interface RawSubtractKey {
  value: number;
  operands: number[];
  evidence?: RawEvidence;
}
export interface RawMultiplyKey {
  value: number;
  operands: number[];
  evidence?: RawEvidence;
}
export interface RawDivideKey {
  numerator: number;
  denominator: number;
  valuePct: number;
  evidence?: RawEvidence;
}
export interface RawCompareKey {
  left: RawFraction;
  right: RawFraction;
  symbol: "<" | ">";
  evidence?: RawEvidence;
}
export interface RawAssumeKey {
  current: number;
  ratePct: number;
  a: number;
  x: number;
  evidence?: RawEvidence;
}

export interface RawQuestions {
  sum: RawSum[];
  subtract: RawSubtract[];
  multiply: RawMultiply[];
  divide: RawDivide[];
  compare: RawCompare[];
  assume: RawAssume[];
}

export interface RawKeys {
  sum: RawSumKey[];
  subtract: RawSubtractKey[];
  multiply: RawMultiplyKey[];
  divide: RawDivideKey[];
  compare: RawCompareKey[];
  assume: RawAssumeKey[];
}

export interface RawSet {
  cohort: SuansuanCohort;
  assignment: number;
  workbook: { path: string; pdfPages: [number, number] };
  answer: { path: string; pdfPages: [number, number] } | null;
  questions: RawQuestions;
  keys: RawKeys | null;
}

export interface RawBank {
  schemaVersion: 1;
  sourceRoot: string;
  sets: RawSet[];
}

export interface BuildIssue {
  level: "error" | "warning";
  code: string;
  message: string;
  setId?: string;
  questionId?: string;
}

export interface ExcludedEntry {
  id: string;
  assignment: number;
  type: SuansuanType;
  reason: string;
  keyText: string;
  formulaText: string;
  evidence: string;
}

export interface KeyParityResult {
  matched: number;
  missing: number;
  excluded: ExcludedEntry[];
  unexplained: number;
}

export interface BuildResult {
  bank: SuansuanBank;
  manifest: SuansuanManifest;
  review: string;
  issues: BuildIssue[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value);
}

function isFraction(value: unknown): value is RawFraction {
  return (
    isRecord(value) &&
    isFiniteNumber(value["numerator"]) &&
    isFiniteNumber(value["denominator"]) &&
    value["denominator"] !== 0
  );
}

function error(
  issues: BuildIssue[],
  code: string,
  message: string,
  setId?: string,
): void {
  issues.push({ level: "error", code, message, ...(setId ? { setId } : {}) });
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** 正数半入取整；1e-9 抵消二进制浮点误差（如 74.85*10） */
export function roundHalfUp(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  const scaled = value * factor;
  return Math.floor(scaled + 0.5 + 1e-9) / factor;
}

export function computeSumExact(operands: readonly number[]): number {
  return operands.reduce((total, value) => total + value, 0);
}

export function computeCompareAnswer(
  left: RawFraction,
  right: RawFraction,
): "<" | ">" {
  const cross = left.numerator * right.denominator - right.numerator * left.denominator;
  if (cross === 0) throw new Error("比较题两边相等，无法判定 < 或 >");
  return cross < 0 ? "<" : ">";
}

export function computeExactA(current: number, ratePct: number): number {
  return current / (1 + ratePct / 100);
}

function baseFields(
  set: RawSet,
  type: SuansuanType,
  index: number,
): Omit<SuansuanQuestionBase, "type" | "section"> {
  const isAssume = type === "assume";
  const workbookPdfPage = isAssume
    ? set.workbook.pdfPages[1]
    : set.workbook.pdfPages[0];
  return {
    id: `ss-${set.cohort}-${pad2(set.assignment)}-${type}-${pad2(index)}`,
    cohort: set.cohort,
    assignment: set.assignment,
    index,
    source: {
      workbookPdfPage,
      workbookPrintedPage: workbookPdfPage - 1,
      answerPdfPage: set.answer === null ? null : isAssume ? 2 : 1,
    },
    keyStatus: "missing",
    answerSource: "computed",
  };
}

export function buildSetQuestions(set: RawSet): SuansuanQuestion[] {
  const questions: SuansuanQuestion[] = [];
  const push = (question: SuansuanQuestion): void => {
    questions.push(question);
  };

  set.questions.sum.forEach((raw, offset) => {
    const operands = raw.operands;
    if (operands.length !== 4) {
      throw new Error(
        `${set.cohort}-${set.assignment} 求和题 operands 不是 4 个数`,
      );
    }
    const exact = computeSumExact(operands);
    push({
      ...baseFields(set, "sum", offset + 1),
      type: "sum",
      section: "basic",
      operands: [operands[0]!, operands[1]!, operands[2]!, operands[3]!],
      answer: exact,
      exact,
    });
  });

  set.questions.subtract.forEach((raw, offset) => {
    const exact = raw.left - raw.right;
    push({
      ...baseFields(set, "subtract", offset + 1),
      type: "subtract",
      section: "basic",
      left: raw.left,
      right: raw.right,
      answer: exact,
      exact,
    });
  });

  set.questions.multiply.forEach((raw, offset) => {
    const exact = (raw.base * raw.ratePct) / 100;
    push({
      ...baseFields(set, "multiply", offset + 1),
      type: "multiply",
      section: "basic",
      base: raw.base,
      ratePct: raw.ratePct,
      answer: roundHalfUp(exact, 1),
      exact,
    });
  });

  set.questions.divide.forEach((raw, offset) => {
    const exactPct = (raw.numerator / raw.denominator) * 100;
    push({
      ...baseFields(set, "divide", offset + 1),
      type: "divide",
      section: "divide",
      numerator: raw.numerator,
      denominator: raw.denominator,
      answerPct: roundHalfUp(exactPct, 2),
      exactPct,
    });
  });

  set.questions.compare.forEach((raw, offset) => {
    push({
      ...baseFields(set, "compare", offset + 1),
      type: "compare",
      section: "compare",
      left: raw.left,
      right: raw.right,
      answer: computeCompareAnswer(raw.left, raw.right),
    });
  });

  set.questions.assume.forEach((raw, offset) => {
    const exactA = computeExactA(raw.current, raw.ratePct);
    const answerA = roundHalfUp(exactA, 0);
    push({
      ...baseFields(set, "assume", offset + 1),
      type: "assume",
      section: "assume",
      current: raw.current,
      ratePct: raw.ratePct,
      answerA,
      answerX: raw.current - answerA,
      exactA,
    });
  });

  return questions;
}

function questionSignature(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum":
      return `sum:${question.operands.join(",")}`;
    case "subtract":
      return `subtract:${question.left},${question.right}`;
    case "multiply":
      return `multiply:${question.base},${question.ratePct}`;
    case "divide":
      return `divide:${question.numerator},${question.denominator}`;
    case "compare":
      return `compare:${question.left.numerator}/${question.left.denominator}|${question.right.numerator}/${question.right.denominator}`;
    case "assume":
      return `assume:${question.current},${question.ratePct}`;
  }
}

function keySignature(type: SuansuanType, key: RawKeys[SuansuanType][number]): string {
  switch (type) {
    case "sum": {
      const value = key as RawSumKey;
      return `sum:${value.operands.join(",")}`;
    }
    case "subtract": {
      const value = key as RawSubtractKey;
      return `subtract:${value.operands[0] ?? ""},${value.operands[1] ?? ""}`;
    }
    case "multiply": {
      const value = key as RawMultiplyKey;
      return `multiply:${value.operands[0] ?? ""},${value.operands[1] ?? ""}`;
    }
    case "divide": {
      const value = key as RawDivideKey;
      return `divide:${value.numerator},${value.denominator}`;
    }
    case "compare": {
      const value = key as RawCompareKey;
      return `compare:${value.left.numerator}/${value.left.denominator}|${value.right.numerator}/${value.right.denominator}`;
    }
    case "assume": {
      const value = key as RawAssumeKey;
      return `assume:${value.current},${value.ratePct}`;
    }
  }
}

function fallbackSignature(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
): string {
  switch (type) {
    case "sum":
      return `sum-first:${(key as RawSumKey).operands[0] ?? ""}`;
    case "subtract":
      return `subtract-left:${(key as RawSubtractKey).operands[0] ?? ""}`;
    case "multiply":
      return `multiply-base:${(key as RawMultiplyKey).operands[0] ?? ""}`;
    case "divide":
      return `divide-numerator:${(key as RawDivideKey).numerator}`;
    case "compare":
      return `compare-left:${(key as RawCompareKey).left.numerator}/${(key as RawCompareKey).left.denominator}`;
    case "assume":
      return `assume-current:${(key as RawAssumeKey).current}`;
  }
}

function questionFallbackSignature(
  type: SuansuanType,
  question: SuansuanQuestion,
): string {
  switch (type) {
    case "sum":
      return `sum-first:${question.type === "sum" ? (question.operands[0] ?? "") : ""}`;
    case "subtract":
      return `subtract-left:${question.type === "subtract" ? question.left : ""}`;
    case "multiply":
      return `multiply-base:${question.type === "multiply" ? question.base : ""}`;
    case "divide":
      return `divide-numerator:${question.type === "divide" ? question.numerator : ""}`;
    case "compare":
      return question.type === "compare"
        ? `compare-left:${question.left.numerator}/${question.left.denominator}`
        : "";
    case "assume":
      return `assume-current:${question.type === "assume" ? question.current : ""}`;
  }
}

function operandsMatch(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
  question: SuansuanQuestion,
): boolean {
  switch (type) {
    case "sum": {
      const value = key as RawSumKey;
      return (
        question.type === "sum" &&
        value.operands.length === 4 &&
        value.operands.every((operand, index) => operand === question.operands[index])
      );
    }
    case "subtract": {
      const value = key as RawSubtractKey;
      return (
        question.type === "subtract" &&
        value.operands[0] === question.left &&
        value.operands[1] === question.right
      );
    }
    case "multiply": {
      const value = key as RawMultiplyKey;
      return (
        question.type === "multiply" &&
        value.operands[0] === question.base &&
        value.operands[1] === question.ratePct
      );
    }
    case "divide": {
      const value = key as RawDivideKey;
      return (
        question.type === "divide" &&
        value.numerator === question.numerator &&
        value.denominator === question.denominator
      );
    }
    case "compare": {
      const value = key as RawCompareKey;
      return (
        question.type === "compare" &&
        value.left.numerator === question.left.numerator &&
        value.left.denominator === question.left.denominator &&
        value.right.numerator === question.right.numerator &&
        value.right.denominator === question.right.denominator
      );
    }
    case "assume": {
      const value = key as RawAssumeKey;
      return (
        question.type === "assume" &&
        value.current === question.current &&
        value.ratePct === question.ratePct
      );
    }
  }
}

function describeFraction(fraction: RawFraction): string {
  return `${fraction.numerator}/${fraction.denominator}`;
}

function describeKey(type: SuansuanType, key: RawKeys[SuansuanType][number]): string {
  switch (type) {
    case "sum": {
      const value = key as RawSumKey;
      return `${value.operands.join("+")} = ${value.value}`;
    }
    case "subtract": {
      const value = key as RawSubtractKey;
      return `${value.operands[0]}-${value.operands[1]} = ${value.value}`;
    }
    case "multiply": {
      const value = key as RawMultiplyKey;
      return `${value.operands[0]}×${value.operands[1]}% = ${value.value}`;
    }
    case "divide": {
      const value = key as RawDivideKey;
      return `${value.numerator}/${value.denominator} = ${value.valuePct}%`;
    }
    case "compare": {
      const value = key as RawCompareKey;
      return `${describeFraction(value.left)} ${value.symbol} ${describeFraction(value.right)}`;
    }
    case "assume": {
      const value = key as RawAssumeKey;
      return `B=${value.current}, R=${value.ratePct}%, A=${value.a}, X=${value.x}`;
    }
  }
}

function describeFormula(
  type: SuansuanType,
  question: SuansuanQuestion,
): string {
  switch (type) {
    case "sum":
      return question.type === "sum"
        ? `${question.operands.join("+")} = ${question.exact}`
        : "";
    case "subtract":
      return question.type === "subtract"
        ? `${question.left}-${question.right} = ${question.exact}`
        : "";
    case "multiply":
      return question.type === "multiply"
        ? `${question.base}×${question.ratePct}% = ${question.exact}（保留 1 位 ${question.answer}）`
        : "";
    case "divide":
      return question.type === "divide"
        ? `${question.numerator}/${question.denominator} = ${question.exactPct}%（保留 2 位 ${question.answerPct}）`
        : "";
    case "compare":
      return question.type === "compare"
        ? `${describeFraction(question.left)} ${question.answer} ${describeFraction(question.right)}`
        : "";
    case "assume":
      return question.type === "assume"
        ? `B=${question.current}, R=${question.ratePct}%, 精确 A=${question.exactA}（取整 ${question.answerA}）, X=${question.answerX}`
        : "";
  }
}

function evidenceText(evidence: RawEvidence | undefined, page: number): string {
  if (!evidence) return `page ${page}`;
  const x = evidence.x ? ` x=${evidence.x.join(",")}` : "";
  return `page ${evidence.page} y=${evidence.y}${x}`;
}

function mismatchReason(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
  question: SuansuanQuestion,
): string | null {
  switch (type) {
    case "sum": {
      const value = key as RawSumKey;
      return question.type === "sum" && value.value === question.exact
        ? null
        : `答案 PDF 求和 ${value.value} ≠ 公式 ${question.type === "sum" ? question.exact : "?"}`;
    }
    case "subtract": {
      const value = key as RawSubtractKey;
      return question.type === "subtract" && value.value === question.exact
        ? null
        : `答案 PDF 差 ${value.value} ≠ 公式 ${question.type === "subtract" ? question.exact : "?"}`;
    }
    case "multiply": {
      const value = key as RawMultiplyKey;
      if (question.type !== "multiply") return "题型不匹配";
      return Math.abs(value.value - question.exact) <= 0.05 + 1e-9
        ? null
        : `答案 PDF 积 ${value.value} 与公式 ${question.exact} 超出 ±0.05`;
    }
    case "divide": {
      const value = key as RawDivideKey;
      if (question.type !== "divide") return "题型不匹配";
      return Math.abs(value.valuePct - question.exactPct) <= 0.005 + 1e-9
        ? null
        : `答案 PDF 百分数 ${value.valuePct}% 与公式 ${question.exactPct}% 超出 ±0.005`;
    }
    case "compare": {
      const value = key as RawCompareKey;
      if (question.type !== "compare") return "题型不匹配";
      return value.symbol === question.answer
        ? null
        : `答案 PDF 符号 ${value.symbol} ≠ 公式符号 ${question.answer}`;
    }
    case "assume": {
      const value = key as RawAssumeKey;
      if (question.type !== "assume") return "题型不匹配";
      if (value.a + value.x !== question.current) {
        return `答案 PDF A=${value.a}、X=${value.x}，A+X=${value.a + value.x} ≠ B=${question.current}（公式精确 A=${question.exactA}）`;
      }
      if (Math.abs(value.a - question.exactA) > 1) {
        return `答案 PDF A=${value.a} 与公式精确 A=${question.exactA} 相差超过 1`;
      }
      return null;
    }
  }
}

function operandMismatchReason(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
  question: SuansuanQuestion,
): string | null {
  if (operandsMatch(type, key, question)) return null;
  return `答案 PDF 操作数与作业不一致：答案 ${describeKey(type, key)}；作业 ${describeFormula(type, question)}`;
}

function applyMatched(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
  question: SuansuanQuestion,
): void {
  question.keyStatus = "matched";
  question.answerSource = "key";
  if (type === "sum" && question.type === "sum") {
    question.answer = (key as RawSumKey).value;
  } else if (type === "subtract" && question.type === "subtract") {
    question.answer = (key as RawSubtractKey).value;
  } else if (type === "multiply" && question.type === "multiply") {
    question.answer = (key as RawMultiplyKey).value;
  } else if (type === "divide" && question.type === "divide") {
    question.answerPct = (key as RawDivideKey).valuePct;
  } else if (type === "assume" && question.type === "assume") {
    question.answerA = (key as RawAssumeKey).a;
    question.answerX = (key as RawAssumeKey).x;
  }
}

function applyExcluded(
  type: SuansuanType,
  key: RawKeys[SuansuanType][number],
  question: SuansuanQuestion,
  reason: string,
  excluded: ExcludedEntry[],
): void {
  question.keyStatus = "excluded";
  question.answerSource = "computed";
  excluded.push({
    id: question.id,
    assignment: question.assignment,
    type,
    reason,
    keyText: describeKey(type, key),
    formulaText: describeFormula(type, question),
    evidence: evidenceText(key.evidence, question.source.answerPdfPage ?? 0),
  });
}

/** 把一组答案 key 应用到该套题；返回新数组与对照结果 */
export function applyKeysToSet(
  set: RawSet,
  input: readonly SuansuanQuestion[],
): {
  questions: SuansuanQuestion[];
  parity: KeyParityResult;
  issues: BuildIssue[];
} {
  const questions = input.map((question) => ({ ...question }));
  const issues: BuildIssue[] = [];
  const excluded: ExcludedEntry[] = [];
  let matched = 0;
  let unexplained = 0;

  if (set.keys === null) {
    return {
      questions,
      parity: { matched: 0, missing: questions.length, excluded, unexplained },
      issues,
    };
  }

  const applied = new Set<string>();
  for (const type of ALL_TYPES) {
    const exactMap = new Map<string, number[]>();
    const fallbackMap = new Map<string, number[]>();
    questions.forEach((question, index) => {
      if (question.type !== type) return;
      const signature = questionSignature(question);
      exactMap.set(signature, [...(exactMap.get(signature) ?? []), index]);
      const fallback = questionFallbackSignature(type, question);
      fallbackMap.set(fallback, [...(fallbackMap.get(fallback) ?? []), index]);
    });

    const keys = set.keys[type] as RawKeys[SuansuanType][number][];
    for (const key of keys) {
      const signature = keySignature(type, key);
      let candidates = exactMap.get(signature) ?? [];
      if (candidates.length === 0) {
        candidates = fallbackMap.get(fallbackSignature(type, key)) ?? [];
      }
      if (candidates.length === 0) {
        unexplained += 1;
        error(
          issues,
          "key-unmatched",
          `${type} 答案找不到对应题：${describeKey(type, key)}`,
          `${set.cohort}-${pad2(set.assignment)}`,
        );
        continue;
      }
      if (candidates.length > 1) {
        unexplained += 1;
        error(
          issues,
          "key-ambiguous",
          `${type} 答案匹配到多道题（${candidates.length}）：${describeKey(type, key)}`,
          `${set.cohort}-${pad2(set.assignment)}`,
        );
        continue;
      }
      const index = candidates[0]!;
      const question = questions[index]!;
      if (applied.has(question.id)) {
        unexplained += 1;
        error(
          issues,
          "key-duplicate",
          `${question.id} 被多条答案匹配`,
          `${set.cohort}-${pad2(set.assignment)}`,
        );
        continue;
      }
      applied.add(question.id);

      const operandReason = operandMismatchReason(type, key, question);
      if (operandReason !== null) {
        applyExcluded(type, key, question, operandReason, excluded);
        continue;
      }
      const reason = mismatchReason(type, key, question);
      if (reason !== null) {
        applyExcluded(type, key, question, reason, excluded);
        continue;
      }
      applyMatched(type, key, question);
      matched += 1;
    }
  }

  for (const question of questions) {
    if (question.source.answerPdfPage === null) continue;
    if (question.keyStatus === "matched" || question.keyStatus === "excluded") continue;
    unexplained += 1;
    error(
      issues,
      "key-not-applied",
      `${question.id} 有答案 PDF 但未匹配到 key`,
      `${set.cohort}-${pad2(set.assignment)}`,
    );
  }

  const missing = questions.filter(
    (question) => question.source.answerPdfPage === null,
  ).length;

  return {
    questions,
    parity: { matched, missing, excluded, unexplained },
    issues,
  };
}

function assertNumber(
  issues: BuildIssue[],
  value: unknown,
  where: string,
  setId: string,
): void {
  if (!isFiniteNumber(value)) {
    error(issues, "raw-number", `${where} 不是有限数字`, setId);
  }
}

function validateSet(
  value: unknown,
  expectedCohort: SuansuanCohort,
  expectedAssignment: number,
  issues: BuildIssue[],
): RawSet | null {
  const setId = `${expectedCohort}-${pad2(expectedAssignment)}`;
  if (!isRecord(value)) {
    error(issues, "raw-set", `${setId} 不是对象`, setId);
    return null;
  }
  if (value["cohort"] !== expectedCohort) {
    error(issues, "raw-cohort", `${setId} cohort 不符`, setId);
    return null;
  }
  if (value["assignment"] !== expectedAssignment) {
    error(issues, "raw-assignment", `${setId} assignment 不符`, setId);
    return null;
  }
  const questions = value["questions"];
  if (!isRecord(questions)) {
    error(issues, "raw-questions", `${setId} questions 不是对象`, setId);
    return null;
  }
  for (const type of ALL_TYPES) {
    const list = questions[type];
    if (!Array.isArray(list)) {
      error(issues, "raw-type", `${setId} ${type} 不是数组`, setId);
      return null;
    }
    if (list.length !== EXPECTED.byType[type]) {
      error(
        issues,
        "raw-count",
        `${setId} ${type} 数量 ${list.length}，期望 ${EXPECTED.byType[type]}`,
        setId,
      );
    }
    list.forEach((item, index) => {
      if (!isRecord(item)) {
        error(issues, "raw-item", `${setId} ${type}[${index}] 不是对象`, setId);
        return;
      }
      const where = `${setId} ${type}[${index + 1}]`;
      if (type === "sum") {
        const operands = item["operands"];
        if (!Array.isArray(operands) || operands.length !== 4) {
          error(issues, "raw-sum", `${where} operands 不是 4 个数`, setId);
        } else {
          operands.forEach((operand, operandIndex) =>
            assertNumber(issues, operand, `${where}.operands[${operandIndex}]`, setId),
          );
        }
      } else if (type === "subtract") {
        assertNumber(issues, item["left"], `${where}.left`, setId);
        assertNumber(issues, item["right"], `${where}.right`, setId);
      } else if (type === "multiply") {
        assertNumber(issues, item["base"], `${where}.base`, setId);
        assertNumber(issues, item["ratePct"], `${where}.ratePct`, setId);
      } else if (type === "divide") {
        assertNumber(issues, item["numerator"], `${where}.numerator`, setId);
        assertNumber(issues, item["denominator"], `${where}.denominator`, setId);
        if (isFiniteNumber(item["denominator"]) && item["denominator"] === 0) {
          error(issues, "raw-divide-zero", `${where} 分母为 0`, setId);
        }
      } else if (type === "compare") {
        if (!isFraction(item["left"]) || !isFraction(item["right"])) {
          error(issues, "raw-compare", `${where} 分数非法`, setId);
        }
      } else {
        assertNumber(issues, item["current"], `${where}.current`, setId);
        assertNumber(issues, item["ratePct"], `${where}.ratePct`, setId);
        if (isFiniteNumber(item["ratePct"]) && item["ratePct"] <= -100) {
          error(issues, "raw-rate", `${where} ratePct <= -100`, setId);
        }
      }
    });
  }

  const answer = value["answer"];
  const shouldHaveAnswer = expectedCohort === 61 || expectedAssignment !== 13;
  if (shouldHaveAnswer && !isRecord(answer)) {
    error(issues, "raw-answer-missing", `${setId} 缺少答案 PDF`, setId);
  }
  if (!shouldHaveAnswer && answer !== null) {
    error(issues, "raw-answer-extra", `${setId} 不应有答案 PDF`, setId);
  }

  const keys = value["keys"];
  if (shouldHaveAnswer) {
    if (!isRecord(keys)) {
      error(issues, "raw-keys", `${setId} keys 不是对象`, setId);
    } else {
      for (const type of ALL_TYPES) {
        const list = keys[type];
        if (!Array.isArray(list)) {
          error(issues, "raw-key-type", `${setId} keys.${type} 不是数组`, setId);
        } else if (list.length !== EXPECTED.byType[type]) {
          error(
            issues,
            "raw-key-count",
            `${setId} keys.${type} 数量 ${list.length}，期望 ${EXPECTED.byType[type]}`,
            setId,
          );
        }
      }
    }
  } else if (keys !== null) {
    error(issues, "raw-keys-extra", `${setId} 不应有 keys`, setId);
  }

  return value as unknown as RawSet;
}

export function validateRaw(value: unknown): {
  raw: RawBank | null;
  issues: BuildIssue[];
} {
  const issues: BuildIssue[] = [];
  if (!isRecord(value)) {
    error(issues, "raw", "raw.json 不是对象");
    return { raw: null, issues };
  }
  if (value["schemaVersion"] !== 1) {
    error(issues, "raw-schema", "raw.json schemaVersion 必须是 1");
  }
  const sets = value["sets"];
  if (!Array.isArray(sets)) {
    error(issues, "raw-sets", "raw.json sets 不是数组");
    return { raw: null, issues };
  }
  if (sets.length !== EXPECTED.sets) {
    error(issues, "raw-set-count", `raw.json 套数 ${sets.length}，期望 28`);
  }

  const validated: RawSet[] = [];
  for (const cohort of [61, 62] as const) {
    for (let assignment = 1; assignment <= 14; assignment += 1) {
      const match = sets.find(
        (item) =>
          isRecord(item) &&
          item["cohort"] === cohort &&
          item["assignment"] === assignment,
      );
      if (match === undefined) {
        error(
          issues,
          "raw-set-missing",
          `缺少 ${cohort}-${pad2(assignment)}`,
          `${cohort}-${pad2(assignment)}`,
        );
        continue;
      }
      const set = validateSet(match, cohort, assignment, issues);
      if (set !== null) validated.push(set);
    }
  }

  return {
    raw:
      issues.some((issue) => issue.level === "error")
        ? null
        : ({ ...value, sets: validated } as unknown as RawBank),
    issues,
  };
}

export function buildManifest(
  questions: readonly SuansuanQuestion[],
  sourceRoot: string,
  sourceFiles: readonly SuansuanManifestSourceFile[],
  parity: KeyParityResult,
  generatedAt: string,
  bankHash: string,
): SuansuanManifest {
  const byType = Object.fromEntries(
    ALL_TYPES.map((type) => [
      type,
      questions.filter((question) => question.type === type).length,
    ]),
  ) as Record<SuansuanType, number>;

  const byCohort = {
    "61": { questions: 0, responses: 0, keyed: 0 },
    "62": { questions: 0, responses: 0, keyed: 0 },
  };
  for (const question of questions) {
    const entry = byCohort[String(question.cohort) as "61" | "62"];
    entry.questions += 1;
    entry.responses += question.type === "assume" ? 2 : 1;
    if (question.source.answerPdfPage !== null) entry.keyed += 1;
  }

  const byAssignment: SuansuanManifest["counts"]["byAssignment"] = [];
  for (const cohort of [61, 62] as const) {
    for (let assignment = 1; assignment <= 14; assignment += 1) {
      const list = questions.filter(
        (question) =>
          question.cohort === cohort && question.assignment === assignment,
      );
      byAssignment.push({
        cohort,
        assignment,
        questions: list.length,
        responses: list.reduce(
          (total, question) => total + (question.type === "assume" ? 2 : 1),
          0,
        ),
        keyed: list.filter((question) => question.source.answerPdfPage !== null)
          .length,
      });
    }
  }

  return {
    schemaVersion: 1,
    generatedAt,
    bankHash,
    counts: {
      questions: questions.length,
      responses: questions.reduce(
        (total, question) => total + (question.type === "assume" ? 2 : 1),
        0,
      ),
      keyed: questions.filter((question) => question.source.answerPdfPage !== null)
        .length,
      computedOnly: questions.filter(
        (question) => question.keyStatus === "missing",
      ).length,
      byCohort,
      byType,
      byAssignment,
    },
    keyParity: {
      matched: parity.matched,
      missing: parity.missing,
      excluded: parity.excluded.map((entry) => ({
        id: entry.id,
        reason: entry.reason,
      })),
      unexplained: parity.unexplained,
    },
    source: {
      root: sourceRoot,
      files: [...sourceFiles],
    },
  };
}

export function renderReview(
  questions: readonly SuansuanQuestion[],
  manifest: SuansuanManifest,
  issues: readonly BuildIssue[],
  excludedDetails: readonly ExcludedEntry[],
): string {
  const lines: string[] = [];
  lines.push("# 速算题库构建报告（M20 SS1）");
  lines.push("");
  lines.push(`- 生成时间：${manifest.generatedAt}`);
  lines.push(`- 源目录：${manifest.source.root}`);
  lines.push(`- 源文件：${manifest.source.files.length} 份`);
  lines.push(`- bankHash：\`${manifest.bankHash}\``);
  lines.push("");
  lines.push("## 总量");
  lines.push("");
  lines.push("| 项 | 数量 |");
  lines.push("|---|---:|");
  lines.push(`| 套 | ${EXPECTED.sets} |`);
  lines.push(`| 题 | ${manifest.counts.questions} |`);
  lines.push(`| 作答 | ${manifest.counts.responses} |`);
  lines.push(`| 有答案对照（keyed） | ${manifest.counts.keyed} |`);
  lines.push(`| 仅公式计算（missing） | ${manifest.counts.computedOnly} |`);
  lines.push("");
  lines.push("## 每套分布");
  lines.push("");
  lines.push("| 期 | 套 | 题 | 作答 | keyed | 求和 | 减法 | 乘法 | 除法 | 比较 | 假设 |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const entry of manifest.counts.byAssignment) {
    const list = questions.filter(
      (question) =>
        question.cohort === entry.cohort && question.assignment === entry.assignment,
    );
    const count = (type: SuansuanType): number =>
      list.filter((question) => question.type === type).length;
    lines.push(
      `| ${entry.cohort} | ${entry.assignment} | ${entry.questions} | ${entry.responses} | ${entry.keyed} | ${count("sum")} | ${count("subtract")} | ${count("multiply")} | ${count("divide")} | ${count("compare")} | ${count("assume")} |`,
    );
  }
  lines.push("");
  lines.push("## 答案对照");
  lines.push("");
  lines.push(
    `- matched：${manifest.keyParity.matched}；excluded：${manifest.keyParity.excluded.length}；missing：${manifest.keyParity.missing}；unexplained：${manifest.keyParity.unexplained}`,
  );
  lines.push(
    `- matched + excluded = ${manifest.keyParity.matched + manifest.keyParity.excluded.length}（期望 1,269）`,
  );
  lines.push("");
  if (manifest.keyParity.excluded.length > 0) {
    lines.push("### 排除项");
    lines.push("");
    lines.push("| 题 id | 套 | 题型 | 答案 PDF | 公式 | 原因 | 页面/坐标 |");
    lines.push("|---|---:|---|---|---|---|---|");
    for (const entry of excludedDetails) {
      lines.push(
        `| ${entry.id} | ${entry.assignment} | ${entry.type} | ${entry.keyText} | ${entry.formulaText} | ${entry.reason} | ${entry.evidence} |`,
      );
    }
    lines.push("");
  }
  lines.push("## 构建问题");
  lines.push("");
  if (issues.length === 0) {
    lines.push("- 无 error / warning。");
  } else {
    for (const issue of issues) {
      lines.push(
        `- [${issue.level}] ${issue.code} ${issue.setId ?? ""}：${issue.message}`,
      );
    }
  }
  lines.push("");
  lines.push("## 人工抽查");
  lines.push("");
  lines.push(
    "20 题人工抽查记录见 `dashboard/docs/evidence/m20/bank-report.txt`；本文件由构建器生成，抽查结论以证据文件为准。",
  );
  lines.push("");
  return `${lines.join("\n")}\n`;
}

export function buildBank(input: {
  raw: RawBank;
  sourceRoot: string;
  sourceFiles: readonly SuansuanManifestSourceFile[];
  generatedAt: string;
}): BuildResult {
  const issues: BuildIssue[] = [];
  const questions: SuansuanQuestion[] = [];
  const excluded: ExcludedEntry[] = [];
  let matched = 0;
  let missing = 0;
  let unexplained = 0;

  for (const set of input.raw.sets) {
    let setQuestions: SuansuanQuestion[];
    try {
      setQuestions = buildSetQuestions(set);
    } catch (cause) {
      error(
        issues,
        "build-set",
        `${set.cohort}-${pad2(set.assignment)} 构建失败：${cause instanceof Error ? cause.message : String(cause)}`,
        `${set.cohort}-${pad2(set.assignment)}`,
      );
      continue;
    }
    let applied: ReturnType<typeof applyKeysToSet>;
    try {
      applied = applyKeysToSet(set, setQuestions);
    } catch (cause) {
      error(
        issues,
        "apply-keys",
        `${set.cohort}-${pad2(set.assignment)} 答案对照失败：${cause instanceof Error ? cause.message : String(cause)}`,
        `${set.cohort}-${pad2(set.assignment)}`,
      );
      continue;
    }
    issues.push(...applied.issues);
    questions.push(...applied.questions);
    matched += applied.parity.matched;
    missing += applied.parity.missing;
    excluded.push(...applied.parity.excluded);
    unexplained += applied.parity.unexplained;
  }

  if (questions.length !== EXPECTED.questions) {
    error(
      issues,
      "build-count",
      `题目总数 ${questions.length}，期望 ${EXPECTED.questions}`,
    );
  }

  const bankHash = computeBankHash(questions);
  const parity: KeyParityResult = { matched, missing, excluded, unexplained };
  const manifest = buildManifest(
    questions,
    input.sourceRoot,
    input.sourceFiles,
    parity,
    input.generatedAt,
    bankHash,
  );

  if (
    manifest.counts.questions !== EXPECTED.questions ||
    manifest.counts.responses !== EXPECTED.responses
  ) {
    error(
      issues,
      "manifest-count",
      `manifest 计数 ${manifest.counts.questions}/${manifest.counts.responses}，期望 ${EXPECTED.questions}/${EXPECTED.responses}`,
    );
  }
  if (manifest.counts.keyed !== EXPECTED.keyed) {
    error(
      issues,
      "manifest-keyed",
      `keyed ${manifest.counts.keyed}，期望 ${EXPECTED.keyed}`,
    );
  }
  if (manifest.counts.computedOnly !== EXPECTED.missing) {
    error(
      issues,
      "manifest-missing",
      `missing ${manifest.counts.computedOnly}，期望 ${EXPECTED.missing}`,
    );
  }
  if (manifest.keyParity.matched + manifest.keyParity.excluded.length !== EXPECTED.keyed) {
    error(
      issues,
      "parity-total",
      `matched + excluded = ${manifest.keyParity.matched + manifest.keyParity.excluded.length}，期望 ${EXPECTED.keyed}`,
    );
  }
  if (manifest.keyParity.unexplained !== 0) {
    error(
      issues,
      "parity-unexplained",
      `unexplained = ${manifest.keyParity.unexplained}，期望 0`,
    );
  }

  const bank: SuansuanBank = {
    schemaVersion: 1,
    source: {
      label: SUANS_BANK_LABEL,
      generatedAt: input.generatedAt,
      files: input.sourceFiles.map((file) => file.path),
    },
    questions,
  };

  return {
    bank,
    manifest,
    review: renderReview(questions, manifest, issues, excluded),
    issues,
  };
}

export function hasBuildErrors(issues: readonly BuildIssue[]): boolean {
  return issues.some((issue) => issue.level === "error");
}
