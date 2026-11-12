import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyShenlunProgress,
  type ShenlunAttempt,
  type ShenlunProgressV1,
} from "./shenlun-learning.ts";
import { buildShenlunBankStats } from "./shenlun-bank-stats.ts";
import type { ShenlunBankManifest, ShenlunBankManifestQuestion } from "@kg/tutorial";

function question(
  overrides: Partial<ShenlunBankManifestQuestion> &
    Pick<ShenlunBankManifestQuestion, "questionKey" | "questionHash" | "pointIds">,
): ShenlunBankManifestQuestion {
  const questionId = overrides.questionKey.split("/")[1] ?? "q1";
  return {
    paperId: "test-paper",
    province: "jiangsu-a",
    year: 2025,
    questionType: "归纳概括",
    ordinal: Number(questionId.slice(1)),
    title: "TEST 题",
    rubricVersion: "test-1",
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
  const questions: ShenlunBankManifestQuestion[] = [
    question({
      questionKey: "test-paper/q1",
      questionHash: "hash-q1",
      pointIds: ["q1-p1", "q1-p2"],
    }),
    question({
      questionKey: "test-paper/q2",
      questionHash: "hash-q2",
      pointIds: ["q2-p1"],
      questionType: "综合分析",
      ordinal: 2,
    }),
    question({
      questionKey: "partial-paper/q2",
      questionHash: "hash-p2",
      pointIds: ["q2-p1"],
      paperId: "partial-paper",
      questionType: "综合分析",
      ordinal: 2,
    }),
  ];
  return {
    schemaVersion: 1,
    builtAt: "2026-11-05T00:00:00.000Z",
    sourceHash: "test",
    counts: {
      papers: 2,
      questions: 3,
      completePapers: 1,
      partialPapers: 1,
      byQuestionType: {},
      byYear: { "2025": 3 },
      evidence: { total: 0, hits: 0, rate: 0 },
      byProvince: {
        "jiangsu-a": {
          papers: 2,
          questions: 3,
          completePapers: 1,
          partialPapers: 1,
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
        questionKeys: ["test-paper/q1", "test-paper/q2"],
        materialCount: 2,
      },
      {
        paperId: "partial-paper",
        province: "jiangsu-a",
        year: 2025,
        title: "TEST 部分卷",
        complete: false,
        missingQuestionIds: ["q1", "q3", "q4"],
        questionKeys: ["partial-paper/q2"],
        materialCount: 1,
      },
    ],
    questions,
  };
}

function attempt(
  questionKey: string,
  questionHash: string,
  pointIds: readonly string[],
  status: "covered" | "missed",
): ShenlunAttempt {
  return {
    attemptId: `${questionKey}-a1`,
    questionKey,
    questionHash,
    rubricVersion: "test-1",
    answerText: "TEST 答案",
    logicalCharacterCount: 5,
    usedCellCount: 5,
    startedAt: 1,
    submittedAt: 2,
    durationSeconds: 60,
    reviews: Object.fromEntries(
      pointIds.map((pointId) => [
        pointId,
        {
          status,
          cause: null,
          note: "",
          updatedAt: 2,
        },
      ]),
    ),
    reviewCompletedAt: 2,
  };
}

test("空 progress：专项与整卷分别计数，不伪造已做", () => {
  const stats = buildShenlunBankStats(manifest(), emptyShenlunProgress());
  assert.equal(stats.total, 3);
  assert.equal(stats.answered, 0);
  assert.equal(stats.reviewed, 0);
  assert.equal(stats.drafting, 0);
  assert.equal(stats.stale, 0);
  assert.equal(stats.byType["归纳概括"].total, 1);
  assert.equal(stats.byType["综合分析"].total, 2);
  assert.equal(stats.byType["公文写作"].total, 0);
  assert.equal(stats.byPaper["test-paper"].total, 2);
  assert.equal(stats.byPaper["test-paper"].complete, true);
  assert.equal(stats.byPaper["partial-paper"].complete, false);
  assert.deepEqual(stats.byPaper["partial-paper"].missingQuestionIds, [
    "q1",
    "q3",
    "q4",
  ]);
});

test("当前版本 attempt：answered/reviewed 与 covered 计数", () => {
  const progress: ShenlunProgressV1 = emptyShenlunProgress();
  progress.attempts["test-paper/q1"] = [
    attempt("test-paper/q1", "hash-q1", ["q1-p1", "q1-p2"], "covered"),
  ];
  const stats = buildShenlunBankStats(manifest(), progress);
  assert.equal(stats.answered, 1);
  assert.equal(stats.reviewed, 1);
  assert.equal(stats.coveredPointCount, 2);
  assert.equal(stats.reviewedPointCount, 2);
  assert.equal(stats.pendingReviewPoints, 0);
  assert.equal(stats.byPaper["test-paper"].answered, 1);
  assert.equal(stats.byType["归纳概括"].answered, 1);
  assert.equal(stats.questionStates["test-paper/q1"]?.stage, "reviewed");
});

test("hash 变化：stale，不计入已做/已复盘", () => {
  const progress: ShenlunProgressV1 = emptyShenlunProgress();
  progress.attempts["test-paper/q1"] = [
    attempt("test-paper/q1", "old-hash", ["q1-p1", "q1-p2"], "covered"),
  ];
  const stats = buildShenlunBankStats(manifest(), progress);
  assert.equal(stats.answered, 0);
  assert.equal(stats.reviewed, 0);
  assert.equal(stats.stale, 1);
  assert.equal(stats.coveredPointCount, 0);
  assert.equal(stats.byPaper["test-paper"].answered, 0);
});

test("待改进：partial/missed 只算当前版本最新 attempt", () => {
  const progress: ShenlunProgressV1 = emptyShenlunProgress();
  progress.attempts["test-paper/q2"] = [
    attempt("test-paper/q2", "hash-q2", ["q2-p1"], "missed"),
  ];
  const stats = buildShenlunBankStats(manifest(), progress);
  assert.equal(stats.answered, 1);
  assert.equal(stats.pendingReviewPoints, 1);
  assert.equal(stats.unreviewedPointCount, 0);
  assert.equal(stats.byType["综合分析"].weak, 1);
  assert.equal(stats.questionStates["test-paper/q2"]?.stage, "ready-to-revise");
});

test("草稿：drafting 计入，但不算已做", () => {
  const progress: ShenlunProgressV1 = emptyShenlunProgress();
  progress.drafts["test-paper/q1"] = {
    text: "半截答案",
    updatedAt: 1,
    startedAt: 1,
    mode: "initial",
    targetPointIds: [],
    basedOnAttemptId: null,
  };
  const stats = buildShenlunBankStats(manifest(), progress);
  assert.equal(stats.drafting, 1);
  assert.equal(stats.answered, 0);
  assert.equal(stats.questionStates["test-paper/q1"]?.stage, "drafting");
});
