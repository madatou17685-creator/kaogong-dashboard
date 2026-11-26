/**
 * 教程学习数据（M15.1 / M34.1）
 *
 * 本文件是**客户端安全的纯函数层**：不 import `server-only`、`node:fs`，
 * 也不读取 localStorage。`node --test` 与 `scripts/checks/tutorial.ts`
 * 可以直接 import。
 *
 * 存储 key 仍由 `use-tutorial-progress.tsx` 负责：
 *   kg:tutorial:v1:{tutorialKey}
 * 内部 schema v3 只是数据形状，不改变 key：
 *   - v1/v2 迁移只补 `attempts` / `errorTags`，其余字段原样保留；
 *   - `attempts` 每块最多 20 条，但保留「第 1 条 + 最近 19 条」，
 *     保证首答正确率读到的 attempts[0] 是真正首答（旧数据已被 v2
 *     截断成最近 20 条的，首答不可恢复，统计用 firstAttemptSamples 排除）。
 */
import type { TutorialAnnotation } from "./annotation/ink.ts";

export const TUTORIAL_PROGRESS_SCHEMA_VERSION = 3;
export const TUTORIAL_ATTEMPT_LIMIT = 20;
/** 单题最长计时 30 分钟；超出视为异常时长，不入库 */
export const TUTORIAL_MAX_DURATION_MS = 30 * 60 * 1000;
/** 复习调度：连续正确 1 / 2 / ≥3 次后的间隔 */
export const TUTORIAL_REVIEW_INTERVAL_DAYS = [3, 7, 14] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export const TUTORIAL_ERROR_TAGS = [
  "不会",
  "方法不熟",
  "审题",
  "计算",
  "粗心",
] as const;
export type TutorialErrorTag = (typeof TUTORIAL_ERROR_TAGS)[number];
const ERROR_TAG_SET: ReadonlySet<string> = new Set(TUTORIAL_ERROR_TAGS);

export interface TutorialAnswer {
  choice: string;
  correct: boolean;
  at: number;
}

export interface TutorialAttempt extends TutorialAnswer {
  /** 同一 block 的提交序号，从 1 开始 */
  attempt: number;
  /** M34.3 起记录；旧数据可缺省 */
  durationMs?: number;
}

export interface TutorialDraft {
  choice: string | null;
  excludedKeys: string[];
  updatedAt: number;
  /**
   * 分步推演（step-drill）的未完成进度；JSON 字符串，最多 4096 字。
   * 选择题草稿不写该字段，旧数据缺省不受影响。
   */
  payload?: string;
}

export interface TutorialErrorTagEntry {
  tags: TutorialErrorTag[];
  updatedAt: number;
}

export interface TutorialProgress {
  schemaVersion: 3;
  lastPageId: string | null;
  lastVisitedAt: number | null;
  pages: Record<string, { readAt: number; percent: number }>;
  /** 当前已提交状态；重做可清 */
  answers: Record<string, TutorialAnswer>;
  /** 历史作答；重做不可清 */
  attempts: Record<string, TutorialAttempt[]>;
  /** 未提交的选项/排除状态 */
  drafts: Record<string, TutorialDraft>;
  bookmarks: string[];
  favorites: string[];
  notes: Record<string, { text: string; updatedAt: number }>;
  annotations: Record<string, TutorialAnnotation>;
  /** 错因标签：每个 block 只保留最近一次；不影响正确率 */
  errorTags: Record<string, TutorialErrorTagEntry>;
  /**
   * 旧数据首答已被截断的 block（M34.4 导入合并用）。
   *
   * 只允许由 parseProgress 检测 `attempts[0].attempt > 1` 或导入合并
   * 从较旧数据带出；不手工伪造。合并后即使重编号为 attempt=1，
   * buildTutorialStats 仍把这些 block 排除出 firstAttemptSamples。
   * v3 可选字段，不改 schemaVersion。
   */
  firstAttemptUntraceable?: Record<string, true>;
}

