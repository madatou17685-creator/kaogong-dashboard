import assert from "node:assert/strict";
import test from "node:test";
import {
  canRevealShenlunSelfTestAnalysis,
  projectShenlunReview,
  resolveShenlunEvidenceVisibility,
} from "./shenlun-review-layout.ts";
import type { ShenlunAttempt } from "./shenlun-learning.ts";

const attempt: ShenlunAttempt = {
  attemptId: "a1",
  questionKey: "jiangsu-a-2025/q1",
  questionHash: "hash",
  rubricVersion: "r1",
  answerText: "唯一全文",
  logicalCharacterCount: 4,
  usedCellCount: 4,
  startedAt: 1,
  submittedAt: 2,
  durationSeconds: 1,
  reviews: {
    p1: { status: "covered", cause: null, note: "", updatedAt: 3 },
    p2: { status: "missed", cause: "missing-point", note: "补点", updatedAt: 3 },
  },
  reviewCompletedAt: null,
  essayReviews: {
    c1: { rating: "needs-work", cause: null, note: "", updatedAt: 3 },
  },
};

test("evidence: 写作期恒为空，复盘期去重", () => {
  assert.deepEqual(
    resolveShenlunEvidenceVisibility({
      stage: "write",
      evidenceParagraphIds: ["m1-p1"],
    }),
    [],
  );
  assert.deepEqual(
    resolveShenlunEvidenceVisibility({
      stage: "review",
      evidenceParagraphIds: ["m1-p1", "m1-p1", "m2-p1"],
    }),
    ["m1-p1", "m2-p1"],
  );
});

test("review projection: ownAnswer 只一份，要点行无全文", () => {
  const projection = projectShenlunReview({
    attempt,
    points: [{ pointId: "p1" }, { pointId: "p2" }],
    criteria: [{ criterionId: "c1" }],
  });
  assert.equal(
    JSON.stringify(projection).split("唯一全文").length - 1,
    1,
  );
  assert.equal(projection.ownAnswer, "唯一全文");
  assert.equal(
    projection.pointRows.some((row) =>
      Object.prototype.hasOwnProperty.call(row, "answerText"),
    ),
    false,
  );
  assert.equal(projection.summary.covered, 1);
  assert.equal(projection.summary.missed, 1);
  assert.equal(projection.summary.needsWork, 1);
  assert.equal(projection.summary.weak, 2);
  assert.equal(projection.summary.reviewed, 3);
});

test("self-test gate: 只拦方法论未提交", () => {
  assert.equal(
    canRevealShenlunSelfTestAnalysis({
      submitted: false,
      tutorialKey: "shenlun-fangfa",
    }),
    false,
  );
  assert.equal(
    canRevealShenlunSelfTestAnalysis({
      submitted: true,
      tutorialKey: "shenlun-fangfa",
    }),
    true,
  );
  assert.equal(
    canRevealShenlunSelfTestAnalysis({
      submitted: false,
      tutorialKey: "xingshi",
    }),
    true,
  );
});
