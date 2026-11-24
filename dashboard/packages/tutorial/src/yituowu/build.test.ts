import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { verifyTutorial } from "../verify.ts";
import { buildYituowuTutorial } from "./build.ts";

test("buildYituowuTutorial emits 26 clean pages with zero verify errors", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "yituowu-build-"));
  try {
    const result = buildYituowuTutorial(tmpDir);
    assert.equal(result.pageCount, 26);
    assert.ok(
      result.questionCount >= 210,
      `expected >= 210 questions, got ${result.questionCount}`,
    );
    assert.ok(result.stemTableCount >= 12, "expected >= 12 sudoku stemTables");

    const verified = verifyTutorial({ contentDir: tmpDir });
    assert.equal(
      verified.ok,
      true,
      verified.checks
        .filter((c) => !c.ok)
        .map((c) => `${c.id}: ${c.detail}`)
        .join(" | "),
    );
    assert.equal(verified.counts.pages, 26);
    assert.equal(verified.counts.questions, result.questionCount);
    assert.equal(verified.counts.unknownBlocks, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
