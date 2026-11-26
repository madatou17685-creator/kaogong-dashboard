import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openLearningWriter, openReader, recordSuansuanRun } from "@kg/db";
import {
  KEEP,
  LEARNING_BACKUP_FILE_RE,
  selectBackupsToDelete,
} from "./backup.ts";

function backups(count: number, prefix = "fenbi"): string[] {
  return Array.from(
    { length: count },
    (_, index) => `${prefix}-20260101-${String(index).padStart(6, "0")}.db`,
  );
}

test("selectBackupsToDelete: 14 份 → 不删除", () => {
  const files = backups(KEEP);
  assert.deepEqual(selectBackupsToDelete(files, KEEP), []);
});

test("selectBackupsToDelete: 15 份 → 删除最旧 1 份", () => {
  const files = backups(15);
  assert.deepEqual(selectBackupsToDelete(files, KEEP), [files[0]]);
});

test("selectBackupsToDelete: 非匹配文件忽略，不参与排序与删除", () => {
  const files = [
    ...backups(15),
    ...backups(15, "learning"),
    "fenbi-20260101-000000.db-wal",
    "fenbi-20260101-000000.db-shm",
    "notes.txt",
    "other.db",
    ".DS_Store",
  ];
  assert.deepEqual(selectBackupsToDelete(files, KEEP), [files[0]]);
  assert.deepEqual(
    selectBackupsToDelete(files, KEEP, LEARNING_BACKUP_FILE_RE),
    ["learning-20260101-000000.db"],
  );
});

test("selectBackupsToDelete: 0 份 → 不删除", () => {
  assert.deepEqual(selectBackupsToDelete([], KEEP), []);
});

test("backup VACUUM INTO: openReader 关闭 query_only 后可完整快照 WAL 数据", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "kg-vacuum-test-"));
  try {
    const src = path.join(dir, "learning.db");
    const dst = path.join(dir, "learning-snap.db");
    const writer = openLearningWriter(src);
    recordSuansuanRun(writer, {
      id: "run-vacuum-1",
      mode: "type",
      practiceMode: "practice",
      label: "求和",
      itemCount: 5,
      answeredCount: 5,
      correctCount: 5,
      activeMs: 5000,
      at: 1_760_000_000_000,
    });
    writer.close();

    const reader = openReader(src);
    try {
      reader.exec("PRAGMA query_only = OFF");
      reader.exec(`VACUUM INTO '${dst.replace(/'/g, "''")}'`);
    } finally {
      reader.close();
    }

    const snap = openReader(dst);
    try {
      const integrity = snap.prepare("PRAGMA integrity_check").get() as Record<
        string,
        unknown
      >;
      assert.equal(Object.values(integrity)[0], "ok");
      const count = snap
        .prepare("SELECT COUNT(*) AS n FROM suansuan_runs")
        .get() as { n: number };
      assert.equal(count.n, 1);
    } finally {
      snap.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
