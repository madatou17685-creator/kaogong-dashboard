/**
 * 采集写任务的全局互斥锁（M37.4）
 *
 * 为什么用 `sync_runs` 而不是文件锁：
 *  - 文件锁在 kill -9 后残留，要人工删；
 *  - `sync_runs` 天然持久化，且有心跳超时兜底；
 *  - 单机单进程场景，不需要数据库级排他锁（会阻塞 web 读）。
 *
 * 锁语义（fail-closed）：
 *  - 所有写命令先 `beginRun()` 插入自己的 running 行，再查「更早的、仍新鲜的」
 *    running 行；命中就记 locked、不写任何业务数据、不重算 rollup。
 *  - 用 `id < selfRunId`（先到先得）而不是 `id != selfRunId`：
 *    A(id=10) 与 B(id=11) 并发时，A 看不到更早的行继续跑，B 看到 A 后跳过；
 *    若用 `id != self`，两边都会看到对方，结果是「两个都跳过」。
 *  - 新鲜度用 `COALESCE(heartbeat_at, started_at)`：0008 之前的旧行
 *    `heartbeat_at` 为 NULL，回退到 started_at，升级期间不会误放行。
 *
 * `LOCK_STALE_MS = 3min` + 30s 心跳：单次 GC/卡顿不会导致误判双开；
 * 进程被 kill -9 后最多 3 分钟自动放行。
 */
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "@kg/db";

/** 超过 3 分钟没有心跳视为僵尸运行（进程已被杀） */
export const LOCK_STALE_MS = 3 * 60 * 1000;
/** 长跑任务每 30 秒续期一次 */
export const HEARTBEAT_INTERVAL_MS = 30 * 1000;

/**
 * 插入一条 running 记录并写入初始心跳。
 *
 * `started_at` 与 `heartbeat_at` 用同一个 `now`，避免两列差几毫秒。
 * 需要 0008 迁移（heartbeat_at 列）。
 */
export function beginRun(
  db: DatabaseSync,
  mode: string,
  now: number = Date.now(),
): number {
  const res = db
    .prepare(
      "INSERT INTO sync_runs (mode, started_at, status, heartbeat_at) VALUES (?, ?, 'running', ?)",
    )
    .run(mode, now, now);
  return Number(res.lastInsertRowid);
}

/** 结束一条运行记录（success / failed / locked 都走这里） */
export function finishRun(
  db: DatabaseSync,
  id: number,
  status: string,
  requests: number,
  failed: number,
  error: string | null,
): void {
  withTransaction(db, () => {
    db.prepare(
      `UPDATE sync_runs
          SET finished_at = ?, status = ?, requests = ?, failed = ?, error = ?
        WHERE id = ?`,
    ).run(Date.now(), status, requests, failed, error, id);
  });
}

/**
 * 信号中断或异常退出时的幂等释放锁：
 * 仅当行仍处于 status = 'running' 时才改写为 'failed'，不会覆盖已正常结束的记录。
 */
export function releaseRunningLock(
  db: DatabaseSync,
  id: number,
  error: string,
  requests = 0,
): boolean {
  let released = false;
  withTransaction(db, () => {
    const info = db
      .prepare(
        `UPDATE sync_runs
            SET finished_at = ?,
                status = 'failed',
                requests = CASE WHEN requests > 0 THEN requests ELSE ? END,
                failed = CASE WHEN failed > 0 THEN failed ELSE 1 END,
                error = ?
          WHERE id = ? AND status = 'running'`,
      )
      .run(Date.now(), requests, error, id);
    released = Number(info.changes ?? 0) > 0;
  });
  return released;
}

/**
 * 找一条仍在运行的写任务（任意 mode）。
 *
 * @param selfRunId 本次运行自己的 id；传 null 表示不启用互斥（测试/单次调用）
 * @returns 冲突的 run id；null 表示可以继续
 */
export function findRunningWrite(
  db: DatabaseSync,
  now: number,
  selfRunId: number | null,
  staleMs: number = LOCK_STALE_MS,
): number | null {
  const row = db
    .prepare(
      `SELECT id FROM sync_runs
        WHERE status = 'running'
          AND COALESCE(heartbeat_at, started_at) > ?
          AND id < ?
        ORDER BY id DESC LIMIT 1`,
    )
    .get(now - staleMs, selfRunId ?? -1) as unknown as { id: number } | undefined;
  return row ? row.id : null;
}

/** 续期一次心跳 */
export function heartbeatRun(
  db: DatabaseSync,
  id: number,
  now: number = Date.now(),
): void {
  db.prepare("UPDATE sync_runs SET heartbeat_at = ? WHERE id = ?").run(now, id);
}

/**
 * 在心跳保护下执行 `fn`，结束后停止心跳。
 *
 * 心跳失败只告警一次：单次 SQLITE_BUSY 不应让采集崩掉；
 * 若连续失败超过 STALE，下一次运行会按僵尸放行 —— 这是可接受的降级。
 */
export async function withHeartbeat<T>(
  db: DatabaseSync,
  runId: number,
  fn: () => Promise<T>,
  intervalMs: number = HEARTBEAT_INTERVAL_MS,
): Promise<T> {
  let warned = false;
  const timer = setInterval(() => {
    try {
      heartbeatRun(db, runId);
    } catch (e) {
      if (!warned) {
        warned = true;
        console.error(
          `⚠ 写锁心跳失败（继续执行）：${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }, intervalMs);
  timer.unref();
  try {
    return await fn();
  } finally {
    clearInterval(timer);
  }
}

export interface LockedRunResult<T> {
  ok: boolean;
  runId: number;
  blockedBy: number | null;
  value: T | null;
  message: string | null;
}

/**
 * 同步写任务的一站式加锁执行（`--rollup` 这类无网络请求的命令）。
 *
 * 被锁时 **不执行 fn**，只记一条 locked 行；这是「locked 后
 * daily_rollup.recomputed_at 不变」的实现基础。
 */
export function runWithLock<T>(
  db: DatabaseSync,
  mode: string,
  fn: () => T,
  now: number = Date.now(),
): LockedRunResult<T> {
  const runId = beginRun(db, mode, now);
  const blockedBy = findRunningWrite(db, now, runId);
  if (blockedBy !== null) {
    const message = `上一轮写任务仍在运行（sync_runs.id=${blockedBy}），本次跳过`;
    finishRun(db, runId, "locked", 0, 0, message);
    return { ok: false, runId, blockedBy, value: null, message };
  }

  try {
    const value = fn();
    finishRun(db, runId, "ok", 0, 0, null);
    return { ok: true, runId, blockedBy: null, value, message: null };
  } catch (e) {
    finishRun(
      db,
      runId,
      "failed",
      0,
      1,
      e instanceof Error ? e.message : String(e),
    );
    throw e;
  }
}
