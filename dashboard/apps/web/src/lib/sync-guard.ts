/**
 * 手动同步的防抖判定（纯函数，供 /api/sync 与单测共用）。
 *
 * 顺序在调用方（manual-sync.ts）里严格执行：
 *   a. inFlight
 *   b. 60s 模块时间戳
 *   c. 查 sync_runs（running 3 分钟 / recent completed 60 秒）
 *   d. 置位
 *   e. spawn
 *
 * 这个函数把 a/b/c 的判定收在一起，便于覆盖边界；调用方会先传
 * recentRun: null 做本地判定，再查库后做一次远程判定，确保不会在
 * 查库期间被第二个请求穿透。
 */
import type { DatabaseSync } from "node:sqlite";

export const SYNC_DEBOUNCE_MS = 60_000;

/**
 * running 的僵尸窗口。
 *
 * 必须与 `apps/collector/src/run-lock.ts` 的 `LOCK_STALE_MS` 保持同步：
 * collector 每 30s 续 heartbeat，3 分钟没心跳才视为僵尸。
 */
export const SYNC_STALE_RUN_MS = 3 * 60_000;

/** running 时给客户端的重试建议 */
const RUNNING_RETRY_MS = 5_000;

export interface SyncGuardRun {
  id: number;
  status: string;
  startedAt: number;
  /** collector 的心跳；旧行可能为 null，回退到 startedAt */
  heartbeatAt?: number | null;
}

export function readRecentIncrementalRunFromDb(
  db: DatabaseSync,
  now: number,
): SyncGuardRun | null {
  const row = db
    .prepare(
      `SELECT id, status, started_at, heartbeat_at
         FROM sync_runs
        WHERE (status = 'running' AND COALESCE(heartbeat_at, started_at) > ?)
           OR (
             mode = 'incremental'
             AND status NOT IN ('locked', 'auth_error')
             AND started_at > ?
           )
        ORDER BY CASE WHEN status = 'running' THEN 0 ELSE 1 END, id DESC
        LIMIT 1`,
    )
    .get(now - SYNC_STALE_RUN_MS, now - SYNC_DEBOUNCE_MS) as
    | {
        id: number;
        status: string;
        started_at: number;
        heartbeat_at: number | null;
      }
    | undefined;

  return row
    ? {
        id: row.id,
        status: row.status,
        startedAt: row.started_at,
        heartbeatAt: row.heartbeat_at,
      }
    : null;
}

/** 撞锁或鉴权失效不应误占 60s 冷却窗口，用户更新 Cookie 或锁释放后应允许立刻重试 */
export function shouldRollbackManualSyncCooldown(result: {
  kind: string;
  reason?: string;
  status?: string;
}): boolean {
  if (result.kind === "busy" && result.reason === "locked") return true;
  if (result.kind === "done" && result.status === "auth_error") return true;
  return false;
}

export type SyncGuardDecision =
  | { ok: true }
  | {
      ok: false;
      reason: "busy";
      retryAfterMs: number;
      runningRunId?: number;
      message: string;
    };

/** 把重试毫秒数换算成 HTTP Retry-After 秒数（向上取整，最小 1 秒） */
export function retryAfterSeconds(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / 1000));
}

export function evaluateSyncGuard(input: {
  now: number;
  lastStartedAt: number;
  inFlight: boolean;
  recentRun: SyncGuardRun | null;
}): SyncGuardDecision {
  const { now, lastStartedAt, inFlight, recentRun } = input;

  if (inFlight) {
    return {
      ok: false,
      reason: "busy",
      retryAfterMs: RUNNING_RETRY_MS,
      message: "同步正在进行",
    };
  }

  const elapsed = now - lastStartedAt;
  if (elapsed < SYNC_DEBOUNCE_MS) {
    return {
      ok: false,
      reason: "busy",
      retryAfterMs: Math.max(0, SYNC_DEBOUNCE_MS - elapsed),
      message: "刚刚同步过，请稍后再试",
    };
  }

  if (recentRun !== null) {
    if (recentRun.status === "locked" || recentRun.status === "auth_error") {
      return { ok: true };
    }
    const heartbeatAt = recentRun.heartbeatAt ?? null;
    const startedAge = now - recentRun.startedAt;
    // running 用「最后一次心跳」判僵尸；completed 仍用 started_at 做 60s 防抖。
    const activeAt =
      recentRun.status === "running" &&
      heartbeatAt !== null &&
      heartbeatAt > recentRun.startedAt
        ? heartbeatAt
        : recentRun.startedAt;
    const activeAge = now - activeAt;
    const running =
      recentRun.status === "running" && activeAge <= SYNC_STALE_RUN_MS;

    // 查询本身已经按「任意 mode running 3 分钟内 / incremental 非撞锁非鉴权失败 60 秒内」过滤；
    // 这里再判一次，防止调用方误传一条不匹配的行。
    if (running || startedAge < SYNC_DEBOUNCE_MS) {
      return {
        ok: false,
        reason: "busy",
        retryAfterMs: running
          ? RUNNING_RETRY_MS
          : Math.max(0, SYNC_DEBOUNCE_MS - startedAge),
        ...(running ? { runningRunId: recentRun.id } : {}),
        message: running ? "同步正在进行" : "刚刚同步过，请稍后再试",
      };
    }
  }

  return { ok: true };
}
