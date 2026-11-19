/**
 * 申论题库统计（M22.2，纯函数，客户端安全）
 *
 * 专项与整卷来自同一份 progress，但**分别聚合**：
 *  - byType：题型专项口径
 *  - byPaper：整卷口径
 * 页面分别标注「专项」「整卷」，永不混算。
 *
 * 逐题状态复用 `buildShenlunQuestionState`，不重写判定。
 * 不产出能力评分 / 预测类指标。
 */
import {
  buildShenlunQuestionState,
  type ShenlunPaperMeta,
  type ShenlunProgressV1,
  type ShenlunQuestionMeta,
  type ShenlunQuestionState,
} from "./shenlun-learning.ts";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunPaperSessionV1 } from "./shenlun-paper-session.ts";

export const SHENLUN_BANK_QUESTION_TYPES = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
  "综合写作",
] as const;
export type ShenlunBankQuestionType =
  (typeof SHENLUN_BANK_QUESTION_TYPES)[number];

export interface ShenlunBankTypeStats {
  total: number;
  answered: number;
  reviewed: number;
  /** 当前版本最新 attempt 中尚未自评的条目数 */
  pending: number;
  /** 当前版本最新 attempt 中 partial + missed 的条目数 */
  weak: number;
}

export interface ShenlunBankPaperStats {
  total: number;
  answered: number;
  reviewed: number;
  /** 最新一稿里尚未自评的要点数 */
  pending: number;
  /** 最新一稿里 partial + missed 的要点数 */
  weak: number;
  /** 4 题齐全（与收录完成度无关） */
  complete: boolean;
  missingQuestionIds: string[];
}

export type ShenlunBankPaperSessionState =
  | "not-started"
  | "active"
  | "completed";

export interface ShenlunBankPaperSessionStats {
  activeCount: number;
  completedCount: number;
  activePaperIds: string[];
  completedPaperIds: string[];
  byPaper: Record<string, ShenlunBankPaperSessionState>;
}

export interface ShenlunBankStats {
  total: number;
  answered: number;
  reviewed: number;
  drafting: number;
  stale: number;
  pendingReviewPoints: number;
  unreviewedPointCount: number;
  coveredPointCount: number;
  reviewedPointCount: number;
  byType: Record<ShenlunBankQuestionType, ShenlunBankTypeStats>;
  byPaper: Record<string, ShenlunBankPaperStats>;
  /** 整卷会话完成独立于题型覆盖；只有完整卷计入 x/5。 */
  paperSessions: ShenlunBankPaperSessionStats;
  /** questionKey → 逐题状态，供列表渲染 */
  questionStates: Record<string, ShenlunQuestionState>;
}

function emptyTypeStats(): ShenlunBankTypeStats {
  return { total: 0, answered: 0, reviewed: 0, pending: 0, weak: 0 };
}

function isQuestionType(value: string): value is ShenlunBankQuestionType {
  return (SHENLUN_BANK_QUESTION_TYPES as readonly string[]).includes(value);
}

function questionIdOf(questionKey: string): string {
  return questionKey.split("/")[1] ?? "";
}