export function emptyProgress(): TutorialProgress {
  return {
    schemaVersion: TUTORIAL_PROGRESS_SCHEMA_VERSION,
    lastPageId: null,
    lastVisitedAt: null,
    pages: {},
    answers: {},
    attempts: {},
    drafts: {},
    bookmarks: [],
    favorites: [],
    notes: {},
    annotations: {},
    errorTags: {},
    firstAttemptUntraceable: {},
  };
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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function parseAnswer(value: unknown): TutorialAnswer | null {
  if (!isRecord(value)) return null;
  if (typeof value.choice !== "string") return null;
  if (typeof value.correct !== "boolean") return null;
  return {
    choice: value.choice,
    correct: value.correct,
    at: finiteNumber(value.at) ?? 0,
  };
}

function parseAttempt(value: unknown): TutorialAttempt | null {
  const answer = parseAnswer(value);
  if (!answer || !isRecord(value)) return null;
  const attempt = finiteNumber(value.attempt);
  if (attempt === null || !Number.isInteger(attempt) || attempt < 1) {
    return null;
  }
  const durationMs = parseDurationMs(value.durationMs);
  return {
    ...answer,
    attempt,
    ...(durationMs === undefined ? {} : { durationMs }),
  };
}

/** 只接受 (0, 30min] 的有限时长；0 / 负数 / 超长 / 非数字一律丢弃 */
function parseDurationMs(value: unknown): number | undefined {
  const duration = finiteNumber(value);
  if (duration === null || duration <= 0 || duration > TUTORIAL_MAX_DURATION_MS) {
    return undefined;
  }
  return Math.round(duration);
}

/**
 * 保留第 1 条 + 最近 19 条。
 *
 * 不能直接 `slice(-20)`：那会把真正首答丢掉，首答正确率变成
 * “保留窗口内最早一条”。旧 v2 数据若已被截断，attempt 序号不从 1
 * 开始的块由 firstAttemptSamples 排除，不冒充首答。
 */
function keepFirstAndRecent(
  attempts: readonly TutorialAttempt[],
): TutorialAttempt[] {
  if (attempts.length <= TUTORIAL_ATTEMPT_LIMIT) return [...attempts];
  return [attempts[0]!, ...attempts.slice(-(TUTORIAL_ATTEMPT_LIMIT - 1))];
}

/** 供导入合并复用：raw 输入应先按 at 升序；结果保留第 1 条 + 最近 19 条 */
export function trimTutorialAttempts(
  attempts: readonly TutorialAttempt[],
): TutorialAttempt[] {
  return keepFirstAndRecent(attempts);
}

function parseDraft(value: unknown): TutorialDraft | null {
  if (!isRecord(value)) return null;
  const choice = typeof value.choice === "string" ? value.choice : null;
  const excludedKeys = [...new Set(stringArray(value.excludedKeys))];
  const updatedAt = finiteNumber(value.updatedAt) ?? 0;
  const normalizedChoice =
    choice !== null && excludedKeys.includes(choice) ? null : choice;
  const payload =
    typeof value.payload === "string" && value.payload.length > 0
      ? value.payload.slice(0, 4096)
      : undefined;
  if (
    normalizedChoice === null &&
    excludedKeys.length === 0 &&
    payload === undefined
  ) {
    return null;
  }
  return {
    choice: normalizedChoice,
    excludedKeys,
    updatedAt,
    ...(payload === undefined ? {} : { payload }),
  };
}

function parsePages(value: unknown): TutorialProgress["pages"] {
  const pages: TutorialProgress["pages"] = {};
  if (!isRecord(value)) return pages;
  for (const [pageId, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const readAt = finiteNumber(entry.readAt);
    const percent = finiteNumber(entry.percent);
    if (readAt === null || percent === null) continue;
    pages[pageId] = { readAt, percent: clamp(percent, 0, 100) };
  }
  return pages;
}

function parseAnswers(value: unknown): TutorialProgress["answers"] {
  const answers: TutorialProgress["answers"] = {};
  if (!isRecord(value)) return answers;
  for (const [blockId, entry] of Object.entries(value)) {
    const answer = parseAnswer(entry);
    if (answer) answers[blockId] = answer;
  }
  return answers;
}

function parseAttempts(value: unknown): TutorialProgress["attempts"] {
  const attempts: TutorialProgress["attempts"] = {};
  if (!isRecord(value)) return attempts;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!Array.isArray(entry)) continue;
    const byNumber = new Map<number, TutorialAttempt>();
    for (const item of entry) {
      const attempt = parseAttempt(item);
      if (attempt) byNumber.set(attempt.attempt, attempt);
    }
    const list = keepFirstAndRecent(
      [...byNumber.values()].sort(
        (a, b) => a.attempt - b.attempt || a.at - b.at,
      ),
    );
    if (list.length > 0) attempts[blockId] = list;
  }
  return attempts;
}

function parseErrorTags(value: unknown): TutorialProgress["errorTags"] {
  const errorTags: TutorialProgress["errorTags"] = {};
  if (!isRecord(value)) return errorTags;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const tags: TutorialErrorTag[] = [];
    if (Array.isArray(entry.tags)) {
      for (const tag of entry.tags) {
        if (typeof tag !== "string" || !ERROR_TAG_SET.has(tag)) continue;
        const typed = tag as TutorialErrorTag;
        if (!tags.includes(typed)) tags.push(typed);
      }
    }
    // 空标签等于没记；未知标签全部丢弃后不保留空壳
    if (tags.length === 0) continue;
    const updatedAt = finiteNumber(entry.updatedAt);
    if (updatedAt === null) continue;
    errorTags[blockId] = { tags, updatedAt };
  }
  return errorTags;
}

function parseDrafts(value: unknown): TutorialProgress["drafts"] {
  const drafts: TutorialProgress["drafts"] = {};
  if (!isRecord(value)) return drafts;
  for (const [blockId, entry] of Object.entries(value)) {
    const draft = parseDraft(entry);
    if (draft) drafts[blockId] = draft;
  }
  return drafts;
}

/** 只接受显式 true 的 block 标记；其他值一律丢弃 */
function parseUntraceableMarks(
  value: unknown,
): Record<string, true> {
  const marks: Record<string, true> = {};
  if (!isRecord(value)) return marks;
  for (const [blockId, flag] of Object.entries(value)) {
    if (flag === true) marks[blockId] = true;
  }
  return marks;
}

/**
 * 首答不可追溯的 block：
 *   - 旧 v2 数据已被截断到最近 20 条，`attempts[0].attempt > 1`；
 *   - 或进度里已有 firstAttemptUntraceable 标记（导入合并保留）。
 *
 * 注意：合并导入会重编号 attempt=1..n；因此导入前必须先读标记，
 * 不能只靠 attempt 序号判断。
 */
function collectUntraceableMarks(
  attempts: TutorialProgress["attempts"],
  stored: unknown,
): Record<string, true> {
  const marks = parseUntraceableMarks(stored);
  for (const [blockId, list] of Object.entries(attempts)) {
    if (list[0] !== undefined && list[0].attempt > 1) marks[blockId] = true;
  }
  return marks;
}

function parseNotes(value: unknown): TutorialProgress["notes"] {
  const notes: TutorialProgress["notes"] = {};
  if (!isRecord(value)) return notes;
  for (const [blockId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.text !== "string") continue;
    notes[blockId] = {
      text: entry.text,
      updatedAt: finiteNumber(entry.updatedAt) ?? 0,
    };
  }
  return notes;
}

/**
 * 读取并迁移进度。
 *
 * - 无 `schemaVersion`（v1）→ 补 attempts，再补 `errorTags: {}`；
 * - `schemaVersion: 2` → 只补 `errorTags: {}`，其余字段原样；
 * - `schemaVersion: 3` → 逐项校验；
 * - 坏 JSON / 坏字段逐项回退，不整包清空其他有效字段。
 */
