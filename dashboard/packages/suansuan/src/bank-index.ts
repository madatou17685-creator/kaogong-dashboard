/**
 * 题库索引（M20 SS2）— 纯函数，客户端安全
 *
 * 首页只接收本索引；完整 `SuansuanQuestion[]` 只在 drill 页传。
 * 不读文件、不引入 node:fs。
 */
import type {
  SuansuanAssignmentIndex,
  SuansuanBank,
  SuansuanBankIndex,
  SuansuanCohort,
  SuansuanType,
  SuansuanTypeCount,
} from "./types.ts";

/** 题库/题型展示顺序 */
export const SUANSUAN_TYPES: readonly SuansuanType[] = [
  "sum",
  "subtract",
  "multiply",
  "divide",
  "compare",
  "assume",
];

export function emptySuansuanTypeCounts(): Record<SuansuanType, SuansuanTypeCount> {
  return {
    sum: { questions: 0, responses: 0 },
    subtract: { questions: 0, responses: 0 },
    multiply: { questions: 0, responses: 0 },
    divide: { questions: 0, responses: 0 },
    compare: { questions: 0, responses: 0 },
    assume: { questions: 0, responses: 0 },
  };
}

export function suansuanResponseCount(type: SuansuanType): number {
  return type === "assume" ? 2 : 1;
}

/** 把完整题库压成首页索引：id 列表 + 计数，不含题干 */
export function buildSuansuanBankIndex(bank: SuansuanBank): SuansuanBankIndex {
  const byType = emptySuansuanTypeCounts();
  const byCohort: Record<SuansuanCohort, SuansuanBankIndex["byCohort"]["61"]> = {
    61: { questions: 0, responses: 0, keyed: 0, excluded: 0 },
    62: { questions: 0, responses: 0, keyed: 0, excluded: 0 },
  };
  const byAssignment: SuansuanAssignmentIndex[] = [];
  const assignmentMap = new Map<string, SuansuanAssignmentIndex>();

  for (const cohort of [61, 62] as const) {
    for (let assignment = 1; assignment <= 14; assignment += 1) {
      const entry: SuansuanAssignmentIndex = {
        cohort,
        assignment,
        questions: 0,
        responses: 0,
        keyed: 0,
        computedOnly: 0,
        excluded: 0,
        byType: emptySuansuanTypeCounts(),
      };
      assignmentMap.set(`${cohort}-${assignment}`, entry);
      byAssignment.push(entry);
    }
  }

  const questionIds: string[] = [];
  const computedOnly: string[] = [];
  const excluded: string[] = [];
  let responseCount = 0;
  let keyedCount = 0;

  for (const question of bank.questions) {
    const responses = suansuanResponseCount(question.type);
    const keyed = question.source.answerPdfPage !== null;
    questionIds.push(question.id);
    responseCount += responses;
    if (keyed) keyedCount += 1;
    if (question.keyStatus === "missing") computedOnly.push(question.id);
    if (question.keyStatus === "excluded") excluded.push(question.id);

    const typeCount = byType[question.type];
    typeCount.questions += 1;
    typeCount.responses += responses;

    const cohortEntry = byCohort[question.cohort];
    cohortEntry.questions += 1;
    cohortEntry.responses += responses;
    if (keyed) cohortEntry.keyed += 1;
    if (question.keyStatus === "excluded") cohortEntry.excluded += 1;

    const assignmentEntry = assignmentMap.get(
      `${question.cohort}-${question.assignment}`,
    );
    if (assignmentEntry === undefined) continue;
    assignmentEntry.questions += 1;
    assignmentEntry.responses += responses;
    if (keyed) assignmentEntry.keyed += 1;
    if (question.keyStatus === "missing") assignmentEntry.computedOnly += 1;
    if (question.keyStatus === "excluded") assignmentEntry.excluded += 1;
    const assignmentType = assignmentEntry.byType[question.type];
    assignmentType.questions += 1;
    assignmentType.responses += responses;
  }

  return {
    schemaVersion: 1,
    questionCount: bank.questions.length,
    responseCount,
    keyedCount,
    computedOnly,
    excluded,
    questionIds,
    byCohort,
    byType,
    byAssignment,
  };
}
