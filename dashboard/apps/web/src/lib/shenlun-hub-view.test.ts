import test from "node:test";
import assert from "node:assert/strict";
import {
  buildHubErrorBookCopy,
  buildHubErrorView,
  buildHubMethodSections,
  buildHubPaperView,
  buildHubPlanView,
} from "./shenlun-hub-view.ts";
import {
  SHENLUN_PLAN_TOTAL_ITEMS,
  SHENLUN_PLAN_WEEKS,
} from "@kg/tutorial/shenlun-fangfa/checklists";
import {
  emptyShenlunHubErrors,
  emptyShenlunHubPlan,
  confirmShenlunHubErrorRecurrence,
  recordShenlunHubError,
  setShenlunHubPlanItem,
  shenlunHubErrorKey,
} from "./shenlun-hub-storage.ts";
import {
  emptyProgress,
  type ShenlunCatalogQuestionMeta,
  type TutorialLearningTutorial,
  type TutorialProgress,
} from "./tutorial-learning.ts";
import {
  type ShenlunLearningStats,
  type ShenlunQuestionState,
  type ShenlunTrainingStage,
} from "./shenlun-learning.ts";
import type { ShenlunHubSummary } from "./shenlun-hub-next-action.ts";

const QUESTION_META: ShenlunCatalogQuestionMeta[] = [
  {
    questionId: "q1",
    ordinal: 1,
    questionHash: "hash-1",
    rubricVersion: "rubric-1",
    pointIds: ["p1"],
    criterionIds: [],
    referenceCount: 3,
  },
  {
    questionId: "q2",
    ordinal: 2,
    questionHash: "hash-2",
    rubricVersion: "rubric-1",
    pointIds: ["p2"],
    criterionIds: [],
    referenceCount: 3,
  },
  {
    questionId: "q3",
    ordinal: 3,
    questionHash: "hash-3",
    rubricVersion: "rubric-1",
    pointIds: ["p3"],
    criterionIds: [],
    referenceCount: 3,
  },
  {
    questionId: "q4",
    ordinal: 4,
    questionHash: "hash-4",
    rubricVersion: "rubric-2",
    pointIds: ["p4"],
    criterionIds: ["c1", "c2"],
    referenceCount: 2,
  },
];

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
    ...overrides,
  };
}

function methodTutorial(): TutorialLearningTutorial {
  const chapters = ["通用方法", "小题方法", "大作文", "训练闭环"];
  const pages = Array.from({ length: 17 }, (_, index) => ({
    pageId: `slm-${String(index + 1).padStart(2, "0")}`,
    title: `方法第 ${index + 1} 节`,
    pageNumber: index + 1,
    chapterTitle: chapters[index < 5 ? 0 : index < 10 ? 1 : index < 15 ? 2 : 3] ?? null,
    groupTitle: null,
    blocks: [],
  }));
  return tutorial({
    tutorialKey: "shenlun-fangfa",
    title: "申论方法论",
    basePath: "/tutorials/shenlun-fangfa",
    defaultPageId: "slm-01",
    totalPages: 17,
    importedPages: 17,
    pages,
  });
}

function shenlunTutorial(): TutorialLearningTutorial {
  const pages: TutorialLearningTutorial["pages"] = [];
  let number = 1;
  const push = (
    pageId: string,
    title: string,
    chapterTitle: string,
  ): void => {
    pages.push({
      pageId,
      title,
      pageNumber: number,
      chapterTitle,
      groupTitle: null,
      blocks: [],
    });
    number += 1;
  };
  push("c0-p0", "试卷导览", "试卷导览");
  for (let index = 1; index <= 7; index += 1) {
    push(`c1-p${index}`, `资料 ${index}`, "给定资料");
  }
  for (let index = 1; index <= 4; index += 1) {
    push(`m2-p${index}`, `第 ${index} 题 · 方法导入`, "逐题训练");
    push(`c2-p${index}`, `第 ${index} 题`, "逐题训练");
    push(`r2-p${index}`, `第 ${index} 题 · 复盘指引`, "逐题训练");
  }
  push("c3-p0", "全卷复盘", "全卷复盘");

  return tutorial({
    pages,
    shenlunCounts: {
      paperId: "jiangsu-a-2025",
      materialCount: 7,
      questionCount: 4,
      referenceCount: 11,
      referenceGroupCount: 1,
      rubricPointCount: 18,
      referenceGroups: ["fenbi"],
      questions: QUESTION_META,
    },
  });
}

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