export function parseProgress(raw: string | null): TutorialProgress {
  if (!raw) return emptyProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyProgress();
  }
  if (!isRecord(parsed)) return emptyProgress();

  const version =
    typeof parsed.schemaVersion === "string"
      ? Number(parsed.schemaVersion)
      : parsed.schemaVersion;
  const hasAttemptHistory = version === 2 || version === 3;
  const base = emptyProgress();
  const lastPageId =
    typeof parsed.lastPageId === "string" ? parsed.lastPageId : null;
  const lastVisitedAt = finiteNumber(parsed.lastVisitedAt);
  const pages = parsePages(parsed.pages);
  const answers = parseAnswers(parsed.answers);
  const attempts = parseAttempts(parsed.attempts);
  const drafts = parseDrafts(parsed.drafts);

  if (!hasAttemptHistory) {
    for (const [blockId, answer] of Object.entries(answers)) {
      if ((attempts[blockId]?.length ?? 0) > 0) continue;
      attempts[blockId] = [{ ...answer, attempt: 1 }];
    }
  }

  return {
    schemaVersion: TUTORIAL_PROGRESS_SCHEMA_VERSION,
    lastPageId,
    lastVisitedAt,
    pages,
    answers,
    attempts,
    drafts,
    bookmarks: stringArray(parsed.bookmarks),
    favorites: stringArray(parsed.favorites),
    notes: parseNotes(parsed.notes),
    annotations: isRecord(parsed.annotations)
      ? (parsed.annotations as TutorialProgress["annotations"])
      : base.annotations,
    errorTags: parseErrorTags(parsed.errorTags),
    firstAttemptUntraceable: collectUntraceableMarks(
      attempts,
      parsed.firstAttemptUntraceable,
    ),
  };
}

// ---------------------------------------------------------------------------
// 纯状态更新（供 Provider 与单测共用）
// ---------------------------------------------------------------------------

export function recordPageVisit(
  progress: TutorialProgress,
  pageId: string,
  at: number = Date.now(),
): TutorialProgress {
  return {
    ...progress,
    lastPageId: pageId,
    lastVisitedAt: at,
  };
}

export function markPageReadInProgress(
  progress: TutorialProgress,
  pageId: string,
  percent: number = 100,
  at: number = Date.now(),
): TutorialProgress {
  const existing = progress.pages[pageId];
  if (existing && existing.percent >= percent) return progress;
  return {
    ...progress,
    pages: {
      ...progress.pages,
      [pageId]: { readAt: at, percent: clamp(percent, 0, 100) },
    },
  };
}

/** 提交入口：answers 只存 choice/correct/at；durationMs 只进 attempts */
export interface TutorialAnswerInput extends TutorialAnswer {
  durationMs?: number;
}

export function setAnswerInProgress(
  progress: TutorialProgress,
  blockId: string,
  answer: TutorialAnswerInput,
): TutorialProgress {
  const existing = progress.attempts[blockId] ?? [];
  const lastAttempt = existing[existing.length - 1];
  const nextAttempt = (lastAttempt?.attempt ?? 0) + 1;
  const { durationMs, ...answerFields } = answer;
  const parsedDuration = parseDurationMs(durationMs);
  const attempt: TutorialAttempt = {
    ...answerFields,
    attempt: nextAttempt,
    ...(parsedDuration === undefined ? {} : { durationMs: parsedDuration }),
  };
  const attemptsForBlock = keepFirstAndRecent([...existing, attempt]);
  const drafts = { ...progress.drafts };
  delete drafts[blockId];

  return {
    ...progress,
    answers: { ...progress.answers, [blockId]: answerFields },
    attempts: { ...progress.attempts, [blockId]: attemptsForBlock },
    drafts,
  };
}

function normalizeErrorTags(
  tags: readonly TutorialErrorTag[],
): TutorialErrorTag[] {
  const normalized: TutorialErrorTag[] = [];
  for (const tag of tags) {
    if (!ERROR_TAG_SET.has(tag) || normalized.includes(tag)) continue;
    normalized.push(tag);
  }
  return normalized;
}

/** 写入/覆盖某题的错因；空标签等同清空，不写空壳 */
export function setErrorTagsInProgress(
  progress: TutorialProgress,
  blockId: string,
  tags: readonly TutorialErrorTag[],
  at: number = Date.now(),
): TutorialProgress {
  const normalized = normalizeErrorTags(tags);
  if (normalized.length === 0) {
    return clearErrorTagsInProgress(progress, blockId);
  }
  return {
    ...progress,
    errorTags: {
      ...progress.errorTags,
      [blockId]: { tags: normalized, updatedAt: at },
    },
  };
}

export function clearErrorTagsInProgress(
  progress: TutorialProgress,
  blockId: string,
): TutorialProgress {
  if (!(blockId in progress.errorTags)) return progress;
  const errorTags = { ...progress.errorTags };
  delete errorTags[blockId];
  return { ...progress, errorTags };
}

export function clearAnswerInProgress(
  progress: TutorialProgress,
  blockId: string,
): TutorialProgress {
  const hasAnswer = blockId in progress.answers;
  const hasDraft = blockId in progress.drafts;
  if (!hasAnswer && !hasDraft) return progress;

  const answers = { ...progress.answers };
  delete answers[blockId];
  const drafts = { ...progress.drafts };
  delete drafts[blockId];
  return { ...progress, answers, drafts };
}

export function clearAnswersInProgress(
  progress: TutorialProgress,
  blockIds: readonly string[],
): TutorialProgress {
  let changed = false;
  const answers = { ...progress.answers };
  const drafts = { ...progress.drafts };
  for (const blockId of blockIds) {
    if (blockId in answers) {
      delete answers[blockId];
      changed = true;
    }
    if (blockId in drafts) {
      delete drafts[blockId];
      changed = true;
    }
  }
  return changed ? { ...progress, answers, drafts } : progress;
}

export function setDraftInProgress(
  progress: TutorialProgress,
  blockId: string,
  draft: Pick<TutorialDraft, "choice" | "excludedKeys"> & {
    payload?: string;
  },
  at: number = Date.now(),
): TutorialProgress {
  const excludedKeys = [...new Set(draft.excludedKeys)];
  const choice =
    draft.choice !== null && excludedKeys.includes(draft.choice)
      ? null
      : draft.choice;
  const payload =
    typeof draft.payload === "string" && draft.payload.length > 0
      ? draft.payload.slice(0, 4096)
      : undefined;
  const drafts = { ...progress.drafts };
  if (
    choice === null &&
    excludedKeys.length === 0 &&
    payload === undefined
  ) {
    delete drafts[blockId];
  } else {
    drafts[blockId] = {
      choice,
      excludedKeys,
      updatedAt: at,
      ...(payload === undefined ? {} : { payload }),
    };
  }
  return { ...progress, drafts };
}

export function normalizeExcludedKeys(
  keys: readonly string[],
  optionKeys: readonly string[],
): string[] {
  const allowed = new Set(optionKeys);
  return [...new Set(keys)].filter((key) => allowed.has(key));
}

