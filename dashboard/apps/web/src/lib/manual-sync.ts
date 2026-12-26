import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";
import { getDashboardRoot, withReader } from "@/lib/db";
import {
  evaluateSyncGuard,
  readRecentIncrementalRunFromDb,
  shouldRollbackManualSyncCooldown,
} from "@/lib/sync-guard";
import type { SyncGuardRun } from "@/lib/sync-guard";

const STDOUT_LIMIT = 256 * 1024;
const STDERR_LIMIT = 8 * 1024;
const TIMEOUT_MS = 10 * 60 * 1000;

/** 模块级防抖状态；Next 单进程内所有标签页共享 */
let lastStartedAt = 0;
let inFlight = false;

export type ManualSyncResult =
  | {
      kind: "done";
      ok: boolean;
      status: string;
      requests: number;
      failed: number;
      durationMs: number;
      error: string | null;
    }
  | {
      kind: "busy";
      /** locked = collector 自己的互斥锁；busy = web 侧防抖/在跑 */
      reason: "busy" | "locked";
      retryAfterMs: number;
      runningRunId?: number;
      message: string;
    }
  | { kind: "timeout"; message: string; durationMs: number }
  | { kind: "collector_failed"; message: string; detail?: string };

interface CollectorJson {
  ok: boolean;
  status: string;
  requests: number;
  failed: number;
  durationMs: number;
  error: string | null;
}

function readRecentIncrementalRun(now: number): SyncGuardRun | null {
  return withReader((db) => readRecentIncrementalRunFromDb(db, now));
}

/**
 * 取 stdout 最后一行 JSON。
 *
 * JSON 模式下 collector 已把所有进度日志改道 stderr，正常情况下这里只有
 * 一行；仍然取最后一行，以便未来加入无害的前置输出时保持兼容。
 */
function parseLastJson(stdout: string): CollectorJson | null {
  const lastLine = stdout.trim().split(/\r?\n/).at(-1) ?? "";
  if (lastLine === "") return null;

  let value: unknown;
  try {
    value = JSON.parse(lastLine);
  } catch {
    return null;
  }

  if (value === null || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;

  if (
    typeof row.ok !== "boolean" ||
    typeof row.status !== "string" ||
    typeof row.requests !== "number"
  ) {
    return null;
  }

  return {
    ok: row.ok,
    status: row.status,
    requests: row.requests,
    failed: typeof row.failed === "number" ? row.failed : 0,
    durationMs: typeof row.durationMs === "number" ? row.durationMs : 0,
    error: typeof row.error === "string" ? row.error : null,
  };
}

function spawnCollector(): Promise<ManualSyncResult> {
  return new Promise((resolve) => {
    const PROJECT_ROOT = getDashboardRoot();
    const startedAt = Date.now();
    const script = path.join(
      PROJECT_ROOT,
      "apps",
      "collector",
      "src",
      "index.ts",
    );

    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", script, "--incremental", "--json"],
      {
        // 不依赖 process.cwd()：Next 的 cwd 是 apps/web，collector 需要 dashboard 根
        cwd: PROJECT_ROOT,
        env: { ...process.env },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );

    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let timer: NodeJS.Timeout | null = null;
    let killTimer: NodeJS.Timeout | null = null;

    const finish = (result: ManualSyncResult): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      if (killTimer !== null) clearTimeout(killTimer);
      resolve(result);
    };

    timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      killTimer = setTimeout(() => {
        child.kill("SIGKILL");
      }, 2_000);
    }, TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
      // JSON 在最后，超限时保留尾部
      if (stdout.length > STDOUT_LIMIT) stdout = stdout.slice(-STDOUT_LIMIT);
    });

    child.stderr.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
      if (stderr.length > STDERR_LIMIT) stderr = stderr.slice(-STDERR_LIMIT);
    });

    child.on("error", (error) => {
      finish({
        kind: "collector_failed",
        message: `无法启动 collector：${error.message}`,
      });
    });

    child.on("close", (code, signal) => {
      if (timedOut) {
        finish({
          kind: "timeout",
          message: `同步超时（${TIMEOUT_MS / 1000}s），已终止`,
          durationMs: Date.now() - startedAt,
        });
        return;
      }

      const parsed = parseLastJson(stdout);
      if (parsed === null) {
        const detail = stderr.trim().slice(-300);
        finish({
          kind: "collector_failed",
          message:
            `collector 输出无法解析` +
            (signal ? `（signal ${signal}）` : `（exit ${code ?? "?"}）`),
          ...(detail ? { detail } : {}),
        });
        return;
      }

      // 第二道保险：collector 自己的 sync_runs 互斥发现更早的 running
      if (parsed.status === "locked") {
        finish({
          kind: "busy",
          reason: "locked",
          retryAfterMs: 5_000,
          message: "同步正在进行",
        });
        return;
      }

      finish({
        kind: "done",
        ok: parsed.ok,
        status: parsed.status,
        requests: parsed.requests,
        failed: parsed.failed,
        durationMs: parsed.durationMs || Date.now() - startedAt,
        error: parsed.error,
      });
    });

    child.stdin.on("error", () => {
      // 子进程提前退出时 stdin 可能 EPIPE；真正的错误由 close/error 处理
    });
    child.stdin.end("{}");
  });
}

/**
 * 手动同步入口。
 *
 * 严格按 a→e 执行，任何一步挡住都立即返回，不排队：
 *   a. inFlight
 *   b. 60s 模块时间戳
 *   c. sync_runs（running 3 分钟无心跳视为僵尸 / recent completed 60 秒）
 *   d. 置 lastStartedAt / inFlight
 *   e. spawn collector
 */
export async function runManualSync(): Promise<ManualSyncResult> {
  if (inFlight) {
    return {
      kind: "busy",
      reason: "busy",
      retryAfterMs: 5_000,
      message: "同步正在进行",
    };
  }

  const now = Date.now();

  // b：先做本地 60s 判定，避免每次都查库
  const local = evaluateSyncGuard({
    now,
    lastStartedAt,
    inFlight: false,
    recentRun: null,
  });
  if (!local.ok) {
    return {
      kind: "busy",
      reason: "busy",
      retryAfterMs: local.retryAfterMs,
      ...(local.runningRunId !== undefined
        ? { runningRunId: local.runningRunId }
        : {}),
      message: local.message,
    };
  }

  // c：一条 SQL 同时覆盖 running（3 分钟心跳窗口）与 recent completed（60 秒）
  const recentRun = readRecentIncrementalRun(now);
  const remote = evaluateSyncGuard({
    now,
    lastStartedAt: 0,
    inFlight: false,
    recentRun,
  });
  if (!remote.ok) {
    return {
      kind: "busy",
      reason: "busy",
      retryAfterMs: remote.retryAfterMs,
      ...(remote.runningRunId !== undefined
        ? { runningRunId: remote.runningRunId }
        : {}),
      message: remote.message,
    };
  }

  // d：查库通过后才置位，防止两个并发请求同时通过 c；
  // 若子进程返回撞锁或鉴权失效，则回滚 lastStartedAt 避免误占 60s 冷却。
  const prevLastStartedAt = lastStartedAt;
  lastStartedAt = now;
  inFlight = true;

  try {
    // e
    const result = await spawnCollector();
    if (shouldRollbackManualSyncCooldown(result)) {
      lastStartedAt = prevLastStartedAt;
    }
    return result;
  } finally {
    inFlight = false;
  }
}
