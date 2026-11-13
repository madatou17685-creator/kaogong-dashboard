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

test("review projection: 原句证据与未验证计数，不改覆盖口径", () => {
  const bound = projectShenlunReview({
    attempt: {
      ...attempt,
      answerText: "一是加强监管力度。二是完善法规体系。",
      reviews: {
        p1: {
          status: "covered",
          cause: null,
          note: "",
          userQuote: "一是加强监管力度。",
          updatedAt: 3,
        },
        p2: {
          status: "partial",
          cause: null,
          note: "",
          updatedAt: 3,
        },
      },
    },
    points: [{ pointId: "p1" }, { pointId: "p2" }],
    criteria: [],
  });
  assert.equal(bound.pointRows[0]?.userQuote, "一是加强监管力度。");
  assert.equal(bound.pointRows[0]?.evidence, "bound");
  assert.equal(bound.pointRows[1]?.userQuote, null);
  assert.equal(bound.pointRows[1]?.evidence, "none");
  assert.equal(bound.summary.unverified, 1);
  // 未绑定不改 covered / partial / weak
  assert.equal(bound.summary.covered, 1);
  assert.equal(bound.summary.partial, 1);
  assert.equal(bound.summary.weak, 1);

  const invalid = projectShenlunReview({
    attempt: {
      ...attempt,
      answerText: "一是加强监管力度。",
      reviews: {
        p1: {
          status: "covered",
          cause: null,
          note: "",
          userQuote: "一是加强监督力度。",
          updatedAt: 3,
        },
      },
    },
    points: [{ pointId: "p1" }],
    criteria: [],
  });
  assert.equal(invalid.pointRows[0]?.evidence, "invalid");
  assert.equal(invalid.summary.unverified, 1);
  assert.equal(invalid.summary.covered, 1);

  // 旧记录没有 userQuote：不补造、不计入已评之外的任何口径
  const legacy = projectShenlunReview({
    attempt,
    points: [{ pointId: "p1" }],
    criteria: [],
  });
  assert.equal(legacy.pointRows[0]?.userQuote, null);
  assert.equal(legacy.pointRows[0]?.evidence, "none");
  assert.equal(legacy.summary.unverified, 1);
  assert.equal(legacy.summary.missed, 0);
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
