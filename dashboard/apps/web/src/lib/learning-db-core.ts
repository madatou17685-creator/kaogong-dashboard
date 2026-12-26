import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openLearningReadonly, openLearningWriter } from "@kg/db";

const g = globalThis as unknown as {
  __kgLearningReader?: { path: string; ino: number; db: DatabaseSync };
  __kgLearningWriter?: { path: string; ino: number; db: DatabaseSync };
};

export function closeCachedLearningReader(): void {
  if (!g.__kgLearningReader) return;
  try {
    g.__kgLearningReader.db.close();
  } catch {
    // 旧连接关闭失败不影响重建只读连接
  }
  delete g.__kgLearningReader;
}

export function closeCachedLearningWriter(): void {
  if (!g.__kgLearningWriter) return;
  try {
    g.__kgLearningWriter.db.close();
  } catch {
    // 旧连接关闭失败不影响重建连接
  }
  delete g.__kgLearningWriter;
}

export function isDegradableLearningDbError(error: unknown): boolean {
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    if (
      code === "ERR_SQLITE_ERROR" ||
      code === "ENOENT" ||
      code === "EACCES" ||
      code === "EIO"
    ) {
      return true;
    }
  }
  const message = error instanceof Error ? error.message : String(error);
  return /not a database|malformed|corrupt|disk i\/o|no such table|no such column|unable to open|not open|closed|database is locked|busy|sqlite/i.test(
    message,
  );
}

function getLearningReaderForPath(file: string): DatabaseSync | null {
  const resolved = path.resolve(file);
  if (!existsSync(resolved)) {
    closeCachedLearningReader();
    return null;
  }

  const currentIno = statSync(resolved).ino;
  if (
    g.__kgLearningReader &&
    g.__kgLearningReader.path === resolved &&
    g.__kgLearningReader.ino === currentIno
  ) {
    return g.__kgLearningReader.db;
  }

  closeCachedLearningReader();
  const db = openLearningReadonly(resolved);
  if (!db) return null;
  g.__kgLearningReader = { path: resolved, ino: currentIno, db };
  return db;
}

/**
 * 只读访问指定路径的 learning.db：
 * - 文件不存在时返回 fallback（不触发建库）；
 * - 遇到库文件损坏、半初始化缺表/缺列或 SQLite I/O 错误时释放缓存连接并降级返回 fallback，避免页面 500。
 */
export function withLearningReaderForPath<T>(
  file: string,
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  try {
    const db = getLearningReaderForPath(file);
    if (!db) return fallback;
    return fn(db);
  } catch (error) {
    if (isDegradableLearningDbError(error)) {
      closeCachedLearningReader();
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[learning-db] 只读降级为 fallback: ${message}`);
      return fallback;
    }
    throw error;
  }
}

function getLearningWriterForPath(file: string): DatabaseSync {
  const resolved = path.resolve(file);
  const currentIno = existsSync(resolved) ? statSync(resolved).ino : null;

  if (
    g.__kgLearningWriter &&
    g.__kgLearningWriter.path === resolved &&
    currentIno !== null &&
    g.__kgLearningWriter.ino === currentIno
  ) {
    return g.__kgLearningWriter.db;
  }

  closeCachedLearningWriter();

  const db = openLearningWriter(resolved);
  const ino = existsSync(resolved) ? statSync(resolved).ino : 0;
  g.__kgLearningWriter = { path: resolved, ino, db };
  return db;
}

export function withLearningWriterForPath<T>(
  file: string,
  fn: (db: DatabaseSync) => T,
): T {
  const db = getLearningWriterForPath(file);
  try {
    return fn(db);
  } catch (error) {
    if (isDegradableLearningDbError(error)) {
      closeCachedLearningWriter();
    }
    throw error;
  }
}
