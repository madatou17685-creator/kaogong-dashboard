import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyTutorial } from "../verify.ts";
import { buildLeibiTutorial } from "./build.ts";
import { LEIBI_VENN_ASSETS } from "./helpers.ts";

test("buildLeibiTutorial: 生成 11 页 / 83 题 / 332 条选项诊断 / 3 张 SVG，并通过通用校验 verifyTutorial", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kg-leibi-"));
  try {
    const summary = buildLeibiTutorial({
      contentDir: dir,
      fetchedAt: "2026-11-26T15:00:00.000Z",
    });
    assert.equal(summary.pagesWritten, 11);
    assert.equal(summary.questionCount, 83);
    assert.equal(summary.optionNoteCount, 332);
    assert.equal(summary.assetCount, 3);

    for (const asset of LEIBI_VENN_ASSETS) {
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
    assert.equal(verified.counts.pages, 11);
    assert.equal(verified.counts.questions, 83);
    assert.equal(verified.counts.unknownBlocks, 0);
    assert.equal(verified.missingAssets, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
