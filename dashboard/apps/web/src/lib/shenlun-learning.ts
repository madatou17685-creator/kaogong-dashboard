/**
 * 申论本机学习数据（M18.1）
 *
 * 客户端安全的纯函数层：不 import `server-only`、`node:fs`，不直接读 localStorage。
 * 存储 key 固定为 `kg:shenlun:v1`，与旧教程 `kg:tutorial:v1:*` 完全隔离。
 *
 * 口径（任务书 §6）：
 *  - 提交后形成不可变 attempt；重做新增 attempt，不覆盖旧稿
 *  - 每题最多 20 次 attempt（存储上限，不是学习指标）
 *  - 只有当前题 questionHash 与 rubricVersion 均相同的两次 attempt 才显示逐点变化
 *  - 复盘只记 covered / partial / missed 点数，不算正确率、AI 分或预测分
 */
export const SHENLUN_STORAGE_KEY = "kg:shenlun:v1";
export const SHENLUN_PROGRESS_SCHEMA_VERSION = 1;
export const SHENLUN_ATTEMPT_LIMIT = 20;

export type ShenlunPointStatus = "covered" | "partial" | "missed";
export const SHENLUN_POINT_STATUSES: readonly ShenlunPointStatus[] = [
  "covered",
  "partial",
  "missed",
];

export type ShenlunErrorCause =
  | "material-reading"
  | "method"
  | "missing-point"
  | "structure"
  | "expression"
  | "time"
  | "other";
export const SHENLUN_ERROR_CAUSES: readonly ShenlunErrorCause[] = [
  "material-reading",
  "method",
  "missing-point",
  "structure",
  "expression",
  "time",
  "other",
];

/** 初稿 / 看反馈后改写 / 空白闭卷重做；三者不能混为同一个「二稿」 */
export type ShenlunAttemptMode = "initial" | "revision" | "retest";
export const SHENLUN_ATTEMPT_MODES: readonly ShenlunAttemptMode[] = [
  "initial",
  "revision",
  "retest",
];

/** 篇章维度不使用内容点覆盖率口径 */
export type ShenlunEssayRating = "needs-work" | "adequate" | "strong";
export const SHENLUN_ESSAY_RATINGS: readonly ShenlunEssayRating[] = [
  "needs-work",
  "adequate",
  "strong",
];

export interface ShenlunEssayReview {
  rating: ShenlunEssayRating;
  cause: ShenlunErrorCause | null;
  note: string;
  updatedAt: number;
}

export interface ShenlunPointReview {
  status: ShenlunPointStatus;
  cause: ShenlunErrorCause | null;
  note: string;
  /**
   * 自评时绑定的本稿原句（SLE-1）。缺省 = 未绑定，旧记录不补造空串；
   * 只作证据展示，不参与 covered / partial 计数。
   */
  userQuote?: string;
  updatedAt: number;
}

export interface ShenlunAttempt {
  attemptId: string;
  questionKey: string;
  questionHash: string;
  rubricVersion: string;
  answerText: string;
  logicalCharacterCount: number;
  usedCellCount: number;
  startedAt: number;
  submittedAt: number;
  /** 页面停留墙钟时间；不冒充纯书写时间 */
  durationSeconds: number;
  reviews: Record<string, ShenlunPointReview>;
  reviewCompletedAt: number | null;
  /** 旧数据没有这个字段，读取时视为 initial，但界面应标「旧记录」 */
  mode?: ShenlunAttemptMode;
  targetPointIds?: string[];
  basedOnAttemptId?: string | null;
  essayReviews?: Record<string, ShenlunEssayReview>;
}

export interface ShenlunDraft {
  text: string;
  updatedAt: number;
  /** 本稿从何时开始计时；旧草稿为 null，不补造 */
  startedAt?: number | null;
  mode?: ShenlunAttemptMode;
  targetPointIds?: string[];
  basedOnAttemptId?: string | null;
}

export interface ShenlunProgressV1 {
  schemaVersion: 1;
  drafts: Record<string, ShenlunDraft>;
  attempts: Record<string, ShenlunAttempt[]>;
}

/** 首页/复盘页只需要这份轻量投影，不把答案与题干带进客户端统计 */
export interface ShenlunQuestionMeta {
  questionId: string;
  questionHash: string;
  rubricVersion: string;
  pointIds: string[];
  /** reviewMode=essay 的篇章维度；coverage 题为空 */
  criterionIds: string[];
  referenceCount: number;
}

export interface ShenlunPaperMeta {
  paperId: string;
  questions: ShenlunQuestionMeta[];
  referenceGroups: string[];
}

