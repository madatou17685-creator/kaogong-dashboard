/**
 * 计划页折算分情景模拟（T4.8）
 *
 * 纯函数，**不 import @kg/db**：客户端滑杆只依赖这个文件，
 * 不能把 node:sqlite 带进浏览器 bundle。
 *
 * 公式（ADR D2 / D21）：
 *   score = Σ(题量 × 正确率) / Σ题量 × 100
 *
 * 8 行固定为蓝图的 projection 行：
 *   政治 8 / 常识 7 / 言语 15 / 数学 10 / 数推 5 / 判断 20 / 科推 5 / 资料 20
 * 合计 90。数量父行 15 已拆成数学 10 + 数推 5；判断 25 拆成其余 20 + 科推 5。
 */

export type ScenarioSource = "report" | "zero" | "scenario";

export interface ScenarioLine {
  /** 稳定 key，用于滑杆定位 */
  key: string;
  label: string;
  questionCount: number;
  /** 0-1 */
  accuracy: number;
  source: ScenarioSource;
  note?: string;
}

export interface ScenarioResult {
  score: number;
  weightedCorrect: number;
  totalQuestions: number;
}

/**
 * 把越界/非有限值夹到 0-1。
 * 滑杆本身有 min/max，但服务端传入值和测试也要防脏数据。
 */
export function clampAccuracy(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** 纯函数：Σ(q×acc)/Σq×100；空数组或总题量 0 返回 0 */
export function scoreScenario(
  lines: readonly ScenarioLine[],
): ScenarioResult {
  const totalQuestions = lines.reduce(
    (sum, line) => sum + Math.max(0, line.questionCount),
    0,
  );
  if (totalQuestions <= 0) {
    return { score: 0, weightedCorrect: 0, totalQuestions: 0 };
  }
  const weightedCorrect = lines.reduce(
    (sum, line) =>
      sum +
      Math.max(0, line.questionCount) * clampAccuracy(line.accuracy),
    0,
  );
  return {
    score: (weightedCorrect / totalQuestions) * 100,
    weightedCorrect,
    totalQuestions,
  };
}

/** 纯函数：把某一行的正确率改成 0-1 后的新分值；用于「拖到 55% 差多少」 */
export function scenarioScoreWith(
  lines: readonly ScenarioLine[],
  key: string,
  accuracy: number,
): number {
  return scoreScenario(
    lines.map((line) =>
      line.key === key
        ? { ...line, accuracy: clampAccuracy(accuracy) }
        : line,
    ),
  ).score;
}

/** 纯函数：某一行的差值（正数 = 提分） */
export function scenarioDelta(
  lines: readonly ScenarioLine[],
  key: string,
  accuracy: number,
): number {
  return scenarioScoreWith(lines, key, accuracy) - scoreScenario(lines).score;
}

/** 纯函数：把 0-1 格式化成 2 位百分比字符串（只做展示，不做口径计算） */
export function formatAccuracyPercent(accuracy: number, digits = 2): string {
  return `${(clampAccuracy(accuracy) * 100).toFixed(digits)}%`;
}
