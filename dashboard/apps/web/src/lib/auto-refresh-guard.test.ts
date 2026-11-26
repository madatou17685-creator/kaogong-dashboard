import test from "node:test";
import assert from "node:assert/strict";
import { shouldSkipAutoRefreshPath } from "./auto-refresh-guard.ts";

test("auto-refresh-guard: 专注学习/写作/计时路径跳过自动刷新，看板路径保持刷新", () => {
  assert.equal(shouldSkipAutoRefreshPath("/settings"), true);
  assert.equal(shouldSkipAutoRefreshPath("/tutorials"), true);
  assert.equal(shouldSkipAutoRefreshPath("/tutorials/ziliaofenxi/ziliao-c1-p1"), true);
  assert.equal(shouldSkipAutoRefreshPath("/tutorials/practice"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/q/jiangsu-a-2025/q1"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/essay"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/xiaoti"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/workbench"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/workbench/jiangsu-a-2025/q1"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/papers/jiangsu-a-2025"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/method"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/method/slm-01"), true);
  assert.equal(shouldSkipAutoRefreshPath("/suansuan"), true);
  assert.equal(shouldSkipAutoRefreshPath("/suansuan/drill"), true);

  assert.equal(shouldSkipAutoRefreshPath("/overview"), false);
  assert.equal(shouldSkipAutoRefreshPath("/modules"), false);
  assert.equal(shouldSkipAutoRefreshPath("/errors"), false);
  assert.equal(shouldSkipAutoRefreshPath("/plan"), false);
  assert.equal(shouldSkipAutoRefreshPath("/sessions"), false);
  assert.equal(shouldSkipAutoRefreshPath("/speed"), false);
  assert.equal(shouldSkipAutoRefreshPath("/trend"), false);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun"), false);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/practice"), false);
});