export type ShenlunTrainingStage =
  | "not-started"
  | "drafting"
  | "reviewing"
  | "ready-to-revise"
  | "reviewed"
  | "stale";

export interface ShenlunQuestionState {
  questionId: string;
  attemptCount: number;
  latest: ShenlunAttempt | null;
  hasDraft: boolean;
  isCurrentVersion: boolean;
  stage: ShenlunTrainingStage;
  unreviewedPointIds: string[];
  weakPointIds: string[];
  reviewedPointCount: number;
  coveredPointCount: number;
}

export interface ShenlunLearningStats {
  totalQuestions: number;
  answeredQuestions: number;
  reviewedQuestions: number;
  /** 每题当前版本最新 attempt 中 partial + missed 的条目；不累加历次 */
  pendingReviewPoints: number;
  /** 当前版本最新 attempt 尚未评点的条目数；与新稿「待复查」分开 */
  unreviewedPointCount: number;
  unreviewedQuestions: number;
  staleQuestions: number;
  reviewedPointCount: number;
  coveredPointCount: number;
  /** covered / 已评条目；0 个已评返回 null，不伪造 0% */
  selfCoverage: number | null;
  referenceCount: number;
  referenceGroupCount: number;
  totalPoints: number;
  lastSubmittedAt: number | null;
  hasActivity: boolean;
  questionStates: ShenlunQuestionState[];
}

export interface ShenlunNextAction {
  kind: "review" | "revise" | "draft" | "start" | "retest" | "rework";
  questionId: string;
  count: number;
}

/**
 * 两稿之间单个内容点的变化类型（SLE-2）。
 * 只排状态先后，不换算分数：
 *  - improved：状态档位上升（partial → covered）
 *  - regressed：档位下降（covered → partial / missed）
 *  - kept：两稿同档
 *  - newly-reviewed：前稿未评、后稿评了（首次判断，不算退步）
 *  - unreviewed：后稿未评，无法判定（含两稿都未评）
 */
export type ShenlunPointChangeKind =
  | "improved"
  | "regressed"
  | "kept"
  | "newly-reviewed"
  | "unreviewed";

export interface ShenlunPointChange {
  pointId: string;
  before: ShenlunPointStatus | null;
  after: ShenlunPointStatus | null;
  /** 两稿自评时绑定的原句；未绑定为 null */
  beforeQuote: string | null;
  afterQuote: string | null;
  /** 前稿写下的改法，用于自查有没有落实 */
  beforeNote: string;
  kind: ShenlunPointChangeKind;
  changed: boolean;
}

export interface ShenlunAttemptComparisonSummary {
  improved: number;
  regressed: number;
  kept: number;
  newlyReviewed: number;
  unreviewed: number;
  total: number;
}

export interface ShenlunAttemptComparison {
  comparable: boolean;
  reason: string | null;
  points: ShenlunPointChange[];
  summary: ShenlunAttemptComparisonSummary;
}

/** 内容更新后仍留在本机的旧 attempt：只提示，不删除、不计入当前卷统计 */
export interface ShenlunOrphanAttempt {
  questionKey: string;
  attemptCount: number;
  latestSubmittedAt: number;
}

// ---------------------------------------------------------------------------
// 容错工具
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonNegativeInt(value: unknown): number | null {
  const number = finiteNumber(value);
  if (number === null || !Number.isInteger(number) || number < 0) return null;
  return number;
}

function isPointStatus(value: unknown): value is ShenlunPointStatus {
  return (
    value === "covered" || value === "partial" || value === "missed"
  );
}

function isErrorCause(value: unknown): value is ShenlunErrorCause {
  return (
    typeof value === "string" &&
    (SHENLUN_ERROR_CAUSES as readonly string[]).includes(value)
  );
}

function isAttemptMode(value: unknown): value is ShenlunAttemptMode {
  return (
    typeof value === "string" &&
    (SHENLUN_ATTEMPT_MODES as readonly string[]).includes(value)
  );
}

function isEssayRating(value: unknown): value is ShenlunEssayRating {
  return (
    typeof value === "string" &&
    (SHENLUN_ESSAY_RATINGS as readonly string[]).includes(value)
  );
}

function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function emptyShenlunProgress(): ShenlunProgressV1 {
  return {
    schemaVersion: SHENLUN_PROGRESS_SCHEMA_VERSION,
    drafts: {},
    attempts: {},
  };
}

export function shenlunQuestionKey(
  paperId: string,
  questionId: string,
): string {
  return `${paperId}/${questionId}`;
}

