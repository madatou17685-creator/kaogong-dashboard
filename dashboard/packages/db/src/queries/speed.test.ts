import test from "node:test";
import assert from "node:assert/strict";
import { median, p90, percentile } from "./speed.ts";

const close = (actual: number | null, expected: number, eps = 1e-9): void => {
  assert.ok(actual !== null, "actual is null");
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

test("percentile: 1..100 → P90=90.1 / P50=50.5（线性插值）", () => {
  const values = Array.from({ length: 100 }, (_, i) => i + 1);
  close(p90(values), 90.1);
  close(median(values), 50.5);
});

test("percentile: n=1 返回该值", () => {
  close(percentile([42], 0.5), 42);
  close(percentile([42], 0.9), 42);
});

test("percentile: 线性插值公式（[0,10] P25=2.5）", () => {
  close(percentile([0, 10], 0.25), 2.5);
});

test("percentile: 空数组返回 null", () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(median([]), null);
  assert.equal(p90([]), null);
});
