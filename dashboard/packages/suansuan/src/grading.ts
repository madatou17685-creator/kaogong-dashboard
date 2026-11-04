/**
 * 判分（M20 SS2 / SS-TOL）
 *
 * 口径见任务书 §7.1 与 docs/adr/0002-suansuan-tolerance.md：
 * - 求和/减法：整数精确
 * - 乘法：|user − exact| ≤ max(0.05, 1%·|exact|) + 1e-9
 * - 除法：|user − exactPct| ≤ max(0.005, 1%·|exactPct|) + 1e-9（输入是百分数）
 * - 比较：精确
 * - 假设分配：A+X=B 且 |A − exactA| ≤ max(1, 1%·|exactA|)；负增长率 X 可为负
 *
 * 1% 是速算容差；max(旧下限, …) 保证新规则永不比旧口径更严。
 * 这里只判用户作答；答案 PDF 对照容差（§7.2）仍是 ±0.05 / ±0.005pp / ±1。
 *
 * 输入只接受十进制：拒绝 1e3 / NaN / Infinity；接受全角数字、千分位逗号、
 * 百分号与全角负号。
 */
import type {
  SuansuanAnswer,
  SuansuanDraft,
  SuansuanGradeResult,
  SuansuanQuestion,
} from "./types.ts";
import { suansuanHintForType } from "./methods.ts";

/** 速算相对容差：乘、除、假设分配的 A 都按 1% 判 */
export const SUANSUAN_RELATIVE_TOLERANCE = 0.01;
/** 旧口径下限：保证新规则不会比旧规则更严 */
export const SUANSUAN_MULTIPLY_TOLERANCE_FLOOR = 0.05;
export const SUANSUAN_DIVIDE_TOLERANCE_FLOOR = 0.005;
export const SUANSUAN_ASSUME_TOLERANCE_FLOOR = 1;
const EPSILON = 1e-9;
const PERCENT_LABEL = `±${Math.round(SUANSUAN_RELATIVE_TOLERANCE * 100)}%`;

/** 首页口径上屏；变更判分规则时同步改这里与 ADR */
export const SUANSUAN_GRADING_NOTE =
  "判分口径：乘/除/假设分配按 ±1% 相对容差（不低于 ±0.05 / ±0.005pp / ±1）；加减与比较精确；2026-11-04 前的记录按旧口径，不回算。";

const FULL_WIDTH_DIGITS = "０１２３４５６７８９";

/**
 * 归一化十进制数字；无法解析返回 null。
 *
 * - 全角数字/负号/百分号/逗号/小数点转半角
 * - 去掉空格与千分位逗号
 * - 只接受一个可选的尾部 `%`
 * - 拒绝指数写法、多个小数点、NaN、Infinity
 */
export function normalizeSuansuanNumber(raw: string): number | null {
  let text = raw.trim();
  if (text.length === 0) return null;

  text = text.replace(/[０-９]/g, (char) =>
    String(FULL_WIDTH_DIGITS.indexOf(char)),
  );
  text = text.replace(/[－−–—﹣]/g, "-");
  text = text.replace(/[％]/g, "%");
  text = text.replace(/[，]/g, ",");
  text = text.replace(/[．]/g, ".");
  text = text.replace(/[\s\u3000]/g, "");
  if (text.length === 0) return null;

  if (text.endsWith("%")) text = text.slice(0, -1);
  if (text.includes("%")) return null;
  if (/[eE]/.test(text)) return null;
  if (
    !/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)$/.test(text)
  ) {
    return null;
  }

  const value = Number(text.replace(/,/g, ""));
  return Number.isFinite(value) ? value : null;
}

/** 整数输入（允许负号）；非整数或不可解析返回 null */
export function parseSuansuanInteger(raw: string): number | null {
  const value = normalizeSuansuanNumber(raw);
  return value !== null && Number.isInteger(value) ? value : null;
}

/** 参考答案展示：乘法 1 位、除法 2 位 + %、假设分配 A=…，X=… */
export function expectedSuansuanAnswerText(question: SuansuanQuestion): string {
  switch (question.type) {
    case "sum":
    case "subtract":
      return String(question.answer);
    case "multiply":
      return question.answer.toFixed(1);
    case "divide":
      return `${question.answerPct.toFixed(2)}%`;
    case "compare":
      return question.answer;
    case "assume":
      return `A=${question.answerA}，X=${question.answerX}`;
  }
}

export interface SuansuanAnswerTolerance {
  /** 判分基准：exact / exactPct / exactA */
  exact: number;
  /** 实际生效的绝对容差 */
  tolerance: number;
  /** true = 由 1% 相对容差决定；false = 触发旧口径下限 */
  relative: boolean;
}