export interface ExcludeToggleResult {
  excludedKeys: string[];
  /** 尝试排除最后一个候选时为 true；此时 excludedKeys 不变 */
  blocked: boolean;
}

export function toggleExcludedKey(
  current: readonly string[],
  key: string,
  optionKeys: readonly string[],
): ExcludeToggleResult {
  if (!optionKeys.includes(key)) {
    return { excludedKeys: normalizeExcludedKeys(current, optionKeys), blocked: false };
  }
  const normalized = normalizeExcludedKeys(current, optionKeys);
  if (normalized.includes(key)) {
    return {
      excludedKeys: normalized.filter((item) => item !== key),
      blocked: false,
    };
  }
  if (normalized.length >= optionKeys.length - 1) {
    return { excludedKeys: normalized, blocked: true };
  }
  return { excludedKeys: [...normalized, key], blocked: false };
}

// ---------------------------------------------------------------------------
// 内容目录投影类型（server 端只填充这些字段）
// ---------------------------------------------------------------------------

export type TutorialInteractiveBlockType =
  | "example-reveal"
  | "argument-structure"
  | "argument-sort"
  | "step-drill"
  | "calc-input";

export interface TutorialLearningBlock {
  id: string;
  type: string;
  title?: string;
  source?: string;
}

export interface TutorialLearningPage {
  pageId: string;
  title: string;
  pageNumber: number;
  chapterTitle: string | null;
  groupTitle: string | null;
  blocks: TutorialLearningBlock[];
}

/** 申论内容计数：首页卡只显示真实内容量，不混入行测例题口径 */
export interface ShenlunCatalogQuestionMeta {
  questionId: string;
  ordinal: number;
  questionHash: string;
  rubricVersion: string;
  pointIds: string[];
  criterionIds: string[];
  referenceCount: number;
}

export interface ShenlunCatalogCounts {
  paperId: string;
  materialCount: number;
  questionCount: number;
  referenceCount: number;
  referenceGroupCount: number;
  rubricPointCount: number;
  /** 同源组原始值；用于 buildShenlunStats 的 referenceGroupCount 口径 */
  referenceGroups: string[];
  /** 每题评分点与 rubric 版本；首页统计只读这份投影 */
  questions: ShenlunCatalogQuestionMeta[];
}

export interface TutorialCoverageSummary {
  totals: import("@kg/tutorial").TutorialCoverageTotals;
  chapters: import("@kg/tutorial").TutorialCoverageChapter[];
  needsReview: Array<{
    printedPage: number;
    label: string;
    title: string;
    reason?: string;
  }>;
}

export interface TutorialLearningTutorial {
  tutorialKey: string;
  title: string;
  subtitle: string | null;
  basePath: string;
  defaultPageId: string | null;
  /** 行测报告模块名；申论教程为 null，表示不走 due/scheduled 复习调度 */
  moduleName?: string | null;
  /** 详情页/首页「N 组」：站方 toc 顶层且至少含一个已导入页的组数（M35.1） */
  chapterCount?: number;
  /** registry 映射的唯一考点路径数；不查 DB（M35.1） */
  keypointCount?: number;
  /** 预计学习时长（分钟）；null/省略不显示，不推算（M35.1） */
  estimatedMinutes?: number | null;
  totalPages: number;
  importedPages: number;
  exampleCount: number;
  pdfPageCount: number;
  fetchedAt: string | null;
  buildCommand: string;
  available: boolean;
  pages: TutorialLearningPage[];
  /** 仅申论教程有值；旧教程保持 undefined，统计形状不变 */
  shenlunCounts?: ShenlunCatalogCounts | null;
  /** 原稿覆盖（M56.1）；只有生成了 coverage.json 的教程有值 */
  coverage?: TutorialCoverageSummary | null;
}

export interface TutorialLearningCatalog {
  tutorials: TutorialLearningTutorial[];
}

export function isInteractiveBlockType(
  type: string,
): type is TutorialInteractiveBlockType {
  return (
    type === "example-reveal" ||
    type === "argument-structure" ||
    type === "argument-sort" ||
    type === "step-drill" ||
    type === "calc-input"
  );
}

export interface TutorialBlockRef extends TutorialLearningBlock {
  tutorialKey: string;
  tutorialTitle: string;
  basePath: string;
  pageId: string;
  pageTitle: string;
  pageNumber: number;
}

export function flattenTutorialBlocks(
  tutorial: TutorialLearningTutorial,
): TutorialBlockRef[] {
  return tutorial.pages.flatMap((page) =>
    page.blocks.map((block) => ({
      ...block,
      tutorialKey: tutorial.tutorialKey,
      tutorialTitle: tutorial.title,
      basePath: tutorial.basePath,
      pageId: page.pageId,
      pageTitle: page.title,
      pageNumber: page.pageNumber,
    })),
  );
}

// ---------------------------------------------------------------------------
// 续学与统计
// ---------------------------------------------------------------------------

export function latestAttempt(
  progress: TutorialProgress,
  blockId: string,
): TutorialAttempt | null {
  const list = progress.attempts[blockId];
  if (!list || list.length === 0) return null;
  return list[list.length - 1] ?? null;
}

/**
 * 复习到期时间（纯函数）。
 *
 * - 无 attempts → null（不进复习队列）；
 * - 最近一次错误 → dueAt = 最近一次 at（立即到期）；
 * - 最近一次正确 → 从末尾数连续正确 streak：
 *     streak=1 → at + 3 天；streak=2 → at + 7 天；streak≥3 → at + 14 天。
 *
 * `now` 不进来：到期判断由 isReviewDue 负责，测试可固定时间。
 */
export function reviewDueAt(
  attempts: readonly TutorialAttempt[],
): number | null {
  if (attempts.length === 0) return null;
  const last = attempts[attempts.length - 1];
  if (!last) return null;
  if (!last.correct) return last.at;

  let streak = 1;
  for (let index = attempts.length - 2; index >= 0; index -= 1) {
    if (attempts[index]?.correct !== true) break;
    streak += 1;
    if (streak >= 3) break;
  }
  const days =
    streak >= 3
      ? TUTORIAL_REVIEW_INTERVAL_DAYS[2]
      : streak === 2
        ? TUTORIAL_REVIEW_INTERVAL_DAYS[1]
        : TUTORIAL_REVIEW_INTERVAL_DAYS[0];
  return last.at + days * DAY_MS;
}

