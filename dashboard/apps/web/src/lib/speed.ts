import { getModuleSpeedBudgetSec, type ExamPreset } from "@kg/db/exam-presets";

/**
 * 速度/习惯页的展示口径（T4.6 / 多考区支持）
 *
 * 阈值依据：
 *   - 整卷均速兜底：x = 53.3s/题（135 题 / 120 分钟），或按当前蓝图总题数/时长计算；
 *   - 分模块考场预算：按模块性质划分（如 政治/常识 30s、言语 50s、判断 52s、资料 80s、数量 100s）；
 *   - 慢题 = 单题 >120s；>300s 标注为疑似中途离开。
 */
export const SPEED_SLOW_SECONDS = 53.3;
export const SLOW_QUESTION_SECONDS = 120;
export const IDLE_ANSWER_SECONDS = 300;
export const SPEED_TARGET_PCT = 75;

export type SpeedQuadrant = "慢且错" | "慢且准" | "快且错" | "快且准";

export interface ModuleSpeedEvaluation {
  quadrant: SpeedQuadrant;
  budgetSec: number;
  targetPct: number;
  paceRatio: number;
}

export function speedQuadrant(
  secondsPerQuestion: number | null,
  scoreRatePct: number | null,
): SpeedQuadrant | null {
  if (
    secondsPerQuestion === null ||
    scoreRatePct === null ||
    !Number.isFinite(secondsPerQuestion) ||
    !Number.isFinite(scoreRatePct)
  ) {
    return null;
  }
  const slow = secondsPerQuestion > SPEED_SLOW_SECONDS;
  const accurate = scoreRatePct >= SPEED_TARGET_PCT;
  if (slow && accurate) return "慢且准";
  if (slow) return "慢且错";
  if (accurate) return "快且准";
  return "快且错";
}

export function moduleSpeedQuadrant(
  moduleName: string,
  secondsPerQuestion: number | null,
  scoreRatePct: number | null,
  preset?: ExamPreset,
): ModuleSpeedEvaluation | null {
  if (
    secondsPerQuestion === null ||
    scoreRatePct === null ||
    !Number.isFinite(secondsPerQuestion) ||
    !Number.isFinite(scoreRatePct)
  ) {
    return null;
  }
  const budgetSec = getModuleSpeedBudgetSec(moduleName, preset);
  const presetModule = preset?.modules.find(
    (item) => item.module === moduleName && item.parentModule === null,
  );
  const targetPct = presetModule?.targetAccuracy ?? SPEED_TARGET_PCT;
  const paceRatio = budgetSec > 0 ? secondsPerQuestion / budgetSec : 1;
  const slow = secondsPerQuestion > budgetSec;
  const accurate = scoreRatePct >= targetPct;

  let quadrant: SpeedQuadrant;
  if (slow && accurate) quadrant = "慢且准";
  else if (slow) quadrant = "慢且错";
  else if (accurate) quadrant = "快且准";
  else quadrant = "快且错";

  return { quadrant, budgetSec, targetPct, paceRatio };
}