export function buildShenlunBankStats(
  manifest: ShenlunBankManifest,
  progress: ShenlunProgressV1,
  paperSessions: ShenlunPaperSessionV1 | null = null,
): ShenlunBankStats {
  const byType = Object.fromEntries(
    SHENLUN_BANK_QUESTION_TYPES.map((type) => [type, emptyTypeStats()]),
  ) as Record<ShenlunBankQuestionType, ShenlunBankTypeStats>;

  const byPaper: Record<string, ShenlunBankPaperStats> = {};
  for (const paper of manifest.papers) {
    byPaper[paper.paperId] = {
      total: 0,
      answered: 0,
      reviewed: 0,
      pending: 0,
      weak: 0,
      complete: paper.complete,
      missingQuestionIds: [...paper.missingQuestionIds],
    };
  }

  const questionStates: Record<string, ShenlunQuestionState> = {};
  let answered = 0;
  let reviewed = 0;
  let drafting = 0;
  let stale = 0;
  let pendingReviewPoints = 0;
  let unreviewedPointCount = 0;
  let coveredPointCount = 0;
  let reviewedPointCount = 0;

  const questionsByPaper = new Map<
    string,
    ShenlunBankManifest["questions"]
  >();
  for (const question of manifest.questions) {
    const list = questionsByPaper.get(question.paperId) ?? [];
    list.push(question);
    questionsByPaper.set(question.paperId, list);
  }

  for (const paper of manifest.papers) {
    const questions = questionsByPaper.get(paper.paperId) ?? [];
    const metaQuestions: ShenlunQuestionMeta[] = questions.map((question) => ({
      questionId: questionIdOf(question.questionKey),
      questionHash: question.questionHash,
      rubricVersion: question.rubricVersion,
      pointIds: question.pointIds,
      criterionIds: question.criterionIds,
      referenceCount: question.referenceCount,
    }));
    const meta: ShenlunPaperMeta = {
      paperId: paper.paperId,
      questions: metaQuestions,
      referenceGroups: [],
    };

    for (const [index, question] of questions.entries()) {
      const metaQuestion = metaQuestions[index];
      if (!metaQuestion) continue;
      const state = buildShenlunQuestionState(meta, metaQuestion, progress);
      questionStates[question.questionKey] = state;

      const isAnswered = state.isCurrentVersion && state.latest !== null;
      const isReviewed =
        state.stage === "reviewed" || state.stage === "ready-to-revise";
      if (isAnswered) answered += 1;
      if (isReviewed) reviewed += 1;
      if (state.stage === "drafting") drafting += 1;
      if (state.stage === "stale") stale += 1;
      pendingReviewPoints += state.weakPointIds.length;
      unreviewedPointCount += state.unreviewedPointIds.length;
      coveredPointCount += state.coveredPointCount;
      reviewedPointCount += state.reviewedPointCount;

      const paperStats = byPaper[paper.paperId];
      if (paperStats) {
        paperStats.total += 1;
        if (isAnswered) paperStats.answered += 1;
        if (isReviewed) paperStats.reviewed += 1;
        paperStats.pending += state.unreviewedPointIds.length;
        paperStats.weak += state.weakPointIds.length;
      }

      if (isQuestionType(question.questionType)) {
        const typeStats = byType[question.questionType];
        typeStats.total += 1;
        if (isAnswered) typeStats.answered += 1;
        if (isReviewed) typeStats.reviewed += 1;
        typeStats.pending += state.unreviewedPointIds.length;
        typeStats.weak += state.weakPointIds.length;
      }
    }
  }

  const paperSessionByPaper: Record<
    string,
    ShenlunBankPaperSessionState
  > = {};
  for (const paper of manifest.papers) {
    paperSessionByPaper[paper.paperId] = "not-started";
  }
  const activePaperIds: string[] = [];
  const completedPaperIds: string[] = [];
  for (const paper of manifest.papers) {
    if (!paper.complete) continue;
    if (paperSessions?.active[paper.paperId]) {
      activePaperIds.push(paper.paperId);
      paperSessionByPaper[paper.paperId] = "active";
    }
    if (paperSessions?.completed[paper.paperId]) {
      completedPaperIds.push(paper.paperId);
      if (paperSessionByPaper[paper.paperId] !== "active") {
        paperSessionByPaper[paper.paperId] = "completed";
      }
    }
  }

  return {
    total: manifest.questions.length,
    answered,
    reviewed,
    drafting,
    stale,
    pendingReviewPoints,
    unreviewedPointCount,
    coveredPointCount,
    reviewedPointCount,
    byType,
    byPaper,
    paperSessions: {
      activeCount: activePaperIds.length,
      completedCount: completedPaperIds.length,
      activePaperIds,
      completedPaperIds,
      byPaper: paperSessionByPaper,
    },
    questionStates,
  };
}
