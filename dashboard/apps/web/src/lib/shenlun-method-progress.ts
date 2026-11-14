/**
 * 申论方法论三轴进度（M24.3）
 *
 * 阅读是主线；自测与带做是巩固项，三者分开记录、不混算。
 * 纯函数：只吃 tutorial / stats / guided / review，不读 DOM 和 localStorage。
 */
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
  TutorialReviewCollection,
} from "./tutorial-learning.ts";
import type { ShenlunGuidedCatalogView } from "./shenlun-guided-learning.ts";

export interface ShenlunMethodProgressPage {
  pageId: string;
  title: string;
  pageNumber: number;
}

export interface ShenlunMethodProgress {
  read: { done: number; total: number };
  selfTest: { answered: number; total: number; wrongLatest: number };
  guided: { completed: number; total: number; inProgress: number };
  review: { pending: number };
  continuePage: ShenlunMethodProgressPage | null;
  nextUnread: ShenlunMethodProgressPage | null;
}

export interface ShenlunMethodProgressInput {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats;
  guided: ShenlunGuidedCatalogView | null;
  review: TutorialReviewCollection;
  /** 可选：精确判定已读页与 nextUnread；不传时退化为 lastPageNumber 顺序推断 */
  readPageIds?: readonly string[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function toPage(
  page: TutorialLearningTutorial["pages"][number],
): ShenlunMethodProgressPage {
  return {
    pageId: page.pageId,
    title: page.title,
    pageNumber: page.pageNumber,
  };
}

export function buildShenlunMethodProgress(
  input: ShenlunMethodProgressInput,
): ShenlunMethodProgress {
  const { tutorial, stats, guided, review } = input;
  const pages = [...tutorial.pages].sort(
    (left, right) => left.pageNumber - right.pageNumber,
  );
  const total = tutorial.totalPages;
  const readSet = input.readPageIds
    ? new Set(input.readPageIds)
    : null;
  const readDone = readSet
    ? pages.filter((page) => readSet.has(page.pageId)).length
    : clamp(stats.readPages, 0, total);

  const continuePage =
    stats.hasPageActivity && stats.lastPageId
      ? (pages.find((page) => page.pageId === stats.lastPageId) ?? null)
      : null;

  let nextUnread: ShenlunMethodProgressPage | null = null;
  if (readDone < total) {
    if (readSet) {
      const firstUnread = pages.find((page) => !readSet.has(page.pageId));
      nextUnread = firstUnread ? toPage(firstUnread) : null;
    } else {
      const lastNumber = stats.lastPageNumber ?? 0;
      const afterLast = pages.find((page) => page.pageNumber > lastNumber);
      const first = pages[0] ?? null;
      const candidate = afterLast ?? first;
      nextUnread = candidate ? toPage(candidate) : null;
    }
  }

  const pending = review.pending.filter(
    (item) => item.tutorialKey === tutorial.tutorialKey,
  ).length;

  return {
    read: { done: readDone, total },
    selfTest: {
      answered: clamp(stats.answeredExamples, 0, tutorial.exampleCount),
      total: tutorial.exampleCount,
      wrongLatest: clamp(stats.latestWrongCount, 0, tutorial.exampleCount),
    },
    guided: guided
      ? {
          completed: guided.completed,
          total: guided.total,
          inProgress: guided.inProgress,
        }
      : { completed: 0, total: 0, inProgress: 0 },
    review: { pending },
    continuePage: continuePage ? toPage(continuePage) : null,
    nextUnread,
  };
}
