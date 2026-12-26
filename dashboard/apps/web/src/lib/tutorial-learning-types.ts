import type { TutorialAnnotation } from "./annotation/ink.ts";

export const TUTORIAL_PROGRESS_SCHEMA_VERSION = 3;
export const TUTORIAL_ATTEMPT_LIMIT = 20;
/** 单题最长计时 30 分钟；超出视为异常时长，不入库 */
export const TUTORIAL_MAX_DURATION_MS = 30 * 60 * 1000;
/** 复习调度：连续正确 1 / 2 / ≥3 次后的间隔 */
export const TUTORIAL_REVIEW_INTERVAL_DAYS = [3, 7, 14] as const;
export const DAY_MS = 24 * 60 * 60 * 1000;

export const TUTORIAL_ERROR_TAGS = [
  "不会",
  "蒙对",
  "方法不熟",
  "审题",
  "推理方向",
  "力度/辨析",
  "计算",
  "大类定偏",
  "细化漏看",
  "数错/漏数",
  "空间想象",
  "找数/读图",
  "时间/单位坑",
  "公式/题型误判",
  "估算精度",
  "方法选慢",
  "综合分析漏判",
  "粗心",
] as const;
export type TutorialErrorTag = (typeof TUTORIAL_ERROR_TAGS)[number];
export const ERROR_TAG_SET: ReadonlySet<string> = new Set(TUTORIAL_ERROR_TAGS);

const LOGIC_VERBAL_COURSES = new Set(["panduan", "yanyu"]);

/** 按课程返回最贴合考场错因的标签集合（全部值均在 TUTORIAL_ERROR_TAGS 白名单内） */
export function getErrorTagsForCourse(
  courseKey: string | "all",
): readonly TutorialErrorTag[] {
  if (courseKey === "all") return TUTORIAL_ERROR_TAGS;
  const normalized = courseKey.startsWith("qbank:")
    ? (courseKey.slice("qbank:".length).split("-")[0] ?? courseKey)
    : courseKey;
  if (normalized === "ziliaofenxi") {
    return [
      "找数/读图",
      "时间/单位坑",
      "公式/题型误判",
      "估算精度",
      "方法选慢",
      "综合分析漏判",
      "蒙对",
      "粗心",
    ];
  }
  if (normalized === "tuxing") {
    return ["不会", "蒙对", "大类定偏", "细化漏看", "数错/漏数", "空间想象", "粗心"];
  }
  if (LOGIC_VERBAL_COURSES.has(normalized)) {
    return ["不会", "蒙对", "方法不熟", "审题", "推理方向", "力度/辨析", "粗心"];
  }
  return ["不会", "蒙对", "方法不熟", "审题", "计算", "粗心"];
}

export interface TutorialAnswer {
  choice: string;
  correct: boolean;
  at: number;
}

export interface TutorialAttempt extends TutorialAnswer {
  attempt: number;
  durationMs?: number;
}

export interface TutorialDraft {
  choice: string | null;
  excludedKeys: string[];
  updatedAt: number;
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
  answers: Record<string, TutorialAnswer>;
  attempts: Record<string, TutorialAttempt[]>;
  drafts: Record<string, TutorialDraft>;
  bookmarks: string[];
  favorites: string[];
  notes: Record<string, { text: string; updatedAt: number }>;
  annotations: Record<string, TutorialAnnotation>;
  errorTags: Record<string, TutorialErrorTagEntry>;
  firstAttemptUntraceable?: Record<string, true>;
}

export interface TutorialAnswerInput extends TutorialAnswer {
  durationMs?: number;
}

export interface ExcludeToggleResult {
  excludedKeys: string[];
  blocked: boolean;
}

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
  referenceGroups: string[];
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
  moduleName?: string | null;
  chapterCount?: number;
  keypointCount?: number;
  estimatedMinutes?: number | null;
  totalPages: number;
  importedPages: number;
  exampleCount: number;
  pdfPageCount: number;
  fetchedAt: string | null;
  buildCommand: string;
  available: boolean;
  pages: TutorialLearningPage[];
  shenlunCounts?: ShenlunCatalogCounts | null;
  coverage?: TutorialCoverageSummary | null;
}

export interface TutorialLearningCatalog {
  tutorials: TutorialLearningTutorial[];
}

export interface TutorialBlockRef extends TutorialLearningBlock {
  tutorialKey: string;
  tutorialTitle: string;
  basePath: string;
  pageId: string;
  pageTitle: string;
  pageNumber: number;
}

export interface ContinuePage {
  pageId: string;
  pageTitle: string;
  pageNumber: number;
  fallback: boolean;
}

export interface TutorialLearningStats {
  readPages: number;
  orphanReadPages: number;
  answeredExamples: number;
  firstAttemptCorrectExamples: number;
  firstAttemptSamples: number;
  latestCorrectExamples: number;
  firstAttemptAccuracy: number | null;
  recentAccuracy: number | null;
  accuracy: number | null;
  reviewCount: number;
  scheduledReviewCount: number;
  latestWrongCount: number;
  lastPageId: string | null;
  lastPageTitle: string | null;
  lastPageNumber: number | null;
  lastVisitedAt: number | null;
  lastPageFallback: boolean;
  hasActivity: boolean;
  hasPageActivity: boolean;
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
  dueAt: number | null;
  errorTags: TutorialErrorTag[];
  noteText: string | null;
  updatedAt: number | null;
  href: string | null;
  orphanId: string | null;
}

export interface TutorialReviewCollection {
  due: TutorialReviewItem[];
  scheduled: TutorialReviewItem[];
  pending: TutorialReviewItem[];
  favorites: TutorialReviewItem[];
  notes: TutorialReviewItem[];
  bookmarks: TutorialReviewItem[];
  orphan: TutorialReviewItem[];
  totalDue: number;
  totalScheduled: number;
  totalPending: number;
}

export interface PageLearningSummary {
  total: number;
  answered: number;
  pending: number;
  wrong: number;
  nextBlockId: string | null;
  exampleTotal: number;
  exampleAnswered: number;
  exampleWrong: number;
  timedAttempts: number;
  totalDurationMs: number;
}

export type QuestionIndexStatus = "unanswered" | "correct" | "wrong";

export interface PageQuestionIndexItem {
  blockId: string;
  title: string | null;
  ordinal: number;
  status: QuestionIndexStatus;
  favorite: boolean;
}

export interface PageInteractionIndexItem {
  blockId: string;
  title: string | null;
  blockType: TutorialInteractiveBlockType;
  label: string;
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