export interface SuansuanAllowedRange {
  lower: number;
  upper: number;
}

/** 乘/除/假设分配的实际容差；加减与比较返回 null */
export function suansuanAnswerTolerance(
  question: SuansuanQuestion,
): SuansuanAnswerTolerance | null {
  switch (question.type) {
    case "sum":
    case "subtract":
    case "compare":
      return null;
    case "multiply": {
      const relative = Math.abs(question.exact) * SUANSUAN_RELATIVE_TOLERANCE;
      return {
        exact: question.exact,
        tolerance: Math.max(SUANSUAN_MULTIPLY_TOLERANCE_FLOOR, relative),
        relative: relative >= SUANSUAN_MULTIPLY_TOLERANCE_FLOOR,
      };
    }
    case "divide": {
      const relative =
        Math.abs(question.exactPct) * SUANSUAN_RELATIVE_TOLERANCE;
      return {
        exact: question.exactPct,
        tolerance: Math.max(SUANSUAN_DIVIDE_TOLERANCE_FLOOR, relative),
        relative: relative >= SUANSUAN_DIVIDE_TOLERANCE_FLOOR,
      };
    }
    case "assume": {
      const relative = Math.abs(question.exactA) * SUANSUAN_RELATIVE_TOLERANCE;
      return {
        exact: question.exactA,
        tolerance: Math.max(SUANSUAN_ASSUME_TOLERANCE_FLOOR, relative),
        relative: relative >= SUANSUAN_ASSUME_TOLERANCE_FLOOR,
      };
    }
  }
}

/** 数字收成紧凑文本：0.05 → "0.05"，18.934 → "18.934" */
function compactNumber(value: number): string {
  return String(Number(value.toFixed(3)));
}

function toleranceLabel(tolerance: SuansuanAnswerTolerance): string {
  return tolerance.relative
    ? PERCENT_LABEL
    : `±${compactNumber(tolerance.tolerance)}`;
}

function decimalBound(
  value: number,
  decimals: number,
  mode: "ceil" | "floor",
): number {
  const factor = 10 ** decimals;
  const scaled = value * factor;
  const rounded =
    mode === "ceil"
      ? Math.ceil(scaled - EPSILON)
      : Math.floor(scaled + EPSILON);
  return rounded / factor;
}

/**
 * 允许区间；加减与比较返回 null。
 * 边界收到展示精度（乘 1 位、除 2 位、假设分配整数），
 * 保证展示出来的值一定落在真实容差内。
 */
export function suansuanAllowedRange(
  question: SuansuanQuestion,
): SuansuanAllowedRange | null {
  const tolerance = suansuanAnswerTolerance(question);
  if (tolerance === null) return null;
  const lower = tolerance.exact - tolerance.tolerance;
  const upper = tolerance.exact + tolerance.tolerance;
  if (question.type === "multiply") {
    return {
      lower: decimalBound(lower, 1, "ceil"),
      upper: decimalBound(upper, 1, "floor"),
    };
  }
  if (question.type === "divide") {
    return {
      lower: decimalBound(lower, 2, "ceil"),
      upper: decimalBound(upper, 2, "floor"),
    };
  }
  return {
    lower: Math.ceil(lower - EPSILON),
    upper: Math.floor(upper + EPSILON),
  };
}

/** 允许区间展示：乘/除为数值区间，假设分配带 A；加减/比较返回 null */
export function suansuanAllowedRangeText(
  question: SuansuanQuestion,
): string | null {
  const tolerance = suansuanAnswerTolerance(question);
  const range = suansuanAllowedRange(question);
  if (tolerance === null || range === null) return null;
  const label = toleranceLabel(tolerance);
  if (question.type === "multiply") {
    return `${range.lower.toFixed(1)}–${range.upper.toFixed(1)}（${label}）`;
  }
  if (question.type === "divide") {
    return `${range.lower.toFixed(2)}–${range.upper.toFixed(2)}（${label}）`;
  }
  return `A ${range.lower}–${range.upper}（${label}）`;
}

function userNumberText(question: SuansuanQuestion, value: number): string {
  return question.type === "divide" ? `${value}%` : String(value);
}

