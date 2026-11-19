/**
 * SLX 组：申论学习闭环与体验（M24）
 *
 * 只读纯函数与源码契约：
 *  - 不读写 localStorage、不写库、不发网络；
 *  - 内容未构建时也始终运行；
 *  - 旧 SLN / SLM / SBL / SLH 断言一个不改。
 *
 * 本组当前实现会话 A 的 SLX-01～06。
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  resolveShenlunAnswerLayout,
  resolveShenlunMaterialLocate,
} from "../../apps/web/src/lib/shenlun-answer-layout.ts";
import {
  canRevealShenlunSelfTestAnalysis,
  projectShenlunReview,
  resolveShenlunEvidenceVisibility,
} from "../../apps/web/src/lib/shenlun-review-layout.ts";
import { buildShenlunMethodProgress } from "../../apps/web/src/lib/shenlun-method-progress.ts";
import {
  buildHubErrorBookCopy,
  buildHubMethodSummary,
} from "../../apps/web/src/lib/shenlun-hub-view.ts";
import { buildShenlunBankStats } from "../../apps/web/src/lib/shenlun-bank-stats.ts";
import {
  buildShenlunBankNextAction,
  resolveShenlunBankPhase,
  type ShenlunBankMethodProgress,
} from "../../apps/web/src/lib/shenlun-bank-next-action.ts";
import {
  completePaperSession,
  emptyShenlunPaperSessions,
  formatShenlunPaperElapsed,
  getShenlunPaperSessionCoverage,
  mergeShenlunPaperSessions,
  parseShenlunPaperSessions,
  startPaperSession,
  touchPaperSession,
  type ShenlunPaperQuestionIdentity,
} from "../../apps/web/src/lib/shenlun-paper-session.ts";
import {
  mergeShenlunProgress,
  readShenlunProgressResult,
  type ShenlunProgressV1,
} from "../../apps/web/src/lib/shenlun-learning.ts";
import { SHENLUN_GUIDES } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  selectShenlunCurrentPaperId,
  SHENLUN_COMPLETE_PAPER_IDS,
  buildShenlunTargetPaperContext,
  parseShenlunTargetPaper,
  resolveShenlunPlanHref,
  resolveShenlunTargetPaperWrite,
  serializeShenlunTargetPaper,
  shenlunTargetPaperKey,
} from "../../apps/web/src/lib/shenlun-target-paper.ts";
import {
  buildProvinceHref,
  buildProvinceSwitchHref,
  buildShenlunProvinceOptions,
  buildShenlunProvinceSwitchOptions,
  completePaperIdsOf,
  readShenlunProvince,
  sliceManifestForProvince,
} from "../../apps/web/src/lib/shenlun-province.ts";
import { filterShenlunHubErrorsByPaper } from "../../apps/web/src/lib/shenlun-hub-storage.ts";
import {
  resolveShenlunReferenceLabel,
  resolveShenlunReferenceSourceLabel,
} from "../../apps/web/src/lib/shenlun-reference-label.ts";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
  TutorialReviewCollection,
  TutorialReviewItem,
} from "../../apps/web/src/lib/tutorial-learning.ts";
import type { ShenlunGuidedCatalogView } from "../../apps/web/src/lib/shenlun-guided-learning.ts";
import {
  emptyShenlunProgress,
  type ShenlunAttempt,
} from "../../apps/web/src/lib/shenlun-learning.ts";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
} from "@kg/tutorial";
import type { CheckGroup, CheckResult } from "./types.ts";

const ROOT = process.cwd();

function readText(relative: string): string | null {
  const file = path.join(ROOT, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function result(problems: string[], detail: string, repro: string): CheckResult {
  return problems.length === 0
    ? { ok: true, detail }
    : { ok: false, detail: problems.slice(0, 10).join("；"), repro };
}

const slx01 = (): CheckResult => {
  const problems: string[] = [];
  const narrow = resolveShenlunAnswerLayout({
    containerWidth: 320,
    isEssay: false,
    focusMode: false,
  });
  const medium = resolveShenlunAnswerLayout({
    containerWidth: 520,
    isEssay: false,
    focusMode: false,
  });
  const split = resolveShenlunAnswerLayout({
    containerWidth: 740,
    isEssay: false,
    focusMode: false,
  });
  const wide = resolveShenlunAnswerLayout({
    containerWidth: 900,
    isEssay: false,
    focusMode: false,
  });
  const viewport1024 = resolveShenlunAnswerLayout({
    containerWidth: 704,
    isEssay: false,
    focusMode: false,
  });
  const focus1024 = resolveShenlunAnswerLayout({
    containerWidth: 696,
    isEssay: true,
    focusMode: true,
  });
  const viewport1440 = resolveShenlunAnswerLayout({
    containerWidth: 716,
    isEssay: false,
    focusMode: false,
  });
  const focus1440 = resolveShenlunAnswerLayout({
    containerWidth: 1112,
    isEssay: true,
    focusMode: true,
  });

  if (narrow.columns !== 1 || narrow.statsColumns !== 1) {
    problems.push(
      `320: columns=${narrow.columns} stats=${narrow.statsColumns}，期望 1/1`,
    );
  }
  if (medium.columns !== 1 || medium.statsColumns !== 2) {
    problems.push(
      `520: columns=${medium.columns} stats=${medium.statsColumns}，期望 1/2`,
    );
  }
  if (split.columns !== 2 || split.statsColumns !== 3) {
    problems.push(
      `740: columns=${split.columns} stats=${split.statsColumns}，期望 2/3`,
    );
  }
  if (split.textareaWidth < 340) {
    problems.push(`740 textarea=${split.textareaWidth}，期望 ≥340`);
  }
  if (wide.columns !== 2 || wide.textareaWidth < 400) {
    problems.push(
      `900: columns=${wide.columns} textarea=${wide.textareaWidth}，期望 2/≥400`,
    );
  }
  if (viewport1024.columns !== 1 || viewport1024.textareaWidth < 640) {
    problems.push(
      `1024: columns=${viewport1024.columns} textarea=${viewport1024.textareaWidth}，期望 1/≥640`,
    );
  }
  if (focus1024.columns !== 1 || focus1024.textareaWidth < 640) {
    problems.push(
      `1024 专注: columns=${focus1024.columns} textarea=${focus1024.textareaWidth}，期望 1/≥640`,
    );
  }
  if (viewport1440.columns !== 1 || viewport1440.textareaWidth < 700) {
    problems.push(
      `1440: columns=${viewport1440.columns} textarea=${viewport1440.textareaWidth}，期望 1/≥700`,
    );
  }
  if (focus1440.columns !== 1 || focus1440.textareaWidth < 800) {
    problems.push(
      `1440 专注: columns=${focus1440.columns} textarea=${focus1440.textareaWidth}，期望 1/≥800`,
    );
  }
  if (focus1440.showQuestionPanel || !focus1440.focusMode) {
    problems.push("专注模式未隐藏题干面板");
  }
  if (!focus1440.isEssay || viewport1440.isEssay) {
    problems.push("isEssay 标记未按输入透传");
  }

  const card = readText(
    "apps/web/src/components/tutorial/shenlun-practice-card.tsx",
  );
  if (card === null || !card.includes("resolveShenlunAnswerLayout")) {
    problems.push("ShenlunPracticeCard 未消费 resolveShenlunAnswerLayout");
  }

  return result(
    problems,
    "320/520/740/900 + 1024/1440：columns、statsColumns、textarea 宽度与专注模式正确",
    "npm run verify -- --only=SLX-01",
  );
};

const slx02 = (): CheckResult => {
  const problems: string[] = [];
  const evidence = ["m1-p1", "m1-p2", "m1-p1"];
  const write = resolveShenlunEvidenceVisibility({
    stage: "write",
    evidenceParagraphIds: evidence,
  });
  const review = resolveShenlunEvidenceVisibility({
    stage: "review",
    evidenceParagraphIds: evidence,
  });
  if (write.length !== 0) {
    problems.push(`写作期 evidence=${JSON.stringify(write)}，期望 []`);
  }
  if (review.join(",") !== "m1-p1,m1-p2") {
    problems.push(`复盘期 evidence=${JSON.stringify(review)}，期望去重 2 条`);
  }
  const emptyDraft = resolveShenlunEvidenceVisibility({
    stage: "write",
    evidenceParagraphIds: [],
  });
  if (emptyDraft.length !== 0) problems.push("写作期空输入未返回 []");

  const workspace = readText(
    "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
  );
  if (workspace === null) {
    problems.push("hub-answer-workspace 不可读");
  } else {
    if (!workspace.includes("resolveShenlunEvidenceVisibility")) {
      problems.push("workspace 未消费 evidence 门控函数");
    }
    if (!workspace.includes("onStageChange")) {
      problems.push("workspace 未接收 practice card 的 stage 上报");
    }
  }

  return result(
    problems,
    "写作期 evidence=[]；复盘期去重返回；workspace 已接入门控",
    "npm run verify -- --only=SLX-02",
  );
};

const attempt: ShenlunAttempt = {
  attemptId: "a1",
  questionKey: "jiangsu-a-2025/q1",
  questionHash: "hash",
  rubricVersion: "r1",
  answerText: "UNIQUE-ANSWER-TEXT",
  logicalCharacterCount: 18,
  usedCellCount: 20,
  startedAt: 1,
  submittedAt: 2,
  durationSeconds: 1,
  reviews: {
    p1: { status: "covered", cause: null, note: "", updatedAt: 3 },
    p2: { status: "partial", cause: "material-reading", note: "补充", updatedAt: 3 },
    p3: { status: "missed", cause: "missing-point", note: "", updatedAt: 3 },
  },
  reviewCompletedAt: null,
  mode: "initial",
  targetPointIds: [],
  basedOnAttemptId: null,
  essayReviews: {
    c1: { rating: "needs-work", cause: "structure", note: "改结构", updatedAt: 3 },
    c2: { rating: "strong", cause: null, note: "", updatedAt: 3 },
  },
};

const slx03 = (): CheckResult => {
  const problems: string[] = [];
  const projection = projectShenlunReview({
    attempt,
    points: [{ pointId: "p1" }, { pointId: "p2" }, { pointId: "p3" }, { pointId: "p4" }],
    criteria: [{ criterionId: "c1" }, { criterionId: "c2" }],
  });
  const serialized = JSON.stringify(projection);
  const occurrences = serialized.split("UNIQUE-ANSWER-TEXT").length - 1;
  if (occurrences !== 1) {
    problems.push(`ownAnswer 出现 ${occurrences} 次，期望 1 次`);
  }
  if (projection.ownAnswer !== "UNIQUE-ANSWER-TEXT") {
    problems.push("ownAnswer 不是最新一稿全文");
  }
  if (
    projection.pointRows.some((row) =>
      Object.prototype.hasOwnProperty.call(row, "answerText"),
    )
  ) {
    problems.push("pointRows 仍携带 answerText");
  }
  if (
    projection.summary.covered !== 1 ||
    projection.summary.partial !== 1 ||
    projection.summary.missed !== 1 ||
    projection.summary.needsWork !== 1 ||
    projection.summary.weak !== 3 ||
    projection.summary.reviewed !== 5 ||
    projection.summary.total !== 6
  ) {
    problems.push(`summary=${JSON.stringify(projection.summary)}`);
  }

  const card = readText(
    "apps/web/src/components/tutorial/shenlun-practice-card.tsx",
  );
  if (card === null) {
    problems.push("shenlun-practice-card 不可读");
  } else {
    if (!card.includes("projectShenlunReview")) {
      problems.push("复盘摘要未消费 projectShenlunReview");
    }
    const pointRowStart = card.indexOf("function RubricPointRow");
    const criterionStart = card.indexOf("function EssayCriterionRow");
    const comparisonStart = card.indexOf("function AttemptComparison");
    const pointRowSource =
      pointRowStart >= 0 && criterionStart > pointRowStart
        ? card.slice(pointRowStart, criterionStart)
        : "";
    const criterionSource =
      criterionStart >= 0 && comparisonStart > criterionStart
        ? card.slice(criterionStart, comparisonStart)
        : "";
    if (pointRowSource.includes("attempt.answerText")) {
      problems.push("内容要点行仍渲染 attempt.answerText");
    }
    if (criterionSource.includes("attempt.answerText")) {
      problems.push("篇章维度行仍渲染 attempt.answerText");
    }
    if (!card.includes("data-shenlun-my-answer")) {
      problems.push("缺少「我的答案」卡");
    }
  }

  return result(
    problems,
    "ownAnswer 唯一；pointRows 无全文；摘要 1/1/1/needs-work=1、weak=3、已评 5/6",
    "npm run verify -- --only=SLX-03",
  );
};

const slx04 = (): CheckResult => {
  const problems: string[] = [];
  const drawer = resolveShenlunMaterialLocate({
    drawerAvailable: true,
    paragraphId: "m1-p2",
  });
  const desktop = resolveShenlunMaterialLocate({
    drawerAvailable: false,
    paragraphId: "m2-p1",
  });
  if (drawer.kind !== "open-drawer") {
    problems.push(`mobile kind=${drawer.kind}，期望 open-drawer`);
  }
  if (drawer.targetId !== "shenlun-paragraph-m1-p2") {
    problems.push(`mobile targetId=${drawer.targetId}`);
  }
  if (desktop.kind !== "scroll") {
    problems.push(`desktop kind=${desktop.kind}，期望 scroll`);
  }
  if (desktop.targetId !== "shenlun-paragraph-m2-p1") {
    problems.push(`desktop targetId=${desktop.targetId}`);
  }
  if (drawer.kind === "open-drawer" && drawer.targetId.length === 0) {
    problems.push("open-drawer 没有目标段落");
  }

  const workspace = readText(
    "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
  );
  if (workspace === null || !workspace.includes("resolveShenlunMaterialLocate")) {
    problems.push("workspace 未消费材料定位契约");
  }
  const card = readText(
    "apps/web/src/components/tutorial/shenlun-practice-card.tsx",
  );
  if (card === null || !card.includes("data-shenlun-locate-material")) {
    problems.push("作答卡缺少定位材料回调标记");
  }

  return result(
    problems,
    "移动定位返回 open-drawer + shenlun-paragraph-*；桌面返回 scroll；无裸 # 契约",
    "npm run verify -- --only=SLX-04",
  );
};

function tutorialFixture(): TutorialLearningTutorial {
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
      chapterTitle: index < 5 ? "第一章" : "第二章",
      groupTitle: null,
      blocks: [],
    })),
  };
}

function statsFixture(overrides: Partial<TutorialLearningStats> = {}): TutorialLearningStats {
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

function reviewFixture(): TutorialReviewCollection {
  const pending = [
    reviewItem("shenlun-fangfa", "slm-03-q1"),
    reviewItem("xingshi", "x1"),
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

function guidedFixture(): ShenlunGuidedCatalogView {
  return {
    total: 7,
    available: 7,
    completed: 2,
    inProgress: 1,
    byPageId: {
      "slm-03": "completed",
      "slm-04": "in-progress",
      "slm-06": "available",
    },
    next: null,
  };
}

const slx05 = (): CheckResult => {
  const problems: string[] = [];
  const progress = buildShenlunMethodProgress({
    tutorial: tutorialFixture(),
    stats: statsFixture(),
    guided: guidedFixture(),
    review: reviewFixture(),
    readPageIds: ["slm-01", "slm-02", "slm-03"],
  });
  if (
    progress.read.done !== 3 ||
    progress.read.total !== 17 ||
    progress.selfTest.answered !== 4 ||
    progress.selfTest.total !== 16 ||
    progress.selfTest.wrongLatest !== 1
  ) {
    problems.push(
      `read/selfTest=${JSON.stringify({ read: progress.read, selfTest: progress.selfTest })}`,
    );
  }
  if (
    progress.guided.completed !== 2 ||
    progress.guided.total !== 7 ||
    progress.guided.inProgress !== 1
  ) {
    problems.push(`guided=${JSON.stringify(progress.guided)}`);
  }
  if (progress.review.pending !== 1) {
    problems.push(`review.pending=${progress.review.pending}，期望只算本教程 1`);
  }
  if (progress.continuePage?.pageId !== "slm-03") {
    problems.push(`continuePage=${JSON.stringify(progress.continuePage)}`);
  }
  if (progress.nextUnread?.pageId !== "slm-04") {
    problems.push(`nextUnread=${JSON.stringify(progress.nextUnread)}`);
  }

  const empty = buildShenlunMethodProgress({
    tutorial: tutorialFixture(),
    stats: statsFixture({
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
  if (empty.continuePage !== null || empty.nextUnread?.pageId !== "slm-01") {
    problems.push(
      `0 状态 continue/next=${JSON.stringify({ continuePage: empty.continuePage, nextUnread: empty.nextUnread })}`,
    );
  }
  if (empty.guided.total !== 0 || empty.review.pending !== 0) {
    problems.push("0 状态 guided/review 未归零");
  }

  return result(
    problems,
    "三轴 3/17、4/16、2/7；review 只算本教程；continue=slm-03、next=slm-04；0 状态 next=slm-01",
    "npm run verify -- --only=SLX-05",
  );
};

const slx06 = (): CheckResult => {
  const problems: string[] = [];
  const before = canRevealShenlunSelfTestAnalysis({
    submitted: false,
    tutorialKey: "shenlun-fangfa",
  });
  const after = canRevealShenlunSelfTestAnalysis({
    submitted: true,
    tutorialKey: "shenlun-fangfa",
  });
  const otherBefore = canRevealShenlunSelfTestAnalysis({
    submitted: false,
    tutorialKey: "xingshi",
  });
  if (before !== false) problems.push("方法论未提交却允许看解析");
  if (after !== true) problems.push("方法论提交后仍不允许看解析");
  if (otherBefore !== true) problems.push("其他教程被误伤");

  const card = readText(
    "apps/web/src/components/tutorial/question-card.tsx",
  );
  if (card === null) {
    problems.push("question-card 不可读");
  } else {
    if (!card.includes("canRevealShenlunSelfTestAnalysis")) {
      problems.push("QuestionCard 未消费自测解析门控");
    }
    if (!card.includes("!isMethodSelfTest")) {
      problems.push("QuestionCard 未隐藏排除/批注");
    }
  }

  return result(
    problems,
    "方法论未提交 false / 提交后 true；其他教程不受影响",
    "npm run verify -- --only=SLX-06",
  );
};

export const shenlunExperienceGroup: CheckGroup = {
  prefix: "SLX",
  label: "申论学习闭环与体验",
  checks: [
    {
      id: "SLX-01",
      name: "作答布局纯函数：容器/作文/专注四档",
      run: async () => slx01(),
    },
    {
      id: "SLX-02",
      name: "写作期证据为空，复盘期恢复",
      run: async () => slx02(),
    },
    {
      id: "SLX-03",
      name: "复盘投影：ownAnswer 唯一、要点无全文",
      run: async () => slx03(),
    },
    {
      id: "SLX-04",
      name: "移动材料定位返回 open-drawer",
      run: async () => slx04(),
    },
    {
      id: "SLX-05",
      name: "方法论三轴与 continue/next",
      run: async () => slx05(),
    },
    {
      id: "SLX-06",
      name: "方法论自测提交前不可看解析",
      run: async () => slx06(),
    },
    {
      id: "SLX-07",
      name: "阅读器本页状态包含带做",
      run: async () => slx07(),
    },
    {
      id: "SLX-08",
      name: "Hub 方法论摘要：4 章 + 三轴 + guided",
      run: async () => slx08(),
    },
    {
      id: "SLX-09",
      name: "整卷会话 parse/start/touch/complete 与会话统计",
      run: async () => slx09(),
    },
    {
      id: "SLX-10",
      name: "2026 标签、目标卷与文案契约",
      run: async () => slx10(),
    },
    {
      id: "SLX-11",
      name: "省份切换、切片统计与进度隔离",
      run: async () => slx11(),
    },
    {
      id: "SLX-12",
      name: "跨标签页合并：attempt 不丢、幂等",
      run: async () => slx12(),
    },
    {
      id: "SLX-13",
      name: "坏数据/版本不匹配不返回可写空态",
      run: async () => slx13(),
    },
    {
      id: "SLX-14",
      name: "浙江共享方法页只读、不写江苏数据",
      run: async () => slx14(),
    },
    {
      id: "SLX-15",
      name: "错题本文案用本卷题量，不用全省 28",
      run: async () => slx15(),
    },
  ],
};

const slx07 = (): CheckResult => {
  const problems: string[] = [];
  const guidedPages = new Set(
    SHENLUN_GUIDES.filter((guide) => guide.steps.length > 0).map(
      (guide) => guide.methodPageId,
    ),
  );
  for (const pageId of ["slm-04", "slm-13"]) {
    if (!guidedPages.has(pageId)) {
      problems.push(`${pageId} 没有可带做 guide`);
    }
  }

  const shell = readText("apps/web/src/components/tutorial/reader-shell.tsx");
  if (shell === null) {
    problems.push("reader-shell 不可读");
  } else {
    if (!shell.includes("guided?: PageGuidedStatusInput | null")) {
      problems.push("ReaderShell 未声明 guided 参数");
    }
    if (!shell.includes("guided={guided}")) {
      problems.push("ReaderShell 未把 guided 传给 SectionRail");
    }
  }

  const rail = readText("apps/web/src/components/tutorial/section-rail.tsx");
  if (rail === null) {
    problems.push("section-rail 不可读");
  } else {
    if (!rail.includes("guided?: PageGuidedStatusInput | null")) {
      problems.push("SectionRail 未接收 guided");
    }
    if (!rail.includes("guided={guided}")) {
      problems.push("SectionRail 未把 guided 传给 PageLearningStatus");
    }
  }

  const reader = readText(
    "apps/web/src/components/tutorial/tutorial-reader-page.tsx",
  );
  if (reader === null) {
    problems.push("tutorial-reader-page 不可读");
  } else {
    // M35.2：工具条删除 compact 学习状态，guided 只经 ReaderShell → SectionRail。
    const passed = reader.split("guided={guidedPageStatus}").length - 1;
    if (passed !== 1) {
      problems.push(
        `TutorialReaderPage 给 ${passed} 处传 guidedPageStatus，期望只给 shell 传 1 处`,
      );
    }
  }

  const toolbar = readText(
    "apps/web/src/components/tutorial/reader-toolbar.tsx",
  );
  if (toolbar === null) {
    problems.push("reader-toolbar 不可读");
  } else if (toolbar.includes("PageLearningStatus")) {
    problems.push("工具条仍渲染 PageLearningStatus（M35.2 已删除）");
  }

  const status = readText(
    "apps/web/src/components/tutorial/page-learning-status.tsx",
  );
  if (status === null) {
    problems.push("page-learning-status 不可读");
  } else {
    if (!status.includes("data-shenlun-page-guided-status")) {
      problems.push("PageLearningStatus 缺少带做状态标记");
    }
    if (!status.includes("summary.total === 0 && !guided")) {
      problems.push("PageLearningStatus 仍把只有带做的页面判为无互动");
    }
  }

  return result(
    problems,
    "slm-04/13 有真实 guide；ReaderToolbar 与 ReaderShell→SectionRail→PageLearningStatus 共用 guided",
    "npm run verify -- --only=SLX-07",
  );
};

function hubTutorialFixture(): TutorialLearningTutorial {
  const base = tutorialFixture();
  const chapters = [
    "第一章 材料与审题",
    "第二章 归纳概括",
    "第三章 综合与公文",
    "第四章 大作文",
  ];
  const pages = base.pages.map((page, index) => {
    const number = index + 1;
    const chapterIndex = index < 5 ? 0 : index < 9 ? 1 : index < 14 ? 2 : 3;
    const blocks =
      number === 10
        ? [1, 2, 3, 4].map((item) => ({
            id: `slm-10-q${item}`,
            type: "example-reveal",
            title: `自测 ${item}`,
          }))
        : number === 3
          ? [{ id: "slm-03-q1", type: "example-reveal", title: "自测 1" }]
          : [];
    return {
      ...page,
      chapterTitle: chapters[chapterIndex] ?? "方法论",
      blocks,
    };
  });
  return { ...base, pages, exampleCount: 5 };
}

function hubGuidedFixture(): ShenlunGuidedCatalogView {
  return {
    total: 7,
    available: 7,
    completed: 1,
    inProgress: 1,
    byPageId: {
      "slm-03": "completed",
      "slm-04": "in-progress",
      "slm-06": "available",
      "slm-07": "available",
      "slm-09": "available",
      "slm-13": "available",
      "slm-14": "available",
    },
    next: null,
  };
}

const slx08 = (): CheckResult => {
  const problems: string[] = [];
  const tutorial = hubTutorialFixture();
  const guided = hubGuidedFixture();
  const method = buildShenlunMethodProgress({
    tutorial,
    stats: statsFixture({ answeredExamples: 4, reviewCount: 1 }),
    guided,
    review: reviewFixture(),
    readPageIds: ["slm-01", "slm-02", "slm-03"],
  });
  const summary = buildHubMethodSummary({
    tutorial,
    progress: null,
    method,
    guided,
  });
  if (!summary) {
    return result(["buildHubMethodSummary 返回 null"], "", "npm run verify -- --only=SLX-08");
  }
  if (summary.chapters.length !== 4) {
    problems.push(`chapters=${summary.chapters.length}，期望 4`);
  }
  const chapterPages = summary.chapters.reduce(
    (sum, chapter) => sum + chapter.total,
    0,
  );
  if (chapterPages !== 17) {
    problems.push(`章节页数合计=${chapterPages}，期望 17`);
  }
  if (summary.read.done !== 3 || summary.read.total !== 17) {
    problems.push(`read=${JSON.stringify(summary.read)}`);
  }
  if (summary.selfTest.answered !== 4 || summary.selfTest.total !== 5) {
    problems.push(`selfTest=${JSON.stringify(summary.selfTest)}`);
  }
  if (
    summary.guided.completed !== 1 ||
    summary.guided.total !== 7 ||
    summary.guided.available !== 7
  ) {
    problems.push(`guided=${JSON.stringify(summary.guided)}`);
  }
  const chapterGuided = summary.chapters.reduce(
    (sum, chapter) => sum + chapter.guidedAvailable,
    0,
  );
  if (chapterGuided !== 7) {
    problems.push(`章节可带做合计=${chapterGuided}，期望 7`);
  }

  const hub = readText("apps/web/src/components/shenlun/hub-page.tsx");
  if (hub === null) {
    problems.push("hub-page 不可读");
  } else {
    if (!hub.includes('mode="summary"')) {
      problems.push("Hub 未使用方法论 summary 模式");
    }
    if (!hub.includes("guidedByPageId={guided?.byPageId}")) {
      problems.push("Hub 未把 guidedByPageId 传给方法论摘要");
    }
  }
  const grid = readText(
    "apps/web/src/components/shenlun-hub/hub-method-grid.tsx",
  );
  if (grid === null) {
    problems.push("hub-method-grid 不可读");
  } else {
    const start = grid.indexOf('if (mode === "summary")');
    const end = grid.indexOf("const sections = buildHubMethodSections");
    const summarySource =
      start >= 0 && end > start ? grid.slice(start, end) : "";
    if (!summarySource.includes("data-hub-method-summary")) {
      problems.push("summary 模式缺少 data-hub-method-summary");
    }
    if (summarySource.includes("${tutorial.basePath}/${page.pageId}")) {
      problems.push("summary 模式仍渲染 17 个页面链接");
    }
  }

  return result(
    problems,
    "4 章摘要 + 阅读 3/17 + 自测 4/5 + 带做 1/7（可带做 7）；summary 不渲染页面链接",
    "npm run verify -- --only=SLX-08",
  );
};

function paperQuestion(
  questionKey: string,
  ordinal: number,
): ShenlunBankManifestQuestion {
  return {
    questionKey,
    paperId: "test-paper",
    province: "jiangsu-a",
    year: 2025,
    questionType: ordinal === 4 ? "综合写作" : "归纳概括",
    ordinal,
    title: "TEST 题",
    questionHash: "hash",
    rubricVersion: "r1",
    pointIds: [`q${ordinal}-p1`],
    criterionIds: ordinal === 4 ? ["c1"] : [],
    referenceCount: 2,
    materialIds: ["m1"],
    maxScore: ordinal === 4 ? 40 : 20,
    wordLimitLabel: "不超过250字",
    promptChars: 10,
    answerChars: 10,
    answerNoteChars: 0,
    evidenceCount: 0,
  };
}

function paperManifest(): ShenlunBankManifest {
  const questions = [1, 2, 3, 4].map((ordinal) =>
    paperQuestion(`test-paper/q${ordinal}`, ordinal),
  );
  return {
    schemaVersion: 1,
    builtAt: "2026-11-06T00:00:00.000Z",
    sourceHash: "test",
    counts: {
      papers: 1,
      questions: 4,
      completePapers: 1,
      partialPapers: 0,
      byQuestionType: {},
      byYear: { "2025": 4 },
      evidence: { total: 0, hits: 0, rate: 0 },
      byProvince: {
        "jiangsu-a": {
          papers: 1,
          questions: 4,
          completePapers: 1,
          partialPapers: 0,
          byQuestionType: {},
          byYear: { "2025": 4 },
          evidence: { total: 0, hits: 0, rate: 0 },
        },
        "zhejiang-a": {
          papers: 0,
          questions: 0,
          completePapers: 0,
          partialPapers: 0,
          byQuestionType: {},
          byYear: {},
          evidence: { total: 0, hits: 0, rate: 0 },
        },
      },
    },
    papers: [
      {
        paperId: "test-paper",
        province: "jiangsu-a",
        year: 2025,
        title: "TEST 完整卷",
        complete: true,
        missingQuestionIds: [],
        questionKeys: questions.map((question) => question.questionKey),
        materialCount: 1,
      },
    ],
    questions,
  };
}

const paperMethod: ShenlunBankMethodProgress = {
  available: true,
  totalPages: 17,
  readPages: 17,
  basePath: "/shenlun/method",
  defaultPageId: "slm-01",
  lastPageId: "slm-17",
  lastPageNumber: 17,
};

const paperQuestions: ShenlunPaperQuestionIdentity[] = [1, 2, 3, 4].map(
  (ordinal) => ({
    questionKey: `test-paper/q${ordinal}`,
    questionHash: "hash",
    rubricVersion: "r1",
  }),
);

const slx09 = (): CheckResult => {
  const problems: string[] = [];

  const empty = emptyShenlunPaperSessions();
  const started = startPaperSession(empty, "test-paper", 1000);
  if (
    started.active["test-paper"]?.sessionId !== "test-paper-1000" ||
    started.active["test-paper"]?.lastQuestionId !== null
  ) {
    problems.push("startPaperSession 未写入新会话");
  }
  const touched = touchPaperSession(started, "test-paper", "q2");
  if (touched.active["test-paper"]?.lastQuestionId !== "q2") {
    problems.push("touchPaperSession 未更新 lastQuestionId");
  }
  if (touchPaperSession(touched, "missing", "q1") !== touched) {
    problems.push("touchPaperSession 在无 active 时创建了会话");
  }
  const completed = completePaperSession(touched, "test-paper", 5000);
  if (
    completed.active["test-paper"] !== undefined ||
    completed.completed["test-paper"]?.startedAt !== 1000 ||
    completed.completed["test-paper"]?.completedAt !== 5000
  ) {
    problems.push("completePaperSession 未正确迁移 active → completed");
  }
  if (completePaperSession(completed, "test-paper", 6000) !== completed) {
    problems.push("重复完成不是 no-op");
  }

  const bad = parseShenlunPaperSessions(
    JSON.stringify({
      schemaVersion: 1,
      active: {
        ok: {
          sessionId: "s-1",
          paperId: "p-1",
          startedAt: 100,
          lastQuestionId: null,
        },
        bad: {
          sessionId: "",
          paperId: "p-2",
          startedAt: 100,
        },
      },
      completed: {
        badTime: {
          sessionId: "s-3",
          paperId: "p-3",
          startedAt: 300,
          completedAt: 200,
        },
      },
    }),
  );
  if (
    Object.keys(bad.active).length !== 1 ||
    Object.keys(bad.completed).length !== 0
  ) {
    problems.push("坏整卷会话未逐条丢弃");
  }
  if (
    Object.keys(parseShenlunPaperSessions("{bad").active).length !== 0 ||
    Object.keys(parseShenlunPaperSessions(null).active).length !== 0
  ) {
    problems.push("坏 JSON/null 未回退空态");
  }

  const progress = emptyShenlunProgress();
  progress.attempts["test-paper/q1"] = [
    {
      ...attempt,
      questionKey: "test-paper/q1",
      questionHash: "hash",
      rubricVersion: "r1",
      submittedAt: 900,
    },
  ];
  progress.attempts["test-paper/q2"] = [
    {
      ...attempt,
      questionKey: "test-paper/q2",
      questionHash: "hash",
      rubricVersion: "r1",
      submittedAt: 1500,
    },
  ];
  progress.attempts["test-paper/q3"] = [
    {
      ...attempt,
      questionKey: "test-paper/q3",
      questionHash: "old-hash",
      rubricVersion: "r1",
      submittedAt: 1600,
    },
  ];
  const coverage = getShenlunPaperSessionCoverage({
    sessions: started,
    paperId: "test-paper",
    questions: paperQuestions,
    progress,
  });
  if (
    coverage.covered !== 1 ||
    coverage.coveredQuestionKeys[0] !== "test-paper/q2" ||
    coverage.nextQuestionId !== "q1"
  ) {
    problems.push(`coverage=${JSON.stringify(coverage)}，期望只算 q2`);
  }
  if (formatShenlunPaperElapsed(1000, 61_000) !== "01:00") {
    problems.push("整卷计时格式不正确");
  }

  const manifest = paperManifest();
  const stats = buildShenlunBankStats(
    manifest,
    progress,
    completed,
  );
  if (stats.byPaper["test-paper"]?.answered !== 2) {
    problems.push("byPaper 未按题目覆盖计数");
  }
  if (stats.paperSessions.completedCount !== 1) {
    problems.push("paperSessions.completedCount 未独立计数");
  }
  if (stats.byType["归纳概括"].answered !== 2) {
    problems.push("byType 未计入整卷题覆盖");
  }

  const active = startPaperSession(empty, "test-paper", 2000);
  const activeStats = buildShenlunBankStats(
    manifest,
    emptyShenlunProgress(),
    active,
  );
  const continueAction = buildShenlunBankNextAction({
    manifest,
    stats: activeStats,
    method: paperMethod,
    paper: {
      activePaperId: "test-paper",
      activeQuestionId: "q1",
      activeCovered: 0,
      activeTotal: 4,
    },
  });
  if (
    continueAction.kind !== "paper-continue" ||
    continueAction.href !== "/shenlun/papers/test-paper"
  ) {
    problems.push(`active paper 分支=${JSON.stringify(continueAction)}`);
  }
  if (resolveShenlunBankPhase(continueAction.kind) !== "paper") {
    problems.push("paper-continue 未派生 paper 阶段");
  }

  const zeroStats = buildShenlunBankStats(
    manifest,
    emptyShenlunProgress(),
    empty,
  );
  const startAction = buildShenlunBankNextAction({
    manifest,
    stats: zeroStats,
    method: paperMethod,
    paper: {
      activePaperId: null,
      activeQuestionId: null,
      activeCovered: 0,
      activeTotal: 0,
    },
  });
  if (startAction.kind !== "paper-start") {
    problems.push(`无会话分支=${startAction.kind}，期望 paper-start`);
  }
  const legacy = buildShenlunBankNextAction({
    manifest,
    stats: zeroStats,
    method: paperMethod,
  });
  if (legacy.kind !== "shenlun-start") {
    problems.push(`不传 paper 未退回旧行为：${legacy.kind}`);
  }

  const hub = readText("apps/web/src/components/shenlun/hub-page.tsx");
  const bank = readText("apps/web/src/components/shenlun/bank-page.tsx");
  if (hub === null || bank === null) {
    problems.push("Hub/bank 源码不可读");
  } else {
    if (!hub.includes("题型覆盖（整卷题也计入）")) {
      problems.push("Hub 缺少题型覆盖文案");
    }
    if (!hub.includes("整卷会话完成")) {
      problems.push("Hub 缺少整卷会话完成文案");
    }
    if (`${hub}\n${bank}`.includes("不并入整卷")) {
      problems.push("Hub/bank 仍出现「不并入整卷」");
    }
  }

  return result(
    problems,
    "parse/start/touch/complete/坏数据/重复完成；覆盖只算当前版本；stats 覆盖与会话分离；active paper 优先",
    "npm run verify -- --only=SLX-09",
  );
};


const slx10 = (): CheckResult => {
  const problems: string[] = [];
  const manifestText = readText("content/shenlun/bank/manifest.json");
  if (manifestText === null) {
    return result(["题库 manifest 不可读"], "", "npm run shenlun:bank:build");
  }
  const manifest = JSON.parse(manifestText) as {
    papers: Array<{ paperId: string; complete: boolean; province: string }>;
    questions: Array<{
      questionKey: string;
      year: number;
      answerOrigin?: string;
    }>;
  };
  const sorted = (ids: string[]): string[] => [...ids].sort();
  const completePapers = manifest.papers.filter((paper) => paper.complete);
  const completeIds = sorted(completePapers.map((paper) => paper.paperId));
  const jiangsuComplete = sorted(
    completePapers
      .filter((paper) => paper.province === "jiangsu-a")
      .map((paper) => paper.paperId),
  );
  const zhejiangComplete = sorted(
    completePapers
      .filter((paper) => paper.province === "zhejiang-a")
      .map((paper) => paper.paperId),
  );
  if (
    JSON.stringify(jiangsuComplete) !==
    JSON.stringify(sorted([...SHENLUN_COMPLETE_PAPER_IDS]))
  ) {
    problems.push(
      `江苏完整卷与既有 5 套不一致：${jiangsuComplete.join(",")}`,
    );
  }
  const expectedZhejiang = sorted([
    "zhejiang-a-2026",
    "zhejiang-a-2025",
    "zhejiang-a-2024",
    "zhejiang-a-2023",
    "zhejiang-a-2021",
  ]);
  if (JSON.stringify(zhejiangComplete) !== JSON.stringify(expectedZhejiang)) {
    problems.push(
      `浙江完整卷与预期 5 套不一致：${zhejiangComplete.join(",")}`,
    );
  }
  if (jiangsuComplete.length !== 5 || zhejiangComplete.length !== 5) {
    problems.push(
      `完整卷数量应为 5+5，实际 ${jiangsuComplete.length}+${zhejiangComplete.length}`,
    );
  }
  if (new Set(completeIds).size !== completeIds.length) {
    problems.push(`完整卷 paperId 有重复：${completeIds.join(",")}`);
  }
  const union = sorted([...jiangsuComplete, ...zhejiangComplete]);
  if (JSON.stringify(union) !== JSON.stringify(completeIds)) {
    problems.push(
      `两省完整卷并集 != manifest 全部完整卷：${union.join(",")} vs ${completeIds.join(",")}`,
    );
  }
  const public2026 = manifest.questions.filter(
    (question) =>
      question.year === 2026 && question.answerOrigin === "public-analysis",
  );
  if (public2026.length !== 4) {
    problems.push(`2026 公开解析题=${public2026.length}，期望 4`);
  }
  if (
    manifest.questions.find((question) => question.questionKey === "jiangsu-a-2025/q1")
      ?.answerOrigin !== "fenbi"
  ) {
    problems.push("2025 Q1 answerOrigin 不是 fenbi");
  }

  const labelCases = [
    ["粉笔·小马哥", "小马哥方法·改写"],
    ["粉笔·白鹭", "白鹭方法·改写"],
    ["网络公开解析", "网络公开解析（唐棣）"],
  ] as const;
  for (const [organization, expected] of labelCases) {
    const actual = resolveShenlunReferenceLabel({
      organization,
      year: 2026,
      answerOrigin: "public-analysis",
    });
    if (actual !== expected) {
      problems.push(`2026 标签 ${organization}=${actual}，期望 ${expected}`);
    }
    const old = resolveShenlunReferenceLabel({
      organization,
      year: 2025,
      answerOrigin: "fenbi",
    });
    if (old !== organization) {
      problems.push(`2025 标签被误改：${organization}→${old}`);
    }
  }
  if (
    resolveShenlunReferenceSourceLabel({
      answerOrigin: "public-analysis",
      referenceGroupCount: 2,
      fallback: "粉笔系同源",
    }) !== "公开解析 + 改写参考 · 2 组"
  ) {
    problems.push("公开解析来源说明不正确");
  }

  if (parseShenlunTargetPaper(JSON.stringify({ schemaVersion: 1, paperId: "jiangsu-a-2021" })) !== null) {
    problems.push("部分卷被接受为目标卷");
  }
  if (
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2025",
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
    }) !== "jiangsu-a-2025"
  ) {
    problems.push("currentPaper 未把 active 放第一");
  }
  if (
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: "jiangsu-a-2024",
      targetPaperId: "jiangsu-a-2023",
    }) !== "jiangsu-a-2024"
  ) {
    problems.push("currentPaper 未把 completed 放在 target 前");
  }
  if (
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "jiangsu-a-2023",
    }) !== "jiangsu-a-2023"
  ) {
    problems.push("currentPaper 未使用 target");
  }
  if (
    selectShenlunCurrentPaperId({
      activePaperId: null,
      completedPaperId: null,
      targetPaperId: "jiangsu-a-2021",
    }) !== "jiangsu-a-2026"
  ) {
    problems.push("坏 target 未回退 2026");
  }
  if (
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q2", "jiangsu-a-2026") !==
    "/shenlun/q/jiangsu-a-2026/q2"
  ) {
    problems.push("计划第 4 周未跟随目标卷");
  }

  const hub = readText("apps/web/src/components/shenlun/hub-page.tsx");
  const reviewPage = readText(
    "apps/web/src/components/shenlun/review-page.tsx",
  );
  const bank = readText("apps/web/src/components/shenlun/bank-page.tsx");
  const method = readText("apps/web/src/components/shenlun/method-catalog.tsx");
  const reviewCenter = readText(
    "apps/web/src/components/tutorial/review-center.tsx",
  );
  const tutorialHome = readText(
    "apps/web/src/components/tutorial/tutorial-home.tsx",
  );
  const plan = readText(
    "apps/web/src/components/shenlun/shenlun-plan-checklist.tsx",
  );
  const errorBook = readText(
    "apps/web/src/components/shenlun-hub/hub-error-book.tsx",
  );
  const workspace = readText(
    "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
  );
  const questionList = readText(
    "apps/web/src/components/shenlun/hub-question-list.tsx",
  );
  const readerPage = readText(
    "apps/web/src/components/tutorial/tutorial-reader-page.tsx",
  );
  const readerShell = readText(
    "apps/web/src/components/tutorial/reader-shell.tsx",
  );

  for (const [label, source] of [
    ["hub-page", hub],
    ["review-page", reviewPage],
    ["bank-page", bank],
    ["method-catalog", method],
    ["review-center", reviewCenter],
    ["tutorial-home", tutorialHome],
    ["shenlun-plan-checklist", plan],
    ["hub-error-book", errorBook],
    ["hub-answer-workspace", workspace],
    ["hub-question-list", questionList],
    ["tutorial-reader-page", readerPage],
    ["reader-shell", readerShell],
  ] as const) {
    if (source === null) problems.push(`${label} 不可读`);
  }

  if (method === null || !method.includes("/tutorials/review?tutorial=shenlun-fangfa")) {
    problems.push("方法论目录缺少复习入口");
  }
  if (reviewCenter === null || !reviewCenter.includes("initialTutorial")) {
    problems.push("ReviewCenter 未支持 tutorial 初始筛选");
  }
  if (tutorialHome === null || !tutorialHome.includes("fullReview")) {
    problems.push("/tutorials 复习汇总未使用全量 catalog");
  }
  if (hub === null || !hub.includes("selectShenlunCurrentPaperId")) {
    problems.push("Hub 未使用 currentPaper 链");
  }
  if (hub !== null && hub.includes("整卷 10 套")) {
    problems.push("Hub footer 仍写「整卷 10 套」");
  }
  const jiangsuErrorCopy = buildHubErrorBookCopy({
    paperYear: 2025,
    paperLabel: "江苏 A",
    totalQuestions: 4,
    errorCodeRange: "A–H",
    entryAvailable: true,
    methodAvailable: true,
  });
  if (
    jiangsuErrorCopy.title !== "2025 卷 A–H 错因记录" ||
    jiangsuErrorCopy.subtitle !==
      "非跨卷 · 只覆盖 2025 江苏 A 卷 4 题，不冒充全省题库" ||
    jiangsuErrorCopy.footer !==
      "错题只作本机人工训练记录，只覆盖 2025 江苏 A 卷 4 题；不进入行测错题本，不计算正确率或预测分。"
  ) {
    problems.push("江苏错题本默认文案被改动");
  }
  const zhejiangErrorCopy = buildHubErrorBookCopy({
    paperYear: 2026,
    paperLabel: "浙江 A",
    totalQuestions: 15,
    errorCodeRange: null,
    entryAvailable: false,
    methodAvailable: true,
  });
  if (
    zhejiangErrorCopy.title.includes("A–H") ||
    !zhejiangErrorCopy.subtitle.includes("2026 浙江 A")
  ) {
    problems.push("浙江错题本文案伪造 A–H 或省份");
  }
  if (
    errorBook === null ||
    !errorBook.includes("buildHubErrorBookCopy") ||
    !errorBook.includes("paperYear") ||
    !errorBook.includes("entryAvailable")
  ) {
    problems.push("错题本未按当前卷/省份参数化");
  }
  if (
    hub === null ||
    !hub.includes("filterShenlunHubErrorsByPaper") ||
    reviewPage === null ||
    !reviewPage.includes("errorCodeRange") ||
    !reviewPage.includes("entryAvailable")
  ) {
    problems.push("Hub/复盘页错题本未按 paperId 隔离或未传省份参数");
  }
  if (bank === null || !bank.includes("aria-current")) {
    problems.push("bank 筛选 chip 缺少 aria-current");
  }
  if (plan === null || !plan.includes("resolveShenlunPlanHref")) {
    problems.push("计划未跟随目标卷");
  }
  if (
    readerPage === null ||
    !readerPage.includes("compactOutline={compactOutline}") ||
    !readerPage.includes("const compactOutline = isShenlunMethod")
  ) {
    problems.push("1024 目录收起未限定 shenlun-fangfa");
  }
  if (readerShell === null || !readerShell.includes("compactOutline = false")) {
    problems.push("ReaderShell 的 compactOutline 未默认关闭");
  }
  if (
    workspace === null ||
    !workspace.includes("referenceYear={year}") ||
    !workspace.includes("answerOrigin={source.answerOrigin}")
  ) {
    problems.push("单题页未传 2026 显示映射参数");
  }
  if (questionList === null || !questionList.includes("data-shenlun-answer-origin")) {
    problems.push("bank 列表缺少公开解析 chip");
  }

  return result(
    problems,
    "完整卷 target 校验 + currentPaper 链 + 2026 显示映射 + 公开解析 chip + 复习入口 + 1024 仅方法论目录收起",
    "npm run verify -- --only=SLX-10",
  );
};


// ---------------------------------------------------------------------------
// SLX-11：省份切换、切片统计与进度隔离（M31）
// ---------------------------------------------------------------------------

const slx11 = (): CheckResult => {
  const problems: string[] = [];
  const manifestText = readText("content/shenlun/bank/manifest.json");
  if (manifestText === null) {
    return result(["题库 manifest 不可读"], "", "npm run shenlun:bank:build");
  }
  const full = JSON.parse(manifestText) as ShenlunBankManifest;
  const jiangsu = sliceManifestForProvince(full, "jiangsu-a");
  const zhejiang = sliceManifestForProvince(full, "zhejiang-a");

  // 1. URL 解析与旧链接
  if (
    readShenlunProvince(undefined) !== "jiangsu-a" ||
    readShenlunProvince(null) !== "jiangsu-a" ||
    readShenlunProvince("") !== "jiangsu-a" ||
    readShenlunProvince("beijing-a") !== "jiangsu-a" ||
    readShenlunProvince(["zhejiang-a"]) !== "jiangsu-a" ||
    readShenlunProvince(["zhejiang-a", "jiangsu-a"]) !== "jiangsu-a" ||
    readShenlunProvince("zhejiang-a") !== "zhejiang-a"
  ) {
    problems.push("province 解析未按默认/非法/数组回退江苏");
  }
  if (buildProvinceHref("/shenlun/bank", "jiangsu-a") !== "/shenlun/bank") {
    problems.push("江苏无参链接被改动");
  }

  // 2. 切省链接：目标省不存在的 year / type 必须丢弃
  const switchHref = buildProvinceSwitchHref(
    full,
    "/shenlun/bank",
    "zhejiang-a",
    { type: "提出对策", year: 2022 },
  );
  if (switchHref !== "/shenlun/bank?province=zhejiang-a") {
    problems.push(`江苏 2022/提出对策 切浙江得到 ${switchHref}`);
  }
  const keepHref = buildProvinceSwitchHref(
    full,
    "/shenlun/bank",
    "zhejiang-a",
    { type: "公文写作", year: 2026 },
  );
  if (
    keepHref !==
    "/shenlun/bank?province=zhejiang-a&type=%E5%85%AC%E6%96%87%E5%86%99%E4%BD%9C&year=2026"
  ) {
    problems.push(`浙江保留合法 type/year 失败：${keepHref}`);
  }
  const options = buildShenlunProvinceSwitchOptions(
    full,
    "jiangsu-a",
    "/shenlun/bank",
    { year: 2022 },
  );
  if (
    options.find((option) => option.province === "zhejiang-a")?.href !==
    "/shenlun/bank?province=zhejiang-a"
  ) {
    problems.push("切省选项未裁剪目标省 year");
  }

  // 3. 两省切片计数 / 年份 / 题型 / 完整卷
  if (
    jiangsu.counts.questions !== 28 ||
    jiangsu.counts.papers !== 10 ||
    jiangsu.counts.completePapers !== 5
  ) {
    problems.push(
      `江苏切片=${jiangsu.counts.questions}/${jiangsu.counts.papers}/${jiangsu.counts.completePapers}`,
    );
  }
  if (
    zhejiang.counts.questions !== 15 ||
    zhejiang.counts.papers !== 5 ||
    zhejiang.counts.completePapers !== 5
  ) {
    problems.push(
      `浙江切片=${zhejiang.counts.questions}/${zhejiang.counts.papers}/${zhejiang.counts.completePapers}`,
    );
  }
  const zhejiangYears = [...new Set(zhejiang.papers.map((paper) => paper.year))].sort(
    (a, b) => b - a,
  );
  if (JSON.stringify(zhejiangYears) !== JSON.stringify([2026, 2025, 2024, 2023, 2021])) {
    problems.push(`浙江年份=${zhejiangYears.join(",")}`);
  }
  const zhejiangTypes = zhejiang.counts.byQuestionType;
  for (const [type, expected] of [
    ["归纳概括", 1],
    ["综合分析", 1],
    ["提出对策", 0],
    ["公文写作", 8],
    ["综合写作", 5],
  ] as const) {
    if (zhejiangTypes[type] !== expected) {
      problems.push(`浙江 ${type}=${zhejiangTypes[type]}，期望 ${expected}`);
    }
  }
  if (zhejiang.papers.some((paper) => paper.questionKeys.length !== 3)) {
    problems.push("浙江存在非 3 题卷");
  }
  if (jiangsu.questions.some((q) => q.province !== "jiangsu-a")) {
    problems.push("江苏切片混入他省题");
  }
  if (zhejiang.questions.some((q) => q.province !== "zhejiang-a")) {
    problems.push("浙江切片混入他省题");
  }
  const provinceOptions = buildShenlunProvinceOptions(full);
  if (
    provinceOptions[0]?.questions !== 28 ||
    provinceOptions[0]?.completePapers !== 5 ||
    provinceOptions[1]?.questions !== 15 ||
    provinceOptions[1]?.completePapers !== 5
  ) {
    problems.push("切省选项未显示两省真实题量");
  }

  // 4. 统计隔离：浙江作答 / 会话不改变江苏
  const zhejiangQ1 = zhejiang.questions.find(
    (q) => q.questionKey === "zhejiang-a-2026/q1",
  );
  if (!zhejiangQ1) {
    problems.push("缺少 zhejiang-a-2026/q1");
  } else {
    const progress = emptyShenlunProgress();
    progress.attempts["zhejiang-a-2026/q1"] = [
      {
        ...attempt,
        attemptId: "zj-a1",
        questionKey: "zhejiang-a-2026/q1",
        questionHash: zhejiangQ1.questionHash,
        rubricVersion: zhejiangQ1.rubricVersion,
        submittedAt: 900,
      },
    ];
    const sessions = completePaperSession(
      startPaperSession(emptyShenlunPaperSessions(), "zhejiang-a-2026", 100),
      "zhejiang-a-2026",
      200,
    );
    const zjStats = buildShenlunBankStats(zhejiang, progress, sessions);
    const jsStats = buildShenlunBankStats(jiangsu, progress, sessions);
    if (zjStats.total !== 15 || zjStats.answered !== 1) {
      problems.push(`浙江 stats total/answered=${zjStats.total}/${zjStats.answered}`);
    }
    if (jsStats.total !== 28 || jsStats.answered !== 0) {
      problems.push(`江苏 stats total/answered=${jsStats.total}/${jsStats.answered}`);
    }
    if (zjStats.paperSessions.completedCount !== 1) {
      problems.push("浙江整卷会话未计入浙江 stats");
    }
    if (jsStats.paperSessions.completedCount !== 0) {
      problems.push("浙江整卷会话串入江苏 stats");
    }
    const next = buildShenlunBankNextAction({
      manifest: zhejiang,
      stats: zjStats,
      method: paperMethod,
    });
    if (next.href?.includes("jiangsu-a")) {
      problems.push(`浙江下一步指向江苏：${next.href}`);
    }
    if (next.detail.includes("江苏")) {
      problems.push(`浙江下一步文案含江苏：${next.detail}`);
    }
  }

  // 5. 目标卷按省 key / 上下文 / 坏数据
  const jsContext = buildShenlunTargetPaperContext(full, "jiangsu-a");
  const zjContext = buildShenlunTargetPaperContext(full, "zhejiang-a");
  if (
    JSON.stringify(completePaperIdsOf(full, "jiangsu-a").sort()) !==
    JSON.stringify([...SHENLUN_COMPLETE_PAPER_IDS].sort())
  ) {
    problems.push("江苏目标卷上下文与既有 5 套不一致");
  }
  if (
    JSON.stringify(completePaperIdsOf(full, "zhejiang-a").sort()) !==
    JSON.stringify([
      "zhejiang-a-2021",
      "zhejiang-a-2023",
      "zhejiang-a-2024",
      "zhejiang-a-2025",
      "zhejiang-a-2026",
    ])
  ) {
    problems.push("浙江目标卷上下文与 manifest 不一致");
  }
  if (
    shenlunTargetPaperKey("jiangsu-a") !== "kg:shenlun-hub:v1:target" ||
    shenlunTargetPaperKey("zhejiang-a") !==
      "kg:shenlun-hub:v1:target:zhejiang-a"
  ) {
    problems.push("目标卷存储 key 未按省隔离");
  }
  if (
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("zhejiang-a-2026"),
      jsContext,
    ) !== null ||
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("jiangsu-a-2025"),
      zjContext,
    ) !== null
  ) {
    problems.push("目标卷 parse 接受了他省卷");
  }
  if (
    parseShenlunTargetPaper(
      serializeShenlunTargetPaper("zhejiang-a-2026"),
      zjContext,
    ) !== "zhejiang-a-2026"
  ) {
    problems.push("浙江目标卷 parse 失败");
  }
  if (
    selectShenlunCurrentPaperId({
      activePaperId: "jiangsu-a-2025",
      completedPaperId: null,
      targetPaperId: null,
      context: zjContext,
    }) !== "zhejiang-a-2026"
  ) {
    problems.push("浙江上下文未跳过江苏 active");
  }
  if (
    resolveShenlunTargetPaperWrite("zhejiang-a-2026", jsContext) !== null ||
    resolveShenlunTargetPaperWrite("jiangsu-a-2025", zjContext) !== null
  ) {
    problems.push("目标卷写入未拒绝他省卷");
  }
  const zjWrite = resolveShenlunTargetPaperWrite("zhejiang-a-2026", zjContext);
  if (
    zjWrite?.key !== "kg:shenlun-hub:v1:target:zhejiang-a" ||
    zjWrite?.paperId !== "zhejiang-a-2026"
  ) {
    problems.push("浙江目标卷写入 key 不正确");
  }

  // 6. 计划链接只在江苏上下文映射
  if (
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q4", "zhejiang-a-2026") !==
    "/shenlun/q/jiangsu-a-2026/q4"
  ) {
    problems.push("浙江 target 被映射成浙江 q4");
  }
  if (
    resolveShenlunPlanHref("/shenlun/q/jiangsu-a-2025/q4", "jiangsu-a-2025") !==
    "/shenlun/q/jiangsu-a-2025/q4"
  ) {
    problems.push("江苏计划第 4 周未跟随目标卷");
  }

  // 7. 错题按 paperId 隔离
  const errorStore = {
    schemaVersion: 1 as const,
    entries: {
      "jiangsu-a-2025/q1/A1": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
      "zhejiang-a-2026/q1/A1": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 2,
        lastAt: 2,
      },
    },
  };
  if (
    Object.keys(
      filterShenlunHubErrorsByPaper(errorStore, "zhejiang-a-2026").entries,
    ).join(",") !== "zhejiang-a-2026/q1/A1"
  ) {
    problems.push("浙江错题本混入江苏记录");
  }

  // 8. 源码契约：路由/组件确实使用省份切片与切省控件
  const sources: Array<[string, string, string[]]> = [
    [
      "shenlun page",
      "apps/web/src/app/(dashboard)/shenlun/page.tsx",
      ["readShenlunProvince", "sliceManifestForProvince"],
    ],
    [
      "bank page",
      "apps/web/src/app/(dashboard)/shenlun/bank/page.tsx",
      ["readShenlunProvince", "buildShenlunProvinceSwitchOptions"],
    ],
    [
      "papers page",
      "apps/web/src/app/(dashboard)/shenlun/papers/page.tsx",
      ["readShenlunProvince", "sliceManifestForProvince"],
    ],
    [
      "hub",
      "apps/web/src/components/shenlun/hub-page.tsx",
      [
        "ShenlunProvinceSwitch",
        "shenlunProvinceDefaultPaperId",
        "filterShenlunHubErrorsByPaper",
        "浙江 4 周计划待补",
      ],
    ],
    [
      "bank component",
      "apps/web/src/components/shenlun/bank-page.tsx",
      ["buildProvinceHref", "ShenlunProvinceSwitch"],
    ],
    [
      "paper overview",
      "apps/web/src/components/shenlun/paper-overview.tsx",
      ["sliceManifestForProvince", "completePaperCount"],
    ],
    [
      "question list",
      "apps/web/src/components/shenlun/hub-question-list.tsx",
      ["SHENLUN_BANK_PROVINCE_META[question.province]"],
    ],
    [
      "answer workspace",
      "apps/web/src/components/shenlun/hub-answer-workspace.tsx",
      ["provinceLabel"],
    ],
    [
      "next action",
      "apps/web/src/lib/shenlun-bank-next-action.ts",
      ["provinceLabel(question.province)", "provinceLabel(paper.province)"],
    ],
    [
      "target hook",
      "apps/web/src/components/shenlun/use-shenlun-target-paper.ts",
      ["state.key === key", "shenlunTargetPaperKey(current.province)"],
    ],
    [
      "target lib",
      "apps/web/src/lib/shenlun-target-paper.ts",
      ["context.province", "resolveShenlunTargetPaperWrite"],
    ],
    [
      "province switch",
      "apps/web/src/components/shenlun/province-switch.tsx",
      ["data-province-option"],
    ],
  ];
  for (const [label, file, needles] of sources) {
    const source = readText(file);
    if (source === null) {
      problems.push(`${label} 不可读`);
      continue;
    }
    for (const needle of needles) {
      if (!source.includes(needle)) {
        problems.push(`${label} 缺少 ${needle}`);
      }
    }
  }
  const nextActionSource = readText(
    "apps/web/src/lib/shenlun-bank-next-action.ts",
  );
  if (nextActionSource?.includes("江苏 A")) {
    problems.push("next-action 仍有写死「江苏 A」");
  }
  const overviewSource = readText(
    "apps/web/src/components/shenlun/paper-overview.tsx",
  );
  if (overviewSource?.includes("4 题齐全")) {
    problems.push("paper-overview 仍写死「4 题齐全」");
  }

  return result(
    problems,
    "province 解析/回退；切省裁剪 type/year；江苏 28/10/5、浙江 15/5/5 且年份题型正确；统计与会话隔离；目标卷按省 key/上下文/写入；计划不生成浙江 q4；错题按 paperId 隔离",
    "npm run verify -- --only=SLX-11",
  );
};

// ---------------------------------------------------------------------------
// SLX-12：跨标签页合并（M62.2）
// ---------------------------------------------------------------------------

function m62Attempt(
  attemptId: string,
  submittedAt: number,
  status: "covered" | "partial" = "partial",
  reviewedAt: number = submittedAt + 100,
): ShenlunAttempt {
  return {
    attemptId,
    questionKey: "TEST-paper/TEST-q1",
    questionHash: "TEST-hash",
    rubricVersion: "TEST-rubric",
    answerText: `TEST ${attemptId}`,
    logicalCharacterCount: 8,
    usedCellCount: 8,
    startedAt: submittedAt - 1_000,
    submittedAt,
    durationSeconds: 1,
    reviews: {
      "TEST-p1": {
        status,
        cause: null,
        note: "",
        updatedAt: reviewedAt,
      },
    },
    reviewCompletedAt: reviewedAt,
  };
}

const slx12 = (): CheckResult => {
  const problems: string[] = [];
  const key = "TEST-paper/TEST-q1";
  const left: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: { [key]: { text: "TEST left", updatedAt: 100 } },
    attempts: { [key]: [m62Attempt("TEST-a1", 2_000)] },
  };
  const right: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: { [key]: { text: "TEST right", updatedAt: 200 } },
    attempts: { [key]: [m62Attempt("TEST-a2", 4_000)] },
  };
  const merged = mergeShenlunProgress(left, right);
  if (merged.attempts[key]?.length !== 2) {
    problems.push(`合并后 attempt ${merged.attempts[key]?.length ?? 0} 条，期望 2`);
  }
  if (merged.drafts[key]?.text !== "TEST right") {
    problems.push("draft 未取 updatedAt 较新者");
  }

  const sameLeft: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: {},
    attempts: { [key]: [m62Attempt("TEST-a1", 2_000, "partial")] },
  };
  const sameRight: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: {},
    attempts: { [key]: [m62Attempt("TEST-a1", 2_000, "covered", 2_500)] },
  };
  const sameMerged = mergeShenlunProgress(sameLeft, sameRight);
  if (sameMerged.attempts[key]?.length !== 1) {
    problems.push("同一 attemptId 被拆成多条");
  }
  if (sameMerged.attempts[key]?.[0]?.reviews["TEST-p1"]?.status !== "covered") {
    problems.push("同一 attempt 的 review 未取 updatedAt 较新者");
  }
  if (
    JSON.stringify(mergeShenlunProgress(merged, merged)) !==
    JSON.stringify(merged)
  ) {
    problems.push("mergeShenlunProgress 不幂等");
  }

  const sessionA = startPaperSession(emptyShenlunPaperSessions(), "TEST-paper", 1_000);
  const sessionB = startPaperSession(emptyShenlunPaperSessions(), "TEST-paper", 2_000);
  const sessionMerged = mergeShenlunPaperSessions(sessionA, sessionB);
  if (sessionMerged.active["TEST-paper"]?.startedAt !== 2_000) {
    problems.push("整卷 active 未取 startedAt 较新者");
  }
  const completed = completePaperSession(sessionMerged, "TEST-paper", 3_000);
  const replayed = mergeShenlunPaperSessions(sessionMerged, completed);
  if (replayed.active["TEST-paper"]) {
    problems.push("已完成卷仍保留旧 active");
  }

  const progressHook = readText(
    "apps/web/src/components/tutorial/use-shenlun-progress.ts",
  );
  if (!progressHook?.includes('addEventListener("storage"')) {
    problems.push("useShenlunProgress 没有 storage 监听");
  }
  if (!progressHook?.includes("mergeShenlunProgress")) {
    problems.push("useShenlunProgress 没有调用 mergeShenlunProgress");
  }
  const bankHook = readText(
    "apps/web/src/components/shenlun/use-shenlun-bank-progress.ts",
  );
  if (!bankHook?.includes("SHENLUN_PROGRESS_EVENT")) {
    problems.push("useShenlunBankProgress 没有同页刷新事件");
  }

  return result(
    problems,
    "两标签页 attempt 并集；同一稿 review 取较新；merge 幂等；整卷 active/completed 取较新；storage 与同页事件已接",
    "npm run verify -- --only=SLX-12",
  );
};

// ---------------------------------------------------------------------------
// SLX-13：坏数据阻断与备份出口（M62.2）
// ---------------------------------------------------------------------------

const slx13 = (): CheckResult => {
  const problems: string[] = [];
  if (readShenlunProgressResult(null).status !== "empty") {
    problems.push("空串未识别为 empty");
  }
  if (readShenlunProgressResult("{").status !== "unreadable") {
    problems.push("坏 JSON 未识别为 unreadable");
  }
  const mismatch = readShenlunProgressResult(
    JSON.stringify({ schemaVersion: 2, attempts: {} }),
  );
  if (mismatch.status !== "version-mismatch") {
    problems.push("版本不匹配未识别");
  }

  const progressHook = readText(
    "apps/web/src/components/tutorial/use-shenlun-progress.ts",
  );
  for (const needle of [
    "SHENLUN_BLOCKED_MESSAGE",
    "blockedRef",
    "resetStorage",
    "removeItem(SHENLUN_STORAGE_KEY)",
  ]) {
    if (!progressHook?.includes(needle)) {
      problems.push(`useShenlunProgress 缺少 ${needle}`);
    }
  }
  const practiceCard = readText(
    "apps/web/src/components/tutorial/shenlun-practice-card.tsx",
  );
  if (!practiceCard?.includes("data-shenlun-storage-blocked")) {
    problems.push("作答卡没有 blocked 警告");
  }
  const backupPanel = readText(
    "apps/web/src/components/shenlun/shenlun-backup-panel.tsx",
  );
  if (!backupPanel?.includes("kg:shenlun:backup:")) {
    problems.push("备份面板导入前没有快照");
  }
  const backupLib = readText("apps/web/src/lib/shenlun-backup.ts");
  if (!backupLib?.includes("occurrences: Math.max")) {
    problems.push("错题备份未按 occurrences 取最大值");
  }

  return result(
    problems,
    "坏 JSON/版本不匹配识别为 blocked；自动保存暂停；作答卡有警告与重置；备份导入前快照且错题不翻倍",
    "npm run verify -- --only=SLX-13",
  );
};

// ---------------------------------------------------------------------------
// SLX-14：浙江共享方法页只读（M62.3）
// ---------------------------------------------------------------------------

const slx14 = (): CheckResult => {
  const problems: string[] = [];
  const errorChecklist = readText(
    "apps/web/src/components/shenlun/shenlun-error-checklist.tsx",
  );
  for (const needle of [
    "useShenlunProvince",
    'province !== "jiangsu-a"',
    "ShenlunMethodPendingCard",
  ]) {
    if (!errorChecklist?.includes(needle)) {
      problems.push(`错题本缺少省份门禁：${needle}`);
    }
  }
  const planChecklist = readText(
    "apps/web/src/components/shenlun/shenlun-plan-checklist.tsx",
  );
  for (const needle of [
    "useShenlunProvince",
    'province !== "jiangsu-a"',
    "ShenlunMethodPendingCard",
  ]) {
    if (!planChecklist?.includes(needle)) {
      problems.push(`4 周计划缺少省份门禁：${needle}`);
    }
  }
  const methodPage = readText(
    "apps/web/src/app/(dashboard)/shenlun/(reader)/method/[pageId]/page.tsx",
  );
  for (const needle of ["readShenlunProvince", "ShenlunProvinceProvider"]) {
    if (!methodPage?.includes(needle)) {
      problems.push(`方法页缺少 ${needle}`);
    }
  }
  const context = readText(
    "apps/web/src/components/shenlun/shenlun-province-context.tsx",
  );
  if (!context?.includes("createContext")) {
    problems.push("缺少省份 context");
  }
  const slm16 = readText("content/shenlun-fangfa/pages/slm-16.json");
  if (!slm16?.includes('"paperId": "jiangsu-a-2025"')) {
    problems.push("slm-16 不再绑定 jiangsu-a-2025，需要同步检查");
  }

  return result(
    problems,
    "slm-16/slm-17 有浙江只读门禁；方法页解析 province 并注入 context；江苏数据不被浙江写入",
    "npm run verify -- --only=SLX-14",
  );
};

// ---------------------------------------------------------------------------
// SLX-15：错题本文案用本卷题量（M62.3）
// ---------------------------------------------------------------------------

const slx15 = (): CheckResult => {
  const problems: string[] = [];
  const copy = buildHubErrorBookCopy({
    paperYear: 2025,
    paperLabel: "江苏 A",
    totalQuestions: 4,
    errorCodeRange: "A–H",
  });
  if (!copy.subtitle.includes("4 题")) {
    problems.push("错题本文案没有使用本卷 4 题");
  }
  if (copy.subtitle.includes("28")) {
    problems.push("错题本文案仍出现全省 28");
  }
  const reviewPage = readText(
    "apps/web/src/components/shenlun/review-page.tsx",
  );
  if (!reviewPage?.includes("totalQuestions={errorPaper?.questionKeys.length")) {
    problems.push("复盘页未传本卷题量");
  }
  if (reviewPage?.includes("totalQuestions={manifest.counts.questions}")) {
    problems.push("复盘页仍传全省题量");
  }
  const view = readText("apps/web/src/lib/shenlun-hub-view.ts");
  if (!view?.includes("不冒充全省题库")) {
    problems.push("错题本文案未改成全省题库口径");
  }

  return result(
    problems,
    "2025 卷错题本文案为「2025 江苏 A 卷 4 题」；不再出现「28 题全量」",
    "npm run verify -- --only=SLX-15",
  );
};
