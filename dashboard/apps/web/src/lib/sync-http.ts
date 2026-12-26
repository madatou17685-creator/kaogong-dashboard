/**
 * 手动同步结果 → HTTP 状态码（M38.3）
 *
 * 纯函数，路由只负责把返回值写成 JSON；单测覆盖
 * ok / partial / locked / auth_error / failed / busy / timeout。
 */
import { safeErrorMessage } from "./api-body.ts";
import type { ManualSyncResult } from "./manual-sync";

export interface SyncHttpResult {
  status: number;
  body: Record<string, unknown>;
  /** 有值时路由写 Retry-After（秒） */
  retryAfterSeconds?: number;
}

export function syncResultToHttp(result: ManualSyncResult): SyncHttpResult {
  if (result.kind === "busy") {
    const locked = result.reason === "locked";
    return {
      status: locked ? 409 : 429,
      body: {
        ok: false,
        reason: result.reason,
        retryAfterMs: result.retryAfterMs,
        ...(result.runningRunId !== undefined
          ? { runningRunId: result.runningRunId }
          : {}),
        error: result.message,
      },
      retryAfterSeconds: Math.max(1, Math.ceil(result.retryAfterMs / 1000)),
    };
  }

  if (result.kind === "timeout") {
    return {
      status: 504,
      body: {
        ok: false,
        reason: "timeout",
        error: result.message,
        durationMs: result.durationMs,
      },
    };
  }

  if (result.kind === "collector_failed") {
    const safeDetail = result.detail
      ? safeErrorMessage(
          new Error(result.detail),
          "同步进程异常，请查看服务端日志",
        )
      : undefined;
    return {
      status: 500,
      body: {
        ok: false,
        reason: "collector_failed",
        error: result.message,
        ...(safeDetail ? { detail: safeDetail } : {}),
      },
    };
  }

  if (result.status === "auth_error") {
    return {
      status: 401,
      body: {
        ok: false,
        status: result.status,
        requests: result.requests,
        failed: result.failed,
        durationMs: result.durationMs,
        reason: "auth_error",
        error: result.error,
      },
    };
  }

  if (result.status === "failed") {
    return {
      status: 502,
      body: {
        ok: false,
        status: result.status,
        requests: result.requests,
        failed: result.failed,
        durationMs: result.durationMs,
        reason: "failed",
        error: result.error,
      },
    };
  }

  // ok / partial / 未知状态：partial 仍有数据写入，保持 200。
  return {
    status: 200,
    body: {
      ok: result.ok,
      status: result.status,
      requests: result.requests,
      failed: result.failed,
      durationMs: result.durationMs,
      error: result.ok ? null : result.error,
    },
  };
}
