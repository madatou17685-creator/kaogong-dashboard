import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ATTEMPT_LIMIT,
  appendShenlunAttempt,
  buildShenlunStats,
  canCompareShenlunAttempts,
  clearShenlunDraft,
  compareShenlunAttempts,
  countShenlunLogicalCharacters,
  emptyShenlunProgress,
  isShenlunReviewComplete,
  latestShenlunAttempt,
  listShenlunOrphanAttempts,
  mergeShenlunProgress,
  parseShenlunProgress,
  pickShenlunNextAction,
  readShenlunProgressResult,
  setShenlunDraft,
  setShenlunEssayReview,
  setShenlunPointReview,
  shenlunQuestionKey,
  submitShenlunAttempt,
  type ShenlunAttempt,
  type ShenlunPaperMeta,
  type ShenlunPointReview,
  type ShenlunProgressV1,
} from "./shenlun-learning.ts";

const PAPER_ID = "TEST-paper";
const Q1 = shenlunQuestionKey(PAPER_ID, "TEST-q1");
const Q2 = shenlunQuestionKey(PAPER_ID, "TEST-q2");

const META: ShenlunPaperMeta = {
  paperId: PAPER_ID,
  questions: [
    {
      questionId: "TEST-q1",
      questionHash: "TEST-hash-v1",
      rubricVersion: "TEST-rubric-v1",
      pointIds: ["TEST-q1-p1", "TEST-q1-p2"],
      criterionIds: [],
      referenceCount: 3,
    },
    {
      questionId: "TEST-q2",
      questionHash: "TEST-hash-v1",
      rubricVersion: "TEST-rubric-v1",
      pointIds: ["TEST-q2-p1"],
      criterionIds: [],
      referenceCount: 2,
    },
  ],
  referenceGroups: ["TEST-group"],
};

function attempt(
  overrides: Partial<ShenlunAttempt> & Pick<ShenlunAttempt, "attemptId">,
): ShenlunAttempt {
  return {
    questionKey: Q1,
    questionHash: "TEST-hash-v1",
    rubricVersion: "TEST-rubric-v1",
    answerText: "TEST answer",
    logicalCharacterCount: 10,
    usedCellCount: 12,
    startedAt: 1_000,
    submittedAt: 2_000,
    durationSeconds: 1,
    reviews: {},
    reviewCompletedAt: null,
    ...overrides,
  };
}

function review(
  status: ShenlunPointReview["status"],
  updatedAt = 3_000,
): ShenlunPointReview {
  return { status, cause: null, note: "", updatedAt };
}

test("空数据返回空态", () => {
  const progress = parseShenlunProgress(null);
  assert.deepEqual(progress, emptyShenlunProgress());
  assert.equal(progress.schemaVersion, 1);
});

test("坏 JSON / 非 v1 返回空态", () => {
  assert.deepEqual(parseShenlunProgress("{"), emptyShenlunProgress());
  assert.deepEqual(
    parseShenlunProgress(JSON.stringify({ schemaVersion: 2, attempts: {} })),
    emptyShenlunProgress(),
  );
});

test("解析保留有效 attempt 与 draft，坏字段逐题回退", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    drafts: {
      [Q1]: { text: "TEST draft", updatedAt: 100 },
      [Q2]: { text: 42, updatedAt: 100 },
    },
    attempts: {
      [Q1]: [
        {
          attemptId: "TEST-a1",
          questionHash: "TEST-hash-v1",
          rubricVersion: "TEST-rubric-v1",
          answerText: "TEST answer",
          logicalCharacterCount: 10,
          usedCellCount: 12,
          startedAt: 1_000,
          submittedAt: 2_000,
          durationSeconds: 1,
          reviews: {
            "TEST-q1-p1": { status: "covered", cause: null, note: "", updatedAt: 3_000 },
          },
          reviewCompletedAt: null,
        },
        { attemptId: "TEST-bad", questionHash: 1 },
      ],
      [Q2]: "not-an-array",
    },
  });
  const progress = parseShenlunProgress(raw);
  assert.equal(Object.keys(progress.drafts).length, 1);
  assert.equal(progress.drafts[Q1]?.text, "TEST draft");
  assert.equal(progress.attempts[Q1]?.length, 1);
  assert.equal(progress.attempts[Q1]?.[0]?.attemptId, "TEST-a1");
  assert.equal(progress.attempts[Q1]?.[0]?.reviews["TEST-q1-p1"]?.status, "covered");
  assert.equal(progress.attempts[Q2], undefined);
});

