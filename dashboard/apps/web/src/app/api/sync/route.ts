import { NextResponse } from "next/server";
import { DbUnavailableError } from "@/lib/db";
import { runManualSync } from "@/lib/manual-sync";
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

/**
 * 只允许同源浏览器请求；curl 等不带 Origin 的请求放行。
 *
 * 带 Origin 时，`new URL(origin).host` 必须与 Host 头完全一致（含端口）。
 * 这条检查只防跨站页面误触发，不是认证：服务仍只监听 127.0.0.1。
 */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true;

  const host = request.headers.get("host");
  if (host === null) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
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
        { ok: false, reason: "db_unavailable", error: error.message },
        503,
      );
    }

    return json(
      {
        ok: false,
        reason: "collector_failed",
        error: error instanceof Error ? error.message : String(error),
      },
      500,
    );
  }
}
