/**
 * 写作期门控与复盘投影（M24.2）
 *
 * 纯函数，不读 DOM / localStorage：
 *  - 写作期 evidence 必须为空，复盘期才返回；
 *  - 复盘投影只保留一份 ownAnswer，要点行不再携带全文；
 *  - 方法论自测解析门控（SLX-06）。
 */
import type {
  ShenlunAttempt,
  ShenlunErrorCause,
  ShenlunEssayRating,
  ShenlunPointStatus,
} from "./shenlun-learning.ts";
import {
  resolveShenlunPointEvidence,
  shenlunEvidenceNeedsQuote,
  type ShenlunEvidenceState,
} from "./shenlun-evidence.ts";

export type ShenlunWritingStage = "write" | "review";

export interface ShenlunStageChange {
  stage: ShenlunWritingStage;
  answered: boolean;
}

export interface ShenlunEvidenceVisibilityInput {
  stage: ShenlunWritingStage;
  evidenceParagraphIds: readonly string[];
}

/**
 * 写作期不向材料栏传任何证据；复盘期恢复并去重。
 */
export function resolveShenlunEvidenceVisibility(
  input: ShenlunEvidenceVisibilityInput,
): string[] {
  if (input.stage !== "review") return [];
  return [...new Set(input.evidenceParagraphIds.filter((id) => id.length > 0))];
}

export interface ShenlunReviewPointRow {
  pointId: string;
  status: ShenlunPointStatus | null;
  cause: ShenlunErrorCause | null;
  note: string;
  /** 自评绑定的本稿原句；未绑定为 null（旧记录不补造） */
  userQuote: string | null;
  /** bound = 原句逐字命中本稿；invalid = 绑过但本稿找不到 */
  evidence: ShenlunEvidenceState;
}

export interface ShenlunReviewCriterionRow {
  criterionId: string;
  rating: ShenlunEssayRating | null;
  cause: ShenlunErrorCause | null;
  note: string;
}

export interface ShenlunReviewSummary {
  pointTotal: number;
  pointReviewed: number;
  covered: number;
  partial: number;
  missed: number;
  /** covered / partial 中尚未绑定有效原句的条目；不改 covered / weak 口径 */
  unverified: number;
  criterionTotal: number;
  criterionReviewed: number;
  needsWork: number;
  /** partial + missed + needsWork */
  weak: number;
  /** 要点 + 篇章维度 */
  total: number;
  /** 要点 + 篇章维度中已评的条目 */
  reviewed: number;
}

export interface ShenlunReviewProjection {
  /** 最新一稿全文；整个复盘投影里只出现这一份 */
  ownAnswer: string;
  summary: ShenlunReviewSummary;
  /** 要点行只含状态/错因/备注，不携带 answerText */
  pointRows: ShenlunReviewPointRow[];
  criterionRows: ShenlunReviewCriterionRow[];
}

export interface ShenlunReviewProjectionInput {
  attempt: ShenlunAttempt;
  points: ReadonlyArray<{ pointId: string }>;
  criteria: ReadonlyArray<{ criterionId: string }>;
}

export function projectShenlunReview(
  input: ShenlunReviewProjectionInput,
): ShenlunReviewProjection {
  const pointRows: ShenlunReviewPointRow[] = input.points.map((point) => {
    const review = input.attempt.reviews[point.pointId];
    const evidence = resolveShenlunPointEvidence(
      review,
      input.attempt.answerText,
    );
    return {
      pointId: point.pointId,
      status: review?.status ?? null,
      cause: review?.cause ?? null,
      note: review?.note ?? "",
      userQuote: evidence.quote,
      evidence: evidence.state,
    };
  });
  const criterionRows: ShenlunReviewCriterionRow[] = input.criteria.map(
    (criterion) => {
      const review = input.attempt.essayReviews?.[criterion.criterionId];
      return {
        criterionId: criterion.criterionId,
        rating: review?.rating ?? null,
        cause: review?.cause ?? null,
        note: review?.note ?? "",
      };
    },
  );

  const covered = pointRows.filter((row) => row.status === "covered").length;
  const partial = pointRows.filter((row) => row.status === "partial").length;
  const missed = pointRows.filter((row) => row.status === "missed").length;
  const needsWork = criterionRows.filter(
    (row) => row.rating === "needs-work",
  ).length;
  const pointReviewed = pointRows.filter((row) => row.status !== null).length;
  const criterionReviewed = criterionRows.filter(
    (row) => row.rating !== null,
  ).length;
  const unverified = pointRows.filter(
    (row) =>
      shenlunEvidenceNeedsQuote(row.status) && row.evidence !== "bound",
  ).length;

  return {
    ownAnswer: input.attempt.answerText,
    summary: {
      pointTotal: pointRows.length,
      pointReviewed,
      covered,
      partial,
      missed,
      unverified,
      criterionTotal: criterionRows.length,
      criterionReviewed,
      needsWork,
      weak: partial + missed + needsWork,
      total: pointRows.length + criterionRows.length,
      reviewed: pointReviewed + criterionReviewed,
    },
    pointRows,
    criterionRows,
  };
}

export interface ShenlunSelfTestGateInput {
  submitted: boolean;
  tutorialKey: string;
}

/**
 * 方法论自测提交前不能展开解析；其他教程保持原行为。
 */
export function canRevealShenlunSelfTestAnalysis(
  input: ShenlunSelfTestGateInput,
): boolean {
  if (input.tutorialKey !== "shenlun-fangfa") return true;
  return input.submitted === true;
}
