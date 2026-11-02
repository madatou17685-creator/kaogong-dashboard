/**
 * 分节时间标准（M20 SS2）
 *
 * 来自作业 PDF 第 2 页（印刷 p1）自我测评表。材料只给分节标准，
 * 「合计」列未填，因此**不计算总评级**。
 *
 * 只有题量与分节完全匹配时才返回标准；单题型专项题量不同只显示用时/正确率。
 * 跳过不计入 wrongCount（由调用方保证）。
 */
import type {
  SuansuanRubricEvaluation,
  SuansuanRubricSection,
  SuansuanSection,
} from "./types.ts";

export const SUANSUAN_RUBRIC_SOURCE =
  "作业 PDF 第 2 页自我测评表（印刷 p1）；材料未给合计标准";

export const SUANSUAN_RUBRIC: readonly SuansuanRubricSection[] = [
  {
    section: "basic",
    label: "练习一 基础运算（加、减、乘）",
    questionCount: 14,
    excellent: { seconds: 360, maxWrong: 1 },
    pass: { seconds: 420, maxWrong: 1 },
    source: SUANSUAN_RUBRIC_SOURCE,
  },
  {
    section: "divide",
    label: "练习二 除法拆分",
    questionCount: 14,
    excellent: { seconds: 420, maxWrong: 1 },
    pass: { seconds: 510, maxWrong: 2 },
    source: SUANSUAN_RUBRIC_SOURCE,
  },
  {
    section: "compare",
    label: "练习二 分数大小比较",
    questionCount: 4,
    excellent: { seconds: 240, maxWrong: 1 },
    pass: { seconds: 330, maxWrong: 1 },
    source: SUANSUAN_RUBRIC_SOURCE,
  },
  {
    section: "assume",
    label: "练习三 假设分配/415",
    questionCount: 15,
    excellent: { seconds: 1020, maxWrong: 3 },
    pass: { seconds: 1260, maxWrong: 5 },
    source: SUANSUAN_RUBRIC_SOURCE,
  },
];

/** 题量必须等于该分节题量；否则返回 null（不评级） */
export function suansuanRubricFor(
  section: SuansuanSection,
  questionCount: number,
): SuansuanRubricSection | null {
  const rubric = SUANSUAN_RUBRIC.find((entry) => entry.section === section);
  if (rubric === undefined) return null;
  return rubric.questionCount === questionCount ? rubric : null;
}

export interface SuansuanRubricInput {
  section: SuansuanSection;
  count: number;
  /** 本分节有效用时（暂停、后台不计） */
  activeMs: number;
  /** 本分节错题数；跳过不算 */
  wrongCount: number;
}

export function evaluateSuansuanRubric(
  input: SuansuanRubricInput,
): SuansuanRubricEvaluation | null {
  const rubric = suansuanRubricFor(input.section, input.count);
  if (rubric === null) return null;

  const excellentTimeOk = input.activeMs <= rubric.excellent.seconds * 1000;
  const excellentWrongOk = input.wrongCount <= rubric.excellent.maxWrong;
  const passTimeOk = input.activeMs <= rubric.pass.seconds * 1000;
  const passWrongOk = input.wrongCount <= rubric.pass.maxWrong;

  if (excellentTimeOk && excellentWrongOk) {
    return {
      section: rubric.section,
      level: "excellent",
      label: "达到优秀",
      timeOk: true,
      wrongOk: true,
      detail: "用时与错题均达到优秀标准",
    };
  }
  if (passTimeOk && passWrongOk) {
    return {
      section: rubric.section,
      level: "pass",
      label: "达到及格",
      timeOk: true,
      wrongOk: true,
      detail: "用时与错题均达到及格标准",
    };
  }
  if (passTimeOk) {
    return {
      section: rubric.section,
      level: "keep",
      label: "继续练",
      timeOk: true,
      wrongOk: false,
      detail: "用时达标、错题超标",
    };
  }
  if (passWrongOk) {
    return {
      section: rubric.section,
      level: "keep",
      label: "继续练",
      timeOk: false,
      wrongOk: true,
      detail: "错题达标、用时超标",
    };
  }
  return {
    section: rubric.section,
    level: "keep",
    label: "继续练",
    timeOk: false,
    wrongOk: false,
    detail: "用时与错题均未达标",
  };
}
