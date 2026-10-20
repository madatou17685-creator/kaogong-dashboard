import test from "node:test";
import assert from "node:assert/strict";
import { KEEP, selectBackupsToDelete } from "./backup.ts";

function backups(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `fenbi-20260101-${String(index).padStart(6, "0")}.db`,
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
    "fenbi-20260101-000000.db-wal",
    "fenbi-20260101-000000.db-shm",
    "notes.txt",
    "other.db",
    ".DS_Store",
  ];
  assert.deepEqual(selectBackupsToDelete(files, KEEP), [files[0]]);
});

test("selectBackupsToDelete: 0 份 → 不删除", () => {
  assert.deepEqual(selectBackupsToDelete([], KEEP), []);
});
