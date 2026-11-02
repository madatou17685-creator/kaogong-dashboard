/**
 * 判分（M20 SS2）
 *
 * 口径见任务书 §7.1：
 * - 求和/减法：整数精确
 * - 乘法：|user − exact| ≤ 0.05 + 1e-9
 * - 除法：|user − exactPct| ≤ 0.005 + 1e-9（输入是百分数，不自动换算）
 * - 比较：精确
 * - 假设分配：A+X=B 且 |A − exactA| ≤ 1；负增长率 X 可为负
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

export const SUANSUAN_MULTIPLY_TOLERANCE = 0.05;
export const SUANSUAN_DIVIDE_TOLERANCE = 0.005;
const EPSILON = 1e-9;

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
    const sumOk = a + x === question.current;
    const aOk = Math.abs(a - question.exactA) <= 1 + EPSILON;
    const correct = sumOk && aOk;
    let detail: string;
    if (correct) {
      detail = `A+X=B，且 A 在精确值 ±1 内。`;
    } else if (!sumOk) {
      detail = `A+X=${a + x}，应等于 B=${question.current}。`;
    } else {
      detail = `A 与精确前期值 ${question.exactA.toFixed(1)} 相差超过 1。`;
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
    const correct =
      Math.abs(value - question.exact) <= SUANSUAN_MULTIPLY_TOLERANCE + EPSILON;
    return {
      parsed: true,
      correct,
      answer: { kind: "number", value },
      expectedText,
      userText: userNumberText(question, value),
      hint,
      detail: correct
        ? "在 ±0.05 容差内。"
        : `参考答案 ${expectedText}；容差 ±0.05，保留 1 位小数。`,
    };
  }

  const correct =
    Math.abs(value - question.exactPct) <= SUANSUAN_DIVIDE_TOLERANCE + EPSILON;
  return {
    parsed: true,
    correct,
    answer: { kind: "number", value },
    expectedText,
    userText: userNumberText(question, value),
    hint,
    detail: correct
      ? "在 ±0.005 个百分点容差内。"
      : `参考答案 ${expectedText}；输入的是百分数，容差 ±0.005 个百分点、保留 2 位。`,
  };
}
