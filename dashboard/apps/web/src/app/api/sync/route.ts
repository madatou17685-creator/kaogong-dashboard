import { NextResponse } from "next/server";
import { DbUnavailableError } from "@/lib/db";
import { runManualSync } from "@/lib/manual-sync";
import { isReadonlySite } from "@/lib/readonly-site";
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
  if (isReadonlySite()) {
    return json(
      { ok: false, reason: "readonly_site", error: "只读展示模式已禁用手动同步" },
      403,
    );
  }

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