/** 逻辑字符口径：去掉全部空白；M18.2 方格引擎接入前先用这一份 */
export function countShenlunLogicalCharacters(text: string): number {
  return text.replace(/\s+/gu, "").length;
}

// ---------------------------------------------------------------------------
// 解析
// ---------------------------------------------------------------------------

function parsePointReview(value: unknown): ShenlunPointReview | null {
  if (!isRecord(value) || !isPointStatus(value.status)) return null;
  const userQuote =
    typeof value.userQuote === "string" && value.userQuote.trim().length > 0
      ? value.userQuote
      : undefined;
  return {
    status: value.status,
    cause: isErrorCause(value.cause) ? value.cause : null,
    note: typeof value.note === "string" ? value.note : "",
    ...(userQuote === undefined ? {} : { userQuote }),
    updatedAt: finiteNumber(value.updatedAt) ?? 0,
  };
}

function parseReviews(value: unknown): Record<string, ShenlunPointReview> {
  const reviews: Record<string, ShenlunPointReview> = {};
  if (!isRecord(value)) return reviews;
  for (const [pointId, entry] of Object.entries(value)) {
    const review = parsePointReview(entry);
    if (review) reviews[pointId] = review;
  }
  return reviews;
}

function parseEssayReview(value: unknown): ShenlunEssayReview | null {
  if (!isRecord(value) || !isEssayRating(value.rating)) return null;
  return {
    rating: value.rating,
    cause: isErrorCause(value.cause) ? value.cause : null,
    note: typeof value.note === "string" ? value.note : "",
    updatedAt: finiteNumber(value.updatedAt) ?? 0,
  };
}

function parseEssayReviews(
  value: unknown,
): Record<string, ShenlunEssayReview> {
  const reviews: Record<string, ShenlunEssayReview> = {};
  if (!isRecord(value)) return reviews;
  for (const [criterionId, entry] of Object.entries(value)) {
    const review = parseEssayReview(entry);
    if (review) reviews[criterionId] = review;
  }
  return reviews;
}

function parseAttempt(
  value: unknown,
  questionKey: string,
): ShenlunAttempt | null {
  if (!isRecord(value)) return null;
  if (typeof value.attemptId !== "string" || value.attemptId.trim().length === 0) {
    return null;
  }
  if (typeof value.questionHash !== "string" || value.questionHash.trim().length === 0) {
    return null;
  }
  if (typeof value.rubricVersion !== "string" || value.rubricVersion.trim().length === 0) {
    return null;
  }
  if (typeof value.answerText !== "string") return null;

  const startedAt = finiteNumber(value.startedAt) ?? 0;
  const submittedAt = finiteNumber(value.submittedAt) ?? startedAt;
  return {
    attemptId: value.attemptId,
    questionKey,
    questionHash: value.questionHash,
    rubricVersion: value.rubricVersion,
    answerText: value.answerText,
    logicalCharacterCount:
      nonNegativeInt(value.logicalCharacterCount) ??
      countShenlunLogicalCharacters(value.answerText),
    usedCellCount: nonNegativeInt(value.usedCellCount) ?? 0,
    startedAt,
    submittedAt,
    durationSeconds:
      nonNegativeInt(value.durationSeconds) ??
      Math.max(0, Math.round((submittedAt - startedAt) / 1000)),
    reviews: parseReviews(value.reviews),
    reviewCompletedAt: finiteNumber(value.reviewCompletedAt),
    ...(isAttemptMode(value.mode) ? { mode: value.mode } : {}),
    targetPointIds: parseStringArray(value.targetPointIds),
    basedOnAttemptId:
      typeof value.basedOnAttemptId === "string"
        ? value.basedOnAttemptId
        : null,
    essayReviews: parseEssayReviews(value.essayReviews),
  };
}

function parseAttempts(value: unknown): Record<string, ShenlunAttempt[]> {
  const attempts: Record<string, ShenlunAttempt[]> = {};
  if (!isRecord(value)) return attempts;
  for (const [questionKey, entry] of Object.entries(value)) {
    if (!Array.isArray(entry)) continue;
    const byId = new Map<string, ShenlunAttempt>();
    for (const item of entry) {
      const attempt = parseAttempt(item, questionKey);
      if (attempt) byId.set(attempt.attemptId, attempt);
    }
    const list = [...byId.values()]
      .sort(
        (a, b) =>
          a.submittedAt - b.submittedAt ||
          a.attemptId.localeCompare(b.attemptId),
      )
      .slice(-SHENLUN_ATTEMPT_LIMIT);
    if (list.length > 0) attempts[questionKey] = list;
  }
  return attempts;
}

