import "server-only";

import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openLearningReadonly, openLearningWriter } from "@kg/db";
import { getDashboardRoot } from "@/lib/db";

const g = globalThis as unknown as {
  __kgLearningReader?: { path: string; ino: number; db: DatabaseSync };
  __kgLearningWriter?: { path: string; ino: number; db: DatabaseSync };
};

/**
 * 解析个人学习数据库路径（默认 <dashboard>/data/learning.db）。
 * 物理隔离于 data/fenbi.db；Next 环境下通过 getDashboardRoot() 定位根目录。
 */
export function resolveLearningDbPath(): string {
  const raw = process.env.KG_LEARNING_DB_PATH ?? "data/learning.db";
  return path.isAbsolute(raw) ? raw : path.join(getDashboardRoot(), raw);
}

function closeCachedReader(): void {
  if (!g.__kgLearningReader) return;
  try {
    g.__kgLearningReader.db.close();
  } catch {
    // 旧连接关闭失败不影响重建只读连接
  }
  delete g.__kgLearningReader;
}

function getLearningReader(file: string): DatabaseSync | null {
  const resolved = path.resolve(file);
  if (!existsSync(resolved)) {
    closeCachedReader();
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

  closeCachedReader();
  const db = openLearningReadonly(resolved);
  if (!db) return null;
  g.__kgLearningReader = { path: resolved, ino: currentIno, db };
  return db;
}

/**
 * 只读访问 learning.db；库文件尚未创建时直接返回 fallback，不触发自动建库。
 * 复用带 inode 校验的只读单例，避免每次请求开关连接并能感知备份恢复换盘。
 */
export function withLearningReader<T>(
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  const db = getLearningReader(resolveLearningDbPath());
  if (!db) return fallback;
  try {
    return fn(db);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/not open|closed|corrupt|disk i\/o/i.test(message)) {
      closeCachedReader();
    }
    throw error;
  }
}

function getLearningWriter(file: string): DatabaseSync {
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

  if (g.__kgLearningWriter) {
    try {
      g.__kgLearningWriter.db.close();
    } catch {
      // 旧连接关闭失败不影响重建连接
    }
    delete g.__kgLearningWriter;
  }

  const db = openLearningWriter(resolved);
  const ino = existsSync(resolved) ? statSync(resolved).ino : 0;
  g.__kgLearningWriter = { path: resolved, ino, db };
  return db;
}

/**
 * 读写访问 learning.db；仅 API 写入路径使用，懒加载复用进程内单例连接。
 */
export function withLearningWriter<T>(fn: (db: DatabaseSync) => T): T {
  const db = getLearningWriter(resolveLearningDbPath());
  try {
    return fn(db);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/not open|closed|corrupt|disk i\/o/i.test(message)) {
      try {
        db.close();
      } catch {
        // 忽略重复关闭
      }
      delete g.__kgLearningWriter;
    }
    throw error;
  }
}
