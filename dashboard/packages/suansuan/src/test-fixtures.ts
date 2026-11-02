/**
 * 测试 fixture（M20 SS2）
 *
 * 2 套 × 47 题，覆盖 6 种题型、正负增长率、>100% 除法、±0.05/±0.005 边界。
 * **只给单测与 SS-07–10 用**：不从 `.` 入口导出，不被 web 引用。
 */
import type {
  SuansuanBank,
  SuansuanCohort,
  SuansuanQuestion,
  SuansuanQuestionBase,
  SuansuanSection,
  SuansuanType,
} from "./types.ts";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function sectionOf(type: SuansuanType): SuansuanSection {
  switch (type) {
    case "sum":
    case "subtract":
    case "multiply":
      return "basic";
    case "divide":
      return "divide";
    case "compare":
      return "compare";
    case "assume":
      return "assume";
  }
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.floor(value * factor + 0.5 + 1e-9) / factor;
}

function baseFields(
  cohort: SuansuanCohort,
  assignment: number,
  type: SuansuanType,
  index: number,
  keyed: boolean,
): SuansuanQuestionBase {
  const workbookPdfPage = type === "assume" ? assignment * 2 + 2 : assignment * 2 + 1;
  return {
    id: `ss-${cohort}-${pad2(assignment)}-${type}-${pad2(index)}`,
    cohort,
    assignment,
    section: sectionOf(type),
    type,
    index,
    source: {
      workbookPdfPage,
      workbookPrintedPage: workbookPdfPage - 1,
      answerPdfPage: keyed ? (type === "assume" ? 2 : 1) : null,
    },
    keyStatus: keyed ? "matched" : "missing",
    answerSource: keyed ? "key" : "computed",
  };
}

const MULTIPLY_RATES = [22.4, 25, 12.5, 15.5, 8.4, 33.3, 47.5, 19.6] as const;

const DIVIDE_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [450, 484],
  [252, 247],
  [100, 300],
  [123, 456],
  [999, 1000],
  [1000, 999],
  [7, 8],
  [1, 3],
  [987, 654],
  [321, 123],
  [55, 44],
  [89, 91],
  [1000, 1001],
  [777, 700],
];

const COMPARE_PAIRS: ReadonlyArray<
  readonly [
    Readonly<{ numerator: number; denominator: number }>,
    Readonly<{ numerator: number; denominator: number }>,
  ]
> = [
  [{ numerator: 174, denominator: 4710 }, { numerator: 364, denominator: 9548 }],
  [{ numerator: 7, denominator: 11 }, { numerator: 5, denominator: 8 }],
  [{ numerator: 100, denominator: 99 }, { numerator: 101, denominator: 100 }],
  [{ numerator: 13, denominator: 17 }, { numerator: 19, denominator: 23 }],
];

const ASSUME_RATES = [
  6, 5, -10, 18.4, -3.2, 12.5, 8, 25, -6.5, 4.4, 15, -12, 7.5, 9.1, 20,
] as const;

function buildFixtureSet(
  cohort: SuansuanCohort,
  assignment: number,
  keyed: boolean,
  variant: number,
): SuansuanQuestion[] {
  const questions: SuansuanQuestion[] = [];

  for (let index = 1; index <= 2; index += 1) {
    const operands: [number, number, number, number] = [
      1000 + variant * 100 + index * 11,
      2000 + variant * 20 + index * 13,
      3000 + index * 17,
      4000 + index * 19,
    ];
    const exact = operands.reduce((total, value) => total + value, 0);
    questions.push({
      ...baseFields(cohort, assignment, "sum", index, keyed),
      type: "sum",
      operands,
      answer: exact,
      exact,
    });
  }

  for (let index = 1; index <= 4; index += 1) {
    const left = 8000 + variant * 30 + index * 137;
    const right = 3000 + index * 91;
    const exact = left - right;
    questions.push({
      ...baseFields(cohort, assignment, "subtract", index, keyed),
      type: "subtract",
      left,
      right,
      answer: exact,
      exact,
    });
  }

  MULTIPLY_RATES.forEach((ratePct, offset) => {
    const index = offset + 1;
    const base = 421 + variant * 3 + offset * 17;
    const exact = (base * ratePct) / 100;
    questions.push({
      ...baseFields(cohort, assignment, "multiply", index, keyed),
      type: "multiply",
      base,
      ratePct,
      answer: roundTo(exact, 1),
      exact,
    });
  });

  DIVIDE_PAIRS.forEach(([numeratorBase, denominator], offset) => {
    const index = offset + 1;
    const numerator = numeratorBase + variant;
    const exactPct = (numerator / denominator) * 100;
    questions.push({
      ...baseFields(cohort, assignment, "divide", index, keyed),
      type: "divide",
      numerator,
      denominator,
      answerPct: roundTo(exactPct, 2),
      exactPct,
    });
  });

  COMPARE_PAIRS.forEach(([left, right], offset) => {
    const index = offset + 1;
    const cross =
      left.numerator * right.denominator - right.numerator * left.denominator;
    if (cross === 0) throw new Error("fixture 比较题不能相等");
    questions.push({
      ...baseFields(cohort, assignment, "compare", index, keyed),
      type: "compare",
      left: { ...left },
      right: { ...right },
      answer: cross < 0 ? "<" : ">",
    });
  });

  ASSUME_RATES.forEach((ratePct, offset) => {
    const index = offset + 1;
    const current = 676 + variant * 5 + offset * 37;
    const exactA = current / (1 + ratePct / 100);
    const answerA = roundTo(exactA, 0);
    questions.push({
      ...baseFields(cohort, assignment, "assume", index, keyed),
      type: "assume",
      current,
      ratePct,
      answerA,
      answerX: current - answerA,
      exactA,
    });
  });

  return questions;
}

/** 61/01 有答案 PDF（matched/key）；62/13 无答案 PDF（missing/computed） */
export const SUANSUAN_FIXTURE_SETS: ReadonlyArray<{
  cohort: SuansuanCohort;
  assignment: number;
  keyed: boolean;
  questions: SuansuanQuestion[];
}> = [
  {
    cohort: 61,
    assignment: 1,
    keyed: true,
    questions: buildFixtureSet(61, 1, true, 0),
  },
  {
    cohort: 62,
    assignment: 13,
    keyed: false,
    questions: buildFixtureSet(62, 13, false, 1),
  },
];

export const SUANSUAN_FIXTURE_QUESTIONS: readonly SuansuanQuestion[] =
  SUANSUAN_FIXTURE_SETS.flatMap((set) => set.questions);

export const SUANSUAN_FIXTURE_BANK: SuansuanBank = {
  schemaVersion: 1,
  source: {
    label: "fixture",
    generatedAt: "2026-11-02T00:00:00.000Z",
    files: [],
  },
  questions: [...SUANSUAN_FIXTURE_QUESTIONS],
};
