import test from "node:test";
import assert from "node:assert/strict";
import { resolveFreshness } from "./freshness.ts";

const NOW = Date.parse("2026-11-13T12:00:00+08:00");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

test("freshness: <6h 正常，无异常文字", () => {
  const state = resolveFreshness(NOW - 5 * HOUR, NOW);
  assert.equal(state.level, "fresh");
  assert.equal(state.dotClass, "bg-positive");
  assert.equal(state.statusText, null);
  assert.equal(state.toneClass, null);
  assert.equal(state.statusLong, "正常");
});

test("freshness: 6–24h 警告，文字说明超过 6 小时", () => {
  const state = resolveFreshness(NOW - 7 * HOUR, NOW);
  assert.equal(state.level, "warning");
  assert.equal(state.dotClass, "bg-warning");
  assert.equal(state.statusText, "超过 6 小时未同步");
  assert.equal(state.toneClass, "text-warning");
});

test("freshness: 恰好 24h 仍是警告", () => {
  const state = resolveFreshness(NOW - DAY, NOW);
  assert.equal(state.level, "warning");
  assert.equal(state.statusText, "超过 6 小时未同步");
});

test("freshness: >24h 显示过期天数", () => {
  const state = resolveFreshness(NOW - 4 * DAY - HOUR, NOW);
  assert.equal(state.level, "stale");
  assert.equal(state.dotClass, "bg-negative");
  assert.equal(state.statusText, "过期 4 天");
  assert.equal(state.toneClass, "text-negative");
  assert.match(state.statusLong, /超过 24 小时未同步/);
});

test("freshness: null 显示从未成功同步", () => {
  const state = resolveFreshness(null, NOW);
  assert.equal(state.level, "unknown");
  assert.equal(state.dotClass, "bg-warning");
  assert.equal(state.statusText, "从未成功同步");
  assert.equal(state.toneClass, "text-warning");
});