test("attempt 按提交时间排序，重复 id 只保留最后一条，最多 20 条", () => {
  const attempts = Array.from({ length: 25 }, (_, index) =>
    attempt({
      attemptId: `TEST-a${index}`,
      submittedAt: 1_000 + index,
    }),
  );
  const progress = appendShenlunAttempt(
    emptyShenlunProgress(),
    attempts[0] as ShenlunAttempt,
  );
  let current = progress;
  for (const item of attempts) {
    current = appendShenlunAttempt(current, item);
  }
  assert.equal(current.attempts[Q1]?.length, SHENLUN_ATTEMPT_LIMIT);
  assert.equal(current.attempts[Q1]?.[0]?.attemptId, "TEST-a5");
  assert.equal(
    current.attempts[Q1]?.at(-1)?.attemptId,
    "TEST-a24",
  );

  const duplicated = appendShenlunAttempt(
    current,
    attempt({ attemptId: "TEST-a24", submittedAt: 9_999, answerText: "TEST newer" }),
  );
  assert.equal(duplicated.attempts[Q1]?.length, SHENLUN_ATTEMPT_LIMIT);
  assert.equal(duplicated.attempts[Q1]?.at(-1)?.answerText, "TEST newer");
});

test("append / submit 不修改输入对象", () => {
  const base = setShenlunDraft(emptyShenlunProgress(), Q1, "TEST draft");
  const snapshot = JSON.stringify(base);
  const next = appendShenlunAttempt(base, attempt({ attemptId: "TEST-a1" }));
  assert.equal(JSON.stringify(base), snapshot);
  assert.equal(base.attempts[Q1], undefined);
  assert.equal(next.attempts[Q1]?.length, 1);

  const submitted = submitShenlunAttempt(base, attempt({ attemptId: "TEST-a2" }));
  assert.equal(JSON.stringify(base), snapshot);
  assert.equal(base.drafts[Q1]?.text, "TEST draft");
  assert.equal(submitted.drafts[Q1], undefined);
});

test("latest attempt 取提交顺序最后一条", () => {
  let progress: ShenlunProgressV1 = emptyShenlunProgress();
  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a1", submittedAt: 2_000 }));
  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a2", submittedAt: 1_500 }));
  assert.equal(latestShenlunAttempt(progress, Q1)?.attemptId, "TEST-a1");
  assert.equal(latestShenlunAttempt(progress, Q2), null);
});