function parseDrafts(value: unknown): Record<string, ShenlunDraft> {
  const drafts: Record<string, ShenlunDraft> = {};
  if (!isRecord(value)) return drafts;
  for (const [questionKey, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.text !== "string") continue;
    drafts[questionKey] = {
      text: entry.text,
      updatedAt: finiteNumber(entry.updatedAt) ?? 0,
      startedAt: finiteNumber(entry.startedAt),
      ...(isAttemptMode(entry.mode) ? { mode: entry.mode } : {}),
      targetPointIds: parseStringArray(entry.targetPointIds),
      basedOnAttemptId:
        typeof entry.basedOnAttemptId === "string"
          ? entry.basedOnAttemptId
          : null,
    };
  }
  return drafts;
}

/**
 * 解析本机进度。
 * - 坏 JSON / 非 v1 返回空态
 * - 坏字段逐题回退，不清空其他有效记录
 * - 重复 attemptId 只保留最后一条；按提交时间升序，最多 20 条/题
 */
export function parseShenlunProgress(raw: string | null): ShenlunProgressV1 {
  if (!raw) return emptyShenlunProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunProgress();
  }
  if (!isRecord(parsed)) return emptyShenlunProgress();
  if (parsed.schemaVersion !== SHENLUN_PROGRESS_SCHEMA_VERSION) {
    return emptyShenlunProgress();
  }
  return {
    schemaVersion: SHENLUN_PROGRESS_SCHEMA_VERSION,
    drafts: parseDrafts(parsed.drafts),
    attempts: parseAttempts(parsed.attempts),
  };
}

export type ShenlunProgressReadStatus =
  | "ok"
  | "empty"
  | "unreadable"
  | "version-mismatch";

export interface ShenlunProgressReadResult {
  status: ShenlunProgressReadStatus;
  progress: ShenlunProgressV1;
  rawSchemaVersion: number | null;
  raw: string | null;
}

/**
 * 读取结果带状态：调用方（hook）据此区分「空」与「坏数据 / 版本不匹配」。
 * `parseShenlunProgress` 仍保留空态语义，供只读统计使用。
 */
export function readShenlunProgressResult(
  raw: string | null,
): ShenlunProgressReadResult {
  if (!raw) {
    return {
      status: "empty",
      progress: emptyShenlunProgress(),
      rawSchemaVersion: null,
      raw: null,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      status: "unreadable",
      progress: emptyShenlunProgress(),
      rawSchemaVersion: null,
      raw,
    };
  }
  if (!isRecord(parsed)) {
    return {
      status: "unreadable",
      progress: emptyShenlunProgress(),
      rawSchemaVersion: null,
      raw,
    };
  }
  const rawSchemaVersion =
    typeof parsed.schemaVersion === "number" ? parsed.schemaVersion : null;
  if (rawSchemaVersion !== SHENLUN_PROGRESS_SCHEMA_VERSION) {
    return {
      status: "version-mismatch",
      progress: emptyShenlunProgress(),
      rawSchemaVersion,
      raw,
    };
  }
  return {
    status: "ok",
    progress: parseShenlunProgress(raw),
    rawSchemaVersion,
    raw,
  };
}

function mergeDated<T extends { updatedAt: number }>(
  left: T | undefined,
  right: T | undefined,
): T | undefined {
  if (!left) return right;
  if (!right) return left;
  return right.updatedAt >= left.updatedAt ? right : left;
}

function mergeAttempt(
  left: ShenlunAttempt,
  right: ShenlunAttempt,
): ShenlunAttempt {
  const base = left.submittedAt >= right.submittedAt ? left : right;
  const other = base === left ? right : left;
  const reviews: Record<string, ShenlunPointReview> = { ...other.reviews };
  for (const [pointId, review] of Object.entries(base.reviews)) {
    reviews[pointId] = mergeDated(reviews[pointId], review) ?? review;
  }
  const hasEssayReviews =
    left.essayReviews !== undefined || right.essayReviews !== undefined;
  const essayReviews: Record<string, ShenlunEssayReview> = {
    ...(other.essayReviews ?? {}),
  };
  for (const [criterionId, review] of Object.entries(base.essayReviews ?? {})) {
    essayReviews[criterionId] =
      mergeDated(essayReviews[criterionId], review) ?? review;
  }
  const reviewCompletedAt =
    Math.max(left.reviewCompletedAt ?? 0, right.reviewCompletedAt ?? 0) || null;
  const targetPointIds = base.targetPointIds ?? other.targetPointIds;
  const basedOnAttemptId =
    base.basedOnAttemptId ?? other.basedOnAttemptId;
  return {
    ...base,
    reviews,
    reviewCompletedAt,
    ...(base.mode === undefined && other.mode !== undefined
      ? { mode: other.mode }
      : {}),
    ...(hasEssayReviews ? { essayReviews } : {}),
    ...(targetPointIds !== undefined ? { targetPointIds } : {}),
    ...(basedOnAttemptId !== undefined ? { basedOnAttemptId } : {}),
  };
}

