import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildShuliangTutorial } from "./build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

test("buildShuliangTutorial dryRun 校验 32 讲结构、题库、微练与交互教具", () => {
  const summary = buildShuliangTutorial({
    contentDir: path.join(ROOT, "content", "shuliang"),
    dryRun: true,
  });

  assert.equal(summary.pagesWritten, 32);
  assert.ok(summary.questionCount >= 380, `期望至少 380 题，实际 ${summary.questionCount}`);
  assert.equal(summary.optionNoteCount, summary.questionCount * 4);
  assert.equal(summary.recognitionTaggedCount, summary.questionCount);
  assert.ok(summary.guangdongExamCount >= 60, `期望广东真题 ≥ 60，实际 ${summary.guangdongExamCount}`);
  assert.equal(summary.visualLabCount, 7);
  assert.ok(summary.stepDrillCount >= 32, `期望至少 32 组 step-drill，实际 ${summary.stepDrillCount}`);
  assert.ok(summary.mindMapCount >= 32, `期望至少 32 张 mind-map，实际 ${summary.mindMapCount}`);
  assert.ok(summary.assetCount >= 44, `期望至少 44 张 SVG，实际 ${summary.assetCount}`);
});