test("逐点复盘全部有状态后才写 reviewCompletedAt", () => {
  const base = appendShenlunAttempt(
    emptyShenlunProgress(),
    attempt({ attemptId: "TEST-a1" }),
  );
  const partial = setShenlunPointReview(
    base,
    Q1,
    "TEST-a1",
    "TEST-q1-p1",
    review("covered"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  assert.equal(partial.attempts[Q1]?.[0]?.reviewCompletedAt, null);
  assert.equal(
    isShenlunReviewComplete(partial.attempts[Q1]![0]!, ["TEST-q1-p1", "TEST-q1-p2"]),
    false,
  );

  const complete = setShenlunPointReview(
    partial,
    Q1,
    "TEST-a1",
    "TEST-q1-p2",
    review("missed", 4_000),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  assert.equal(complete.attempts[Q1]?.[0]?.reviewCompletedAt, 4_000);
  assert.equal(
    isShenlunReviewComplete(complete.attempts[Q1]![0]!, ["TEST-q1-p1", "TEST-q1-p2"]),
    true,
  );
});

test("统计：已作答 / 完成复盘 / 最新 attempt 待复盘 / 自评覆盖", () => {
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a1" }));
  progress = appendShenlunAttempt(
    progress,
    attempt({
      attemptId: "TEST-a2",
      questionKey: Q2,
      submittedAt: 5_000,
    }),
  );
  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-q1-p1",
    review("covered"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-q1-p2",
    review("partial"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );

  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.totalQuestions, 2);
  assert.equal(stats.answeredQuestions, 2);
  assert.equal(stats.reviewedQuestions, 1);
  assert.equal(stats.pendingReviewPoints, 1);
  assert.equal(stats.reviewedPointCount, 2);
  assert.equal(stats.coveredPointCount, 1);
  assert.equal(stats.selfCoverage, 0.5);
  assert.equal(stats.referenceCount, 5);
  assert.equal(stats.referenceGroupCount, 1);
  assert.equal(stats.totalPoints, 3);
  assert.equal(stats.lastSubmittedAt, 5_000);
  assert.equal(stats.hasActivity, true);
});

test("没有已评点时自评覆盖为 null，不伪造 0%", () => {
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a1" }));
  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.answeredQuestions, 1);
  assert.equal(stats.reviewedPointCount, 0);
  assert.equal(stats.selfCoverage, null);
});

test("新提交但未评点：进入待自评，不冒充待改进 0", () => {
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a1" }));
  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.answeredQuestions, 1);
  assert.equal(stats.reviewedQuestions, 0);
  assert.equal(stats.unreviewedPointCount, 2);
  assert.equal(stats.unreviewedQuestions, 1);
  assert.equal(stats.pendingReviewPoints, 0);
  assert.equal(stats.questionStates[0]?.stage, "reviewing");
  assert.deepEqual(stats.questionStates[0]?.unreviewedPointIds, [
    "TEST-q1-p1",
    "TEST-q1-p2",
  ]);
  assert.deepEqual(pickShenlunNextAction(stats), {
    kind: "review",
    questionId: "TEST-q1",
    count: 2,
  });
});

test("下一步优先级：先自评，再改写，再续草稿/开新题", () => {
  let progress = setShenlunDraft(emptyShenlunProgress(), Q1, "TEST draft");
  let stats = buildShenlunStats(META, progress);
  assert.equal(pickShenlunNextAction(stats)?.kind, "draft");

  progress = appendShenlunAttempt(progress, attempt({ attemptId: "TEST-a1" }));
  stats = buildShenlunStats(META, progress);
  assert.equal(pickShenlunNextAction(stats)?.kind, "review");

  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-q1-p1",
    review("missed"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  stats = buildShenlunStats(META, progress);
  assert.equal(pickShenlunNextAction(stats)?.kind, "review");
  assert.equal(pickShenlunNextAction(stats)?.count, 1);

  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-q1-p2",
    review("covered"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  stats = buildShenlunStats(META, progress);
  const revise = pickShenlunNextAction(stats);
  assert.equal(revise?.kind, "revise");
  assert.equal(revise?.count, 1);

  const staleProgress = appendShenlunAttempt(
    emptyShenlunProgress(),
    attempt({ attemptId: "TEST-stale", questionHash: "TEST-hash-old" }),
  );
  const staleNext = pickShenlunNextAction(
    buildShenlunStats(META, staleProgress),
  );
  assert.equal(staleNext?.kind, "rework");
});

test("当前版本外的旧 attempt 不进入已作答/复盘/覆盖统计", () => {
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(
    progress,
    attempt({
      attemptId: "TEST-old",
      questionHash: "TEST-hash-old",
      reviews: {
        "TEST-q1-p1": review("covered"),
        "TEST-q1-p2": review("covered"),
      },
      reviewCompletedAt: 4_000,
    }),
  );
  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.answeredQuestions, 0);
  assert.equal(stats.reviewedQuestions, 0);
  assert.equal(stats.reviewedPointCount, 0);
  assert.equal(stats.staleQuestions, 1);
  assert.equal(stats.questionStates[0]?.stage, "stale");
  assert.equal(progress.attempts[Q1]?.length, 1, "历史 attempt 必须保留");
});

test("改写模式与开始时间写入草稿，空文本也保留模式", () => {
  const progress = setShenlunDraft(
    emptyShenlunProgress(),
    Q1,
    "",
    2_000,
    {
      startedAt: 2_000,
      mode: "retest",
      basedOnAttemptId: "TEST-a1",
      targetPointIds: ["TEST-q1-p1"],
    },
  );
  assert.equal(progress.drafts[Q1]?.text, "");
  assert.equal(progress.drafts[Q1]?.mode, "retest");
  assert.equal(progress.drafts[Q1]?.startedAt, 2_000);
  assert.deepEqual(progress.drafts[Q1]?.targetPointIds, ["TEST-q1-p1"]);

  const parsed = parseShenlunProgress(JSON.stringify(progress));
  assert.equal(parsed.drafts[Q1]?.mode, "retest");
  assert.equal(parsed.drafts[Q1]?.basedOnAttemptId, "TEST-a1");
});

test("篇章维度也参与完成判定，not assessed 不算完成", () => {
  const meta: ShenlunPaperMeta = {
    ...META,
    questions: [
      {
        ...META.questions[0]!,
        criterionIds: ["TEST-e1", "TEST-e2"],
      },
    ],
  };
  let progress = appendShenlunAttempt(
    emptyShenlunProgress(),
    attempt({ attemptId: "TEST-a1" }),
  );
  for (const pointId of ["TEST-q1-p1", "TEST-q1-p2"]) {
    progress = setShenlunPointReview(
      progress,
      Q1,
      "TEST-a1",
      pointId,
      review("covered"),
      ["TEST-q1-p1", "TEST-q1-p2"],
      ["TEST-e1", "TEST-e2"],
    );
  }
  assert.equal(progress.attempts[Q1]?.[0]?.reviewCompletedAt, null);
  assert.equal(buildShenlunStats(meta, progress).unreviewedPointCount, 2);

  progress = setShenlunEssayReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-e1",
    { rating: "adequate", cause: null, note: "", updatedAt: 4_000 },
    ["TEST-q1-p1", "TEST-q1-p2"],
    ["TEST-e1", "TEST-e2"],
  );
  progress = setShenlunEssayReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-e2",
    { rating: "needs-work", cause: "structure", note: "", updatedAt: 4_100 },
    ["TEST-q1-p1", "TEST-q1-p2"],
    ["TEST-e1", "TEST-e2"],
  );
  const stats = buildShenlunStats(meta, progress);
  assert.equal(stats.reviewedQuestions, 1);
  assert.equal(stats.reviewedPointCount, 4);
  assert.equal(stats.coveredPointCount, 3);
  assert.deepEqual(stats.questionStates[0]?.weakPointIds, ["TEST-e2"]);
  assert.equal(stats.pendingReviewPoints, 1);
  assert.equal(stats.questionStates[0]?.stage, "ready-to-revise");
});

