import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { verifyTutorial } from "../verify.ts";
import { buildDingyiTutorial } from "./build.ts";

test("buildDingyiTutorial: 生成 6 页 / 26 题 / 104 条选项诊断，并通过通用校验 verifyTutorial", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kg-dingyi-"));
  try {
    const summary = buildDingyiTutorial({
      contentDir: dir,
      fetchedAt: "2026-11-23T12:00:00.000Z",
    });
    assert.equal(summary.pagesWritten, 6);
    assert.equal(summary.questionCount, 26);
    assert.equal(summary.optionNoteCount, 104);

    const verified = verifyTutorial({ contentDir: dir });
    assert.equal(
      verified.ok,
      true,
      verified.checks
        .filter((c) => !c.ok)
        .map((c) => `${c.id}: ${c.detail}`)
        .join(" | "),
    );
    assert.equal(verified.counts.pages, 6);
    assert.equal(verified.counts.questions, 26);
    assert.equal(verified.counts.unknownBlocks, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
