/**
 * 速度/习惯页的展示口径（T4.6 / 江苏A 切换）
 *
 * 阈值依据：
 *   x = 53.3s/题：江苏A 135 题 / 120 分钟（单题平均 53.3 秒）；
 *   y = 75%：目标加权约 75%，取整；
 *   慢题 = 单题 >120s，独立于 x 阈值，不再用 2×。
 *
 * 象限只用于视觉分区，不参与任何分数计算。
 */
export const SPEED_SLOW_SECONDS = 53.3;
export const SLOW_QUESTION_SECONDS = 120;
export const SPEED_TARGET_PCT = 75;

export type SpeedQuadrant = "慢且错" | "慢且准" | "快且错" | "快且准";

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
