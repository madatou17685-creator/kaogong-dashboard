import { NextResponse } from "next/server";
import { safeErrorMessage } from "@/lib/api-body";
import { DbUnavailableError } from "@/lib/db";
import { runManualSync } from "@/lib/manual-sync";
import { isSameOrigin } from "@/lib/same-origin";
import { syncResultToHttp } from "@/lib/sync-http";

// Next 16 的 cacheComponents 禁止 route segment config `runtime` / `dynamic`；
// Route Handler 默认就是 Node.js runtime，POST 也不会被静态化，
// node:sqlite / spawn 已由 build 验证。
export const maxDuration = 600;

const NO_STORE = { "Cache-Control": "no-store" } as const;

function json(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { ...NO_STORE, ...extraHeaders },
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isSameOrigin(request)) {
    return json({ ok: false, reason: "forbidden" }, 403);
  }

  try {
    const result = await runManualSync();
    const mapped = syncResultToHttp(result);
    return json(
      mapped.body,
      mapped.status,
      mapped.retryAfterSeconds !== undefined
        ? { "Retry-After": String(mapped.retryAfterSeconds) }
        : undefined,
    );
  } catch (error) {
    if (error instanceof DbUnavailableError) {
      return json(
        {
          ok: false,
          reason: "db_unavailable",
          error: safeErrorMessage(error, "数据库不可用"),
        },
        503,
      );
    }

    return json(
      {
        ok: false,
        reason: "collector_failed",
        error: safeErrorMessage(error, "同步执行失败，请查看服务端日志"),
      },
      500,
    );
  }
}