function summary(states: ShenlunQuestionState[]): ShenlunHubSummary {
  const stats: ShenlunLearningStats = {
    totalQuestions: 4,
    answeredQuestions: states.filter(
      (state) => state.stage !== "not-started" && state.stage !== "drafting",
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
    referenceCount: 11,
    referenceGroupCount: 1,
    totalPoints: 18,
    lastSubmittedAt: null,
    hasActivity: states.length > 0,
    questionStates: states,
  };
  return {
    methodAvailable: true,
    methodReadPages: 17,
    methodTotalPages: 17,
    shenlunAvailable: true,
    shenlunStats: stats,
    answeredQuestions: stats.answeredQuestions,
    reviewedQuestions: stats.reviewedQuestions,
    pendingReviewPoints: stats.pendingReviewPoints,
    unreviewedPointCount: stats.unreviewedPointCount,
    coveredPointCount: 0,
    reviewedPointCount: 0,
    totalQuestions: 4,
    rubricPointCount: 18,
    criterionCount: 2,
    orphanCount: 0,
    nextAction: {
      kind: "shenlun-retest",
      label: "去闭卷重做",
      detail: "全卷已复盘，挑一题闭卷重做",
      href: "/tutorials/shenlun/c2-p1",
    },
  };
}

test("method：空进度 0/17，部分进度按章统计，17 节全在", () => {
  const sections = buildHubMethodSections(methodTutorial(), emptyProgress());
  assert.equal(sections.length, 4);
  assert.equal(
    sections.reduce((sum, section) => sum + section.pages.length, 0),
    17,
  );
  assert.equal(
    sections.reduce((sum, section) => sum + section.readCount, 0),
    0,
  );

  const progress: TutorialProgress = {
    ...emptyProgress(),
    pages: {
      "slm-01": { readAt: 10, percent: 100 },
      "slm-02": { readAt: 20, percent: 100 },
      "slm-06": { readAt: 30, percent: 100 },
    },
  };
  const partial = buildHubMethodSections(methodTutorial(), progress);
  assert.equal(
    partial.reduce((sum, section) => sum + section.readCount, 0),
    3,
  );
  assert.equal(partial[0]?.readCount, 2);
  assert.equal(partial[1]?.readCount, 1);
  assert.equal(partial[2]?.readCount, 0);
});

test("paper：21 页只把 4 道 c2-pN 算题，8 个支持页不计题", () => {
  const view = buildHubPaperView(
    shenlunTutorial(),
    summary([
      questionState("q1", "reviewed"),
      questionState("q2", "reviewing", { unreviewedPointIds: ["p2", "p3"] }),
      questionState("q3", "ready-to-revise", { weakPointIds: ["p4"] }),
      questionState("q4", "not-started"),
    ]),
    emptyProgress(),
  );

  assert.equal(view.totalPages, 21);
  assert.equal(view.questionCount, 4);
  assert.equal(view.supportPageCount, 8);
  assert.equal(view.sections.length, 4);
  const practice = view.pages.filter((page) => page.kind === "practice");
  assert.equal(practice.length, 4);
  assert.equal(practice[0]?.stage, "reviewed");
  assert.equal(practice[1]?.stage, "reviewing");
  assert.equal(practice[1]?.unreviewedCount, 2);
  assert.equal(practice[2]?.stage, "ready-to-revise");
  assert.equal(practice[2]?.weakCount, 1);

  const questionSection = view.sections.find(
    (section) => section.title === "逐题训练",
  );
  assert.ok(questionSection);
  assert.equal(questionSection.questions.length, 4);
  assert.equal(questionSection.questions[0]?.method?.pageId, "m2-p1");
  assert.equal(questionSection.questions[0]?.practice?.pageId, "c2-p1");
  assert.equal(questionSection.questions[0]?.reviewGuide?.pageId, "r2-p1");
  assert.equal(questionSection.questions[0]?.method?.stage, null);
  assert.equal(questionSection.questions[0]?.reviewGuide?.stage, null);
});

test("paper：空教程返回真实空态，不造假 21 页", () => {
  const view = buildHubPaperView(
    tutorial({ available: false, importedPages: 0, pages: [] }),
    summary([]),
    null,
  );
  assert.equal(view.totalPages, 0);
  assert.equal(view.questionCount, 0);
  assert.deepEqual(view.sections, []);
});

test("errors：最近条目、复发/顽固、按 errorCode 汇总涉及题数", () => {
  let errors = emptyShenlunHubErrors();
  errors = recordShenlunHubError(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1"),
    { errorCode: "A1", cause: "material-reading", note: "漏点" },
    100,
  );
  errors = recordShenlunHubError(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q2", "A1"),
    { errorCode: "A1", note: "又漏" },
    200,
  );
  errors = confirmShenlunHubErrorRecurrence(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q2", "A1"),
    300,
  );
  errors = recordShenlunHubError(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q1", "C4"),
    { errorCode: "C4" },
    400,
  );
  errors = confirmShenlunHubErrorRecurrence(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q1", "C4"),
    500,
  );
  errors = confirmShenlunHubErrorRecurrence(
    errors,
    shenlunHubErrorKey("jiangsu-a-2025", "q1", "C4"),
    600,
  );

  const view = buildHubErrorView(errors, QUESTION_META, 2);
  assert.equal(view.entryCount, 3);
  assert.equal(view.rows.length, 2);
  assert.equal(view.rows[0]?.errorCode, "C4");
  assert.equal(view.rows[0]?.severity, "stubborn");
  assert.equal(view.rows[0]?.questionLabel, "第 1 题");
  assert.equal(view.rows[0]?.occurrences, 3);
  assert.equal(view.rows[0]?.errorLabel, "层次不分明");
  assert.equal(view.recurringCount, 1);
  assert.equal(view.stubbornCount, 1);

  const a1 = view.groups.find((group) => group.errorCode === "A1");
  assert.ok(a1);
  assert.equal(a1.entryCount, 2);
  assert.equal(a1.questionCount, 2);
  assert.equal(a1.totalOccurrences, 3);
  assert.equal(view.codeCount, 2);
});

test("plan：20 项真实计数、取消删除 completedAt、按周汇总", () => {
  let plan = emptyShenlunHubPlan();
  plan = setShenlunHubPlanItem(plan, 1, "slm-02", true, 100);
  plan = setShenlunHubPlanItem(plan, 1, "slm-06", true, 200);
  plan = setShenlunHubPlanItem(plan, 4, "shenlun-q1", true, 300);

  const view = buildHubPlanView(SHENLUN_PLAN_WEEKS, plan);
  assert.equal(view.total, SHENLUN_PLAN_TOTAL_ITEMS);
  assert.equal(view.total, 20);
  assert.equal(view.completed, 3);
  assert.deepEqual(
    view.weeks.map((week) => week.completed),
    [2, 0, 0, 1],
  );
  assert.equal(view.weeks[0]?.items[0]?.completed, true);
  assert.equal(view.weeks[0]?.items[0]?.completedAt, 100);
  assert.equal(view.weeks[3]?.items[0]?.href, "/shenlun/q/jiangsu-a-2025/q1");

  const undone = setShenlunHubPlanItem(plan, 1, "slm-02", false, 400);
  const undoneView = buildHubPlanView(SHENLUN_PLAN_WEEKS, undone);
  assert.equal(undoneView.completed, 2);
  assert.equal(undoneView.weeks[0]?.items[0]?.completed, false);
  assert.equal(undoneView.weeks[0]?.items[0]?.completedAt, null);
});

test("plan：空计划显示 0/20，不伪造完成", () => {
  const view = buildHubPlanView(SHENLUN_PLAN_WEEKS, emptyShenlunHubPlan());
  assert.equal(view.completed, 0);
  assert.equal(view.total, 20);
  assert.equal(
    view.weeks.every((week) => week.completed === 0),
    true,
  );
});

test("empty：无错题时 rows/groups 都为空", () => {
  const view = buildHubErrorView(
    emptyShenlunHubErrors(),
    QUESTION_META,
  );
  assert.equal(view.entryCount, 0);
  assert.equal(view.codeCount, 0);
  assert.deepEqual(view.rows, []);
  assert.deepEqual(view.groups, []);
});

test("全部完成：17/17 已读、4/4 已复盘、20/20 计划完成", () => {
  const progress: TutorialProgress = {
    ...emptyProgress(),
    pages: Object.fromEntries(
      methodTutorial().pages.map((page, index) => [
        page.pageId,
        { readAt: index + 1, percent: 100 },
      ]),
    ),
  };
  const methodSections = buildHubMethodSections(methodTutorial(), progress);
  assert.equal(
    methodSections.reduce((sum, section) => sum + section.readCount, 0),
    17,
  );

  const paper = buildHubPaperView(
    shenlunTutorial(),
    summary([
      questionState("q1", "reviewed"),
      questionState("q2", "reviewed"),
      questionState("q3", "reviewed"),
      questionState("q4", "reviewed"),
    ]),
    progress,
  );
  const practice = paper.pages.filter((page) => page.kind === "practice");
  assert.equal(practice.length, 4);
  assert.equal(
    practice.every((page) => page.stage === "reviewed"),
    true,
  );

  let plan = emptyShenlunHubPlan();
  for (const week of SHENLUN_PLAN_WEEKS) {
    for (const item of week.items) {
      plan = setShenlunHubPlanItem(plan, week.week, item.itemId, true, 1);
    }
  }
  const planView = buildHubPlanView(SHENLUN_PLAN_WEEKS, plan);
  assert.equal(planView.completed, 20);
  assert.equal(planView.completed, planView.total);
});

test("错题本文案：江苏用本卷 4 题，浙江不伪造 A–H", () => {
  assert.deepEqual(
    buildHubErrorBookCopy({
      paperYear: 2025,
      paperLabel: "江苏 A",
      totalQuestions: 4,
      errorCodeRange: "A–H",
      entryAvailable: true,
      methodAvailable: true,
    }),
    {
      title: "2025 卷 A–H 错因记录",
      subtitle: "非跨卷 · 只覆盖 2025 江苏 A 卷 4 题，不冒充全省题库",
      emptyTitle: "还没有 2025 卷 A–H 错因记录",
      emptyDescription:
        "去第 16 节按 A–H 勾选；记录只存本机，不进入行测错题本，也不计算正确率。",
      footer:
        "错题只作本机人工训练记录，只覆盖 2025 江苏 A 卷 4 题；不进入行测错题本，不计算正确率或预测分。",
    },
  );

  const zhejiang = buildHubErrorBookCopy({
    paperYear: 2026,
    paperLabel: "浙江 A",
    totalQuestions: 3,
    errorCodeRange: null,
    entryAvailable: false,
    methodAvailable: true,
  });
  assert.equal(zhejiang.title, "2026 卷错因记录");
  assert.equal(
    zhejiang.subtitle,
    "非跨卷 · 只覆盖 2026 浙江 A 卷 3 题，不冒充全省题库",
  );
  assert.equal(zhejiang.emptyTitle, "还没有 2026 卷错因记录");
  assert.equal(
    zhejiang.emptyDescription,
    "浙江 A 卷错因录入待补；当前只显示本卷记录，不混入其他省份。",
  );
  assert.equal(
    zhejiang.footer,
    "错题只作本机人工训练记录，只覆盖 2026 浙江 A 卷 3 题；不进入行测错题本，不计算正确率或预测分。",
  );
  assert.equal(zhejiang.title.includes("A–H"), false);
});
