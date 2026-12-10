import assert from "node:assert/strict";
import test from "node:test";
import { buildZiliaofenxiTutorial } from "./build.ts";

test("资料分析（花生十三）dry-run 构建与结构完整性校验", () => {
  const summary = buildZiliaofenxiTutorial({
    contentDir: "/tmp/ziliaofenxi-dry-run-unused",
    dryRun: true,
    fetchedAt: "2026-12-11T00:00:00.000Z",
  });
  assert.equal(summary.pagesWritten, 28);
  assert.ok(summary.questionCount >= 140, `期望 >=140 题，实际 ${summary.questionCount}`);
  assert.equal(summary.optionNoteCount, summary.questionCount * 4);
  assert.ok(summary.calcInputCount >= 20, `期望 >=20 个手算微练，实际 ${summary.calcInputCount}`);
  assert.ok(summary.assetCount >= 40, `期望 >=40 张图资产，实际 ${summary.assetCount}`);
});
