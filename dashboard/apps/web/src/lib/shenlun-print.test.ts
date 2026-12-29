import assert from "node:assert/strict";
import test from "node:test";
import { buildShenlunPrintSheetHtml } from "./shenlun-print.ts";

test("buildShenlunPrintSheetHtml includes question title, 25-col red line marker, and supports blank & filled sheets", () => {
  const blankHtml = buildShenlunPrintSheetHtml({
    title: "2026 广东市直 · 第 1 题 · 归纳概括",
    wordLimitMax: 200,
    wordLimitLabel: "不超过200字",
    blankSheet: true,
  });
  assert.ok(blankHtml.includes("2026 广东市直 · 第 1 题 · 归纳概括"));
  assert.ok(blankHtml.includes("空白手写练习纸"));
  assert.ok(blankHtml.includes("limit-cell"));
  assert.ok(blankHtml.includes("红线第 200 格"));

  const filledHtml = buildShenlunPrintSheetHtml({
    title: "2026 广东市直 · 第 1 题 · 归纳概括",
    wordLimitMax: 50,
    wordLimitLabel: "不超过50字",
    blankSheet: false,
    text: "一、强化统筹协调，推动资源下沉基层，切实提升公共服务供给质量与精准化水平。".repeat(2),
  });
  assert.ok(filledHtml.includes("已填作答复核稿"));
  assert.ok(filledHtml.includes("overflow-filled"));
});
