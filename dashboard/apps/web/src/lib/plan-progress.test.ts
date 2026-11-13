import test from "node:test";
import assert from "node:assert/strict";
import { expectedSetsForWeek, isWeekBehind } from "./plan-progress.ts";

test("第 1 天 0/1 不判落后（今天还没结束）", () => {
  const expected = expectedSetsForWeek({
    status: "current",
    targetSets: 1,
    elapsedDays: 1,
    totalDays: 7,
  });
  assert.equal(expected, 0);
  assert.equal(
    isWeekBehind({ status: "current", actualSets: 0, expectedSets: expected }),
    false,
  );
});

test("目标 2 套、第 5 天 0 套才判落后", () => {
  const expected = expectedSetsForWeek({
    status: "current",
    targetSets: 2,
    elapsedDays: 5,
    totalDays: 7,
  });
  assert.equal(expected, 1);
  assert.equal(
    isWeekBehind({ status: "current", actualSets: 0, expectedSets: expected }),
    true,
  );
  assert.equal(
    isWeekBehind({ status: "current", actualSets: 1, expectedSets: expected }),
    false,
  );
});

test("目标 1 套的周中途不因 0/1 提前判落后", () => {
  for (const elapsedDays of [1, 2, 4, 7]) {
    const expected = expectedSetsForWeek({
      status: "current",
      targetSets: 1,
      elapsedDays,
      totalDays: 7,
    });
    assert.equal(expected, 0);
    assert.equal(
      isWeekBehind({ status: "current", actualSets: 0, expectedSets: expected }),
      false,
    );
  }
});

test("非当前周不计算目标进度、也不算 behind", () => {
  assert.equal(
    expectedSetsForWeek({
      status: "future",
      targetSets: 1,
      elapsedDays: 0,
      totalDays: 7,
    }),
    null,
  );
  assert.equal(
    expectedSetsForWeek({
      status: "past",
      targetSets: 1,
      elapsedDays: 7,
      totalDays: 7,
    }),
    null,
  );
  assert.equal(
    isWeekBehind({ status: "past", actualSets: 0, expectedSets: null }),
    false,
  );
});

test("目标为 0 的保温周恒不落后", () => {
  const expected = expectedSetsForWeek({
    status: "current",
    targetSets: 0,
    elapsedDays: 3,
    totalDays: 3,
  });
  assert.equal(expected, 0);
  assert.equal(
    isWeekBehind({ status: "current", actualSets: 0, expectedSets: expected }),
    false,
  );
});