export function gradeSuansuanAnswer(
  question: SuansuanQuestion,
  draft: SuansuanDraft,
): SuansuanGradeResult {
  const hint = suansuanHintForType(question.type);
  const expectedText = expectedSuansuanAnswerText(question);
  const base = {
    parsed: false,
    correct: false,
    answer: null,
    expectedText,
    hint,
  } as const;
  const fail = (detail: string, userText = ""): SuansuanGradeResult => ({
    ...base,
    userText,
    detail,
  });

  if (question.type === "compare") {
    if (draft.kind !== "compare" || draft.value === null) {
      return fail("请选择「小于」或「大于」。");
    }
    const correct = draft.value === question.answer;
    return {
      parsed: true,
      correct,
      answer: { kind: "compare", value: draft.value },
      expectedText,
      userText: draft.value,
      hint,
      detail: correct
        ? "比较方向正确。"
        : `比较方向反了；参考答案 ${question.answer}。`,
    };
  }

  if (question.type === "assume") {
    if (draft.kind !== "pair") {
      return fail("假设分配需要填写 A、X 两个整数。");
    }
    const a = parseSuansuanInteger(draft.a);
    const x = parseSuansuanInteger(draft.x);
    if (a === null || x === null) {
      return fail(
        "A、X 都要用整数作答（负增长时 X 可为负）。",
        `A=${draft.a.trim()}，X=${draft.x.trim()}`,
      );
    }
    const answer: SuansuanAnswer = { kind: "pair", a, x };
    const tolerance = suansuanAnswerTolerance(question);
    const range = suansuanAllowedRange(question);
    const toleranceValue =
      tolerance?.tolerance ?? SUANSUAN_ASSUME_TOLERANCE_FLOOR;
    const sumOk = a + x === question.current;
    const aOk = Math.abs(a - question.exactA) <= toleranceValue + EPSILON;
    const correct = sumOk && aOk;
    const rangeText =
      tolerance === null || range === null
        ? ""
        : `${range.lower}–${range.upper}，${toleranceLabel(tolerance)}`;
    let detail: string;
    if (correct) {
      detail = `A+X=B，且 A 在容差内（${rangeText}）。`;
    } else if (!sumOk) {
      detail = `A+X=${a + x}，应等于 B=${question.current}。`;
    } else {
      detail = `A=${a} 与精确前期值 ${question.exactA.toFixed(1)} 相差 ${compactNumber(
        Math.abs(a - question.exactA),
      )}，超出 ${rangeText}。`;
    }
    return {
      parsed: true,
      correct,
      answer,
      expectedText,
      userText: `A=${a}，X=${x}`,
      hint,
      detail,
    };
  }

  if (draft.kind !== "number") {
    return fail("该题需要填写数值。");
  }

  if (question.type === "sum" || question.type === "subtract") {
    const value = parseSuansuanInteger(draft.value);
    if (value === null) {
      return fail("请用整数作答。", draft.value.trim());
    }
    const correct = value === question.exact;
    return {
      parsed: true,
      correct,
      answer: { kind: "number", value },
      expectedText,
      userText: userNumberText(question, value),
      hint,
      detail: correct
        ? "整数结果正确。"
        : `参考答案 ${question.exact}；请用整数作答。`,
    };
  }

  const value = normalizeSuansuanNumber(draft.value);
  if (value === null) {
    return fail("请输入十进制数字（不接受 1e3 / NaN / Infinity）。", draft.value.trim());
  }

  if (question.type === "multiply") {
    const tolerance = suansuanAnswerTolerance(question);
    const rangeText = suansuanAllowedRangeText(question) ?? "";
    const toleranceValue =
      tolerance?.tolerance ?? SUANSUAN_MULTIPLY_TOLERANCE_FLOOR;
    const deviation = compactNumber(Math.abs(value - question.exact));
    const correct =
      Math.abs(value - question.exact) <= toleranceValue + EPSILON;
    return {
      parsed: true,
      correct,
      answer: { kind: "number", value },
      expectedText,
      userText: userNumberText(question, value),
      hint,
      detail: correct
        ? `在容差内：允许 ${rangeText}，偏差 ${deviation}。`
        : `参考答案 ${expectedText}；允许 ${rangeText}。你答 ${userNumberText(
            question,
            value,
          )}，偏差 ${deviation}。`,
    };
  }

  const tolerance = suansuanAnswerTolerance(question);
  const rangeText = suansuanAllowedRangeText(question) ?? "";
  const toleranceValue =
    tolerance?.tolerance ?? SUANSUAN_DIVIDE_TOLERANCE_FLOOR;
  const deviation = compactNumber(Math.abs(value - question.exactPct));
  const correct =
    Math.abs(value - question.exactPct) <= toleranceValue + EPSILON;
  return {
    parsed: true,
    correct,
    answer: { kind: "number", value },
    expectedText,
    userText: userNumberText(question, value),
    hint,
    detail: correct
      ? `在容差内：允许 ${rangeText}，偏差 ${deviation} 个百分点。`
      : `参考答案 ${expectedText}；允许 ${rangeText}。你答 ${userNumberText(
          question,
          value,
        )}，偏差 ${deviation} 个百分点。`,
  };
}
