/**
 * 手动同步的防抖判定（纯函数，供 /api/sync 与单测共用）。
 *
 * 顺序在调用方（manual-sync.ts）里严格执行：
 *   a. inFlight
 *   b. 60s 模块时间戳
 *   c. 查 sync_runs（running 10 分钟 / recent completed 60 秒）
 *   d. 置位
 *   e. spawn
 *
 * 这个函数把 a/b/c 的判定收在一起，便于覆盖边界；调用方会先传
 * recentRun: null 做本地判定，再查库后做一次远程判定，确保不会在
 * 查库期间被第二个请求穿透。
 */
export const SYNC_DEBOUNCE_MS = 60_000;
export const SYNC_STALE_RUN_MS = 10 * 60_000;

/** running 时给客户端的重试建议 */
const RUNNING_RETRY_MS = 5_000;

export interface SyncGuardRun {
  id: number;
  status: string;
  startedAt: number;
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
    const age = now - recentRun.startedAt;
    const running =
      recentRun.status === "running" && age <= SYNC_STALE_RUN_MS;

    // 查询本身已经按「running 10 分钟内 / 任意 run 60 秒内」过滤；
    // 这里再判一次，防止调用方误传一条不匹配的行。
    if (running || age < SYNC_DEBOUNCE_MS) {
      return {
        ok: false,
        reason: "busy",
        retryAfterMs: running
          ? RUNNING_RETRY_MS
          : Math.max(0, SYNC_DEBOUNCE_MS - age),
        ...(running ? { runningRunId: recentRun.id } : {}),
        message: running ? "同步正在进行" : "刚刚同步过，请稍后再试",
      };
    }
  }

  return { ok: true };
}
