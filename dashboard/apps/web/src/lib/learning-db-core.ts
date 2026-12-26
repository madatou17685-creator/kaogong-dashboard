import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openLearningReadonly, openLearningWriter } from "@kg/db";

const g = globalThis as unknown as {
  __kgLearningReader?: { path: string; ino: number; db: DatabaseSync };
  __kgLearningWriter?: { path: string; ino: number; db: DatabaseSync };
  __kgLearningWriteEpoch?: number;
  __kgLearningReadCache?: {
    signature: string;
    entries: Map<string, unknown>;
  };
};

const MAX_READ_CACHE_ENTRIES = 64;

function bumpWriteEpoch(): void {
  g.__kgLearningWriteEpoch = (g.__kgLearningWriteEpoch ?? 0) + 1;
  delete g.__kgLearningReadCache;
}

export function clearLearningReadCache(): void {
  delete g.__kgLearningReadCache;
}

export function getLearningDataVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA data_version").get() as
    | { data_version?: number }
    | undefined;
  return typeof row?.data_version === "number" ? row.data_version : 0;
}

export function closeCachedLearningReader(): void {
  delete g.__kgLearningReadCache;
  if (!g.__kgLearningReader) return;
  try {
    g.__kgLearningReader.db.close();
  } catch {
    // 旧连接关闭失败不影响重建只读连接
  }
  delete g.__kgLearningReader;
}

export function closeCachedLearningWriter(): void {
  delete g.__kgLearningReadCache;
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

/**
 * 带 PRAGMA data_version + inode + 进程内写版本号校验的只读缓存：
 * - 底层库未发生外部或进程内写入时直接命中内存快照，消除同库重复全表扫描；
 * - 任一连接提交写入后 data_version 或 writeEpoch 递增，自动失效并重读。
 */
export function withCachedLearningReaderForPath<T>(
  file: string,
  cacheKey: string,
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  try {
    const db = getLearningReaderForPath(file);
    if (!db) return fallback;

    const readerMeta = g.__kgLearningReader;
    const dataVersion = getLearningDataVersion(db);
    const writeEpoch = g.__kgLearningWriteEpoch ?? 0;
    const signature = `${readerMeta?.path ?? path.resolve(file)}:${readerMeta?.ino ?? 0}:${dataVersion}:${writeEpoch}`;

    if (
      !g.__kgLearningReadCache ||
      g.__kgLearningReadCache.signature !== signature
    ) {
      g.__kgLearningReadCache = { signature, entries: new Map() };
    }

    const entries = g.__kgLearningReadCache.entries;
    if (entries.has(cacheKey)) {
      return entries.get(cacheKey) as T;
    }

    const result = fn(db);
    if (entries.size >= MAX_READ_CACHE_ENTRIES) {
      entries.clear();
    }
    entries.set(cacheKey, result);
    return result;
  } catch (error) {
    if (isDegradableLearningDbError(error)) {
      closeCachedLearningReader();
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[learning-db] 只读缓存降级为 fallback: ${message}`);
      return fallback;
    }
    throw error;
  }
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
  } finally {
    bumpWriteEpoch();
  }
}