test("只统计最新 attempt 的待复盘点，不累加历次", () => {
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-a1", submittedAt: 1_000 }),
  );
  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a1",
    "TEST-q1-p1",
    review("missed"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-a2", submittedAt: 2_000 }),
  );
  progress = setShenlunPointReview(
    progress,
    Q1,
    "TEST-a2",
    "TEST-q1-p1",
    review("covered"),
    ["TEST-q1-p1", "TEST-q1-p2"],
  );
  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.pendingReviewPoints, 0);
  assert.equal(stats.reviewedPointCount, 1);
  assert.equal(stats.coveredPointCount, 1);
});

test("版本隔离：hash 或 rubricVersion 不同则只保留历史快照", () => {
  const before = attempt({ attemptId: "TEST-a1" });
  const same = attempt({ attemptId: "TEST-a2", submittedAt: 3_000 });
  assert.equal(canCompareShenlunAttempts(before, same), true);
  assert.equal(
    compareShenlunAttempts(before, same, ["TEST-q1-p1"]).comparable,
    true,
  );

  const hashChanged = attempt({
    attemptId: "TEST-a3",
    questionHash: "TEST-hash-v2",
  });
  assert.equal(canCompareShenlunAttempts(before, hashChanged), false);
  const hashComparison = compareShenlunAttempts(before, hashChanged, [
    "TEST-q1-p1",
  ]);
  assert.equal(hashComparison.comparable, false);
  assert.equal(hashComparison.reason, "版本不同，仅保留历史快照");
  assert.equal(hashComparison.points.length, 0);

  const rubricChanged = attempt({
    attemptId: "TEST-a4",
    rubricVersion: "TEST-rubric-v2",
  });
  assert.equal(canCompareShenlunAttempts(before, rubricChanged), false);
});

