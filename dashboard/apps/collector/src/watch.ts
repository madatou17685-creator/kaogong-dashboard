import type { DatabaseSync } from "node:sqlite";
import { writeSync } from "node:fs";
import { openWriter, recomputeDailyRollup } from "@kg/db";
import { AuthError, friendlyError } from "@kg/fenbi";
import { hasIncrementalWrites } from "./rollup-guard.ts";
import {
  LOCK_STALE_MS,
  beginRun,
  findRunningWrite,
  finishRun,
  releaseRunningLock,
  withHeartbeat,
} from "./run-lock.ts";
import { localTime } from "./status.ts";
import {
  formatIncrementalResult,
  syncIncremental,
  type SyncIncrementalResult,
} from "./syncIncremental.ts";

/**
 * 采集写事务提交之后重算 daily_rollup。
 */
export function recomputeRollupAfterWrite(db: DatabaseSync): void {
  const startedAt = Date.now();
  try {
    const r = recomputeDailyRollup(db);
    console.log(
      `↻ daily_rollup 重算: ${r.days} 天 / ${r.sessions} 场 / ` +
        `${r.answered} 已答 / ${r.secondsKnown} 秒 / ${r.timedSessions} 场有耗时`,
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`⚠ daily_rollup 重算失败（采集数据已保留）：${msg}`);
    try {
      db.prepare(
        `INSERT INTO sync_runs
           (mode, started_at, finished_at, status, requests, failed, error)
         VALUES ('rollup', ?, ?, 'failed', 0, 1, ?)`,
      ).run(startedAt, Date.now(), msg);
    } catch (finishError) {
      console.error(
        `⚠ 无法写入 rollup 失败记录：${
          finishError instanceof Error
            ? finishError.message
            : String(finishError)
        }`,
      );
    }
  }
}

export interface IncrementalCounts {
  okCount: number;
  absentCount: number;
  invalidCount: number;
  errorCount: number;
  skippedCount: number;
  remaining: number;
}

export function incrementalCounts(
  result: SyncIncrementalResult | null,
): IncrementalCounts {
  const report = result?.report;
  const detail = result?.detail;

  return {
    okCount: (report?.ok ?? 0) + (detail?.ok ?? 0),
    absentCount: (report?.absent ?? 0) + (detail?.absent ?? 0),
    invalidCount: (report?.invalid ?? 0) + (detail?.invalid ?? 0),
    errorCount: (report?.error ?? 0) + (detail?.error ?? 0),
    skippedCount: (report?.skipped ?? 0) + (detail?.skipped ?? 0),
    remaining: (report?.remaining ?? 0) + (detail?.remaining ?? 0),
  };
}

export interface IncrementalRunSummary {
  ok: boolean;
  status: string;
  requests: number;
  inserted: number;
  updated: number;
  remaining: number;
  error: string | null;
  durationMs: number;
}

export interface SignalEmitterLike {
  once(signal: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): unknown;
  off(signal: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): unknown;
}

export interface IncrementalRunOptions {
  budget?: number;
  verbose?: boolean;
  /** 单次运行用：stdout 只留一行 JSON，进度日志走 stderr */
  json?: boolean;
  /** 是否由本次调用直接接管 SIGINT/SIGTERM（--watch 模式下由外层统一接管） */
  manageSignals?: boolean;
  /** 外层（如 --watch 二次信号）触发强制中断释放锁的回调槽 */
  abortHandle?: { current: ((signal: NodeJS.Signals) => void) | null };
  /** 仅单测注入：自定义数据库打开器与信号/退出钩子 */
  openDb?: () => DatabaseSync;
  runSync?: (
    db: DatabaseSync,
    opts: { budget?: number; verbose?: boolean; selfRunId: number },
  ) => Promise<SyncIncrementalResult>;
  signalTarget?: SignalEmitterLike;
  exitProcess?: (code: number) => void;
}

/**
 * 跑一轮增量同步（--incremental 与 --watch 共享）。
 */
