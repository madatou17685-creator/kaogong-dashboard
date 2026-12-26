import "server-only";

import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { cache } from "react";
import {
  emptyShenlunOverviewSnapshot,
  getShenlunOverviewSnapshot,
  listMigratedStorageKeys,
  type ShenlunOverviewSnapshot,
} from "@kg/db";
import { getDashboardRoot } from "@/lib/db";
import {
  withCachedLearningReaderForPath,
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
 * 带 PRAGMA data_version 校验的只读访问；同版本下直接复用进程内快照。
 */
export function withCachedLearningReader<T>(
  cacheKey: string,
  fn: (db: DatabaseSync) => T,
  fallback: T,
): T {
  return withCachedLearningReaderForPath(
    resolveLearningDbPath(),
    cacheKey,
    fn,
    fallback,
  );
}

/**
 * 读写访问 learning.db；仅 API 写入路径使用，懒加载复用进程内单例连接。
 */
export function withLearningWriter<T>(fn: (db: DatabaseSync) => T): T {
  return withLearningWriterForPath(resolveLearningDbPath(), fn);
}

export interface ShenlunLayoutActiveSession {
  id: string;
  paperId: string;
  startedAt: number;
  durationLimitSec: number;
}

export interface ShenlunLayoutBannerData {
  migratedKeys: string[];
  activeSession: ShenlunLayoutActiveSession | null;
}

const readShenlunLayoutBannerDataPerRequest = cache(
  (): ShenlunLayoutBannerData =>
    withCachedLearningReader(
      "shenlun:layout-banner",
      (db) => {
        const migratedKeys = listMigratedStorageKeys(db);
        const hasTable = db
          .prepare(
            `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'shenlun_paper_sessions'`,
          )
          .get();
        let activeSession: ShenlunLayoutActiveSession | null = null;
        if (hasTable) {
          const row = db
            .prepare(
              `SELECT id, paper_id, started_at, duration_limit_sec
               FROM shenlun_paper_sessions
               WHERE exam_mode = 1 AND completed_at IS NULL AND abandoned_at IS NULL
               ORDER BY started_at DESC
               LIMIT 1`,
            )
            .get() as
            | {
                id: string;
                paper_id: string;
                started_at: number;
                duration_limit_sec: number;
              }
            | undefined;
          if (row) {
            activeSession = {
              id: row.id,
              paperId: row.paper_id,
              startedAt: Number(row.started_at),
              durationLimitSec: Number(row.duration_limit_sec),
            };
          }
        }
        return { migratedKeys, activeSession };
      },
      { migratedKeys: [], activeSession: null },
    ),
);

/**
 * 申论 layout 顶栏专用轻量读取（React.cache + PRAGMA data_version）：
 * 仅查询迁移标记与进行中的整卷模考，避免 layout 与子页重复执行全表扫描。
 */
export function readCachedShenlunLayoutBannerData(): ShenlunLayoutBannerData {
  return readShenlunLayoutBannerDataPerRequest();
}

const readShenlunOverviewByKeyPerRequest = cache(
  (
    cacheKey: string,
    expectedItemCounts?: Readonly<Record<string, number>>,
  ): ShenlunOverviewSnapshot =>
    withCachedLearningReader(
      cacheKey,
      (db) =>
        expectedItemCounts
          ? getShenlunOverviewSnapshot(db, { expectedItemCounts })
          : getShenlunOverviewSnapshot(db),
      emptyShenlunOverviewSnapshot(),
    ),
);

function buildExpectedItemCountsKey(
  expectedItemCounts?: Readonly<Record<string, number>>,
): string {
  if (!expectedItemCounts) return "shenlun:overview:raw";
  let count = 0;
  let sum = 0;
  for (const key in expectedItemCounts) {
    count += 1;
    sum += expectedItemCounts[key] ?? 0;
  }
  return `shenlun:overview:expected:${count}:${sum}`;
}

/**
 * 带 React.cache（同请求去重）与 PRAGMA data_version（跨请求失效）的申论总览快照读取。
 */
export function readCachedShenlunOverviewSnapshot(
  expectedItemCounts?: Readonly<Record<string, number>>,
): ShenlunOverviewSnapshot {
  const key = buildExpectedItemCountsKey(expectedItemCounts);
  return readShenlunOverviewByKeyPerRequest(key, expectedItemCounts);
}