test("同版本二稿只比较 pointId 的状态变化", () => {
  let before = attempt({ attemptId: "TEST-a1" });
  before = {
    ...before,
    reviews: {
      "TEST-q1-p1": review("partial"),
      "TEST-q1-p2": review("missed"),
    },
  };
  let after = attempt({ attemptId: "TEST-a2", submittedAt: 3_000 });
  after = {
    ...after,
    reviews: {
      "TEST-q1-p1": review("covered"),
      "TEST-q1-p2": review("missed"),
    },
  };
  const comparison = compareShenlunAttempts(before, after, [
    "TEST-q1-p1",
    "TEST-q1-p2",
  ]);
  assert.equal(comparison.comparable, true);
  assert.deepEqual(
    comparison.points.map((point) => ({
      pointId: point.pointId,
      before: point.before,
      after: point.after,
      changed: point.changed,
    })),
    [
      {
        pointId: "TEST-q1-p1",
        before: "partial",
        after: "covered",
        changed: true,
      },
      {
        pointId: "TEST-q1-p2",
        before: "missed",
        after: "missed",
        changed: false,
      },
    ],
  );
  assert.deepEqual(comparison.summary, {
    improved: 1,
    regressed: 0,
    kept: 1,
    newlyReviewed: 0,
    unreviewed: 0,
    total: 2,
  });
});

test("二稿摘要：首次判断不算退步，档位下降才记退步", () => {
  const before = attempt({
    attemptId: "TEST-a1",
    reviews: {
      "TEST-q1-p1": review("covered"),
    },
  });
  const after = attempt({
    attemptId: "TEST-a2",
    submittedAt: 3_000,
    reviews: {
      // covered → partial：退步
      "TEST-q1-p1": review("partial"),
      // 前稿 null → missed：首次判断，不算退步
      "TEST-q1-p2": { status: "missed", cause: null, note: "", updatedAt: 3 },
    },
  });
  const comparison = compareShenlunAttempts(before, after, [
    "TEST-q1-p1",
    "TEST-q1-p2",
    "TEST-q1-p3",
  ]);
  const byId = new Map(
    comparison.points.map((point) => [point.pointId, point.kind]),
  );
  assert.equal(byId.get("TEST-q1-p1"), "regressed");
  assert.equal(byId.get("TEST-q1-p2"), "newly-reviewed");
  // 两稿都没评 → unreviewed，不进退步
  assert.equal(byId.get("TEST-q1-p3"), "unreviewed");
  assert.equal(comparison.summary.regressed, 1);
  assert.equal(comparison.summary.newlyReviewed, 1);
  assert.equal(comparison.summary.unreviewed, 1);
  assert.equal(comparison.summary.total, 3);

  // 前稿先评过、后稿没评：标 unreviewed，不当退步
  const droppedReview = compareShenlunAttempts(
    attempt({
      attemptId: "TEST-a3",
      reviews: { "TEST-q1-p1": review("covered") },
    }),
    attempt({ attemptId: "TEST-a4", submittedAt: 3_000 }),
    ["TEST-q1-p1"],
  );
  assert.equal(droppedReview.points[0]?.kind, "unreviewed");
  assert.equal(droppedReview.summary.regressed, 0);
});

test("二稿摘要带出原句与上一稿改法，不可比时为空", () => {
  const before = attempt({
    attemptId: "TEST-a1",
    reviews: {
      "TEST-q1-p1": {
        status: "partial",
        cause: "expression",
        note: "第二段补材料例证",
        userQuote: "TEST answer",
        updatedAt: 3,
      },
    },
  });
  const after = attempt({
    attemptId: "TEST-a2",
    submittedAt: 3_000,
    reviews: {
      "TEST-q1-p1": {
        status: "covered",
        cause: null,
        note: "",
        userQuote: "TEST answer",
        updatedAt: 4,
      },
    },
  });
  const comparison = compareShenlunAttempts(before, after, ["TEST-q1-p1"]);
  assert.equal(comparison.points[0]?.beforeQuote, "TEST answer");
  assert.equal(comparison.points[0]?.afterQuote, "TEST answer");
  assert.equal(comparison.points[0]?.beforeNote, "第二段补材料例证");
  assert.equal(comparison.points[0]?.kind, "improved");

  const incomparable = compareShenlunAttempts(
    before,
    attempt({
      attemptId: "TEST-a3",
      submittedAt: 3_000,
      questionHash: "TEST-hash-v2",
    }),
    ["TEST-q1-p1"],
  );
  assert.equal(incomparable.comparable, false);
  assert.equal(incomparable.points.length, 0);
  assert.deepEqual(incomparable.summary, {
    improved: 0,
    regressed: 0,
    kept: 0,
    newlyReviewed: 0,
    unreviewed: 0,
    total: 0,
  });
});

