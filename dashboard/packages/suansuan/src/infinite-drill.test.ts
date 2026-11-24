import test from "node:test";
import assert from "node:assert/strict";
import {
  INFINITE_DRILL_KINDS,
  generateInfiniteDrillSet,
  gradeInfiniteAnswer,
} from "./infinite-drill.ts";

test("infinite-drill: 固定 seed 生成确定性题目且覆盖 4 类高频题型", () => {
  const first = generateInfiniteDrillSet("mixed", 8, 20261206);
  const second = generateInfiniteDrillSet("mixed", 8, 20261206);
  assert.equal(first.length, 8);
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.slice(0, 4).map((q) => q.kind),
    [...INFINITE_DRILL_KINDS],
  );
});

test("infinite-drill: 4 类题型在容差内判定正确，超差判定错误", () => {
  for (const kind of INFINITE_DRILL_KINDS) {
    const [q] = generateInfiniteDrillSet(kind, 1, 1337);
    assert.ok(q);
    const ok = gradeInfiniteAnswer(q, q.expected.toFixed(2));
    assert.equal(ok.correct, true, `${kind} exact should pass`);

    const farValue = q.expected + Math.max(5, Math.abs(q.expected) * 0.25);
    const bad = gradeInfiniteAnswer(q, String(farValue));
    assert.equal(bad.correct, false, `${kind} far value should fail`);

    const empty = gradeInfiniteAnswer(q, "  ");
    assert.equal(empty.parsed, null);
    assert.equal(empty.correct, false);
  }
});