export async function runIncrementalOnce(
  options: IncrementalRunOptions = {},
): Promise<IncrementalRunSummary> {
  const jsonMode = options.json === true;
  const manageSignals = options.manageSignals !== false;
  const signalTarget = options.signalTarget ?? process;
  const exitProcess =
    options.exitProcess ?? ((code: number) => process.exit(code));
  const startedAt = Date.now();
  const originalLog = console.log;

  let db: DatabaseSync | null = null;
  let runId: number | null = null;
  let result: SyncIncrementalResult | null = null;
  let needsRollup = false;
  let status = "failed";
  let requests = 0;
  let error: string | null = null;
  let emitted = false;
  let signalHandled = false;

  const emitJson = (): void => {
    if (emitted) return;
    emitted = true;

    const counts = incrementalCounts(result);
    const failedCount =
      counts.absentCount + counts.invalidCount + counts.errorCount;
    const payload = {
      ok: status === "ok",
      status,
      requests,
      okCount: counts.okCount,
      absentCount: counts.absentCount,
      invalidCount: counts.invalidCount,
      errorCount: counts.errorCount,
      skippedCount: counts.skippedCount,
      remaining: counts.remaining,
      failed:
        failedCount > 0
          ? failedCount
          : status === "ok" || status === "locked"
            ? 0
            : 1,
      durationMs: Date.now() - startedAt,
      error,
    };

    try {
      writeSync(1, `${JSON.stringify(payload)}\n`);
    } catch {
      // stdout 已关闭时不再重试；退出码仍由调用方设置
    }
  };

  const releaseOnSignal = (signal: NodeJS.Signals): void => {
    if (signalHandled) {
      exitProcess(signal === "SIGINT" ? 130 : 143);
      return;
    }
    signalHandled = true;

    if (db !== null && runId !== null) {
      try {
        releaseRunningLock(
          db,
          runId,
          `收到 ${signal}`,
          result?.totalRequests ?? 0,
        );
      } catch {
        // 进程即将退出；sync_runs 留给下一次的 3 分钟僵尸窗口兜底
      }
      runId = null;
    }
    if (db !== null) {
      try {
        db.close();
      } catch {
        // ignore close error on signal exit
      }
      db = null;
    }

    status = "failed";
    requests = result?.totalRequests ?? 0;
    error = `收到 ${signal}`;
    if (jsonMode) {
      emitJson();
    } else {
      console.error(`\n收到 ${signal}，已释放写锁并退出`);
    }
    exitProcess(signal === "SIGINT" ? 130 : 143);
  };

  if (options.abortHandle) {
    options.abortHandle.current = releaseOnSignal;
  }

  if (jsonMode) {
    console.log = (...data: unknown[]) => console.error(...data);
  }
  if (manageSignals) {
    signalTarget.once("SIGINT", releaseOnSignal);
    signalTarget.once("SIGTERM", releaseOnSignal);
  }

  try {
    const writer = (options.openDb ?? openWriter)();
    db = writer;
    const currentRunId = beginRun(writer, "incremental");
    runId = currentRunId;

    console.log("增量同步（history → reports → details，可反复重入）");
    const syncFn = options.runSync ?? syncIncremental;
    result = await withHeartbeat(writer, currentRunId, () =>
      syncFn(writer, {
        budget: options.budget,
        verbose: options.verbose,
        selfRunId: currentRunId,
      }),
    );

    if (hasIncrementalWrites(result)) needsRollup = true;

    for (const line of formatIncrementalResult(result)) console.log(line);

    if (result.status === "locked") {
      console.log(`跳过：${result.error}`);
      finishRun(db, runId, "locked", 0, 0, result.error);
      runId = null;
      status = "locked";
      requests = 0;
      error = result.error;
    } else if (result.status === "auth_error") {
      console.error(friendlyError(new AuthError(result.error ?? "登录已失效")));
      finishRun(db, runId, "auth_error", result.totalRequests, 1, result.error);
      runId = null;
      status = "auth_error";
      requests = result.totalRequests;
      error = result.error;
    } else {
      if (!result.ok && result.error) console.error(`✗ ${result.error}`);
      finishRun(
        db,
        runId,
        result.status,
        result.totalRequests,
        result.status === "ok" ? 0 : 1,
        result.error,
      );
      runId = null;
      status = result.status;
      requests = result.totalRequests;
      error = result.error;
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(friendlyError(e));

    if (db !== null && runId !== null) {
      finishRun(db, runId, "failed", result?.totalRequests ?? 0, 1, message);
      runId = null;
    }

    status = "failed";
    requests = result?.totalRequests ?? 0;
    error = message;
  } finally {
    if (options.abortHandle && options.abortHandle.current === releaseOnSignal) {
      options.abortHandle.current = null;
    }
    if (manageSignals) {
      signalTarget.off("SIGINT", releaseOnSignal);
      signalTarget.off("SIGTERM", releaseOnSignal);
    }
    if (db !== null) {
      if (needsRollup) recomputeRollupAfterWrite(db);
      try {
        db.close();
      } catch {
        // 关闭失败不覆盖真正的错误
      }
      db = null;
    }

    if (jsonMode) {
      emitJson();
      console.log = originalLog;
    }
  }

  const counts = incrementalCounts(result);
  return {
    ok: status === "ok",
    status,
    requests,
    inserted: result?.history.inserted ?? 0,
    updated: result?.history.updated ?? 0,
    remaining: counts.remaining,
    error,
    durationMs: Date.now() - startedAt,
  };
}

/**
 * 常驻增量同步（--watch）。
 */
export async function runWatch(options: {
  intervalMs: number;
  budget?: number;
  verbose?: boolean;
}): Promise<void> {
  let stopSignal: NodeJS.Signals | null = null;
  let inRound = false;
  let wakeSleep: (() => void) | null = null;
  let wakePending = false;
  let rounds = 0;
  const activeRoundAbort: { current: ((signal: NodeJS.Signals) => void) | null } = {
    current: null,
  };

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        wakeSleep = null;
        resolve();
      }, ms);
      wakeSleep = () => {
        clearTimeout(timer);
        wakeSleep = null;
        resolve();
      };
      if (wakePending) {
        wakePending = false;
        wakeSleep();
      }
    });

  const wakeSignal = (): void => {
    if (wakeSleep !== null) wakeSleep();
    else wakePending = true;
  };

  const onSignal = (signal: NodeJS.Signals): void => {
    if (stopSignal !== null) {
      console.error(`\n再次收到 ${signal}，释放当前写锁并立即退出`);
      if (activeRoundAbort.current) {
        activeRoundAbort.current(signal);
        return;
      }
      process.exit(signal === "SIGINT" ? 130 : 143);
    }

    stopSignal = signal;
    if (inRound) {
      console.log(`\n收到 ${signal}：当前轮结束后退出（不中断写入）`);
    } else {
      console.log(`\n收到 ${signal}：退出 watch`);
      wakeSignal();
    }
  };

  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  console.log(
    `watch 模式：每 ${Math.round(options.intervalMs / 1000)} 秒一轮增量` +
      `（history → reports → details → snapshot/errors）；Ctrl-C 退出`,
  );

  let failureStreak = 0;

  try {
    while (stopSignal === null) {
      rounds += 1;
      inRound = true;
      const roundStartedAt = Date.now();
      const summary = await runIncrementalOnce({
        budget: options.budget,
        verbose: options.verbose,
        manageSignals: false,
        abortHandle: activeRoundAbort,
      });
      inRound = false;

      const duration = ((Date.now() - roundStartedAt) / 1000).toFixed(1);
      console.log(
        `[watch ${localTime(roundStartedAt)}] 第 ${rounds} 轮 ${summary.status}` +
          ` requests=${summary.requests} inserted=${summary.inserted}` +
          ` updated=${summary.updated} remaining=${summary.remaining} ${duration}s`,
      );
      if (summary.status !== "ok") {
        console.error(
          `  ✗ ${summary.status}${summary.error ? `: ${summary.error}` : ""}`,
        );
      }

      if (stopSignal !== null) break;

      let delayMs = options.intervalMs;
      if (summary.status === "auth_error" || summary.status === "failed") {
        failureStreak += 1;
        const maxBackoffMs =
          summary.status === "auth_error" ? 60 * 60 * 1000 : 30 * 60 * 1000;
        delayMs = Math.min(
          options.intervalMs * 2 ** Math.min(failureStreak, 6),
          maxBackoffMs,
        );
      } else if (summary.status === "ok" || summary.status === "partial") {
        failureStreak = 0;
      }

      const nextAt = localTime(Date.now() + delayMs);
      console.log(
        `  下次轮询：${nextAt}（${delayMs}ms 后${
          failureStreak > 0 ? `，连续失败退避 x${failureStreak}` : ""
        }）`,
      );
      await sleep(delayMs);
    }
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }

  console.log(`watch 已退出（共 ${rounds} 轮）`);
}