test("userQuote 增量解析：旧记录不补造空串，坏类型丢弃", () => {
  const old = parseShenlunProgress(
    JSON.stringify({
      schemaVersion: 1,
      drafts: {},
      attempts: {
        [Q1]: [
          {
            attemptId: "TEST-a1",
            questionHash: "TEST-hash-v1",
            rubricVersion: "TEST-rubric-v1",
            answerText: "TEST answer",
            logicalCharacterCount: 10,
            usedCellCount: 12,
            startedAt: 1_000,
            submittedAt: 2_000,
            durationSeconds: 1,
            reviews: {
              "TEST-q1-p1": {
                status: "covered",
                cause: null,
                note: "",
                updatedAt: 3,
              },
            },
            reviewCompletedAt: null,
          },
        ],
      },
    }),
  );
  const oldReview = old.attempts[Q1]?.[0]?.reviews["TEST-q1-p1"];
  assert.equal(oldReview?.status, "covered");
  assert.equal(
    Object.prototype.hasOwnProperty.call(oldReview, "userQuote"),
    false,
    "旧记录不得补造 userQuote",
  );

  const withQuote = parseShenlunProgress(
    JSON.stringify({
      schemaVersion: 1,
      drafts: {},
      attempts: {
        [Q1]: [
          {
            attemptId: "TEST-a2",
            questionHash: "TEST-hash-v1",
            rubricVersion: "TEST-rubric-v1",
            answerText: "TEST answer",
            logicalCharacterCount: 10,
            usedCellCount: 12,
            startedAt: 1_000,
            submittedAt: 2_000,
            durationSeconds: 1,
            reviews: {
              "TEST-q1-p1": {
                status: "covered",
                cause: null,
                note: "",
                userQuote: "TEST answer",
                updatedAt: 3,
              },
              "TEST-q1-p2": {
                status: "covered",
                cause: null,
                note: "",
                userQuote: "   ",
                updatedAt: 3,
              },
            },
            reviewCompletedAt: null,
          },
        ],
      },
    }),
  );
  const reviews = withQuote.attempts[Q1]?.[0]?.reviews;
  assert.equal(reviews?.["TEST-q1-p1"]?.userQuote, "TEST answer");
  assert.equal(
    Object.prototype.hasOwnProperty.call(reviews?.["TEST-q1-p2"], "userQuote"),
    false,
    "空白原句视为未绑定",
  );
});

test("不同 paper 的 attempt 不串题", () => {
  const otherKey = shenlunQuestionKey("TEST-other-paper", "TEST-q1");
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-a1", questionKey: otherKey }),
  );
  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.answeredQuestions, 0);
  assert.equal(latestShenlunAttempt(progress, Q1), null);
});

test("draft 空文本会删除，clear 幂等", () => {
  const base = setShenlunDraft(emptyShenlunProgress(), Q1, "TEST draft", 100);
  assert.equal(base.drafts[Q1]?.text, "TEST draft");
  const cleared = setShenlunDraft(base, Q1, "   ", 200);
  assert.equal(cleared.drafts[Q1], undefined);
  assert.equal(clearShenlunDraft(cleared, Q1), cleared);
});

test("逻辑字符数去掉空白", () => {
  assert.equal(countShenlunLogicalCharacters(" 中文 A 1\n测试 "), 6);
  assert.equal(countShenlunLogicalCharacters(""), 0);
});

