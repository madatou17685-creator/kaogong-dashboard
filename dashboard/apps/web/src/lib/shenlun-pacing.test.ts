import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExamPacingComparison,
  computePaperPacingPlan,
  computeSingleQuestionBudgetMin,
  formatPacingComparison,
} from "./shenlun-pacing.ts";

test("computeSingleQuestionBudgetMin handles overrides, essays, short reviews, and small questions", () => {
  assert.equal(
    computeSingleQuestionBudgetMin({
      isEssay: true,
      questionType: "综合写作",
      maxScore: 40,
      targetMinOverride: 60,
    }),
    60,
  );
  assert.equal(
    computeSingleQuestionBudgetMin({
      isEssay: true,
      questionType: "综合写作",
      maxScore: 50,
    }),
    70,
  );
  assert.equal(
    computeSingleQuestionBudgetMin({
      isEssay: false,
      isShortReview: true,
      questionType: "公文写作",
      maxScore: 30,
    }),
    45,
  );
  assert.equal(
    computeSingleQuestionBudgetMin({
      isEssay: false,
      questionType: "归纳概括",
      maxScore: 15,
    }),
    25,
  );
});

test("computePaperPacingPlan allocates exact total minutes across 150-min and 180-min exams", () => {
  const fourQs = [
    { questionId: "q1", ordinal: 1, questionType: "归纳概括", isShortReview: false, maxScore: 15 },
    { questionId: "q2", ordinal: 2, questionType: "综合分析", isShortReview: false, maxScore: 20 },
    { questionId: "q3", ordinal: 3, questionType: "公文写作", isShortReview: false, maxScore: 25 },
    { questionId: "q4", ordinal: 4, questionType: "综合写作", isShortReview: false, maxScore: 40 },
  ];

  const plan150 = computePaperPacingPlan(fourQs, 150);
  assert.equal(
    plan150.items.reduce((sum, i) => sum + i.budgetMin, 0),
    150,
  );
  assert.ok(plan150.essayBudgetMin >= 60);
  assert.equal(plan150.items[3]!.cumulativeEndMin, 150);

  const plan180 = computePaperPacingPlan(fourQs, 180);
  assert.equal(
    plan180.items.reduce((sum, i) => sum + i.budgetMin, 0),
    180,
  );
  assert.ok(plan180.essayBudgetMin >= 65);
  assert.ok(plan180.essaySwitchRemainingSec > plan150.essaySwitchRemainingSec);
});

test("formatPacingComparison classifies overtime, steady, and early finishes", () => {
  const over = formatPacingComparison(32 * 60, 25);
  assert.equal(over?.tone, "warn");
  assert.match(over!.label, /超时 7分/);

  const ok = formatPacingComparison(24 * 60, 25);
  assert.equal(ok?.tone, "ok");
  assert.match(ok!.label, /控时稳健/);

  const fast = formatPacingComparison(18 * 60, 25);
  assert.equal(fast?.tone, "fast");
  assert.match(fast!.label, /提前 7分/);

  assert.equal(formatPacingComparison(0, 25), null);
});

test("buildExamPacingComparison detects small-question overtime squeezing essay time (Leap #4)", () => {
  const cmp = buildExamPacingComparison(
    [
      { questionId: "q1", ordinal: 1, questionType: "归纳概括", isShortReview: false, maxScore: 20 },
      { questionId: "q2", ordinal: 2, questionType: "公文写作", isShortReview: false, maxScore: 30 },
      { questionId: "q3", ordinal: 3, questionType: "综合写作", isShortReview: false, maxScore: 50 },
    ],
    [
      { questionKey: "zhejiang-a-2025/q1", elapsedSec: 40 * 60 },
      { questionKey: "zhejiang-a-2025/q2", elapsedSec: 50 * 60 },
      { questionKey: "zhejiang-a-2025/q3", elapsedSec: 55 * 60 },
    ],
    150,
  );
  assert.equal(cmp.rows.length, 3);
  assert.equal(cmp.rows[0]?.status, "over");
  assert.equal(cmp.rows[2]?.status, "fast");
  assert.match(cmp.insight, /挤压了大作文时间/);
});