/**
 * 合并两份本机进度（跨标签页 / 导入备份）：
 * - draft 按 questionKey 取 updatedAt 新者；
 * - attempt 按 attemptId 并集，同一稿的 reviews 逐点取 updatedAt 新者；
 * - 每题按提交时间升序保留最近 20 条；幂等，不修改输入对象。
 */
export function mergeShenlunProgress(
  left: ShenlunProgressV1,
  right: ShenlunProgressV1,
): ShenlunProgressV1 {
  const drafts: Record<string, ShenlunDraft> = {};
  for (const [questionKey, draft] of Object.entries(left.drafts)) {
    drafts[questionKey] = { ...draft };
  }
  for (const [questionKey, draft] of Object.entries(right.drafts)) {
    const existing = drafts[questionKey];
    if (!existing || draft.updatedAt >= existing.updatedAt) {
      drafts[questionKey] = { ...draft };
    }
  }

  const attempts: Record<string, ShenlunAttempt[]> = {};
  const questionKeys = new Set([
    ...Object.keys(left.attempts),
    ...Object.keys(right.attempts),
  ]);
  for (const questionKey of questionKeys) {
    const byId = new Map<string, ShenlunAttempt>();
    for (const attempt of [
      ...(left.attempts[questionKey] ?? []),
      ...(right.attempts[questionKey] ?? []),
    ]) {
      const existing = byId.get(attempt.attemptId);
      byId.set(
        attempt.attemptId,
        existing ? mergeAttempt(existing, attempt) : attempt,
      );
    }
    const list = [...byId.values()]
      .sort(
        (a, b) =>
          a.submittedAt - b.submittedAt ||
          a.attemptId.localeCompare(b.attemptId),
      )
      .slice(-SHENLUN_ATTEMPT_LIMIT);
    if (list.length > 0) attempts[questionKey] = list;
  }

  return {
    schemaVersion: SHENLUN_PROGRESS_SCHEMA_VERSION,
    drafts,
    attempts,
  };
}

// ---------------------------------------------------------------------------
// 不可变更新
// ---------------------------------------------------------------------------

export function setShenlunDraft(
  progress: ShenlunProgressV1,
  questionKey: string,
  text: string,
  at: number = Date.now(),
  options: Partial<
    Pick<
      ShenlunDraft,
      "startedAt" | "mode" | "targetPointIds" | "basedOnAttemptId"
    >
  > = {},
): ShenlunProgressV1 {
  const drafts = { ...progress.drafts };
  if (text.trim().length === 0 && options.mode === undefined) {
    delete drafts[questionKey];
  } else {
    const previous = progress.drafts[questionKey];
    drafts[questionKey] = {
      text,
      updatedAt: at,
      startedAt:
        options.startedAt !== undefined
          ? options.startedAt
          : (previous?.startedAt ?? null),
      mode: options.mode ?? previous?.mode ?? "initial",
      targetPointIds:
        options.targetPointIds ?? previous?.targetPointIds ?? [],
      basedOnAttemptId:
        options.basedOnAttemptId !== undefined
          ? options.basedOnAttemptId
          : (previous?.basedOnAttemptId ?? null),
    };
  }
  return { ...progress, drafts };
}

export function clearShenlunDraft(
  progress: ShenlunProgressV1,
  questionKey: string,
): ShenlunProgressV1 {
  if (!(questionKey in progress.drafts)) return progress;
  const drafts = { ...progress.drafts };
  delete drafts[questionKey];
  return { ...progress, drafts };
}

/** 追加不可变 attempt；不覆盖旧稿，超过 20 条保留最新 20 条 */
export function appendShenlunAttempt(
  progress: ShenlunProgressV1,
  attempt: ShenlunAttempt,
): ShenlunProgressV1 {
  const existing = progress.attempts[attempt.questionKey] ?? [];
  const list = [
    ...existing.filter((item) => item.attemptId !== attempt.attemptId),
    attempt,
  ]
    .sort(
      (a, b) =>
        a.submittedAt - b.submittedAt || a.attemptId.localeCompare(b.attemptId),
    )
    .slice(-SHENLUN_ATTEMPT_LIMIT);
  return {
    ...progress,
    attempts: { ...progress.attempts, [attempt.questionKey]: list },
  };
}

