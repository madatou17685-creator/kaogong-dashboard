import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyShenlunProgress,
  type ShenlunAttempt,
  type ShenlunProgressV1,
} from "./shenlun-learning.ts";
import { buildShenlunBankStats } from "./shenlun-bank-stats.ts";
import { buildShenlunReviewView } from "./shenlun-review-view.ts";
import { buildShenlunDailyPlan } from "./shenlun-daily-plan.ts";
import {
  filterShenlunBankQuestions,
  pickShenlunBankNextQuestion,
} from "./shenlun-bank-filter.ts";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
} from "@kg/tutorial";

function question(
  questionKey: string,
  overrides: Partial<ShenlunBankManifestQuestion> = {},
): ShenlunBankManifestQuestion {
  const questionId = questionKey.split("/")[1] ?? "q1";
  return {
    questionKey,
    paperId: "test-paper",
    province: "jiangsu-a",
    year: 2025,
    questionType: "归纳概括",
    ordinal: Number(questionId.slice(1)),
    title: `TEST ${questionId}`,
    questionHash: `hash-${questionId}`,
    rubricVersion: "test-1",
    pointIds: [`${questionId}-p1`],
    criterionIds: [],
    referenceCount: 2,
    materialIds: ["m1"],
    maxScore: 20,
    wordLimitLabel: "不超过250字",
    promptChars: 10,
    answerChars: 10,
    answerNoteChars: 0,
    evidenceCount: 0,
    ...overrides,
  };
}

function manifest(): ShenlunBankManifest {
  return {
    schemaVersion: 1,
    builtAt: "2026-11-05T00:00:00.000Z",
    sourceHash: "test",
    counts: {
      papers: 1,
      questions: 3,
      completePapers: 1,
      partialPapers: 0,
      byQuestionType: {},
      byYear: { "2025": 3 },
      evidence: { total: 0, hits: 0, rate: 0 },
      byProvince: {
        "jiangsu-a": {
          papers: 1,
          questions: 3,
          completePapers: 1,
          partialPapers: 0,
          byQuestionType: {},
          byYear: { "2025": 3 },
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
        questionKeys: [
          "test-paper/q1",
          "test-paper/q2",
          "test-paper/q3",
        ],
        materialCount: 1,
      },
    ],
    questions: [
      question("test-paper/q1", {
        pointIds: ["q1-p1", "q1-p2"],
        title: "已复盘但有弱点",
      }),
      question("test-paper/q2", {
        pointIds: ["q2-p1"],
        title: "已提交待自评",
      }),
      question("test-paper/q3", {
        title: "未做归纳题",
      }),
    ],
  };
}

function attempt(
  questionKey: string,
  reviews: ShenlunAttempt["reviews"],
  reviewCompletedAt: number | null,
): ShenlunAttempt {
  const questionId = questionKey.split("/")[1] ?? "q1";
  return {
    attemptId: `${questionKey}-a1`,
    questionKey,
    questionHash: `hash-${questionId}`,
    rubricVersion: "test-1",
    answerText: "TEST 答案",
    logicalCharacterCount: 5,
    usedCellCount: 5,
    startedAt: 1,
    submittedAt: 2,
    durationSeconds: 60,
    reviews,
    reviewCompletedAt,
  };
}

function progress(): ShenlunProgressV1 {
  const base = emptyShenlunProgress();
  return {
    ...base,
    attempts: {
      "test-paper/q1": [
        attempt(
          "test-paper/q1",
          {
            "q1-p1": {
              status: "partial",
              cause: "material-reading",
              note: "",
              updatedAt: 3,
            },
            "q1-p2": {
              status: "covered",
              cause: null,
              note: "",
              updatedAt: 3,
            },
          },
          3,
        ),
      ],
      "test-paper/q2": [attempt("test-paper/q2", {}, null)],
    },
  };
}

test("review view 只收 weakness / 未自评题，并按数量排序", () => {
  const stats = buildShenlunBankStats(manifest(), progress());
  const view = buildShenlunReviewView(manifest(), stats);
  assert.equal(view.weakCount, 1);
  assert.equal(view.pendingCount, 1);
  assert.equal(view.weak[0]?.question.questionKey, "test-paper/q1");
  assert.equal(view.weak[0]?.weak, 1);
  assert.equal(view.pending[0]?.question.questionKey, "test-paper/q2");
  assert.equal(view.pending[0]?.pending, 1);
});

test("daily plan：方法为主时补一道当前主题未做题", () => {
  const stats = buildShenlunBankStats(manifest(), progress());
  const second = buildShenlunDailyPlan({
    nextKind: "method-continue",
    manifest: manifest(),
    stats,
    methodNext: null,
    methodHref: "/shenlun/method/slm-06",
    focusType: "归纳概括",
  });
  assert.equal(second?.kind, "practice");
  assert.equal(second?.label, "今日练习 · 归纳概括 1 题");
  assert.equal(second?.href, "/shenlun/q/test-paper/q3");
});

test("daily plan：练习为主时优先未读方法页", () => {
  const stats = buildShenlunBankStats(manifest(), progress());
  const second = buildShenlunDailyPlan({
    nextKind: "paper-continue",
    manifest: manifest(),
    stats,
    methodNext: { pageId: "slm-06", pageNumber: 6, title: "归纳概括题" },
    methodHref: "/shenlun/method/slm-06",
  });
  assert.equal(second?.kind, "method");
  assert.equal(second?.label, "今日方法 · 第 6 节");
  assert.equal(second?.href, "/shenlun/method/slm-06");
});

test("daily plan：方法已读完时补一道待改进题", () => {
  const stats = buildShenlunBankStats(manifest(), progress());
  const second = buildShenlunDailyPlan({
    nextKind: "paper-continue",
    manifest: manifest(),
    stats,
    methodNext: null,
    methodHref: "/shenlun/method",
  });
  assert.equal(second?.kind, "review");
  assert.equal(second?.href, "/shenlun/q/test-paper/q1");
});

test("bank filter：状态筛选与下一题优先级", () => {
  const base = progress();
  const withDraft: ShenlunProgressV1 = {
    ...base,
    drafts: {
      ...base.drafts,
      "test-paper/q2": { text: "改写中", updatedAt: 4 },
    },
  };
  const stats = buildShenlunBankStats(manifest(), withDraft);
  const questions = manifest().questions;

  const weak = filterShenlunBankQuestions({
    questions,
    stats,
    state: "weak",
  });
  assert.deepEqual(
    weak.map((question) => question.questionKey),
    ["test-paper/q1"],
  );

  const pending = filterShenlunBankQuestions({
    questions,
    stats,
    state: "pending",
  });
  assert.deepEqual(
    pending.map((question) => question.questionKey),
    ["test-paper/q2"],
  );

  const drafting = filterShenlunBankQuestions({
    questions,
    stats,
    state: "drafting",
  });
  assert.deepEqual(
    drafting.map((question) => question.questionKey),
    ["test-paper/q2"],
  );

  const notStarted = filterShenlunBankQuestions({
    questions,
    stats,
    state: "not-started",
  });
  assert.deepEqual(
    notStarted.map((question) => question.questionKey),
    ["test-paper/q3"],
  );

  assert.equal(
    pickShenlunBankNextQuestion(questions, stats)?.questionKey,
    "test-paper/q1",
  );
  assert.equal(
    pickShenlunBankNextQuestion([questions[1], questions[2]], stats)
      ?.questionKey,
    "test-paper/q2",
  );
});