/** 到期判断：dueAt ≤ now；null/非有限值不算到期 */
export function isReviewDue(dueAt: number | null, now: number): boolean {
  return dueAt !== null && Number.isFinite(dueAt) && dueAt <= now;
}

export interface ContinuePage {
  pageId: string;
  pageTitle: string;
  pageNumber: number;
  /** lastPageId 存在但已不在当前导入目录时为 true */
  fallback: boolean;
}

export function resolveContinuePage(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
): ContinuePage | null {
  const byId = new Map(tutorial.pages.map((page) => [page.pageId, page]));
  if (progress.lastPageId) {
    const page = byId.get(progress.lastPageId);
    if (page) {
      return {
        pageId: page.pageId,
        pageTitle: page.title,
        pageNumber: page.pageNumber,
        fallback: false,
      };
    }
  }
  const fallbackPage =
    (tutorial.defaultPageId ? byId.get(tutorial.defaultPageId) : undefined) ??
    tutorial.pages[0];
  if (!fallbackPage) return null;
  return {
    pageId: fallbackPage.pageId,
    pageTitle: fallbackPage.title,
    pageNumber: fallbackPage.pageNumber,
    fallback: Boolean(progress.lastPageId),
  };
}

export interface TutorialLearningStats {
  readPages: number;
  /** progress.pages 中已不在当前教程 outline 的 pageId 数；不上屏 */
  orphanReadPages: number;
  /** 至少有一次 attempt 的唯一 example-reveal 数 */
  answeredExamples: number;
  /** 真正首答正确的 example-reveal 数（attempts[0].attempt === 1） */
  firstAttemptCorrectExamples: number;
  /** 首答可追溯的例题数；旧 v2 数据被截断到最近 20 条时可能小于已答数 */
  firstAttemptSamples: number;
  /** 最近一次 attempt 为正确的 example-reveal 数 */
  latestCorrectExamples: number;
  /** 首答正确率；n=0 时 null，不伪造 0% */
  firstAttemptAccuracy: number | null;
  /** 最近答对率（旧 accuracy 的正名） */
  recentAccuracy: number | null;
  /** 最近答对率的兼容别名；新 UI 不直接使用 */
  accuracy: number | null;
  /** 复习到期（dueAt ≤ now）的互动块数 */
  reviewCount: number;
  /** 未来才到期的互动块数 */
  scheduledReviewCount: number;
  /** 最近一次 attempt 为错误的互动块数（旧口径；申论方法论页使用） */
  latestWrongCount: number;
  lastPageId: string | null;
  lastPageTitle: string | null;
  lastPageNumber: number | null;
  lastVisitedAt: number | null;
  lastPageFallback: boolean;
  hasActivity: boolean;
  hasPageActivity: boolean;
}

function maxPageReadAt(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
): number | null {
  let latest: number | null = null;
  for (const page of tutorial.pages) {
    const readAt = progress.pages[page.pageId]?.readAt;
    if (readAt !== undefined && (latest === null || readAt > latest)) {
      latest = readAt;
    }
  }
  return latest;
}

export function buildTutorialStats(
  tutorial: TutorialLearningTutorial,
  progress: TutorialProgress,
  now: number = Date.now(),
): TutorialLearningStats {
  const blocks = flattenTutorialBlocks(tutorial);
  const exampleBlocks = blocks.filter(
    (block) => block.type === "example-reveal",
  );
  const interactiveBlocks = blocks.filter((block) =>
    isInteractiveBlockType(block.type),
  );
  const answeredExamples = exampleBlocks.filter(
    (block) => (progress.attempts[block.id]?.length ?? 0) > 0,
  ).length;
  const firstTrackedExamples = exampleBlocks.filter((block) => {
    if (progress.firstAttemptUntraceable?.[block.id] === true) return false;
    const first = progress.attempts[block.id]?.[0];
    return first !== undefined && first.attempt === 1;
  });
  const firstAttemptCorrectExamples = firstTrackedExamples.filter(
    (block) => progress.attempts[block.id]?.[0]?.correct === true,
  ).length;
  const firstAttemptSamples = firstTrackedExamples.length;
  const latestCorrectExamples = exampleBlocks.filter(
    (block) => latestAttempt(progress, block.id)?.correct === true,
  ).length;
  const latestWrongCount = interactiveBlocks.filter(
    (block) => latestAttempt(progress, block.id)?.correct === false,
  ).length;
  // 申论教程（moduleName === null）不接入 due/scheduled 调度，保持“最近答错”旧口径。
  const usesReviewSchedule = tutorial.moduleName !== null;
  let reviewCount = 0;
  let scheduledReviewCount = 0;
  if (usesReviewSchedule) {
    for (const block of interactiveBlocks) {
      const dueAt = reviewDueAt(progress.attempts[block.id] ?? []);
      if (dueAt === null) continue;
      if (isReviewDue(dueAt, now)) reviewCount += 1;
      else scheduledReviewCount += 1;
    }
  } else {
    reviewCount = latestWrongCount;
  }
  const continued = resolveContinuePage(tutorial, progress);
  // 只统计当前 outline 里的 pageId；已删除页的孤儿键不计入已读。
  const catalogPageIds = new Set(tutorial.pages.map((page) => page.pageId));
  let readPages = 0;
  let orphanReadPages = 0;
  for (const pageId of Object.keys(progress.pages)) {
    if (catalogPageIds.has(pageId)) readPages += 1;
    else orphanReadPages += 1;
  }
  const lastVisitedAt =
    progress.lastVisitedAt ?? maxPageReadAt(tutorial, progress);
  const hasPageActivity = Boolean(
    progress.lastPageId ||
      readPages > 0 ||
      Object.keys(progress.answers).length > 0 ||
      Object.keys(progress.attempts).length > 0,
  );
  const hasActivity = Boolean(
    hasPageActivity ||
      progress.bookmarks.length > 0 ||
      progress.favorites.length > 0 ||
      Object.keys(progress.notes).length > 0,
  );
  const recentAccuracy =
    answeredExamples > 0 ? latestCorrectExamples / answeredExamples : null;
  const firstAttemptAccuracy =
    firstAttemptSamples > 0
      ? firstAttemptCorrectExamples / firstAttemptSamples
      : null;

  return {
    readPages,
    orphanReadPages,
    answeredExamples,
    firstAttemptCorrectExamples,
    firstAttemptSamples,
    latestCorrectExamples,
    firstAttemptAccuracy,
    recentAccuracy,
    accuracy: recentAccuracy,
    reviewCount,
    scheduledReviewCount,
    latestWrongCount,
    lastPageId: continued?.pageId ?? null,
    lastPageTitle: continued?.pageTitle ?? null,
    lastPageNumber: continued?.pageNumber ?? null,
    lastVisitedAt,
    lastPageFallback: continued?.fallback ?? false,
    hasActivity,
    hasPageActivity,
  };
}

