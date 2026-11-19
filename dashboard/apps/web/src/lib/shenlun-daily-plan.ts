import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";
import type { ShenlunTrainingStage } from "./shenlun-learning.ts";

export interface ShenlunDailyPlanMethodNext {
  pageId: string;
  pageNumber: number;
  title: string;
}

export interface ShenlunDailyPlanSecondary {
  kind: "practice" | "method" | "review";
  label: string;
  href: string;
}

function questionHref(
  question: ShenlunBankManifest["questions"][number],
): string {
  const questionId = question.questionKey.split("/")[1] ?? "";
  return `/shenlun/q/${question.paperId}/${questionId}`;
}

function stageOf(
  stats: ShenlunBankStats,
  questionKey: string,
): ShenlunTrainingStage | undefined {
  return stats.questionStates[questionKey]?.stage;
}

/**
 * 首页「今日两件事」的第二件（M64.1）
 *
 * 主任务由 `buildShenlunBankNextAction` 决定；这里只补一件低摩擦的辅助任务：
 * - 主任务是方法 → 优先当前计划主题的未做题，其次任意未做题/草稿；
 * - 主任务是练习/整卷 → 优先未读方法页，其次待改进题，最后未做题。
 *
 * 纯函数，不读写存储；不造推荐理由，只按真实状态取题。
 */
export function buildShenlunDailyPlan({
  nextKind,
  manifest,
  stats,
  methodNext,
  methodHref,
  focusType = null,
}: {
  nextKind: string;
  manifest: ShenlunBankManifest;
  stats: ShenlunBankStats;
  methodNext: ShenlunDailyPlanMethodNext | null;
  methodHref: string;
  focusType?: string | null;
}): ShenlunDailyPlanSecondary | null {
  const questions = manifest.questions;
  const methodPrimary = nextKind.startsWith("method");

  if (methodPrimary) {
    const practice =
      questions.find(
        (question) =>
          question.questionType === focusType &&
          stageOf(stats, question.questionKey) === "not-started",
      ) ??
      questions.find(
        (question) => stageOf(stats, question.questionKey) === "not-started",
      ) ??
      questions.find(
        (question) => stageOf(stats, question.questionKey) === "drafting",
      ) ??
      null;
    if (!practice) return null;
    return {
      kind: "practice",
      label: `今日练习 · ${practice.questionType} 1 题`,
      href: questionHref(practice),
    };
  }

  if (methodNext) {
    return {
      kind: "method",
      label: `今日方法 · 第 ${methodNext.pageNumber} 节`,
      href: methodHref,
    };
  }

  const weak = questions.find(
    (question) =>
      (stats.questionStates[question.questionKey]?.weakPointIds.length ?? 0) >
      0,
  );
  if (weak) {
    return {
      kind: "review",
      label: `今日复盘 · ${weak.questionType} 1 题`,
      href: questionHref(weak),
    };
  }

  const practice = questions.find(
    (question) => stageOf(stats, question.questionKey) === "not-started",
  );
  if (!practice) return null;
  return {
    kind: "practice",
    label: `今日练习 · ${practice.questionType} 1 题`,
    href: questionHref(practice),
  };
}
