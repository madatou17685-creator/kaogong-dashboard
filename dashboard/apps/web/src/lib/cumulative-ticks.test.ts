import test from "node:test";
import assert from "node:assert/strict";
import { buildCumulativeTicks } from "./cumulative-ticks.ts";

test("cumulative ticks: 保留首月与窗口末尾", () => {
  assert.deepEqual(
    buildCumulativeTicks([
      "2026-02-01",
      "2026-03-01",
      "2026-03-31",
      "2026-04-01",
    ]),
    ["2026-02-01", "2026-03-01", "2026-04-01"],
  );
});

test("cumulative ticks: 末尾同月时替换前一个，不丢窗口末尾", () => {
  assert.deepEqual(
    buildCumulativeTicks([
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
      "2026-04-30",
    ]),
    ["2026-02-01", "2026-03-01", "2026-04-30"],
  );
});

test("cumulative ticks: 格式化后的 YY-MM 全部唯一", () => {
  const ticks = buildCumulativeTicks([
    "2026-01-05",
    "2026-02-01",
    "2026-02-15",
    "2026-03-01",
    "2026-03-20",
    "2026-04-01",
    "2026-05-01",
    "2026-06-01",
  ]);
  const labels = ticks.map((date) => date.slice(2, 7));
  assert.deepEqual(labels, [...new Set(labels)]);
});

test("cumulative ticks: 单日期与空数组", () => {
  assert.deepEqual(buildCumulativeTicks(["2026-03-01"]), ["2026-03-01"]);
  assert.deepEqual(buildCumulativeTicks([]), []);
});