/** 提交 = 追加 attempt + 清草稿；答案文本不写回旧 attempt */
export function submitShenlunAttempt(
  progress: ShenlunProgressV1,
  attempt: ShenlunAttempt,
): ShenlunProgressV1 {
  return clearShenlunDraft(
    appendShenlunAttempt(progress, attempt),
    attempt.questionKey,
  );
}

export function latestShenlunAttempt(
  progress: ShenlunProgressV1,
  questionKey: string,
): ShenlunAttempt | null {
  const list = progress.attempts[questionKey];
  if (!list || list.length === 0) return null;
  return list[list.length - 1] ?? null;
}

/** 更新某个 attempt 的逐点复盘；全部内容点与篇章维度有状态后才写 reviewCompletedAt */
export function setShenlunPointReview(
  progress: ShenlunProgressV1,
  questionKey: string,
  attemptId: string,
  pointId: string,
  review: ShenlunPointReview,
  pointIds: readonly string[],
  criterionIds: readonly string[] = [],
): ShenlunProgressV1 {
  return updateShenlunAttemptReview(
    progress,
    questionKey,
    attemptId,
    pointIds,
    criterionIds,
    (attempt) => ({
      ...attempt,
      reviews: { ...attempt.reviews, [pointId]: review },
    }),
    review.updatedAt,
  );
}

export function setShenlunEssayReview(
  progress: ShenlunProgressV1,
  questionKey: string,
  attemptId: string,
  criterionId: string,
  review: ShenlunEssayReview,
  pointIds: readonly string[],
  criterionIds: readonly string[],
): ShenlunProgressV1 {
  return updateShenlunAttemptReview(
    progress,
    questionKey,
    attemptId,
    pointIds,
    criterionIds,
    (attempt) => ({
      ...attempt,
      essayReviews: {
        ...(attempt.essayReviews ?? {}),
        [criterionId]: review,
      },
    }),
    review.updatedAt,
  );
}

function updateShenlunAttemptReview(
  progress: ShenlunProgressV1,
  questionKey: string,
  attemptId: string,
  pointIds: readonly string[],
  criterionIds: readonly string[],
  update: (attempt: ShenlunAttempt) => ShenlunAttempt,
  updatedAt: number,
): ShenlunProgressV1 {
  const list = progress.attempts[questionKey];
  if (!list || list.length === 0) return progress;
  let changed = false;
  const next = list.map((attempt) => {
    if (attempt.attemptId !== attemptId) return attempt;
    changed = true;
    const updated = update(attempt);
    const complete = isShenlunReviewComplete(
      updated,
      pointIds,
      criterionIds,
    );
    return {
      ...updated,
      reviewCompletedAt: complete
        ? (attempt.reviewCompletedAt ?? updatedAt)
        : null,
    };
  });
  if (!changed) return progress;
  return {
    ...progress,
    attempts: { ...progress.attempts, [questionKey]: next },
  };
}

export function isShenlunReviewComplete(
  attempt: ShenlunAttempt,
  pointIds: readonly string[],
  criterionIds: readonly string[] = [],
): boolean {
  if (pointIds.length + criterionIds.length === 0) return false;
  return (
    pointIds.every((id) => id in attempt.reviews) &&
    criterionIds.every((id) => id in (attempt.essayReviews ?? {}))
  );
}

// ---------------------------------------------------------------------------
// 统计与二稿比较
// ---------------------------------------------------------------------------

