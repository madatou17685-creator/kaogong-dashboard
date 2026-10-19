import test from "node:test";
import assert from "node:assert/strict";
import { computeGaps, computeStreaks } from "./habits.ts";

test("streakGap: 空数组 → 0/0，断档 []", () => {
  assert.deepEqual(computeStreaks([], "2026-10-19"), {
    longest: 0,
    current: 0,
  });
  assert.deepEqual(computeGaps([]), []);
});

test("streakGap: 单日 → 连续 1，断档 []", () => {
  assert.deepEqual(computeStreaks(["2026-10-19"], "2026-10-19"), {
    longest: 1,
    current: 1,
  });
  assert.deepEqual(computeGaps(["2026-10-19"]), []);
});

test("streakGap: 连续 6 天 → 6", () => {
  const dates = [
    "2026-03-06",
    "2026-03-07",
    "2026-03-08",
    "2026-03-09",
    "2026-03-10",
    "2026-03-11",
  ];
  assert.deepEqual(computeStreaks(dates, "2026-03-11"), {
    longest: 6,
    current: 6,
  });
});

test("streakGap: 断档 326 天 fixture", () => {
  const gaps = computeGaps(["2023-02-09", "2024-01-01"]);
  assert.deepEqual(gaps, [
    { from: "2023-02-09", to: "2024-01-01", days: 326 },
  ]);
});

test("streakGap: 断档 400 天 fixture", () => {
  const gaps = computeGaps(["2024-10-15", "2025-11-19"]);
  assert.deepEqual(gaps, [
    { from: "2024-10-15", to: "2025-11-19", days: 400 },
  ]);
});

test("streakGap: 当前连续只从 asOf 或前一天向前算", () => {
  assert.deepEqual(computeStreaks(["2026-10-17"], "2026-10-19"), {
    longest: 1,
    current: 0,
  });
  assert.deepEqual(computeStreaks(["2026-10-18"], "2026-10-19"), {
    longest: 1,
    current: 1,
  });
});