test("orphan：内容更新后旧 attempt 保留、不并入当前卷统计", () => {
  const orphanKey = shenlunQuestionKey("TEST-old-paper", "TEST-q9");
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-old-a1", questionKey: orphanKey, submittedAt: 500 }),
  );
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-a1", questionKey: Q1, submittedAt: 600 }),
  );

  const stats = buildShenlunStats(META, progress);
  assert.equal(stats.answeredQuestions, 1, "orphan 不应计入已作答");
  assert.equal(stats.totalQuestions, 2);

  const orphans = listShenlunOrphanAttempts(progress, META);
  assert.deepEqual(orphans, [
    { questionKey: orphanKey, attemptCount: 1, latestSubmittedAt: 500 },
  ]);
  assert.equal(
    progress.attempts[orphanKey]?.length,
    1,
    "orphan 记录必须保留，不能静默删除",
  );
});

test("orphan：同一 key 的多份旧稿只归一组并取最新时间", () => {
  const orphanKey = shenlunQuestionKey("TEST-paper", "TEST-removed-q");
  let progress = emptyShenlunProgress();
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-o1", questionKey: orphanKey, submittedAt: 100 }),
  );
  progress = appendShenlunAttempt(
    progress,
    attempt({ attemptId: "TEST-o2", questionKey: orphanKey, submittedAt: 900 }),
  );
  const orphans = listShenlunOrphanAttempts(progress, META);
  assert.equal(orphans.length, 1);
  assert.equal(orphans[0]?.attemptCount, 2);
  assert.equal(orphans[0]?.latestSubmittedAt, 900);
});

test("读取结果区分空 / 坏 JSON / 版本不匹配", () => {
  assert.equal(readShenlunProgressResult(null).status, "empty");
  assert.equal(readShenlunProgressResult("{").status, "unreadable");
  const mismatch = readShenlunProgressResult(
    JSON.stringify({ schemaVersion: 2, attempts: {} }),
  );
  assert.equal(mismatch.status, "version-mismatch");
  assert.equal(mismatch.rawSchemaVersion, 2);
  const ok = readShenlunProgressResult(
    JSON.stringify({ schemaVersion: 1, drafts: {}, attempts: {} }),
  );
  assert.equal(ok.status, "ok");
});

test("合并两份进度：attempt 并集、draft 取新、幂等", () => {
  const left: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: { [Q1]: { text: "TEST left", updatedAt: 100 } },
    attempts: {
      [Q1]: [attempt({ attemptId: "TEST-a1", submittedAt: 2_000 })],
    },
  };
  const right: ShenlunProgressV1 = {
    schemaVersion: 1,
    drafts: { [Q1]: { text: "TEST right", updatedAt: 200 } },
    attempts: {
      [Q1]: [attempt({ attemptId: "TEST-a2", submittedAt: 4_000 })],
    },
  };
  const merged = mergeShenlunProgress(left, right);
  assert.equal(merged.drafts[Q1]?.text, "TEST right");
  assert.deepEqual(
    merged.attempts[Q1]?.map((item) => item.attemptId),
    ["TEST-a1", "TEST-a2"],
  );
  assert.deepEqual(mergeShenlunProgress(left, right), merged);
  assert.deepEqual(mergeShenlunProgress(merged, merged), merged);
});

test("合并同一 attempt：逐点 review 取 updatedAt 新者", () => {
  const left = attempt({
    attemptId: "TEST-a1",
    submittedAt: 2_000,
    reviews: { "TEST-q1-p1": review("partial", 3_000) },
  });
  const right = attempt({
    attemptId: "TEST-a1",
    submittedAt: 2_000,
    reviews: { "TEST-q1-p1": review("covered", 4_000) },
    reviewCompletedAt: 4_000,
  });
  const merged = mergeShenlunProgress(
    {
      schemaVersion: 1,
      drafts: {},
      attempts: { [Q1]: [left] },
    },
    {
      schemaVersion: 1,
      drafts: {},
      attempts: { [Q1]: [right] },
    },
  );
  assert.equal(merged.attempts[Q1]?.length, 1);
  assert.equal(merged.attempts[Q1]?.[0]?.reviews["TEST-q1-p1"]?.status, "covered");
  assert.equal(merged.attempts[Q1]?.[0]?.reviewCompletedAt, 4_000);
});