export function buildShenlunQuestionState(
  meta: ShenlunPaperMeta,
  question: ShenlunQuestionMeta,
  progress: ShenlunProgressV1,
): ShenlunQuestionState {
  const key = shenlunQuestionKey(meta.paperId, question.questionId);
  const attempts = progress.attempts[key] ?? [];
  const latest = latestShenlunAttempt(progress, key);
  const draft = progress.drafts[key];
  const isCurrentVersion =
    latest !== null &&
    latest.questionHash === question.questionHash &&
    latest.rubricVersion === question.rubricVersion;
  const unreviewedPointIds: string[] = [];
  const weakPointIds: string[] = [];
  let reviewedPointCount = 0;
  let coveredPointCount = 0;

  if (latest && isCurrentVersion) {
    for (const pointId of question.pointIds) {
      const review = latest.reviews[pointId];
      if (!review) {
        unreviewedPointIds.push(pointId);
        continue;
      }
      reviewedPointCount += 1;
      if (review.status === "covered") coveredPointCount += 1;
      if (review.status === "partial" || review.status === "missed") {
        weakPointIds.push(pointId);
      }
    }
    for (const criterionId of question.criterionIds) {
      const review = latest.essayReviews?.[criterionId];
      if (!review) {
        unreviewedPointIds.push(criterionId);
        continue;
      }
      reviewedPointCount += 1;
      if (review.rating !== "needs-work") coveredPointCount += 1;
      if (review.rating === "needs-work") weakPointIds.push(criterionId);
    }
  }

  let stage: ShenlunTrainingStage;
  if (latest && !isCurrentVersion) stage = "stale";
  else if (!latest) stage = draft ? "drafting" : "not-started";
  else if (unreviewedPointIds.length > 0) stage = "reviewing";
  else if (weakPointIds.length > 0) stage = "ready-to-revise";
  else stage = "reviewed";

  return {
    questionId: question.questionId,
    attemptCount: attempts.length,
    latest,
    hasDraft: draft !== undefined,
    isCurrentVersion,
    stage,
    unreviewedPointIds,
    weakPointIds,
    reviewedPointCount,
    coveredPointCount,
  };
}

export function buildShenlunStats(
  meta: ShenlunPaperMeta,
  progress: ShenlunProgressV1,
): ShenlunLearningStats {
  let answeredQuestions = 0;
  let reviewedQuestions = 0;
  let pendingReviewPoints = 0;
  let unreviewedPointCount = 0;
  let unreviewedQuestions = 0;
  let staleQuestions = 0;
  let reviewedPointCount = 0;
  let coveredPointCount = 0;
  let totalPoints = 0;
  let referenceCount = 0;
  let lastSubmittedAt: number | null = null;

  const questionStates = meta.questions.map((question) => {
    const state = buildShenlunQuestionState(meta, question, progress);
    totalPoints += question.pointIds.length + question.criterionIds.length;
    referenceCount += question.referenceCount;
    if (state.isCurrentVersion && state.latest) {
      answeredQuestions += 1;
      if (state.stage === "reviewed" || state.stage === "ready-to-revise") {
        reviewedQuestions += 1;
      }
      pendingReviewPoints += state.weakPointIds.length;
      unreviewedPointCount += state.unreviewedPointIds.length;
      if (state.unreviewedPointIds.length > 0) unreviewedQuestions += 1;
      reviewedPointCount += state.reviewedPointCount;
      coveredPointCount += state.coveredPointCount;
      if (lastSubmittedAt === null || state.latest.submittedAt > lastSubmittedAt) {
        lastSubmittedAt = state.latest.submittedAt;
      }
    }
    if (state.stage === "stale") staleQuestions += 1;
    return state;
  });

  return {
    totalQuestions: meta.questions.length,
    answeredQuestions,
    reviewedQuestions,
    pendingReviewPoints,
    unreviewedPointCount,
    unreviewedQuestions,
    staleQuestions,
    reviewedPointCount,
    coveredPointCount,
    selfCoverage:
      reviewedPointCount > 0 ? coveredPointCount / reviewedPointCount : null,
    referenceCount,
    referenceGroupCount: meta.referenceGroups.length,
    totalPoints,
    lastSubmittedAt,
    hasActivity:
      answeredQuestions > 0 || Object.keys(progress.drafts).length > 0,
    questionStates,
  };
}

/** 首页只给一个下一位动作；优先清未评，其次处理薄弱点、继续草稿 */
export function pickShenlunNextAction(
  stats: ShenlunLearningStats,
): ShenlunNextAction | null {
  const reviewing = stats.questionStates.find(
    (question) => question.stage === "reviewing",
  );
  if (reviewing) {
    return {
      kind: "review",
      questionId: reviewing.questionId,
      count: reviewing.unreviewedPointIds.length,
    };
  }
  const revising = stats.questionStates.find(
    (question) => question.stage === "ready-to-revise",
  );
  if (revising) {
    return {
      kind: "revise",
      questionId: revising.questionId,
      count: revising.weakPointIds.length,
    };
  }
  const drafting = stats.questionStates.find(
    (question) => question.stage === "drafting",
  );
  if (drafting) {
    return { kind: "draft", questionId: drafting.questionId, count: 1 };
  }
  const stale = stats.questionStates.find(
    (question) => question.stage === "stale",
  );
  if (stale) {
    return { kind: "rework", questionId: stale.questionId, count: 1 };
  }
  const notStarted = stats.questionStates.find(
    (question) => question.stage === "not-started",
  );
  if (notStarted) {
    return { kind: "start", questionId: notStarted.questionId, count: 1 };
  }
  const firstReviewed = stats.questionStates[0];
  if (firstReviewed) {
    return {
      kind: "retest",
      questionId: firstReviewed.questionId,
      count: 1,
    };
  }
  return null;
}

