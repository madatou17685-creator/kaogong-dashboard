/**
 * 速度/习惯页的展示口径（T4.6）
 *
 * 阈值依据：
 *   x = 60s/题：广东卷 90 题 / 90 分钟；
 *   y = 75%：蓝图目标加权约 75.7%，取整。
 *
 * 象限只用于视觉分区，不参与任何分数计算。
 */
export const SPEED_SLOW_SECONDS = 60;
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
