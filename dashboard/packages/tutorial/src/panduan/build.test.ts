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
  assert.ok(summary.stepDrillCount >= 5, `期望至少 5 个 step-drill，实际 ${summary.stepDrillCount}`);
  assert.ok(summary.argBlockCount >= 3, `期望至少 3 个论证互动块，实际 ${summary.argBlockCount}`);
  assert.ok(summary.assetCount >= 9, `期望至少 9 张 SVG 资产，实际 ${summary.assetCount}`);
});
