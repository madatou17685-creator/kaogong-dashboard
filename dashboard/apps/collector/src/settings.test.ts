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

test("settings writer: applyPreset 切换云南省考且保留现有考期", () => {
  withTempMigratedDb((dbFile) => {
    const res = runSettingsCli(
      dbFile,
      JSON.stringify({ action: "applyPreset", presetId: "yunnan" }),
    );
    assert.equal(res.status, 0);
    const out = JSON.parse(res.stdout.trim()) as {
      ok: boolean;
      moduleCount: number;
      examDate: string | null;
    };
    assert.equal(out.ok, true);
    assert.equal(out.moduleCount, 6);
    assert.equal(out.examDate, "2026-12-06");

    const reader = openReader(dbFile);
    try {
      const bp = reader
        .prepare(
          "SELECT name, total_questions, duration_min, exam_date FROM blueprints WHERE is_active = 1",
        )
        .get() as {
        name: string;
        total_questions: number;
        duration_min: number;
        exam_date: string | null;
      };
      assert.equal(bp.name, "云南省考");
      assert.equal(bp.total_questions, 110);
      assert.equal(bp.duration_min, 120);
      assert.equal(bp.exam_date, "2026-12-06");
    } finally {
      reader.close();
    }
  });
});
