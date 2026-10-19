import test from "node:test";
import assert from "node:assert/strict";
import { isValidExam, populationStdDev } from "./sessions.ts";

test("validExam: 0.89 → partial", () => {
  assert.equal(isValidExam(89, 100), false);
});

test("validExam: 0.9 → valid（边界含）", () => {
  assert.equal(isValidExam(90, 100), true);
});

test("validExam: 0.91 → valid", () => {
  assert.equal(isValidExam(91, 100), true);
});

test("validExam: question_count=0 → false，不产生 NaN/Infinity", () => {
  assert.equal(isValidExam(0, 0), false);
  assert.equal(isValidExam(10, 0), false);
});

test("populationStdDev: 锁定总体公式（÷n）", () => {
  const values = [64, 57, 66, 61, 61, 60.41, 66.9, 63, 68.1, 61.7, 68, 65.3, 61.3, 73.3, 66.2];
  assert.ok(Math.abs(populationStdDev(values) - 3.92446310553) < 1e-9);
  assert.ok(Math.abs(populationStdDev(values) - 4.06220524205) > 0.05);
});
