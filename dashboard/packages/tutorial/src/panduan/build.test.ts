import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { buildPanduanContent } from "./build.ts";
import { PANDUAN_LESSONS } from "./course.ts";

test("buildPanduanContent dryRun 校验全课结构、题量、互动块与 SVG 资产", () => {
  const summary = buildPanduanContent({
    contentDir: path.join(process.cwd(), "content", "panduan"),
    dryRun: true,
  });

  assert.equal(summary.dryRun, true);
  assert.equal(summary.pagesWritten, PANDUAN_LESSONS.length);
  assert.ok(summary.pagesWritten >= 35, `期望至少 35 讲，实际 ${summary.pagesWritten}`);
  assert.ok(summary.questionCount >= 400, `期望至少 400 题，实际 ${summary.questionCount}`);
  assert.equal(summary.optionNoteCount, summary.questionCount * 4);
  assert.equal(summary.recognitionTaggedCount, summary.questionCount);
  assert.ok(summary.examYearCount >= 400, `期望至少 400 题带年份，实际 ${summary.examYearCount}`);
  assert.ok(summary.guangdongExamCount >= 35, `期望至少 35 道广东真题，实际 ${summary.guangdongExamCount}`);
  assert.ok(summary.stepDrillCount >= 26, `期望至少 26 个 step-drill，实际 ${summary.stepDrillCount}`);
  assert.ok(summary.argBlockCount >= 17, `期望至少 17 个论证互动块，实际 ${summary.argBlockCount}`);
  assert.ok(summary.assetCount >= 21, `期望至少 21 张 SVG 资产，实际 ${summary.assetCount}`);
});
