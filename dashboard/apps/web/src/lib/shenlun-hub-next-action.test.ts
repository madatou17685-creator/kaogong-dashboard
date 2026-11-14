import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShenlunHubNextAction,
  buildShenlunHubSummary,
  type ShenlunHubMethodProgress,
  type ShenlunHubShenlunProgress,
} from "./shenlun-hub-next-action.ts";
import {
  buildShenlunStats,
  emptyShenlunProgress,
  type ShenlunLearningStats,
  type ShenlunQuestionState,
  type ShenlunTrainingStage,
} from "./shenlun-learning.ts";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
} from "./tutorial-learning.ts";

function questionState(
  questionId: string,
  stage: ShenlunTrainingStage,
  overrides: Partial<ShenlunQuestionState> = {},
): ShenlunQuestionState {
  return {
    questionId,
    attemptCount: stage === "not-started" ? 0 : 1,
    latest: null,
    hasDraft: stage === "drafting",
    isCurrentVersion: stage !== "stale" && stage !== "not-started",
    stage,
    unreviewedPointIds: [],
    weakPointIds: [],
    reviewedPointCount: 0,
    coveredPointCount: 0,
    ...overrides,
  };
}

function shenlunStats(
  states: ShenlunQuestionState[],
): ShenlunLearningStats {
  return {
    totalQuestions: states.length,
    answeredQuestions: states.filter(
      (state) =>
        state.stage !== "not-started" && state.stage !== "drafting",
    ).length,
    reviewedQuestions: states.filter(
      (state) => state.stage === "reviewed" || state.stage === "ready-to-revise",
    ).length,
    pendingReviewPoints: states.reduce(
      (sum, state) => sum + state.weakPointIds.length,
      0,
    ),
    unreviewedPointCount: states.reduce(
      (sum, state) => sum + state.unreviewedPointIds.length,
      0,
    ),
    unreviewedQuestions: states.filter(
      (state) => state.unreviewedPointIds.length > 0,
    ).length,
    staleQuestions: states.filter((state) => state.stage === "stale").length,
    reviewedPointCount: 0,
    coveredPointCount: 0,
    selfCoverage: null,
    referenceCount: states.length * 2,
    referenceGroupCount: 1,
    totalPoints: 0,
    lastSubmittedAt: null,
    hasActivity: states.length > 0,
    questionStates: states,
  };
}

function methodProgress(
  overrides: Partial<ShenlunHubMethodProgress> = {},
): ShenlunHubMethodProgress {
  return {
    available: true,
    basePath: "/tutorials/shenlun-fangfa",
    totalPages: 17,
    readPages: 17,
    defaultPageId: "slm-01",
    lastPageId: "slm-17",
    lastPageTitle: "结尾、范文拆解与进阶档",
    lastPageNumber: 17,
    ...overrides,
  };
}

const ORDINALS = { q1: 1, q2: 2, q3: 3, q4: 4 };

function shenlunProgress(
  stats: ShenlunLearningStats | null,
  overrides: Partial<ShenlunHubShenlunProgress> = {},
): ShenlunHubShenlunProgress {
  return {
    available: stats !== null,
    basePath: "/tutorials/shenlun",
    stats,
    questionOrdinals: ORDINALS,
    ...overrides,
  };
}

function methodTutorialStats(
  overrides: Partial<TutorialLearningStats> = {},
): TutorialLearningStats {
  return {
    readPages: 17,
    orphanReadPages: 0,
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
    lastPageId: "slm-17",
    lastPageTitle: "结尾、范文拆解与进阶档",
    lastPageNumber: 17,
    lastVisitedAt: 100,
    lastPageFallback: false,
    hasActivity: true,
    hasPageActivity: true,
    ...overrides,
  };
}

