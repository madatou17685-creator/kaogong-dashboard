import assert from "node:assert/strict";
import test from "node:test";
import { buildZiliaofenxiTutorial } from "./build.ts";

test("资料分析（花生十三）dry-run 构建与结构完整性校验", () => {
  const summary = buildZiliaofenxiTutorial({
    contentDir: "/tmp/ziliaofenxi-dry-run-unused",
    dryRun: true,
    fetchedAt: "2026-12-11T00:00:00.000Z",
  });
  assert.equal(summary.pagesWritten, 30);
  assert.ok(summary.questionCount >= 210, `期望 >=210 题，实际 ${summary.questionCount}`);
  assert.equal(summary.optionNoteCount, summary.questionCount * 4);
  assert.ok(summary.calcInputCount >= 65, `期望 >=65 个手算微练，实际 ${summary.calcInputCount}`);
  assert.ok(summary.stepDrillCount >= 16, `期望 >=16 组互动微练，实际 ${summary.stepDrillCount}`);
  assert.equal(summary.visualLabCount, 4);
  assert.ok(summary.materialHighlightCount >= 2, `期望 >=2 个材料圈画，实际 ${summary.materialHighlightCount}`);
  assert.ok(summary.assetCount >= 58, `期望 >=58 张图资产，实际 ${summary.assetCount}`);
});
