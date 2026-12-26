import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  LEARNING_SCHEMA_VERSION,
  emptyShenlunOverviewSnapshot,
  ensureLearningSchema,
  getAllCourseSummaries,
  getShenlunOverviewSnapshot,
  openLearningWriter,
} from "@kg/db";
import {
  closeCachedLearningReader,
  closeCachedLearningWriter,
  withLearningReaderForPath,
} from "./learning-db-core.ts";

function makeTempDir(): string {
  return mkdtempSync(path.join(os.tmpdir(), "kaogong-b1a-ldb-"));
}

test("withLearningReaderForPath: 不存在的库文件直接返回 fallback 且不建库", () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, "missing.db");
    const out = withLearningReaderForPath(
      file,
      (db) => getAllCourseSummaries(db),
      {},
    );
    assert.deepEqual(out, {});
    assert.equal(existsSync(file), false);
  } finally {
    closeCachedLearningReader();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("withLearningReaderForPath: 损坏库文件降级返回 fallback 不抛 500", () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, "corrupt.db");
    writeFileSync(file, "THIS IS NOT A VALID SQLITE DATABASE FILE!!!", "utf8");

    const fallback = emptyShenlunOverviewSnapshot();
    const out = withLearningReaderForPath(
      file,
      (db) => getShenlunOverviewSnapshot(db),
      fallback,
    );
    assert.deepEqual(out, fallback);
  } finally {
    closeCachedLearningReader();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("withLearningReaderForPath: 半初始化缺表库降级返回 fallback，修复建表后自动恢复可读", () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, "partial.db");
    // 构造仅有无关表的半初始化 SQLite 库
    const raw = new DatabaseSync(file);
    raw.exec("CREATE TABLE dummy_partial (id INTEGER PRIMARY KEY)");
    raw.close();

    const degraded = withLearningReaderForPath(
      file,
      (db) =>
        db.prepare("SELECT COUNT(*) AS c FROM lesson_progress").get() as {
          c: number;
        },
      { c: -1 },
    );
    assert.deepEqual(degraded, { c: -1 });

    // 修复建全表后再次读取（同路径同 inode），应自动重开连接并正常返回
    const writer = openLearningWriter(file);
    writer.close();

    const recovered = withLearningReaderForPath(
      file,
      (db) => {
        const row = db
          .prepare("SELECT COUNT(*) AS c FROM lesson_progress")
          .get() as { c: number };
        return { c: Number(row.c) };
      },
      { c: -1 },
    );
    assert.deepEqual(recovered, { c: 0 });
  } finally {
    closeCachedLearningReader();
    closeCachedLearningWriter();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("withLearningReaderForPath: 非数据库业务代码 TypeError 不应被误吞", () => {
  const dir = makeTempDir();
  try {
    const file = path.join(dir, "valid.db");
    const writer = openLearningWriter(file);
    writer.close();

    assert.throws(
      () =>
        withLearningReaderForPath(
          file,
          () => {
            throw new TypeError("unexpected caller bug");
          },
          "fallback",
        ),
      /unexpected caller bug/,
    );
  } finally {
    closeCachedLearningReader();
    closeCachedLearningWriter();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensureLearningSchema: 单事务建表原子性（成功写全版本号；中途冲突整体回滚不留半初始化表）", () => {
  const okDb = new DatabaseSync(":memory:");
  try {
    ensureLearningSchema(okDb);
    const meta = okDb
      .prepare("SELECT value FROM schema_meta WHERE key = 'schema_version'")
      .get() as { value: string };
    assert.equal(meta.value, String(LEARNING_SCHEMA_VERSION));
  } finally {
    okDb.close();
  }

  // 制造 schema_meta 冲突触发 DDL 后段失败，验证前面建的新表一并回滚
  const failDb = new DatabaseSync(":memory:");
  try {
    failDb.exec(
      "CREATE TABLE schema_meta (key TEXT PRIMARY KEY, wrong_col TEXT NOT NULL)",
    );
    assert.throws(() => ensureLearningSchema(failDb));
    const created = failDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'lesson_progress'",
      )
      .get();
    assert.equal(created, undefined);
  } finally {
    failDb.close();
  }
});
