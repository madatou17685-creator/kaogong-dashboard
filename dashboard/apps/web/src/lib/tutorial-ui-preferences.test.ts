import test from "node:test";
import assert from "node:assert/strict";
import {
  parseReaderUiPreferences,
  writeHideQuestionHints,
} from "./tutorial-ui-preferences.ts";

test("UI 偏好：默认关闭；坏 JSON/坏字段回退", () => {
  assert.deepEqual(parseReaderUiPreferences(null), {
    hideQuestionHints: false,
  });
  assert.deepEqual(parseReaderUiPreferences("{bad"), {
    hideQuestionHints: false,
  });
  assert.deepEqual(parseReaderUiPreferences(JSON.stringify([])), {
    hideQuestionHints: false,
  });
  assert.deepEqual(
    parseReaderUiPreferences(JSON.stringify({ hideQuestionHints: "yes" })),
    { hideQuestionHints: false },
  );
  assert.deepEqual(
    parseReaderUiPreferences(JSON.stringify({ hideQuestionHints: true })),
    { hideQuestionHints: true },
  );
});

test("UI 偏好：写 hideQuestionHints 保留 fontScale 等字段", () => {
  const raw = JSON.stringify({ fontScale: 1.1, unknown: "keep" });
  const next = JSON.parse(writeHideQuestionHints(raw, true)) as Record<
    string,
    unknown
  >;
  assert.equal(next.hideQuestionHints, true);
  assert.equal(next.fontScale, 1.1);
  assert.equal(next.unknown, "keep");

  const off = JSON.parse(writeHideQuestionHints(JSON.stringify(next), false)) as Record<
    string,
    unknown
  >;
  assert.equal(off.hideQuestionHints, false);
  assert.equal(off.fontScale, 1.1);
});

test("UI 偏好：坏 JSON 写回时重建，不抛错", () => {
  const next = JSON.parse(writeHideQuestionHints("{bad", true)) as Record<
    string,
    unknown
  >;
  assert.deepEqual(next, { hideQuestionHints: true });
});
