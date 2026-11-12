import { formatInt } from "./format.ts";

export interface ReportSample {
  exerciseCount: number | null;
  answerCount: number | null;
  correctCount: number | null;
}

/**
 * 报告快照样本行。
 *
 * 三列任一缺失都返回「报告未提供 n」，不把缺失当 0，也不省略成空白。
 */
export function formatReportSample(sample: ReportSample): string {
  const { exerciseCount, answerCount, correctCount } = sample;
  if (
    exerciseCount === null ||
    answerCount === null ||
    correctCount === null
  ) {
    return "报告未提供 n";
  }

  return `${formatInt(exerciseCount)} 场 / ${formatInt(answerCount)} 题 / ${formatInt(correctCount)} 对`;
}
