import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveShenlunAnswerLayout,
  resolveShenlunMaterialLocate,
} from "./shenlun-answer-layout.ts";

test("layout: 窄容器单列、无竖排统计", () => {
  const layout = resolveShenlunAnswerLayout({
    containerWidth: 320,
    isEssay: false,
    focusMode: false,
  });
  assert.equal(layout.columns, 1);
  assert.equal(layout.statsColumns, 1);
  assert.equal(layout.textareaWidth, 320);
});

test("layout: 520 单列 2 统计列，740 开始分栏", () => {
  const medium = resolveShenlunAnswerLayout({
    containerWidth: 520,
    isEssay: false,
    focusMode: false,
  });
  assert.equal(medium.columns, 1);
  assert.equal(medium.statsColumns, 2);
  const split = resolveShenlunAnswerLayout({
    containerWidth: 740,
    isEssay: false,
    focusMode: false,
  });
  assert.equal(split.columns, 2);
  assert.equal(split.statsColumns, 3);
  assert.ok(split.textareaWidth >= 340);
});

test("layout: 专注模式强制单列并隐藏题干面板", () => {
  const focus = resolveShenlunAnswerLayout({
    containerWidth: 1112,
    isEssay: true,
    focusMode: true,
  });
  assert.equal(focus.columns, 1);
  assert.equal(focus.showQuestionPanel, false);
  assert.ok(focus.textareaWidth >= 800);
});

test("material locate: 抽屉优先，桌面才直接滚动", () => {
  const mobile = resolveShenlunMaterialLocate({
    drawerAvailable: true,
    paragraphId: "m1-p1",
  });
  assert.equal(mobile.kind, "open-drawer");
  assert.equal(mobile.targetId, "shenlun-paragraph-m1-p1");
  const desktop = resolveShenlunMaterialLocate({
    drawerAvailable: false,
    paragraphId: "m1-p1",
  });
  assert.equal(desktop.kind, "scroll");
});
