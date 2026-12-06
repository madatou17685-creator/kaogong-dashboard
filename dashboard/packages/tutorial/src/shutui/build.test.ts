import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyTutorial } from "../verify.ts";
import { SHUTUI_SVG_ASSETS } from "./assets-svg.ts";
import { buildShutuiTutorial } from "./build.ts";

test("buildShutuiTutorial: 生成 14 页 / 82 题 / 328 条选项诊断 / 12 张 SVG，并通过通用校验 verifyTutorial", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kg-shutui-"));
  try {
    const summary = buildShutuiTutorial({
      contentDir: dir,
      fetchedAt: "2026-12-04T07:00:00.000Z",
    });
    assert.equal(summary.pagesWritten, 14);
    assert.equal(summary.questionCount, 82);
    assert.equal(summary.optionNoteCount, 328);
    assert.equal(summary.assetCount, 12);

    for (const asset of SHUTUI_SVG_ASSETS) {
      assert.match(asset.fileName, /^[a-f0-9]{64}\.svg$/);
      assert.ok(
        existsSync(path.join(dir, "assets", asset.fileName)),
        `缺少 SVG 资产 ${asset.fileName}`,
      );
    }

    const verified = verifyTutorial({ contentDir: dir });
    assert.equal(
      verified.ok,
      true,
      verified.checks
        .filter((c) => !c.ok)
        .map((c) => `${c.id}: ${c.detail}`)
        .join(" | "),
    );
    assert.equal(verified.counts.pages, 14);
    assert.equal(verified.counts.questions, 82);
    assert.equal(verified.counts.unknownBlocks, 0);
    assert.equal(verified.missingAssets, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
