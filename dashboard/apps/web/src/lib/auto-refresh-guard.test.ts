import test from "node:test";
import assert from "node:assert/strict";
import { shouldSkipAutoRefreshPath } from "./auto-refresh-guard.ts";

test("auto-refresh-guard: 白名单看板路径允许刷新，学习/题库/申论/速算/配置与未知路径一律跳过", () => {
  // 允许自动刷新的纯展示型粉笔看板页
  assert.equal(shouldSkipAutoRefreshPath("/overview"), false);
  assert.equal(shouldSkipAutoRefreshPath("/overview/"), false);
  assert.equal(shouldSkipAutoRefreshPath("/sessions"), false);
  assert.equal(shouldSkipAutoRefreshPath("/sessions/12345"), false);
  assert.equal(shouldSkipAutoRefreshPath("/modules"), false);
  assert.equal(shouldSkipAutoRefreshPath("/modules/ziliaofenxi"), false);
  assert.equal(shouldSkipAutoRefreshPath("/errors"), false);
  assert.equal(shouldSkipAutoRefreshPath("/plan"), false);
  assert.equal(shouldSkipAutoRefreshPath("/speed"), false);
  assert.equal(shouldSkipAutoRefreshPath("/trend"), false);

  // 独立题库（首页/模考/单篇精练/专项刷题）全部跳过
  assert.equal(shouldSkipAutoRefreshPath("/qbank"), true);
  assert.equal(shouldSkipAutoRefreshPath("/qbank/ziliaofenxi-600/set/1"), true);
  assert.equal(shouldSkipAutoRefreshPath("/qbank/tuxing-700/set/1"), true);
  assert.equal(shouldSkipAutoRefreshPath("/qbank/ziliaofenxi-600/drill"), true);

  // 教程学习/刷题/讲义夹全部跳过
  assert.equal(shouldSkipAutoRefreshPath("/tutorials"), true);
  assert.equal(shouldSkipAutoRefreshPath("/tutorials/ziliaofenxi"), true);
  assert.equal(
    shouldSkipAutoRefreshPath("/tutorials/ziliaofenxi/ziliao-c1-p1"),
    true,
  );
  assert.equal(shouldSkipAutoRefreshPath("/tutorials/practice"), true);
  assert.equal(shouldSkipAutoRefreshPath("/tutorials/notebook"), true);

  // 申论全部页面（含 practice/review/arsenal/learn/q）跳过
  assert.equal(shouldSkipAutoRefreshPath("/shenlun"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/practice"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/review"), true);
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/q/jiangsu-a-2025/q1"), true);
  assert.equal(
    shouldSkipAutoRefreshPath("/shenlun/learn/sl-01-audit-reading"),
    true,
  );
  assert.equal(shouldSkipAutoRefreshPath("/shenlun/arsenal"), true);

  // 速算与配置跳过
  assert.equal(shouldSkipAutoRefreshPath("/suansuan"), true);
  assert.equal(shouldSkipAutoRefreshPath("/suansuan/drill"), true);
  assert.equal(shouldSkipAutoRefreshPath("/suansuan/infinite"), true);
  assert.equal(shouldSkipAutoRefreshPath("/settings"), true);

  // 默认封闭（fail-closed）：根路径、越级子路径与未登记路径一律跳过
  assert.equal(shouldSkipAutoRefreshPath("/"), true);
  assert.equal(shouldSkipAutoRefreshPath("/overview/extra"), true);
  assert.equal(shouldSkipAutoRefreshPath("/sessions/12345/extra"), true);
  assert.equal(shouldSkipAutoRefreshPath("/future-workbench"), true);
});
