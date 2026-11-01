/**
 * 教程学习数据（M15.1）
 *
 * 本文件是**客户端安全的纯函数层**：不 import `server-only`、`node:fs`，
 * 也不读取 localStorage。`node --test` 与 `scripts/checks/tutorial.ts`
 * 可以直接 import。
 *
 * 存储 key 仍由 `use-tutorial-progress.tsx` 负责：
 *   kg:tutorial:v1:{tutorialKey}
 * 内部 schema v2 只是数据形状，不改变 key。
 */
import type { TutorialAnnotation } from "./annotation/ink.ts";

export const TUTORIAL_PROGRESS_SCHEMA_VERSION = 2;
export const TUTORIAL_ATTEMPT_LIMIT = 20;

export interface TutorialAnswer {
  choice: string;
  correct: boolean;
  at: number;
}

export interface TutorialAttempt extends TutorialAnswer {
  /** 同一 block 的提交序号，从 1 开始 */
  attempt: number;
}

export interface TutorialDraft {
  choice: string | null;
  excludedKeys: string[];
  updatedAt: number;
}

export interface TutorialProgress {
  schemaVersion: 2;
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
  return { ...answer, attempt };
}

function parseDraft(value: unknown): TutorialDraft | null {
  if (!isRecord(value)) return null;
  const choice = typeof value.choice === "string" ? value.choice : null;
  const excludedKeys = [...new Set(stringArray(value.excludedKeys))];
  const updatedAt = finiteNumber(value.updatedAt) ?? 0;
  const normalizedChoice =
    choice !== null && excludedKeys.includes(choice) ? null : choice;
  if (normalizedChoice === null && excludedKeys.length === 0) return null;
  return { choice: normalizedChoice, excludedKeys, updatedAt };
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
    const list = [...byNumber.values()]
      .sort((a, b) => a.attempt - b.attempt || a.at - b.at)
      .slice(-TUTORIAL_ATTEMPT_LIMIT);
    if (list.length > 0) attempts[blockId] = list;
  }
  return attempts;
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
 * - 没有 `schemaVersion`（或不是 2）按 v1 读取；
 * - v1 的 answers 只在对应 block 没有 attempts 时补 1 条 attempt；
 * - 已经 `schemaVersion: 2` 的数据不重复补；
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

  const isV2 =
    parsed.schemaVersion === 2 || parsed.schemaVersion === "2";
  const base = emptyProgress();
  const lastPageId =
    typeof parsed.lastPageId === "string" ? parsed.lastPageId : null;
  const lastVisitedAt = finiteNumber(parsed.lastVisitedAt);
  const pages = parsePages(parsed.pages);
  const answers = parseAnswers(parsed.answers);
  const attempts = parseAttempts(parsed.attempts);
  const drafts = parseDrafts(parsed.drafts);

  if (!isV2) {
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

export function setAnswerInProgress(
  progress: TutorialProgress,
  blockId: string,
  answer: TutorialAnswer,
): TutorialProgress {
  const existing = progress.attempts[blockId] ?? [];
  const lastAttempt = existing[existing.length - 1];
  const nextAttempt = (lastAttempt?.attempt ?? 0) + 1;
  const attemptsForBlock = [
    ...existing,
    { ...answer, attempt: nextAttempt },
  ].slice(-TUTORIAL_ATTEMPT_LIMIT);
  const drafts = { ...progress.drafts };
  delete drafts[blockId];

  return {
    ...progress,
    answers: { ...progress.answers, [blockId]: answer },
    attempts: { ...progress.attempts, [blockId]: attemptsForBlock },
    drafts,
  };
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
  draft: Pick<TutorialDraft, "choice" | "excludedKeys">,
  at: number = Date.now(),
): TutorialProgress {
  const excludedKeys = [...new Set(draft.excludedKeys)];
  const choice =
    draft.choice !== null && excludedKeys.includes(draft.choice)
      ? null
      : draft.choice;
  const drafts = { ...progress.drafts };
  if (choice === null && excludedKeys.length === 0) {
    delete drafts[blockId];
  } else {
    drafts[blockId] = { choice, excludedKeys, updatedAt: at };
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
  | "argument-sort";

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

export interface TutorialLearningTutorial {
  tutorialKey: string;
  title: string;
  subtitle: string | null;
  basePath: string;
  defaultPageId: string | null;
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
    type === "argument-sort"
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
  /** 至少有一次 attempt 的唯一 example-reveal 数 */
  answeredExamples: number;
  /** 最近一次 attempt 为正确的 example-reveal 数 */
  latestCorrectExamples: number;
  /** 0–1；n=0 时 null，不伪造 0% */
  accuracy: number | null;
  /** 最近一次 attempt 为错误的互动块数（含结构/分类） */
  reviewCount: number;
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
): TutorialLearningStats {
  const blocks = flattenTutorialBlocks(tutorial);
  const exampleBlocks = blocks.filter(
    (block) => block.type === "example-reveal",
  );
  const answeredExamples = exampleBlocks.filter(
    (block) => (progress.attempts[block.id]?.length ?? 0) > 0,
  ).length;
  const latestCorrectExamples = exampleBlocks.filter(
    (block) => latestAttempt(progress, block.id)?.correct === true,
  ).length;
  const reviewCount = blocks.filter(
    (block) =>
      isInteractiveBlockType(block.type) &&
      latestAttempt(progress, block.id)?.correct === false,
  ).length;
  const continued = resolveContinuePage(tutorial, progress);
  const readPages = Object.keys(progress.pages).length;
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

  return {
    readPages,
    answeredExamples,
    latestCorrectExamples,
    accuracy:
      answeredExamples > 0 ? latestCorrectExamples / answeredExamples : null,
    reviewCount,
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
  noteText: string | null;
  updatedAt: number | null;
  href: string | null;
  /** 无法定位时保留原始 id，界面只展示不生成链接 */
  orphanId: string | null;
}

export interface TutorialReviewCollection {
  pending: TutorialReviewItem[];
  favorites: TutorialReviewItem[];
  notes: TutorialReviewItem[];
  bookmarks: TutorialReviewItem[];
  orphan: TutorialReviewItem[];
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
    noteText: null,
    updatedAt: null,
    href: null,
    orphanId,
    ...extra,
  };
}

export function buildReviewCollection(
  catalog: TutorialLearningCatalog,
  progressByKey: Record<string, TutorialProgress>,
): TutorialReviewCollection {
  const collection: TutorialReviewCollection = {
    pending: [],
    favorites: [],
    notes: [],
    bookmarks: [],
    orphan: [],
    totalPending: 0,
  };

  for (const tutorial of catalog.tutorials) {
    if (!tutorial.available || tutorial.pages.length === 0) continue;
    const progress = progressByKey[tutorial.tutorialKey] ?? emptyProgress();
    const blocks = flattenTutorialBlocks(tutorial);
    const blockById = new Map(blocks.map((block) => [block.id, block]));
    const pageById = new Map(tutorial.pages.map((page) => [page.pageId, page]));

    const pendingBlockIds = new Set<string>();
    for (const block of blocks) {
      if (!isInteractiveBlockType(block.type)) continue;
      if (latestAttempt(progress, block.id)?.correct === false) {
        pendingBlockIds.add(block.id);
      }
    }
    // 旧进度里可能有已删除的 block；仍保留在 orphan，不静默删除。
    for (const blockId of Object.keys(progress.attempts)) {
      if (latestAttempt(progress, blockId)?.correct !== false) continue;
      if (!blockById.has(blockId)) {
        collection.orphan.push(orphanItem("pending", tutorial, blockId));
      }
    }

    for (const blockId of pendingBlockIds) {
      const block = blockById.get(blockId);
      if (!block) continue;
      const attempts = progress.attempts[blockId] ?? [];
      const latest = latestAttempt(progress, blockId);
      collection.pending.push({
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
        lastAttemptAt: latest?.at ?? null,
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
        noteText: null,
        updatedAt: null,
        href: `${tutorial.basePath}/${page.pageId}`,
        orphanId: null,
      });
    }
  }

  collection.totalPending = collection.pending.length + collection.orphan.filter(
    (item) => item.kind === "pending",
  ).length;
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
}

export function summarizePageLearning(
  blocks: readonly TutorialLearningBlock[],
  progress: TutorialProgress,
): PageLearningSummary {
  const interactive = blocks.filter((block) =>
    isInteractiveBlockType(block.type),
  );
  const answered = interactive.filter(
    (block) => block.id in progress.answers,
  ).length;
  const wrong = interactive.filter(
    (block) => latestAttempt(progress, block.id)?.correct === false,
  ).length;
  return {
    total: interactive.length,
    answered,
    pending: interactive.length - answered,
    wrong,
    nextBlockId:
      interactive.find((block) => !(block.id in progress.answers))?.id ?? null,
  };
}

/** Asia/Shanghai，固定格式；无时间返回 —，不伪造时间 */
export function formatTutorialTime(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp) || timestamp <= 0) {
    return "—";
  }
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}
