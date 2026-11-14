import assert from "node:assert/strict";
import test from "node:test";
import { buildShenlunMethodProgress } from "./shenlun-method-progress.ts";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
  TutorialReviewCollection,
  TutorialReviewItem,
} from "./tutorial-learning.ts";
import type { ShenlunGuidedCatalogView } from "./shenlun-guided-learning.ts";

function tutorial(): TutorialLearningTutorial {
  return {
    tutorialKey: "shenlun-fangfa",
    title: "申论方法论",
    subtitle: null,
    basePath: "/shenlun/method",
    defaultPageId: "slm-01",
    totalPages: 17,
    importedPages: 17,
    exampleCount: 16,
    pdfPageCount: 0,
    fetchedAt: null,
    buildCommand: "npm run tutorial:build:shenlun-fangfa",
    available: true,
    pages: Array.from({ length: 17 }, (_, index) => ({
      pageId: `slm-${String(index + 1).padStart(2, "0")}`,
      title: `第 ${index + 1} 节`,
      pageNumber: index + 1,
      chapterTitle: null,
      groupTitle: null,
      blocks: [],
    })),
  };
}

function stats(overrides: Partial<TutorialLearningStats> = {}): TutorialLearningStats {
  return {
    readPages: 3,
    orphanReadPages: 0,
    answeredExamples: 4,
    firstAttemptCorrectExamples: 3,
    firstAttemptSamples: 4,
    latestCorrectExamples: 3,
    firstAttemptAccuracy: 0.75,
    recentAccuracy: 0.75,
    accuracy: 0.75,
    reviewCount: 1,
    scheduledReviewCount: 0,
    latestWrongCount: 1,
    lastPageId: "slm-03",
    lastPageTitle: "第 3 节",
    lastPageNumber: 3,
    lastVisitedAt: 3,
    lastPageFallback: false,
    hasActivity: true,
    hasPageActivity: true,
    ...overrides,
  };
}

function reviewItem(tutorialKey: string, blockId: string): TutorialReviewItem {
  return {
    kind: "pending",
    tutorialKey,
    tutorialTitle: tutorialKey,
    pageId: "slm-03",
    pageTitle: "第 3 节",
    pageNumber: 3,
    blockId,
    blockTitle: blockId,
    blockType: "example-reveal",
    source: null,
    attemptCount: 1,
    lastAttemptAt: 3,
    dueAt: 3,
    errorTags: [],
    noteText: null,
    updatedAt: null,
    href: null,
    orphanId: null,
  };
}

function review(): TutorialReviewCollection {
  const pending = [
    reviewItem("shenlun-fangfa", "a"),
    reviewItem("xingshi", "b"),
  ];
  return {
    due: pending,
    scheduled: [],
    pending,
    favorites: [],
    notes: [],
    bookmarks: [],
    orphan: [],
    totalDue: pending.length,
    totalScheduled: 0,
    totalPending: pending.length,
  };
}

function guided(): ShenlunGuidedCatalogView {
  return {
    total: 7,
    available: 7,
    completed: 2,
    inProgress: 1,
    byPageId: {},
    next: null,
  };
}

test("method progress: 三轴与 continue/next", () => {
  const progress = buildShenlunMethodProgress({
    tutorial: tutorial(),
    stats: stats(),
    guided: guided(),
    review: review(),
    readPageIds: ["slm-01", "slm-02", "slm-03"],
  });
  assert.deepEqual(progress.read, { done: 3, total: 17 });
  assert.deepEqual(progress.selfTest, {
    answered: 4,
    total: 16,
    wrongLatest: 1,
  });
  assert.deepEqual(progress.guided, {
    completed: 2,
    total: 7,
    inProgress: 1,
  });
  assert.equal(progress.review.pending, 1);
  assert.equal(progress.continuePage?.pageId, "slm-03");
  assert.equal(progress.nextUnread?.pageId, "slm-04");
});

test("method progress: 0 状态从 slm-01 开始，读完无 next", () => {
  const empty = buildShenlunMethodProgress({
    tutorial: tutorial(),
    stats: stats({
      readPages: 0,
      answeredExamples: 0,
      firstAttemptCorrectExamples: 0,
      firstAttemptSamples: 0,
      latestCorrectExamples: 0,
      firstAttemptAccuracy: null,
      recentAccuracy: null,
      accuracy: null,
      reviewCount: 0,
      scheduledReviewCount: 0,
      latestWrongCount: 0,
      lastPageId: null,
      lastPageTitle: null,
      lastPageNumber: null,
      lastVisitedAt: null,
      hasActivity: false,
      hasPageActivity: false,
    }),
    guided: null,
    review: {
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
    },
    readPageIds: [],
  });
  assert.equal(empty.continuePage, null);
  assert.equal(empty.nextUnread?.pageId, "slm-01");
  assert.equal(empty.guided.total, 0);

  const done = buildShenlunMethodProgress({
    tutorial: tutorial(),
    stats: stats({ readPages: 17 }),
    guided: guided(),
    review: review(),
    readPageIds: Array.from({ length: 17 }, (_, index) =>
      `slm-${String(index + 1).padStart(2, "0")}`,
    ),
  });
  assert.equal(done.nextUnread, null);
  assert.equal(done.read.done, 17);
});