export interface ContinueTarget {
  tutorialKey: string;
  tutorialTitle: string;
  pageId: string;
  pageTitle: string;
  pageNumber: number;
  isContinue: boolean;
  lastVisitedAt: number | null;
  fallback: boolean;
}

/**
 * 总“继续学习”卡：最近访问的教程优先；旧数据没有 lastVisitedAt 时
 * 用 pages.readAt 作为次级依据；完全无记录时第一套可用教程的“开始学习”。
 */
export function selectContinueTarget(
  catalog: TutorialLearningCatalog,
  progressByKey: Record<string, TutorialProgress>,
): ContinueTarget | null {
  const available = catalog.tutorials.filter(
    (tutorial) => tutorial.available && tutorial.pages.length > 0,
  );
  if (available.length === 0) return null;

  const candidates = available.map((tutorial) => {
    const progress = progressByKey[tutorial.tutorialKey] ?? emptyProgress();
    return {
      tutorial,
      progress,
      stats: buildTutorialStats(tutorial, progress),
      continued: resolveContinuePage(tutorial, progress),
    };
  });

  const withActivity = candidates.filter((item) => item.stats.hasPageActivity);
  const chosen =
    withActivity.length > 0
      ? withActivity.reduce((best, item) =>
          (item.stats.lastVisitedAt ?? 0) > (best.stats.lastVisitedAt ?? 0)
            ? item
            : best,
        )
      : candidates[0];
  if (!chosen?.continued) return null;

  return {
    tutorialKey: chosen.tutorial.tutorialKey,
    tutorialTitle: chosen.tutorial.title,
    pageId: chosen.continued.pageId,
    pageTitle: chosen.continued.pageTitle,
    pageNumber: chosen.continued.pageNumber,
    isContinue: chosen.stats.hasPageActivity,
    lastVisitedAt: chosen.stats.lastVisitedAt,
    fallback: chosen.continued.fallback,
  };
}

// ---------------------------------------------------------------------------
// 复习中心选择器
// ---------------------------------------------------------------------------

export type TutorialReviewKind =
  | "pending"
  | "scheduled"
  | "favorite"
  | "note"
  | "bookmark";

export interface TutorialReviewItem {
  kind: TutorialReviewKind;
  tutorialKey: string;
  tutorialTitle: string;
  pageId: string | null;
  pageTitle: string | null;
  pageNumber: number | null;
  blockId: string | null;
  blockTitle: string | null;
  blockType: string | null;
  source: string | null;
  attemptCount: number;
  lastAttemptAt: number | null;
  /** pending = 到期时间；scheduled = 下次到期时间；其他类型为 null */
  dueAt: number | null;
  /** 最近一次错因；没记过为空数组 */
  errorTags: TutorialErrorTag[];
  noteText: string | null;
  updatedAt: number | null;
  href: string | null;
  /** 无法定位时保留原始 id，界面只展示不生成链接 */
  orphanId: string | null;
}

/** 复习中心错因筛选：all 原样返回；其他标签按 errorTags 精确匹配 */
export function filterReviewItemsByErrorTag<
  T extends Pick<TutorialReviewItem, "errorTags">,
>(items: readonly T[], tag: TutorialErrorTag | "all"): T[] {
  if (tag === "all") return [...items];
  return items.filter((item) => item.errorTags.includes(tag));
}

export interface TutorialReviewCollection {
  /** 到期（dueAt ≤ now） */
  due: TutorialReviewItem[];
  /** 未来才到期 */
  scheduled: TutorialReviewItem[];
  /** 兼容别名，等同 due */
  pending: TutorialReviewItem[];
  favorites: TutorialReviewItem[];
  notes: TutorialReviewItem[];
  bookmarks: TutorialReviewItem[];
  orphan: TutorialReviewItem[];
  totalDue: number;
  totalScheduled: number;
  /** 兼容别名，等同 totalDue */
  totalPending: number;
}

function orphanItem(
  kind: TutorialReviewKind,
  tutorial: TutorialLearningTutorial,
  orphanId: string,
  extra: Partial<TutorialReviewItem> = {},
): TutorialReviewItem {
  return {
    kind,
    tutorialKey: tutorial.tutorialKey,
    tutorialTitle: tutorial.title,
    pageId: null,
    pageTitle: null,
    pageNumber: null,
    blockId: null,
    blockTitle: null,
    blockType: null,
    source: null,
    attemptCount: 0,
    lastAttemptAt: null,
    dueAt: null,
    errorTags: [],
    noteText: null,
    updatedAt: null,
    href: null,
    orphanId,
    ...extra,
  };
}

function sortByDueAt(items: TutorialReviewItem[]): TutorialReviewItem[] {
  return items.sort(
    (left, right) =>
      (left.dueAt ?? 0) - (right.dueAt ?? 0) ||
      left.tutorialKey.localeCompare(right.tutorialKey) ||
      (left.blockId ?? "").localeCompare(right.blockId ?? ""),
  );
}

