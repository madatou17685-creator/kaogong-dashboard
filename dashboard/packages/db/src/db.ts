import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

/**
 * 代码根目录（dashboard/）。
 * 本文件位于 dashboard/packages/db/src/db.ts → 向上三级即 dashboard/。
 */
export const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

/** 解析相对路径：优先当作 dashboard/ 下的相对路径，绝对路径原样返回 */
export function resolveFromRoot(p: string): string {
  return path.isAbsolute(p) ? p : path.join(PROJECT_ROOT, p);
}

/** 数据库文件路径（默认 data/fenbi.db，可用 DB_PATH 覆盖） */
export function dbPath(): string {
  return resolveFromRoot(process.env.DB_PATH ?? "data/fenbi.db");
}

/**
 * 写连接（**只有 apps/collector 与迁移脚本可用**）。
 *
 * PRAGMA 一律在这里设置，不写进 migrations/*.sql：
 *  - journal_mode = WAL 不能在事务内切换
 *    （实测报 `cannot change into wal mode from within a transaction`），
 *    而迁移文件是包在事务里执行的。
 *  - foreign_keys 虽然 Node 24 默认已开，仍显式打开，避免依赖运行时默认值。
 */
export function openWriter(file: string = dbPath()): DatabaseSync {
  const dir = path.dirname(file);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(file, {
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA synchronous = NORMAL");
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}

/**
 * 读连接（apps/web 专用，**只读**）。
 *
 * 本任务（T1.1-T1.4）不接 web，但先把入口定死，避免后续有人直接
 * new DatabaseSync() 拿可写连接去跑查询。
 */
export function openReader(file: string = dbPath()): DatabaseSync {
  const db = new DatabaseSync(file, {
    readOnly: true,
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });
  db.exec("PRAGMA busy_timeout = 5000");
  try {
    db.exec("PRAGMA query_only = ON");
  } catch {
    // readOnly: true 已限制写入；query_only 供只读查询缓存识别连接只读状态
  }
  return db;
}

/**
 * 在单个事务里执行 fn。失败自动 ROLLBACK 并重新抛出。
 * 不支持嵌套（node:sqlite 会报 `cannot start a transaction within a transaction`）。
 */
export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // 回滚失败说明事务已被 SQLite 自动回滚，忽略
    }
    throw e;
  }
}
