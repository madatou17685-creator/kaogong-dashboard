import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyTutorial } from "../verify.ts";
import { KETUI_SVG_ASSETS } from "./assets-svg.ts";
import { buildKetuiTutorial } from "./build.ts";

test("buildKetuiTutorial: 生成 14 页 / 85 题 / 340 条选项诊断 / 50 张 SVG，并通过通用校验 verifyTutorial", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kg-ketui-"));
  try {
    const summary = buildKetuiTutorial({
      contentDir: dir,
      fetchedAt: "2026-11-27T02:50:00.000Z",
    });
    assert.equal(summary.pagesWritten, 14);
    assert.equal(summary.questionCount, 85);
    assert.equal(summary.optionNoteCount, 340);
    assert.equal(summary.assetCount, 50);

    for (const asset of KETUI_SVG_ASSETS) {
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
    assert.equal(verified.counts.questions, 85);
    assert.equal(verified.counts.unknownBlocks, 0);
    assert.equal(verified.missingAssets, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