export function buildReviewCollection(
  catalog: TutorialLearningCatalog,
  progressByKey: Record<string, TutorialProgress>,
  now: number = Date.now(),
): TutorialReviewCollection {
  const collection: TutorialReviewCollection = {
    due: [],
    scheduled: [],
    pending: [],
    favorites: [],
    notes: [],
    bookmarks: [],
    orphan: [],
    totalDue: 0,
    totalScheduled: 0,
    totalPending: 0,
  };

  for (const tutorial of catalog.tutorials) {
    if (!tutorial.available || tutorial.pages.length === 0) continue;
    const progress = progressByKey[tutorial.tutorialKey] ?? emptyProgress();
    const blocks = flattenTutorialBlocks(tutorial);
    const blockById = new Map(blocks.map((block) => [block.id, block]));
    const pageById = new Map(tutorial.pages.map((page) => [page.pageId, page]));
    // 申论教程不接入 due/scheduled；保持“最近答错”旧口径。
    const usesReviewSchedule = tutorial.moduleName !== null;

    // 旧进度里可能有已删除的 block；仍保留在 orphan，不静默删除。
    // 行测只展示到期的 orphan；申论展示最近答错的 orphan。
    for (const blockId of Object.keys(progress.attempts)) {
      if (blockById.has(blockId)) continue;
      if (usesReviewSchedule) {
        const dueAt = reviewDueAt(progress.attempts[blockId] ?? []);
        if (!isReviewDue(dueAt, now)) continue;
        collection.orphan.push(
          orphanItem("pending", tutorial, blockId, {
            dueAt,
            errorTags: [...(progress.errorTags[blockId]?.tags ?? [])],
          }),
        );
      } else {
        if (latestAttempt(progress, blockId)?.correct !== false) continue;
        collection.orphan.push(
          orphanItem("pending", tutorial, blockId, {
            errorTags: [...(progress.errorTags[blockId]?.tags ?? [])],
          }),
        );
      }
    }

    for (const block of blocks) {
      if (!isInteractiveBlockType(block.type)) continue;
      const attempts = progress.attempts[block.id] ?? [];
      const latest = latestAttempt(progress, block.id);
      if (usesReviewSchedule) {
        const dueAt = reviewDueAt(attempts);
        if (dueAt === null) continue;
        const due = isReviewDue(dueAt, now);
        const item: TutorialReviewItem = {
          kind: due ? "pending" : "scheduled",
          tutorialKey: tutorial.tutorialKey,
          tutorialTitle: tutorial.title,
          pageId: block.pageId,
          pageTitle: block.pageTitle,
          pageNumber: block.pageNumber,
          blockId: block.id,
          blockTitle: block.title ?? block.id,
          blockType: block.type,
          source: block.source ?? null,
          attemptCount: attempts.length,
          lastAttemptAt: latest?.at ?? null,
          dueAt,
          errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
          noteText: null,
          updatedAt: null,
          href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
          orphanId: null,
        };
        if (due) collection.due.push(item);
        else collection.scheduled.push(item);
        continue;
      }
      if (latest?.correct !== false) continue;
      collection.due.push({
        kind: "pending",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: attempts.length,
        lastAttemptAt: latest.at,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: null,
        updatedAt: null,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const blockId of progress.favorites) {
      const block = blockById.get(blockId);
      if (!block) {
        collection.orphan.push(orphanItem("favorite", tutorial, blockId));
        continue;
      }
      const attempts = progress.attempts[blockId] ?? [];
      const latest = latestAttempt(progress, blockId);
      collection.favorites.push({
        kind: "favorite",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: attempts.length,
        lastAttemptAt: latest?.at ?? null,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: null,
        updatedAt: null,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const [blockId, note] of Object.entries(progress.notes)) {
      const block = blockById.get(blockId);
      if (!block) {
        collection.orphan.push(
          orphanItem("note", tutorial, blockId, {
            noteText: note.text,
            updatedAt: note.updatedAt,
          }),
        );
        continue;
      }
      collection.notes.push({
        kind: "note",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: block.pageId,
        pageTitle: block.pageTitle,
        pageNumber: block.pageNumber,
        blockId: block.id,
        blockTitle: block.title ?? block.id,
        blockType: block.type,
        source: block.source ?? null,
        attemptCount: (progress.attempts[block.id] ?? []).length,
        lastAttemptAt: latestAttempt(progress, block.id)?.at ?? null,
        dueAt: null,
        errorTags: [...(progress.errorTags[block.id]?.tags ?? [])],
        noteText: note.text,
        updatedAt: note.updatedAt,
        href: `${block.basePath}/${block.pageId}#tutorial-block-${block.id}`,
        orphanId: null,
      });
    }

    for (const pageId of progress.bookmarks) {
      const page = pageById.get(pageId);
      if (!page) {
        collection.orphan.push(orphanItem("bookmark", tutorial, pageId));
        continue;
      }
      collection.bookmarks.push({
        kind: "bookmark",
        tutorialKey: tutorial.tutorialKey,
        tutorialTitle: tutorial.title,
        pageId: page.pageId,
        pageTitle: page.title,
        pageNumber: page.pageNumber,
        blockId: null,
        blockTitle: null,
        blockType: null,
        source: null,
        attemptCount: 0,
        lastAttemptAt: null,
        dueAt: null,
        errorTags: [],
        noteText: null,
        updatedAt: null,
        href: `${tutorial.basePath}/${page.pageId}`,
        orphanId: null,
      });
    }
  }

  sortByDueAt(collection.due);
  sortByDueAt(collection.scheduled);
  collection.pending = collection.due;
  collection.totalDue =
    collection.due.length +
    collection.orphan.filter((item) => item.kind === "pending").length;
  collection.totalScheduled = collection.scheduled.length;
  collection.totalPending = collection.totalDue;
  return collection;
}

// ---------------------------------------------------------------------------
// 本页学习状态
// ---------------------------------------------------------------------------

export interface PageLearningSummary {
  total: number;
  answered: number;
  pending: number;
  wrong: number;
  nextBlockId: string | null;
  /** 只统计 example-reveal；与页内答题卡同一口径 */
  exampleTotal: number;
  exampleAnswered: number;
  exampleWrong: number;
  /** 本页所有互动块中有 durationMs 的 attempt 数 */
  timedAttempts: number;
  /** 本页所有互动块 attempt.durationMs 之和；0 表示没有计过时 */
  totalDurationMs: number;
}

export function summarizePageLearning(
  blocks: readonly TutorialLearningBlock[],
  progress: TutorialProgress,
): PageLearningSummary {
  const interactive = blocks.filter((block) =>
    isInteractiveBlockType(block.type),
  );
  const examples = interactive.filter(
    (block) => block.type === "example-reveal",
  );
  const answered = interactive.filter(
    (block) => block.id in progress.answers,
  ).length;
  const wrong = interactive.filter(
    (block) => latestAttempt(progress, block.id)?.correct === false,
  ).length;
  const exampleAnswered = examples.filter(
    (block) => block.id in progress.answers,
  ).length;
  // 答题卡“错误”按当前提交，不按历史最近一次：整页重做后回到“未做”。
  const exampleWrong = examples.filter(
    (block) => progress.answers[block.id]?.correct === false,
  ).length;
  let timedAttempts = 0;
  let totalDurationMs = 0;
  for (const block of interactive) {
    for (const attempt of progress.attempts[block.id] ?? []) {
      if (attempt.durationMs === undefined) continue;
      timedAttempts += 1;
      totalDurationMs += attempt.durationMs;
    }
  }
  return {
    total: interactive.length,
    answered,
    pending: interactive.length - answered,
    wrong,
    nextBlockId:
      interactive.find((block) => !(block.id in progress.answers))?.id ?? null,
    exampleTotal: examples.length,
    exampleAnswered,
    exampleWrong,
    timedAttempts,
    totalDurationMs,
  };
}

export type QuestionIndexStatus = "unanswered" | "correct" | "wrong";

export interface PageQuestionIndexItem {
  blockId: string;
  title: string | null;
  /** 页内例题序号，从 1 开始；按当前页面块顺序 */
  ordinal: number;
  status: QuestionIndexStatus;
  favorite: boolean;
}

export interface PageInteractionIndexItem {
  blockId: string;
  title: string | null;
  blockType: TutorialInteractiveBlockType;
  /** 答题卡短标签：推演 / 估算 / 结构 / 归类 */
  label: string;
  /** 同类型内序号，从 1 开始 */
  ordinal: number;
  status: QuestionIndexStatus;
  favorite: boolean;
}

export interface PageQuestionIndexSummary {
  total: number;
  answered: number;
  unanswered: number;
  wrong: number;
  items: PageQuestionIndexItem[];
  interactions: PageInteractionIndexItem[];
  interactionTotal: number;
  interactionAnswered: number;
  interactionWrong: number;
}

function interactionLabel(type: TutorialInteractiveBlockType): string {
  if (type === "step-drill") return "推演";
  if (type === "calc-input") return "估算";
  if (type === "argument-structure") return "结构";
  if (type === "argument-sort") return "归类";
  return "互动";
}

/**
 * 页内答题卡（M34.3）。
 *
 * 只列 `example-reveal`；argument-structure / argument-sort 只作为互动块
 * 单独计数，不混进题目卡。状态取当前 `answers`：
 *   - 无当前提交 → unanswered（整页重做后也回到未做）；
 *   - 当前提交正确 → correct；否则 wrong。
 * 错题筛选与复习中心（最近 attempt）是两套语义，UI 文案分别标注。
 */
export function summarizePageQuestions(
  blocks: readonly TutorialLearningBlock[],
  progress: TutorialProgress,
): PageQuestionIndexSummary {
  const examples = blocks.filter(
    (block) => block.type === "example-reveal",
  );
  const items = examples.map((block, index) => {
    const answer = progress.answers[block.id];
    const status: QuestionIndexStatus =
      answer === undefined ? "unanswered" : answer.correct ? "correct" : "wrong";
    return {
      blockId: block.id,
      title: block.title ?? null,
      ordinal: index + 1,
      status,
      favorite: progress.favorites.includes(block.id),
    };
  });
  const interactions: PageInteractionIndexItem[] = [];
  const ordinalByType = new Map<TutorialInteractiveBlockType, number>();
  for (const block of blocks) {
    const type = block.type;
    if (!isInteractiveBlockType(type) || type === "example-reveal") continue;
    const answer = progress.answers[block.id];
    const status: QuestionIndexStatus =
      answer === undefined ? "unanswered" : answer.correct ? "correct" : "wrong";
    const ordinal = (ordinalByType.get(type) ?? 0) + 1;
    ordinalByType.set(type, ordinal);
    interactions.push({
      blockId: block.id,
      title: block.title ?? null,
      blockType: type,
      label: interactionLabel(type),
      ordinal,
      status,
      favorite: progress.favorites.includes(block.id),
    });
  }

  return {
    total: items.length,
    answered: items.filter((item) => item.status !== "unanswered").length,
    unanswered: items.filter((item) => item.status === "unanswered").length,
    wrong: items.filter((item) => item.status === "wrong").length,
    items,
    interactions,
    interactionTotal: interactions.length,
    interactionAnswered: interactions.filter(
      (item) => item.status !== "unanswered",
    ).length,
    interactionWrong: interactions.filter((item) => item.status === "wrong")
      .length,
  };
}

/** 用时文案：42 秒 / 6 分 12 秒 / —；非法或非正数不伪造 */
export function formatDurationMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) {
    return "—";
  }
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} 秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} 分` : `${minutes} 分 ${rest} 秒`;
}

const SHANGHAI_TIME_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const SHANGHAI_DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Asia/Shanghai，固定格式；无时间返回 —，不伪造时间 */
export function formatTutorialTime(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = SHANGHAI_TIME_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

/** Asia/Shanghai 自然日序号；用于“今天/已逾期 N 天”，不按本地时区截断 */
function shanghaiDayIndex(timestamp: number): number | null {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  const parts = SHANGHAI_DAY_FORMATTER.formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  const year = pick("year");
  const month = pick("month");
  const day = pick("day");
  if (year <= 0 || month <= 0 || day <= 0) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** 到期文案：今天 / 已逾期 N 天 */
export function formatReviewDueLabel(dueAt: number, now: number): string {
  const dueDay = shanghaiDayIndex(dueAt);
  const nowDay = shanghaiDayIndex(now);
  if (dueDay === null || nowDay === null) return "到期：时间未知";
  const overdueDays = nowDay - dueDay;
  return overdueDays <= 0 ? "到期：今天" : `到期：已逾期 ${overdueDays} 天`;
}

/** 已排期文案：今天 / N 天后 */
export function formatReviewScheduledLabel(
  dueAt: number,
  now: number,
): string {
  const dueDay = shanghaiDayIndex(dueAt);
  const nowDay = shanghaiDayIndex(now);
  if (dueDay === null || nowDay === null) return "下次：时间未知";
  const days = dueDay - nowDay;
  return days <= 0 ? "下次：今天" : `下次：${days} 天后`;
}
