import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { openReader, openWriter } from "../db.ts";
import { openFileTestDb, openTestDb } from "../testing.ts";
import { getCoverageTree } from "./coverage.ts";
import { loadActiveBlueprint } from "./priority.ts";
import { invalidateReadCache } from "./read-cache.ts";

function seedSnapshotAndBlueprint(db: ReturnType<typeof openTestDb>, name: string): void {
  const now = 1_700_000_000_000;
  db.exec("DELETE FROM keypoint_stats; DELETE FROM report_snapshots;");
  db.exec("DELETE FROM blueprint_modules; DELETE FROM blueprints;");
  db.prepare(
    `INSERT INTO blueprints (id, name, exam_date, total_questions, duration_min, is_active, created_at)
     VALUES (1, ?, '2026-12-06', 20, 30, 1, ?)`,
  ).run(name, now);
  db.prepare(
    `INSERT INTO blueprint_modules (blueprint_id, module, parent_module, question_count, target_accuracy, sort_order)
     VALUES (1, '数量关系', NULL, 20, 80, 10)`,
  ).run();
  db.prepare(
    `INSERT INTO report_snapshots (id, captured_at, quiz_id, quiz_name, forecast_score, answer_count, correct_count)
     VALUES (1, ?, 31, ?, 70, 100, 60)`,
  ).run(now, name);
  db.prepare(
    `INSERT INTO keypoint_stats (snapshot_id, keypoint_id, parent_id, name, path, depth, answer_count, correct_count, question_count, correct_ratio, target_ratio)
     VALUES (1, 1, NULL, '数量关系', '数量关系', 0, 100, 60, 1000, 60, 50)`,
  ).run();
}

test("read-cache: 只读连接同 data_version 命中缓存；外部写入后自动失效；可写连接不缓存", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kg-read-cache-"));
  const dbFile = path.join(dir, "test.db");

  try {
    const setupDb = openFileTestDb(dbFile);
    seedSnapshotAndBlueprint(setupDb, "初始蓝图");
    setupDb.close();

    const reader = openReader(dbFile);
    try {
      const tree1 = getCoverageTree(reader);
      const tree2 = getCoverageTree(reader);
      assert.strictEqual(tree1, tree2, "只读连接同一数据版本应复用同一 coverageTree 引用");

      const bp1 = loadActiveBlueprint(reader);
      const bp2 = loadActiveBlueprint(reader);
      assert.strictEqual(bp1, bp2, "只读连接同一数据版本应复用同一 activeBlueprint 引用");
      assert.equal(bp1.name, "初始蓝图");

      // 外部独立 writer 连接提交写入 → SQLite PRAGMA data_version 递增
      const writer = openWriter(dbFile);
      try {
        writer
          .prepare("UPDATE blueprints SET name = '江苏A考区' WHERE id = 1")
          .run();
        writer
          .prepare("UPDATE keypoint_stats SET answer_count = 150 WHERE keypoint_id = 1")
          .run();
      } finally {
        writer.close();
      }

      const bp3 = loadActiveBlueprint(reader);
      const tree3 = getCoverageTree(reader);
      assert.equal(bp3.name, "江苏A考区");
      assert.notStrictEqual(bp3, bp1);
      assert.equal(tree3[0]?.n, 150);
      assert.notStrictEqual(tree3, tree1);

      // 手动使所有只读连接缓存失效
      invalidateReadCache();
      const bp4 = loadActiveBlueprint(reader);
      assert.notStrictEqual(bp4, bp3);
    } finally {
      reader.close();
    }

    // 可写连接不应走缓存，同连接内写入后立刻读到最新值
    const memDb = openTestDb();
    try {
      seedSnapshotAndBlueprint(memDb, "可写A");
      const first = loadActiveBlueprint(memDb);
      assert.equal(first.name, "可写A");
      memDb.prepare("UPDATE blueprints SET name = '可写B' WHERE id = 1").run();
      const second = loadActiveBlueprint(memDb);
      assert.equal(second.name, "可写B");
    } finally {
      memDb.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
