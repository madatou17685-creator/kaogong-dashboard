import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShenlunBankNextAction,
  type ShenlunBankMethodProgress,
} from "./shenlun-bank-next-action.ts";
import type { ShenlunBankStats } from "./shenlun-bank-stats.ts";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
} from "@kg/tutorial";
import type { ShenlunQuestionState } from "./shenlun-learning.ts";

function question(
  questionKey: string,
  ordinal: number,
  questionType: ShenlunBankManifestQuestion["questionType"] = "归纳概括",
): ShenlunBankManifestQuestion {
  return {
    questionKey,
    paperId: "test-paper",
    province: "jiangsu-a",
    year: 2025,
    questionType,
    ordinal,
    title: "TEST 题",
    questionHash: `hash-${ordinal}`,
    rubricVersion: "test-1",
    pointIds: [`q${ordinal}-p1`],
    criterionIds: [],
    referenceCount: 2,
    materialIds: ["m1"],
    maxScore: 20,
    wordLimitLabel: "不超过250字",
    promptChars: 10,
    answerChars: 10,
    answerNoteChars: 0,
    evidenceCount: 0,
  };
}

const MANIFEST: ShenlunBankManifest = {
  schemaVersion: 1,
  builtAt: "2026-11-05T00:00:00.000Z",
  sourceHash: "test",
  counts: {
    papers: 1,
    questions: 2,
    completePapers: 1,
    partialPapers: 0,
    byQuestionType: {},
    byYear: { "2025": 2 },
    evidence: { total: 0, hits: 0, rate: 0 },
    byProvince: {
      "jiangsu-a": {
        papers: 1,
        questions: 2,
        completePapers: 1,
        partialPapers: 0,
        byQuestionType: {},
        byYear: { "2025": 2 },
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
      title: "TEST 卷",
      complete: true,
      missingQuestionIds: [],
      questionKeys: ["test-paper/q1", "test-paper/q2"],
      materialCount: 1,
    },
  ],
  questions: [
    question("test-paper/q1", 1),
    question("test-paper/q2", 2, "综合分析"),
  ],
};

function state(
  questionId: string,
  stage: ShenlunQuestionState["stage"],
  questions: Partial<ShenlunQuestionState> = {},
): ShenlunQuestionState {
  return {
    questionId,
    attemptCount: 1,
    latest: null,
    hasDraft: stage === "drafting",
    isCurrentVersion: stage !== "stale" && stage !== "not-started",
    stage,
    unreviewedPointIds: stage === "reviewing" ? ["q1-p1"] : [],
    weakPointIds: stage === "ready-to-revise" ? ["q1-p1"] : [],
    reviewedPointCount: 1,
    coveredPointCount: 1,
    ...questions,
  };
}

function stats(
  states: Record<string, ShenlunQuestionState>,
  byPaper: ShenlunBankStats["byPaper"] = {
    "test-paper": {
      total: 2,
      answered: 0,
      reviewed: 0,
      pending: 0,
      weak: 0,
      complete: true,
      missingQuestionIds: [],
    },
  },
): ShenlunBankStats {
  return {
    total: 2,
    answered: 0,
    reviewed: 0,
    drafting: 0,
    stale: 0,
    pendingReviewPoints: 0,
    unreviewedPointCount: 0,
    coveredPointCount: 0,
    reviewedPointCount: 0,
    byType: {
      归纳概括: { total: 1, answered: 0, reviewed: 0, pending: 0, weak: 0 },
      综合分析: { total: 1, answered: 0, reviewed: 0, pending: 0, weak: 0 },
      提出对策: { total: 0, answered: 0, reviewed: 0, pending: 0, weak: 0 },
      公文写作: { total: 0, answered: 0, reviewed: 0, pending: 0, weak: 0 },
      综合写作: { total: 0, answered: 0, reviewed: 0, pending: 0, weak: 0 },
    },
    byPaper,
    paperSessions: {
      activeCount: 0,
      completedCount: 0,
      activePaperIds: [],
      completedPaperIds: [],
      byPaper: {},
    },
    questionStates: states,
  };
}

const METHOD: ShenlunBankMethodProgress = {
  available: true,
  totalPages: 17,
  readPages: 0,
  basePath: "/shenlun/method",
  defaultPageId: "slm-01",
  lastPageId: null,
  lastPageNumber: null,
};

const METHOD_DONE: ShenlunBankMethodProgress = { ...METHOD, readPages: 17 };

const ANSWERED_TWO = {
  "test-paper": {
    total: 2,
    answered: 2,
    reviewed: 2,
    pending: 0,
    weak: 0,
    complete: true,
    missingQuestionIds: [],
  },
};

function run(
  states: Record<string, ShenlunQuestionState>,
  method = METHOD_DONE,
  byPaper: ShenlunBankStats["byPaper"] = ANSWERED_TWO,
  manifest = MANIFEST,
) {
  return buildShenlunBankNextAction({
    manifest,
    stats: stats(states, byPaper),
    method,
  });
}

test("method-start：方法未开始 → /shenlun/method/slm-01", () => {
  const action = run({}, METHOD);
  assert.equal(action.kind, "method-start");
  assert.equal(action.href, "/shenlun/method/slm-01");
});

test("method-continue：方法读到一半 → 上次页", () => {
  const action = run(
    {},
    { ...METHOD, readPages: 3, lastPageId: "slm-07", lastPageNumber: 7 },
  );
  assert.equal(action.kind, "method-continue");
  assert.equal(action.href, "/shenlun/method/slm-07");
});

test("shenlun-draft：草稿 → 单题作答页", () => {
  const action = run({
    "test-paper/q1": state("q1", "drafting"),
    "test-paper/q2": state("q2", "reviewing"),
  });
  assert.equal(action.kind, "shenlun-draft");
  assert.equal(action.href, "/shenlun/q/test-paper/q1");
});

test("shenlun-review：未自评 → 单题作答页", () => {
  const action = run({
    "test-paper/q1": state("q1", "reviewed"),
    "test-paper/q2": state("q2", "reviewing"),
  });
  assert.equal(action.kind, "shenlun-review");
  assert.equal(action.href, "/shenlun/q/test-paper/q2");
});

test("shenlun-revise：待改进 → 单题作答页", () => {
  const action = run({
    "test-paper/q1": state("q1", "reviewed"),
    "test-paper/q2": state("q2", "ready-to-revise"),
  });
  assert.equal(action.kind, "shenlun-revise");
  assert.equal(action.href, "/shenlun/q/test-paper/q2");
});

test("shenlun-rework：stale → 单题作答页", () => {
  const action = run({
    "test-paper/q1": state("q1", "stale"),
    "test-paper/q2": state("q2", "reviewed"),
  });
  assert.equal(action.kind, "shenlun-rework");
  assert.equal(action.href, "/shenlun/q/test-paper/q1");
});

test("shenlun-start：未做专项 → 第一道未做题", () => {
  const action = run({});
  assert.equal(action.kind, "shenlun-start");
  assert.equal(action.href, "/shenlun/q/test-paper/q1");
});

test("start-paper：完整卷未做 → 整卷概览", () => {
  const action = run(
    {
      "test-paper/q1": state("q1", "reviewed"),
      "test-paper/q2": state("q2", "reviewed"),
    },
    METHOD_DONE,
    {
      "test-paper": {
        total: 2,
        answered: 0,
        reviewed: 0,
        pending: 0,
        weak: 0,
        complete: true,
        missingQuestionIds: [],
      },
    },
  );
  assert.equal(action.kind, "start-paper");
  assert.equal(action.href, "/shenlun/papers/test-paper");
});

test("shenlun-retest：全部复盘 → 闭卷重做", () => {
  const action = run({
    "test-paper/q1": state("q1", "reviewed"),
    "test-paper/q2": state("q2", "reviewed"),
  });
  assert.equal(action.kind, "shenlun-retest");
  assert.equal(action.href, "/shenlun/q/test-paper/q1");
});

test("empty：没有题库 → 空动作", () => {
  const action = run(
    {},
    METHOD_DONE,
    ANSWERED_TWO,
    {
      ...MANIFEST,
      questions: [],
      papers: [],
      counts: { ...MANIFEST.counts, papers: 0, questions: 0 },
    },
  );
  assert.equal(action.kind, "empty");
  assert.equal(action.href, null);
});

function withPaperSessions(
  base: ShenlunBankStats,
  activePaperIds: string[],
  completedPaperIds: string[],
): ShenlunBankStats {
  return {
    ...base,
    paperSessions: {
      activeCount: activePaperIds.length,
      completedCount: completedPaperIds.length,
      activePaperIds,
      completedPaperIds,
      byPaper: {},
    },
  };
}

const PAPER_DONE = {
  activePaperId: null,
  activeQuestionId: null,
  activeCovered: 0,
  activeTotal: 4,
};

test("paper-continue：active paper 优先于草稿/方法", () => {
  const base = stats({ "test-paper/q1": state("q1", "drafting") });
  const action = buildShenlunBankNextAction({
    manifest: MANIFEST,
    stats: withPaperSessions(base, ["test-paper"], []),
    method: METHOD_DONE,
    paper: { ...PAPER_DONE, activePaperId: "test-paper", activeCovered: 1 },
  });
  assert.equal(action.kind, "paper-continue");
  assert.equal(action.href, "/shenlun/papers/test-paper");
  assert.equal(action.detail.includes("1/4"), true);
});

test("paper-start：方法完成、没有整卷会话 → 第一套完整卷", () => {
  const action = buildShenlunBankNextAction({
    manifest: MANIFEST,
    stats: withPaperSessions(stats({}), [], []),
    method: METHOD_DONE,
    paper: PAPER_DONE,
  });
  assert.equal(action.kind, "paper-start");
  assert.equal(action.href, "/shenlun/papers/test-paper");
  assert.equal(action.label, "开始第 1 套整卷");
});

test("paper-start：下一套整卷优先目标卷", () => {
  const targetManifest: ShenlunBankManifest = {
    ...MANIFEST,
    papers: [
      ...MANIFEST.papers,
      {
        paperId: "target-paper",
        province: "jiangsu-a",
        year: 2026,
        title: "TARGET 卷",
        complete: true,
        missingQuestionIds: [],
        questionKeys: ["target-paper/q1"],
        materialCount: 1,
      },
    ],
    questions: [
      ...MANIFEST.questions,
      {
        ...question("target-paper/q1", 1),
        paperId: "target-paper",
      },
    ],
  };
  const base = stats(
    {},
    {
      "test-paper": {
        total: 2,
        answered: 4,
        reviewed: 4,
        pending: 0,
        weak: 0,
        complete: true,
        missingQuestionIds: [],
      },
      "target-paper": {
        total: 1,
        answered: 0,
        reviewed: 0,
        pending: 0,
        weak: 0,
        complete: true,
        missingQuestionIds: [],
      },
    },
  );
  const action = buildShenlunBankNextAction({
    manifest: targetManifest,
    stats: withPaperSessions(base, [], ["test-paper"]),
    method: METHOD_DONE,
    paper: PAPER_DONE,
    targetPaperId: "target-paper",
  });
  assert.equal(action.kind, "paper-start");
  assert.equal(action.href, "/shenlun/papers/target-paper");
});

test("method-selftest：完成过整卷但自测未答完 → 自测优先于下一套", () => {
  const action = buildShenlunBankNextAction({
    manifest: MANIFEST,
    stats: withPaperSessions(stats({}), [], ["test-paper"]),
    method: {
      ...METHOD_DONE,
      selfTest: { answered: 3, total: 16, pageId: "slm-10", pageNumber: 10 },
    },
    paper: PAPER_DONE,
  });
  assert.equal(action.kind, "method-selftest");
  assert.equal(action.href, "/shenlun/method/slm-10");
  assert.equal(action.detail.includes("第 10 节自测"), true);
});

test("coverage-start：整卷与自测都完成、题型覆盖未满 → 题库", () => {
  const base = stats({});
  const action = buildShenlunBankNextAction({
    manifest: MANIFEST,
    stats: withPaperSessions(base, [], ["test-paper"]),
    method: {
      ...METHOD_DONE,
      selfTest: { answered: 16, total: 16, pageId: "slm-10" },
    },
    paper: PAPER_DONE,
  });
  assert.equal(action.kind, "coverage-start");
  assert.equal(action.href, "/shenlun/bank");
});

test("浙江切片：推荐题目与文案只来自浙江，不跨省", () => {
  const zhejiangQuestion: ShenlunBankManifestQuestion = {
    ...question("zhejiang-a-2026/q1", 1),
    paperId: "zhejiang-a-2026",
    province: "zhejiang-a",
    year: 2026,
  };
  const zhejiangManifest: ShenlunBankManifest = {
    ...MANIFEST,
    counts: {
      ...MANIFEST.counts,
      papers: 1,
      questions: 1,
      completePapers: 1,
      partialPapers: 0,
      byYear: { "2026": 1 },
      byProvince: {
        "jiangsu-a": MANIFEST.counts.byProvince["jiangsu-a"]!,
        "zhejiang-a": {
          papers: 1,
          questions: 1,
          completePapers: 1,
          partialPapers: 0,
          byQuestionType: {},
          byYear: { "2026": 1 },
          evidence: { total: 0, hits: 0, rate: 0 },
        },
      },
    },
    papers: [
      {
        paperId: "zhejiang-a-2026",
        province: "zhejiang-a",
        year: 2026,
        title: "2026 浙江 A 卷",
        complete: true,
        missingQuestionIds: [],
        questionKeys: ["zhejiang-a-2026/q1"],
        materialCount: 1,
      },
    ],
    questions: [zhejiangQuestion],
  };
  const action = buildShenlunBankNextAction({
    manifest: zhejiangManifest,
    stats: stats({}),
    method: METHOD_DONE,
  });
  assert.equal(action.kind, "shenlun-start");
  assert.equal(action.href, "/shenlun/q/zhejiang-a-2026/q1");
  assert.equal(action.detail.includes("2026 浙江 A"), true);
  assert.equal(action.detail.includes("江苏 A"), false);
});