function tutorial(
  overrides: Partial<TutorialLearningTutorial> = {},
): TutorialLearningTutorial {
  return {
    tutorialKey: "shenlun",
    title: "申论 · 2025 江苏 A 卷",
    subtitle: null,
    basePath: "/tutorials/shenlun",
    defaultPageId: "c0-p0",
    totalPages: 21,
    importedPages: 21,
    exampleCount: 0,
    pdfPageCount: 0,
    fetchedAt: null,
    buildCommand: "npm run tutorial:build:shenlun",
    available: true,
    pages: [],
    shenlunCounts: {
      paperId: "jiangsu-a-2025",
      materialCount: 7,
      questionCount: 4,
      referenceCount: 11,
      referenceGroupCount: 1,
      rubricPointCount: 18,
      referenceGroups: ["fenbi"],
      questions: [
        {
          questionId: "q1",
          ordinal: 1,
          questionHash: "hash-1",
          rubricVersion: "rubric-1",
          pointIds: ["p1", "p2"],
          criterionIds: [],
          referenceCount: 3,
        },
        {
          questionId: "q2",
          ordinal: 2,
          questionHash: "hash-2",
          rubricVersion: "rubric-1",
          pointIds: ["p3"],
          criterionIds: [],
          referenceCount: 3,
        },
        {
          questionId: "q3",
          ordinal: 3,
          questionHash: "hash-3",
          rubricVersion: "rubric-1",
          pointIds: ["p4"],
          criterionIds: [],
          referenceCount: 3,
        },
        {
          questionId: "q4",
          ordinal: 4,
          questionHash: "hash-4",
          rubricVersion: "rubric-2",
          pointIds: ["p5"],
          criterionIds: ["c1", "c2"],
          referenceCount: 2,
        },
      ],
    },
    ...overrides,
  };
}

test("方法未开始：先读方法第 1 节", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({
      readPages: 0,
      lastPageId: null,
      lastPageTitle: null,
      lastPageNumber: null,
    }),
    shenlun: shenlunProgress(shenlunStats([questionState("q1", "not-started")])),
  });
  assert.equal(action.kind, "method-start");
  assert.equal(action.href, "/tutorials/shenlun-fangfa/slm-01");
  assert.match(action.detail, /第 1 节/);
});

test("方法读到一半：继续上次方法页", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({
      readPages: 6,
      lastPageId: "slm-06",
      lastPageNumber: 6,
    }),
    shenlun: shenlunProgress(shenlunStats([questionState("q1", "not-started")])),
  });
  assert.equal(action.kind, "method-continue");
  assert.equal(action.href, "/tutorials/shenlun-fangfa/slm-06");
  assert.match(action.detail, /第 6 节/);
});

test("方法 0 阅读但 lastPageId 有值：仍从第 1 节开始", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({
      readPages: 0,
      lastPageId: "slm-17",
      lastPageNumber: 17,
    }),
    shenlun: shenlunProgress(shenlunStats([questionState("q1", "not-started")])),
  });
  assert.equal(action.kind, "method-start");
  assert.equal(action.href, "/tutorials/shenlun-fangfa/slm-01");
  assert.match(action.detail, /第 1 节/);
});

test("方法读完且真题未开始：开始第 1 题", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q1", "not-started"),
        questionState("q2", "not-started"),
      ]),
    ),
  });
  assert.equal(action.kind, "shenlun-start");
  assert.equal(action.href, "/tutorials/shenlun/c2-p1");
  assert.match(action.detail, /第 1 题/);
});

test("有未自评：去复盘且带未评数量", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q1", "reviewed"),
        questionState("q2", "reviewing", {
          unreviewedPointIds: ["p3", "p4"],
        }),
      ]),
    ),
  });
  assert.equal(action.kind, "shenlun-review");
  assert.equal(action.href, "/tutorials/shenlun/c2-p2");
  assert.match(action.detail, /还有 2 项未自评/);
});

test("有待改进：去针对性改写", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q1", "ready-to-revise", { weakPointIds: ["p1"] }),
      ]),
    ),
  });
  assert.equal(action.kind, "shenlun-revise");
  assert.equal(action.href, "/tutorials/shenlun/c2-p1");
  assert.match(action.detail, /1 项待改进/);
});

test("有草稿：继续草稿", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([questionState("q1", "drafting")]),
    ),
  });
  assert.equal(action.kind, "shenlun-draft");
  assert.equal(action.href, "/tutorials/shenlun/c2-p1");
});

test("旧版本尝试：按当前题面重做", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([questionState("q4", "stale")]),
    ),
  });
  assert.equal(action.kind, "shenlun-rework");
  assert.equal(action.href, "/tutorials/shenlun/c2-p4");
});

test("全部完成：去闭卷重做", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q1", "reviewed"),
        questionState("q2", "reviewed"),
      ]),
    ),
  });
  assert.equal(action.kind, "shenlun-retest");
  assert.equal(action.href, "/tutorials/shenlun/c2-p1");
});

test("方法未读完优先于真题待复盘", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({ readPages: 3, lastPageId: "slm-03", lastPageNumber: 3 }),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q2", "reviewing", { unreviewedPointIds: ["p1"] }),
      ]),
    ),
  });
  assert.equal(action.kind, "method-continue");
});

