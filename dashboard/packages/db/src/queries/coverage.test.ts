import test from "node:test";
import assert from "node:assert/strict";
import {
  coverageRatio,
  gapAgainstTarget,
  shrinkAccuracy,
  summarizeDepth0,
} from "./coverage.ts";

const close = (actual: number, expected: number, eps = 1e-9): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

test("shrink: n=0 返回 prior", () => {
  close(shrinkAccuracy(0, 0, 0.6), 0.6);
});

test("shrink: prior=0.6, correct=1, n=1 → 0.619", () => {
  close(shrinkAccuracy(1, 1, 0.6), 13 / 21);
  close(shrinkAccuracy(1, 1, 0.6), 0.6190476190476191);
});

test("shrink: target 达成时 gap 不为负", () => {
  assert.equal(gapAgainstTarget(0.8, 0.8), 0);
  assert.equal(gapAgainstTarget(0.9, 0.8), 0);
  close(gapAgainstTarget(0.7, 0.8), 0.1);
});

test("shrink: 正常值（并列关系 n=38/c=23/prior=70.12%）", () => {
  close(shrinkAccuracy(23, 38, 0.7011952191235059), 0.6383431790081056);
});

test("coverage: 父节点不 sum 子节点", () => {
  const nodes = [
    { keypointId: 1, parentId: null, depth: 0, n: 244, q: 3975 },
    { keypointId: 2, parentId: 1, depth: 1, n: 300, q: 5000 },
    { keypointId: 3, parentId: 1, depth: 1, n: 189, q: 2952 },
  ];
  const totals = summarizeDepth0(nodes);
  assert.equal(totals.answered, 244);
  assert.equal(totals.bank, 3975);
  close(totals.coverage ?? 0, 244 / 3975);
});

test("coverage: 总计只加 depth=0", () => {
  const nodes = [
    { keypointId: 1, parentId: null, depth: 0, n: 100, q: 1000 },
    { keypointId: 2, parentId: null, depth: 0, n: 200, q: 2000 },
    { keypointId: 3, parentId: 1, depth: 1, n: 999, q: 9999 },
  ];
  const totals = summarizeDepth0(nodes);
  assert.equal(totals.answered, 300);
  assert.equal(totals.bank, 3000);
  close(totals.coverage ?? 0, 0.1);
});

test("coverage: n=0 返回 0，不是 NaN；q=0 返回 null", () => {
  assert.equal(coverageRatio(0, 100), 0);
  assert.ok(!Number.isNaN(coverageRatio(0, 100)));
  assert.equal(coverageRatio(10, 0), null);
});
