export type PlanProgressStatus = "past" | "current" | "future";

export interface WeekProgressInput {
  status: PlanProgressStatus;
  targetSets: number;
  elapsedDays: number;
  totalDays: number;
}

/**
 * 当前周按已完成天数线性折算的应完成套卷。
 *
 * - 不含今天：今天还没结束，第 1 天应为 0，避免早上就判「落后」；
 * - 向下取整：目标 1 套的周中途不会因 0/1 提前报警，周末仍未完成由 past 判「未达标」；
 * - 非当前周返回 null，页面据此不显示「目标进度」。
 */
export function expectedSetsForWeek(input: WeekProgressInput): number | null {
  if (input.status !== "current") return null;
  if (input.targetSets <= 0 || input.totalDays <= 0) return 0;

  const completedDays = Math.max(
    0,
    Math.min(input.totalDays, input.elapsedDays - 1),
  );
  return Math.min(
    input.targetSets,
    Math.floor((input.targetSets * completedDays) / input.totalDays),
  );
}

export function isWeekBehind(input: {
  status: PlanProgressStatus;
  actualSets: number;
  expectedSets: number | null;
}): boolean {
  return (
    input.status === "current" &&
    input.expectedSets !== null &&
    input.actualSets < input.expectedSets
  );
}