export async function runLockedPhase(
  db: DatabaseSync,
  mode: string,
  state: { runExplicitRollup: boolean },
  execute: (runId: number) => Promise<"continue" | "stop">,
  hooks?: {
    signalTarget?: SignalEmitterLike;
    exitProcess?: (code: number) => void;
    closeDbOnSignal?: boolean;
  },
): Promise<"continue" | "stop"> {
  const runId = beginRun(db, mode);
  const blockedBy = findRunningWrite(db, Date.now(), runId, LOCK_STALE_MS);
  if (blockedBy !== null) {
    const message = `上一轮写任务仍在运行（sync_runs.id=${blockedBy}），本次跳过`;
    console.log(message);
    finishRun(db, runId, "locked", 0, 0, message);
    state.runExplicitRollup = false;
    process.exitCode = 2;
    return "stop";
  }

  const signalTarget = hooks?.signalTarget ?? process;
  const exitProcess =
    hooks?.exitProcess ?? ((code: number) => process.exit(code));
  const closeDbOnSignal = hooks?.closeDbOnSignal !== false;

  const onSignal = (signal: NodeJS.Signals): void => {
    try {
      releaseRunningLock(db, runId, `收到 ${signal}`);
    } catch {
      // 信号退出前尽力释放锁
    }
    if (closeDbOnSignal) {
      try {
        db.close();
      } catch {
        // ignore close error on signal exit
      }
    }
    console.error(`\n收到 ${signal}，已释放 ${mode} 写锁并退出`);
    exitProcess(signal === "SIGINT" ? 130 : 143);
  };

  signalTarget.once("SIGINT", onSignal);
  signalTarget.once("SIGTERM", onSignal);
  try {
    return await execute(runId);
  } finally {
    signalTarget.off("SIGINT", onSignal);
    signalTarget.off("SIGTERM", onSignal);
  }
}
