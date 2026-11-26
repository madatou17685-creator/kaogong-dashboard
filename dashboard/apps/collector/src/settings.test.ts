import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyMigrations } from "../../../packages/db/src/migrate.ts";
import { PROJECT_ROOT, openReader, openWriter } from "../../../packages/db/src/db.ts";

const SETTINGS_SCRIPT = path.join(
  PROJECT_ROOT,
  "apps",
  "collector",
  "src",
  "settings.ts",
);

function withTempMigratedDb(fn: (dbFile: string) => void): void {
  const dir = mkdtempSync(path.join(tmpdir(), "kg-settings-test-"));
  const dbFile = path.join(dir, "fenbi.db");
  const writer = openWriter(dbFile);
  try {
    applyMigrations(writer, { quiet: true });
    writer.exec(
      `UPDATE blueprints SET exam_date = '2026-12-06' WHERE is_active = 1`,
    );
  } finally {
    writer.close();
  }
  try {
    fn(dbFile);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function runSettingsCli(dbFile: string, stdinText: string) {
  return spawnSync(
    process.execPath,
    ["--experimental-strip-types", SETTINGS_SCRIPT],
    {
      cwd: PROJECT_ROOT,
      env: { ...process.env, DB_PATH: dbFile },
      input: stdinText,
      encoding: "utf8",
    },
  );
}

test("settings writer: 非字符串 examDate 不得静默清空考期", () => {
  withTempMigratedDb((dbFile) => {
    const res = runSettingsCli(
      dbFile,
      JSON.stringify({ action: "updateExamDate", examDate: 20261206 }),
    );
    assert.equal(res.status, 1);
    const out = JSON.parse(res.stdout.trim()) as { ok: boolean };
    assert.equal(out.ok, false);

    const reader = openReader(dbFile);
    try {
      const row = reader
        .prepare("SELECT exam_date FROM blueprints WHERE is_active = 1")
        .get() as { exam_date: string | null };
      assert.equal(row.exam_date, "2026-12-06");
    } finally {
      reader.close();
    }
  });
});

test("settings writer: null 载荷安全拒绝且不写入 sync_runs", () => {
  withTempMigratedDb((dbFile) => {
    const res = runSettingsCli(dbFile, "null");
    assert.equal(res.status, 1);
    const out = JSON.parse(res.stdout.trim()) as { ok: boolean };
    assert.equal(out.ok, false);

    const reader = openReader(dbFile);
    try {
      const row = reader
        .prepare("SELECT COUNT(*) AS n FROM sync_runs")
        .get() as { n: number };
      assert.equal(row.n, 0);
    } finally {
      reader.close();
    }
  });
});

test("settings writer: modules 含 null 元素时安全拒绝", () => {
  withTempMigratedDb((dbFile) => {
    const res = runSettingsCli(
      dbFile,
      JSON.stringify({ action: "updateBlueprint", modules: [null] }),
    );
    assert.equal(res.status, 1);
    const out = JSON.parse(res.stdout.trim()) as {
      ok: boolean;
      errors: Array<{ message: string }>;
    };
    assert.equal(out.ok, false);
    assert.ok(out.errors[0]?.message.includes("无效"));
  });
});
