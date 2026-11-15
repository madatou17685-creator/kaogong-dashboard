/**
 * 测试底座（M37.2）
 *
 * `:memory:` + 真实 migrations，供 repo 写路径集成测试与 COL 断言使用。
 * 不要在生产代码里 import：它只服务于 `node --test` 与 scripts/checks。
 */
import { DatabaseSync } from "node:sqlite";
import { applyMigrations } from "./migrate.ts";

/** 打开一个已应用全部迁移的内存库。调用方负责 close()。 */
export function openTestDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:", {
    enableForeignKeyConstraints: true,
  });
  applyMigrations(db, { quiet: true });
  return db;
}

/**
 * 打开一个已应用全部迁移的文件库（M39.1 frozen fixture 用）。
 *
 * 与 openTestDb 的区别只有存储位置：verify 需要把 DB_PATH 指向文件，
 * 让生产读取路径（openReader）真正走一遍只读打开。调用方负责 close()。
 */
export function openFileTestDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file, {
    enableForeignKeyConstraints: true,
  });
  applyMigrations(db, { quiet: true });
  return db;
}
