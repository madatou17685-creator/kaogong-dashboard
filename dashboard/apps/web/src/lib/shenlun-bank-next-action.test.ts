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
  },
  papers: [
    {
      paperId: "test-paper",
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
