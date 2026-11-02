import assert from "node:assert/strict";
import test from "node:test";
import { buildSuansuanBankIndex } from "./bank-index.ts";
import { SUANSUAN_FIXTURE_BANK } from "./test-fixtures.ts";

const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);

test("索引总量与 fixture 一致（2 套 × 47 题 / 62 作答）", () => {
  assert.equal(index.schemaVersion, 1);
  assert.equal(index.questionCount, 94);
  assert.equal(index.responseCount, 124);
  assert.equal(index.keyedCount, 47);
  assert.equal(index.questionIds.length, 94);
  assert.equal(index.computedOnly.length, 47);
  assert.deepEqual(index.excluded, []);
  assert.equal(index.questionIds[0], "ss-61-01-sum-01");
  assert.equal(index.questionIds.at(-1), "ss-62-13-assume-15");
});

test("byType 计数与作答数（assume 每题 2 个作答）", () => {
  assert.deepEqual(index.byType.sum, { questions: 4, responses: 4 });
  assert.deepEqual(index.byType.subtract, { questions: 8, responses: 8 });
  assert.deepEqual(index.byType.multiply, { questions: 16, responses: 16 });
  assert.deepEqual(index.byType.divide, { questions: 28, responses: 28 });
  assert.deepEqual(index.byType.compare, { questions: 8, responses: 8 });
  assert.deepEqual(index.byType.assume, { questions: 30, responses: 60 });
});

test("byCohort：61 有答案，62 十三无答案", () => {
  assert.deepEqual(index.byCohort["61"], {
    questions: 47,
    responses: 62,
    keyed: 47,
    excluded: 0,
  });
  assert.deepEqual(index.byCohort["62"], {
    questions: 47,
    responses: 62,
    keyed: 0,
    excluded: 0,
  });
});

test("byAssignment 28 条，每条带 byType 计数", () => {
  assert.equal(index.byAssignment.length, 28);
  const first = index.byAssignment.find(
    (entry) => entry.cohort === 61 && entry.assignment === 1,
  );
  assert.notEqual(first, undefined);
  assert.equal(first?.questions, 47);
  assert.equal(first?.responses, 62);
  assert.equal(first?.keyed, 47);
  assert.equal(first?.computedOnly, 0);
  assert.deepEqual(first?.byType.sum, { questions: 2, responses: 2 });
  assert.deepEqual(first?.byType.assume, { questions: 15, responses: 30 });

  const missing = index.byAssignment.find(
    (entry) => entry.cohort === 62 && entry.assignment === 13,
  );
  assert.equal(missing?.keyed, 0);
  assert.equal(missing?.computedOnly, 47);
});

test("computedOnly 恰好是 62 期十三的 47 题", () => {
  assert.ok(
    index.computedOnly.every((id) => id.startsWith("ss-62-13-")),
  );
});
