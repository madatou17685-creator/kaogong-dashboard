import test from "node:test";
import assert from "node:assert/strict";
import { roiScore } from "./priority.ts";

const close = (actual: number, expected: number, eps = 1e-9): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

test("roi: gap=0 返回 0", () => {
  assert.equal(roiScore(0, 15, 0.5, 100), 0);
  assert.equal(roiScore(-0.1, 15, 0.5, 100), 0);
});

test("roi: unans=0 时分母为 1", () => {
  close(roiScore(0.5, 10, 1, 0), 5);
});

test("roi: 线性——gap 翻倍 ROI 翻倍", () => {
  const a = roiScore(0.1, 10, 0.2, 50);
  const b = roiScore(0.2, 10, 0.2, 50);
  close(b, a * 2);
});

test("roi: 并列关系样本 0.0239489", () => {
  close(
    roiScore(0.1616568209918945, 15, 488 / 6948, 450),
    0.02394892839762703,
  );
});
