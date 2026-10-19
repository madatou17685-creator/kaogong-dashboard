#!/usr/bin/env node
/**
 * 迁移器（T1.1）
 *
 * 运行：
 *   npm run db:migrate            # 应用未执行的迁移
 *   npm run db:migrate -- --status # 只打印清单
 *
 * 规则：
 *  - packages/db/migrations/*.sql 按文件名升序执行
 *  - schema_migrations 记录 id / checksum / applied_at
 *  - 每个文件单独一个事务；失败整体回滚
 *  - 已应用的跳过（幂等）；checksum 变化则报错退出，不静默覆盖
 *  - PRAGMA 不放 SQL 文件（WAL 不能在事务内切），见 db.ts openWriter()
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DatabaseSync } from "node:sqlite";
import { dbPath, openWriter, withTransaction } from "./db.ts";

const MIGRATIONS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "migrations",
);

interface MigrationFile {
  id: string;
  file: string;
  sql: string;
  checksum: string;
}

interface AppliedRow {
  id: string;
  checksum: string;
  applied_at: number;
}

function loadMigrations(): MigrationFile[] {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  return files.map((file) => {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    return {
      id: file.replace(/\.sql$/, ""),
      file,
      sql,
      checksum: createHash("sha256").update(sql).digest("hex").slice(0, 16),
    };
  });
}

function ensureLedger(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id         TEXT PRIMARY KEY,
      checksum   TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    )
  `);
}

function appliedMap(db: DatabaseSync): Map<string, AppliedRow> {
  const rows = db
    .prepare("SELECT id, checksum, applied_at FROM schema_migrations")
    .all() as unknown as AppliedRow[];
  return new Map(rows.map((r) => [r.id, r]));
}

function tableNames(db: DatabaseSync): string[] {
  const rows = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all() as unknown as Array<{ name: string }>;
  return rows.map((r) => r.name);
}

function main(): void {
  const statusOnly = process.argv.includes("--status");
  const migrations = loadMigrations();
  const db = openWriter();
  console.log(`db: ${dbPath()}`);

  try {
    ensureLedger(db);
    const applied = appliedMap(db);

    let ran = 0;
    for (const m of migrations) {
      const prev = applied.get(m.id);
      if (prev) {
        if (prev.checksum !== m.checksum) {
          throw new Error(
            `迁移 ${m.id} 内容已变更（checksum ${prev.checksum} → ${m.checksum}）。` +
              `已应用的迁移不允许修改；请新增一个迁移文件。`,
          );
        }
        console.log(`skip  ${m.id}  (applied ${new Date(prev.applied_at).toISOString()})`);
        continue;
      }

      if (statusOnly) {
        console.log(`todo  ${m.id}`);
        continue;
      }

      withTransaction(db, () => {
        db.exec(m.sql);
        db.prepare(
          "INSERT INTO schema_migrations (id, checksum, applied_at) VALUES (?, ?, ?)",
        ).run(m.id, m.checksum, Date.now());
      });
      ran += 1;
      console.log(`apply ${m.id}  ✓`);
    }

    console.log(
      `${ran} applied, ${migrations.length - ran} skipped, ${migrations.length} total`,
    );
    console.log(`tables (${tableNames(db).length}): ${tableNames(db).join(", ")}`);
  } finally {
    db.close();
  }
}

try {
  main();
} catch (e) {
  console.error(`✗ migrate failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