/**
 * 列出当前卷已不存在的 attempt 分组。
 *
 * 内容更新（换卷、删题、改 questionId）后，旧 attempt 仍按原 questionKey
 * 保留在本机；这里只做提示，不删除、不并入当前卷统计。
 */
export function listShenlunOrphanAttempts(
  progress: ShenlunProgressV1,
  meta: ShenlunPaperMeta,
): ShenlunOrphanAttempt[] {
  const known = new Set(
    meta.questions.map((question) =>
      shenlunQuestionKey(meta.paperId, question.questionId),
    ),
  );
  const orphans: ShenlunOrphanAttempt[] = [];
  for (const [questionKey, attempts] of Object.entries(progress.attempts)) {
    if (known.has(questionKey) || attempts.length === 0) continue;
    const latestSubmittedAt = attempts.reduce(
      (latest, attempt) => Math.max(latest, attempt.submittedAt),
      0,
    );
    orphans.push({ questionKey, attemptCount: attempts.length, latestSubmittedAt });
  }
  return orphans.sort(
    (a, b) =>
      b.latestSubmittedAt - a.latestSubmittedAt ||
      a.questionKey.localeCompare(b.questionKey),
  );
}

/** 只有 questionHash 与 rubricVersion 都相同才允许逐点对比 */export function canCompareShenlunAttempts(
  before: ShenlunAttempt,
  after: ShenlunAttempt,
): boolean {
  return (
    before.questionHash === after.questionHash &&
    before.rubricVersion === after.rubricVersion
  );
}

/** 状态档位只用于判方向；不参与任何分数换算 */
const SHENLUN_POINT_RANK: Record<ShenlunPointStatus, number> = {
  covered: 3,
  partial: 2,
  missed: 1,
};

function classifyShenlunPointChange(
  before: ShenlunPointStatus | null,
  after: ShenlunPointStatus | null,
): ShenlunPointChangeKind {
  if (after === null) return "unreviewed";
  if (before === null) return "newly-reviewed";
  const delta = SHENLUN_POINT_RANK[after] - SHENLUN_POINT_RANK[before];
  if (delta > 0) return "improved";
  if (delta < 0) return "regressed";
  return "kept";
}

function emptyShenlunComparisonSummary(): ShenlunAttemptComparisonSummary {
  return {
    improved: 0,
    regressed: 0,
    kept: 0,
    newlyReviewed: 0,
    unreviewed: 0,
    total: 0,
  };
}

export function compareShenlunAttempts(
  before: ShenlunAttempt,
  after: ShenlunAttempt,
  pointIds: readonly string[],
): ShenlunAttemptComparison {
  if (!canCompareShenlunAttempts(before, after)) {
    return {
      comparable: false,
      reason: "版本不同，仅保留历史快照",
      points: [],
      summary: emptyShenlunComparisonSummary(),
    };
  }
  const summary = emptyShenlunComparisonSummary();
  const points = pointIds.map((pointId) => {
    const beforeReview = before.reviews[pointId];
    const afterReview = after.reviews[pointId];
    const beforeStatus = beforeReview?.status ?? null;
    const afterStatus = afterReview?.status ?? null;
    const kind = classifyShenlunPointChange(beforeStatus, afterStatus);
    switch (kind) {
      case "improved":
        summary.improved += 1;
        break;
      case "regressed":
        summary.regressed += 1;
        break;
      case "kept":
        summary.kept += 1;
        break;
      case "newly-reviewed":
        summary.newlyReviewed += 1;
        break;
      case "unreviewed":
        summary.unreviewed += 1;
        break;
    }
    return {
      pointId,
      before: beforeStatus,
      after: afterStatus,
      beforeQuote: beforeReview?.userQuote ?? null,
      afterQuote: afterReview?.userQuote ?? null,
      beforeNote: beforeReview?.note ?? "",
      kind,
      changed: beforeStatus !== afterStatus,
    };
  });
  summary.total = points.length;
  return { comparable: true, reason: null, points, summary };
}
