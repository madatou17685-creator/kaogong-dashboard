import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const DASHBOARD_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const SCRIPT = path.join(DASHBOARD_ROOT, "scripts", "audit-ziliaofenxi-source.ts");
const REAL_CONTENT = path.join(DASHBOARD_ROOT, "content", "ziliaofenxi");

test("--emit-patches 不覆盖审计 CSV（内容与 mtime 不变）", () => {
  const root = mkdtempSync(path.join(tmpdir(), "kg-audit-emit-"));
  try {
    const contentRoot = path.join(root, "content");
    mkdirSync(contentRoot, { recursive: true });
    symlinkSync(REAL_CONTENT, path.join(contentRoot, "ziliaofenxi"), "dir");

    const evidenceDir = path.join(root, "docs", "evidence", "m33");
    mkdirSync(evidenceDir, { recursive: true });
    const csvPath = path.join(evidenceDir, "ziliaofenxi-source-audit.csv");
    writeFileSync(csvPath, "sentinel-before-emit\n", "utf8");

    const fixed = new Date("2026-01-01T00:00:00.000Z");
    utimesSync(csvPath, fixed, fixed);
    const beforeContent = readFileSync(csvPath, "utf8");
    const beforeMtime = statSync(csvPath).mtimeMs;

    const result = spawnSync(
      process.execPath,
      ["--experimental-strip-types", SCRIPT, "--emit-patches"],
      {
        cwd: DASHBOARD_ROOT,
        env: { ...process.env, KG_DASHBOARD_ROOT: root },
        encoding: "utf8",
        timeout: 60_000,
      },
    );

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(readFileSync(csvPath, "utf8"), beforeContent);
    assert.equal(statSync(csvPath).mtimeMs, beforeMtime);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
