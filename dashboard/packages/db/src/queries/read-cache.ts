/**
 * 只读连接查询缓存（基于 SQLite PRAGMA data_version）
 *
 * 为什么安全：
 *   1. 仅当连接处于 `PRAGMA query_only = 1`（例如 openReader / web 全局只读单例）时启用；
 *      可写连接（如 collector / 迁移 / 同连接写入单测）直接跳过缓存，避免同连接写后读脏数据。
 *   2. 每次读取前检查 `PRAGMA data_version`：当外部进程/连接提交写入（如 collector 同步
 *      或 settings-writer 切换蓝图）时，SQLite 会递增 data_version，本缓存自动失效重算。
 *   3. 同一请求/渲染周期内多次调用 getCoverageTree / loadActiveBlueprint 复用同一份结果，
 *      将单页 3–7 次重复建树降为 1 次。
 */
import type { DatabaseSync } from "node:sqlite";

interface DbCacheSlot {
  epoch: number;
  dataVersion: number;
  entries: Map<string, unknown>;
}

const cacheByDb = new WeakMap<DatabaseSync, DbCacheSlot>();
let cacheEpoch = 0;

function readQueryOnlyFlag(db: DatabaseSync): boolean {
  try {
    const row = db.prepare("PRAGMA query_only").get() as
      | { query_only?: number }
      | undefined;
    return Number(row?.query_only ?? 0) === 1;
  } catch {
    return false;
  }
}

function readDataVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA data_version").get() as
    | { data_version?: number }
    | undefined;
  return Number(row?.data_version ?? 0);
}

/** 清空只读查询缓存；传入 db 时仅清该连接，不传时使所有连接缓存失效。 */
export function invalidateReadCache(db?: DatabaseSync): void {
  if (db) {
    cacheByDb.delete(db);
    return;
  }
  cacheEpoch += 1;
}

/**
 * 在只读连接上按 (epoch, data_version, key) 缓存计算结果。
 * 调用方不得原地修改返回的数组/对象。
 */
export function readCachedQuery<T>(
  db: DatabaseSync,
  key: string,
  compute: () => T,
): T {
  if (!readQueryOnlyFlag(db)) {
    cacheByDb.delete(db);
    return compute();
  }

  const dataVersion = readDataVersion(db);
  let slot = cacheByDb.get(db);
  if (!slot || slot.epoch !== cacheEpoch || slot.dataVersion !== dataVersion) {
    slot = {
      epoch: cacheEpoch,
      dataVersion,
      entries: new Map<string, unknown>(),
    };
    cacheByDb.set(db, slot);
  }

  if (slot.entries.has(key)) {
    return slot.entries.get(key) as T;
  }

  const value = compute();
  slot.entries.set(key, value);
  return value;
}
