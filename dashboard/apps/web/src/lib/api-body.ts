export const DEFAULT_MAX_JSON_BYTES = 2 * 1024 * 1024;
export const BACKUP_MAX_JSON_BYTES = 10 * 1024 * 1024;

export type ReadJsonResult =
  | { ok: true; body: unknown; bytes: number }
  | { ok: false; status: 400 | 413; error: string };

/**
 * 带字节上限的 JSON 请求体读取，防止超大载荷把本地服务内存打爆。
 */
export async function readJsonBodyWithLimit(
  request: Request,
  maxBytes: number = DEFAULT_MAX_JSON_BYTES,
): Promise<ReadJsonResult> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `请求体过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）`,
      };
    }
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      status: 400,
      error: "无法读取请求体",
    };
  }

  const bytes = Buffer.byteLength(raw, "utf8");
  if (bytes > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `请求体过大（上限 ${Math.round(maxBytes / (1024 * 1024))}MB）`,
    };
  }

  try {
    return { ok: true, body: JSON.parse(raw), bytes };
  } catch {
    return {
      ok: false,
      status: 400,
      error: "请求体不是合法 JSON",
    };
  }
}

/**
 * 生产环境对内部异常脱敏，避免把本地文件路径或 SQLite 细节暴露给前端；
 * 完整错误写入服务端 stderr 供排查。
 */
export function safeErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === "object" &&
    error !== null &&
    (error as { digest?: unknown }).digest === "NEXT_PRERENDER_INTERRUPTED"
  ) {
    return fallback;
  }
  if (process.env.NODE_ENV === "production") {
    console.error(`[api-error] ${fallback}:`, error);
    return fallback;
  }
  return error instanceof Error ? error.message : String(error);
}