test("方法不可用但真题可用：直接推荐真题动作", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({ available: false, readPages: 0 }),
    shenlun: shenlunProgress(
      shenlunStats([
        questionState("q2", "reviewing", { unreviewedPointIds: ["p1"] }),
      ]),
    ),
  });
  assert.equal(action.kind, "shenlun-review");
  assert.equal(action.href, "/tutorials/shenlun/c2-p2");
});

test("方法读完但真题未导入：空态提示", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress(),
    shenlun: shenlunProgress(null, { available: false }),
  });
  assert.equal(action.kind, "empty");
  assert.equal(action.href, null);
  assert.match(action.detail, /真题卷尚未导入/);
});

test("两边都不可用：空态", () => {
  const action = buildShenlunHubNextAction({
    method: methodProgress({ available: false, totalPages: 0, readPages: 0 }),
    shenlun: shenlunProgress(null, { available: false }),
  });
  assert.equal(action.kind, "empty");
  assert.equal(action.href, null);
});

test("summary：复用 buildShenlunStats 与 catalog 题号，不另算统计", () => {
  const summary = buildShenlunHubSummary({
    shenlunTutorial: tutorial(),
    methodTutorial: tutorial({
      tutorialKey: "shenlun-fangfa",
      title: "申论方法论",
      basePath: "/tutorials/shenlun-fangfa",
      defaultPageId: "slm-01",
      totalPages: 17,
      importedPages: 17,
      shenlunCounts: undefined,
    }),
    methodTutorialStats: methodTutorialStats(),
    shenlunProgress: emptyShenlunProgress(),
  });

  assert.equal(summary.methodAvailable, true);
  assert.equal(summary.methodReadPages, 17);
  assert.equal(summary.methodTotalPages, 17);
  assert.equal(summary.shenlunAvailable, true);
  assert.equal(summary.totalQuestions, 4);
  assert.equal(summary.answeredQuestions, 0);
  assert.equal(summary.reviewedQuestions, 0);
  assert.equal(summary.pendingReviewPoints, 0);
  assert.equal(summary.orphanCount, 0);
  assert.equal(summary.nextAction.kind, "shenlun-start");
  assert.equal(summary.nextAction.href, "/tutorials/shenlun/c2-p1");
});

test("summary：方法未读完时 methods 优先，真题统计仍真实返回", () => {
  const summary = buildShenlunHubSummary({
    shenlunTutorial: tutorial(),
    methodTutorial: tutorial({
      tutorialKey: "shenlun-fangfa",
      title: "申论方法论",
      basePath: "/tutorials/shenlun-fangfa",
      defaultPageId: "slm-01",
      totalPages: 17,
      importedPages: 17,
      shenlunCounts: undefined,
    }),
    methodTutorialStats: methodTutorialStats({
      readPages: 2,
      lastPageId: "slm-02",
      lastPageNumber: 2,
    }),
    shenlunProgress: emptyShenlunProgress(),
  });

  assert.equal(summary.nextAction.kind, "method-continue");
  assert.equal(summary.nextAction.href, "/tutorials/shenlun-fangfa/slm-02");
  assert.equal(summary.totalQuestions, 4);
});

test("summary.nextAction 与直接调用 buildShenlunHubNextAction 同源同输出", () => {
  const shenlunTutorial = tutorial();
  const counts = shenlunTutorial.shenlunCounts;
  assert.ok(counts);
  const progress = emptyShenlunProgress();
  const stats = buildShenlunStats(
    {
      paperId: counts.paperId,
      questions: counts.questions,
      referenceGroups: counts.referenceGroups,
    },
    progress,
  );
  const methodTutorial = tutorial({
    tutorialKey: "shenlun-fangfa",
    title: "申论方法论",
    basePath: "/tutorials/shenlun-fangfa",
    defaultPageId: "slm-01",
    totalPages: 17,
    importedPages: 17,
    shenlunCounts: undefined,
  });
  const methodStats = methodTutorialStats();

  const summary = buildShenlunHubSummary({
    shenlunTutorial,
    methodTutorial,
    methodTutorialStats: methodStats,
    shenlunProgress: progress,
  });
  const direct = buildShenlunHubNextAction({
    method: {
      available: true,
      basePath: "/tutorials/shenlun-fangfa",
      totalPages: 17,
      readPages: 17,
      defaultPageId: "slm-01",
      lastPageId: "slm-17",
      lastPageTitle: "结尾、范文拆解与进阶档",
      lastPageNumber: 17,
    },
    shenlun: {
      available: true,
      basePath: "/tutorials/shenlun",
      stats,
      questionOrdinals: { q1: 1, q2: 2, q3: 3, q4: 4 },
    },
  });

  assert.deepEqual(summary.nextAction, direct);
});
