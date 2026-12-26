import "server-only";

import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDashboardRoot } from "@/lib/db";
import {
  withLearningReaderForPath,
  withLearningWriterForPath,
} from "./learning-db-core.ts";

/**
 * 解析个人学习数据库路径（默认 <dashboard>/data/learning.db）。
 * 物理隔离于 data/fenbi.db；Next 环境下通过 getDashboardRoot() 定位根目录。
 */
export function resolveLearningDbPath(): string {
  const raw = process.env.KG_LEARNING_DB_PATH ?? "data/learning.db";
  return path.isAbsolute(raw) ? raw : path.join(getDashboardRoot(), raw);
}

/**
 * 只读访问 learning.db；库文件尚未创建、损坏或半初始化时降级返回 fallback，不触发自动建库或页面 500。
 * 复用带 inode 校验的只读单例，避免每次请求开关连接并能感知备份恢复换盘。
 */
export function withLearningReader<T>(
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  return withLearningReaderForPath(resolveLearningDbPath(), fn, fallback);
}

/**
 * 读写访问 learning.db；仅 API 写入路径使用，懒加载复用进程内单例连接。
 */
export function withLearningWriter<T>(fn: (db: DatabaseSync) => T): T {
  return withLearningWriterForPath(resolveLearningDbPath(), fn);
}
