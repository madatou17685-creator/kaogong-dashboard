import "server-only";

import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openLearningReadonly, openLearningWriter } from "@kg/db";
import { getDashboardRoot } from "@/lib/db";

/**
 * 解析个人学习数据库路径（默认 <dashboard>/data/learning.db）。
 * 物理隔离于 data/fenbi.db；Next 环境下通过 getDashboardRoot() 定位根目录。
 */
export function resolveLearningDbPath(): string {
  const raw = process.env.KG_LEARNING_DB_PATH ?? "data/learning.db";
  return path.isAbsolute(raw) ? raw : path.join(getDashboardRoot(), raw);
}

/**
 * 只读访问 learning.db；库文件尚未创建时直接返回 fallback，不触发自动建库。
 */
export function withLearningReader<T>(
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  const db = openLearningReadonly(resolveLearningDbPath());
  if (!db) return fallback;
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

/**
 * 读写访问 learning.db；仅 API 写入路径使用，自动建库建表并在结束时关闭句柄。
 */
export function withLearningWriter<T>(fn: (db: DatabaseSync) => T): T {
  const db = openLearningWriter(resolveLearningDbPath());
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
