import { formatShenlunDuration } from "./shenlun2-types.ts";

export interface SingleQuestionBudgetInput {
  isEssay: boolean;
  isShortReview?: boolean;
  questionType: string;
  maxScore: number | null;
  targetMinOverride?: number | null;
}

/**
 * 计算单题建议作答时间预算（分钟），支持通过 URL `?targetMin=` 覆写（如大作文 60 分钟限时成文）。
 */
export function computeSingleQuestionBudgetMin(
  input: SingleQuestionBudgetInput,
): number {
  if (
    typeof input.targetMinOverride === "number" &&
    Number.isFinite(input.targetMinOverride) &&
    input.targetMinOverride >= 5 &&
    input.targetMinOverride <= 240
  ) {
    return Math.round(input.targetMinOverride);
  }
  const score = input.maxScore ?? 20;
  if (input.isEssay) {
    return score >= 50 ? 70 : 60;
  }
  if (input.isShortReview) {
    return score >= 30 ? 45 : 35;
  }
  if (input.questionType === "公文写作") {
    return score >= 30 ? 40 : 35;
  }
  if (input.questionType === "提出对策" || input.questionType === "综合分析") {
    return score >= 25 ? 35 : 25;
  }
  return score >= 25 ? 30 : 25;
}

export interface PaperPacingQuestionInput {
  questionId: string;
  ordinal: number;
  questionType: string;
  isShortReview: boolean;
  maxScore: number | null;
}

export interface PaperPacingItem {
  questionId: string;
  ordinal: number;
  budgetMin: number;
  cumulativeEndMin: number;
  isEssay: boolean;
}

export interface PaperPacingPlan {
  totalMinutes: number;
  items: PaperPacingItem[];
  essayBudgetMin: number;
  essaySwitchRemainingSec: number;
}

/**
 * 动态按题数、分值与总时长（150 / 180 分钟）分配整卷逐题时间预算与大作文强制切题节点。
 */
export function computePaperPacingPlan(
  questions: readonly PaperPacingQuestionInput[],
  totalMinutes: number,
): PaperPacingPlan {
  const safeTotal = Math.max(60, Math.round(totalMinutes));
  if (questions.length === 0) {
    return {
      totalMinutes: safeTotal,
      items: [],
      essayBudgetMin: 60,
      essaySwitchRemainingSec: 65 * 60,
    };
  }

  const ordered = [...questions].sort((a, b) => a.ordinal - b.ordinal);
  const weights = ordered.map((q) => {
    const isEssay = q.questionType === "综合写作";
    if (q.maxScore && q.maxScore > 0) {
      // 大作文含阅读整合与提纲构思，按分值给足 1.1x 保护系数
      return isEssay ? q.maxScore * 1.15 : q.maxScore;
    }
    if (isEssay) return 45;
    if (q.isShortReview) return 30;
    if (q.questionType === "公文写作") return 25;
    return 20;
  });

  const weightSum = weights.reduce((acc, w) => acc + w, 0);
  const rawBudgets = weights.map((w) =>
    Math.max(15, Math.round((w / weightSum) * safeTotal)),
  );

  // 确保大作文至少保留合理下限（150分卷≥60分，180分卷≥65分）
  const essayIdx = ordered.findIndex((q) => q.questionType === "综合写作");
  const minEssayMin = safeTotal >= 175 ? 65 : 60;
  if (essayIdx >= 0 && rawBudgets[essayIdx]! < minEssayMin) {
    rawBudgets[essayIdx] = minEssayMin;
  }

  // 将舍入误差平滑调齐到 safeTotal（优先调非作文题，或最后一道题）
  let diff = safeTotal - rawBudgets.reduce((acc, v) => acc + v, 0);
  let cursor = 0;
  let guard = 0;
  while (diff !== 0 && guard < 200) {
    guard += 1;
    const idx = cursor % rawBudgets.length;
    cursor += 1;
    if (diff < 0) {
      const floor = idx === essayIdx ? minEssayMin : 15;
      if (rawBudgets[idx]! > floor) {
        rawBudgets[idx] = rawBudgets[idx]! - 1;
        diff += 1;
      }
    } else {
      rawBudgets[idx] = rawBudgets[idx]! + 1;
      diff -= 1;
    }
  }

  let running = 0;
  const items: PaperPacingItem[] = ordered.map((q, idx) => {
    const budgetMin = rawBudgets[idx]!;
    running += budgetMin;
    return {
      questionId: q.questionId,
      ordinal: q.ordinal,
      budgetMin,
      cumulativeEndMin: running,
      isEssay: q.questionType === "综合写作",
    };
  });

  const essayBudgetMin = essayIdx >= 0 ? rawBudgets[essayIdx]! : 60;
  const essaySwitchRemainingSec = Math.min(
    (safeTotal - 15) * 60,
    (essayBudgetMin + 5) * 60,
  );

  return {
    totalMinutes: safeTotal,
    items,
    essayBudgetMin,
    essaySwitchRemainingSec,
  };
}

export interface PacingComparisonResult {
  tone: "ok" | "warn" | "fast";
  label: string;
  deltaMin: number;
}

/**
 * 复盘端「实际用时 vs 建议预算」配速核对徽标。
 */
export function formatPacingComparison(
  elapsedSec: number,
  budgetMin: number,
): PacingComparisonResult | null {
  if (elapsedSec <= 0 || budgetMin <= 0) return null;
  const budgetSec = budgetMin * 60;
  const usedStr = formatShenlunDuration(elapsedSec);
  const diffSec = elapsedSec - budgetSec;
  const absMin = Math.max(1, Math.round(Math.abs(diffSec) / 60));

  if (diffSec > 60) {
    return {
      tone: "warn",
      deltaMin: absMin,
      label: `用时 ${usedStr} / 预算 ${budgetMin}分 · 超时 ${absMin}分`,
    };
  }
  if (diffSec <= -300) {
    return {
      tone: "fast",
      deltaMin: -absMin,
      label: `用时 ${usedStr} / 预算 ${budgetMin}分 · 提前 ${absMin}分`,
    };
  }
  return {
    tone: "ok",
    deltaMin: 0,
    label: `用时 ${usedStr} / 预算 ${budgetMin}分 · 控时稳健`,
  };
}
