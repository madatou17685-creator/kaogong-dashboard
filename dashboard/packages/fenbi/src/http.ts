import { AuthError, COMMON_PARAMS, USER_AGENT, loadCookie } from "./config.ts";

/** 粉笔接口业务错误（HTTP 正常但 code != 1，或 HTTP 错误） */
export class FenbiApiError extends Error {
  readonly code?: number;
  readonly httpStatus?: number;

  constructor(message: string, code?: number, httpStatus?: number) {
    super(message);
    this.name = "FenbiApiError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

// ---------------------------------------------------------------------------
// 串行 + 限速队列：所有请求依次发送、间隔 ≥ GAP_MS，避免触发风控
// ---------------------------------------------------------------------------
const GAP_MS = 150;
let lastRequestAt = 0;
let chain: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastRequestAt + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
    return fn();
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

interface GetOptions {
  /** 附加查询参数；undefined / 空字符串会被忽略 */
  params?: Record<string, string | number | undefined>;
}

/**
 * 调用粉笔 JSON 接口：
 *  - 自动附带公共参数与 Cookie
 *  - 自动拆 package：{code:1, data} → data；裸 JSON 原样返回
 *  - code != 1 → 抛 FenbiApiError；登录失效 → 抛 AuthError
 */
export function fenbiGet<T = unknown>(url: string, options: GetOptions = {}): Promise<T> {
  return enqueue(async () => {
    const cookie = loadCookie();

    const u = new URL(url);
    for (const [k, v] of Object.entries(COMMON_PARAMS)) u.searchParams.set(k, v);
    for (const [k, v] of Object.entries(options.params ?? {})) {
      if (v === undefined || v === null || v === "") continue;
      u.searchParams.set(k, String(v));
    }

    let res: Response;
    try {
      res = await fetch(u, {
        headers: {
          accept: "application/json, text/plain, */*",
          "user-agent": USER_AGENT,
          cookie,
          referer: "https://www.fenbi.com/",
        },
      });
    } catch (e) {
      throw new FenbiApiError(
        `网络请求失败（${u.host}）：${e instanceof Error ? e.message : String(e)}`,
      );
    }

    const text = await res.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }

    const obj = json && typeof json === "object" ? (json as Record<string, unknown>) : undefined;

    if (!res.ok) {
      const msg =
        (typeof obj?.msg === "string" && obj.msg) ||
        (typeof obj?.detail === "string" && obj.detail) ||
        res.statusText ||
        `HTTP ${res.status}`;
      if (res.status === 401 || /未登录|请登录|登录已过期/.test(msg)) {
        throw new AuthError(`登录已失效（${msg}）`);
      }
      throw new FenbiApiError(msg, typeof obj?.code === "number" ? obj.code : undefined, res.status);
    }

    if (obj && typeof obj.code === "number") {
      if (obj.code === 1) return (obj.data ?? null) as T;
      const msg = typeof obj.msg === "string" && obj.msg ? obj.msg : `业务错误 code=${obj.code}`;
      if (/未登录|请登录|登录已过期/.test(msg)) throw new AuthError(msg);
      throw new FenbiApiError(msg, obj.code, res.status);
    }

    return json as T;
  });
}

/** 将异常转为面向用户的提示文本 */
export function friendlyError(e: unknown): string {
  if (e instanceof AuthError) {
    return `❌ 登录状态无效：${e.message}\n\n请更新 Cookie（参考 README「Cookie 获取方法」），保存到 cookie.txt 后重试，无需重启服务。`;
  }
  if (e instanceof FenbiApiError) {
    const extra = e.code !== undefined ? `（code=${e.code}${e.httpStatus ? `, HTTP ${e.httpStatus}` : ""}）` : "";
    return `❌ 粉笔接口返回错误：${e.message}${extra}`;
  }
  return `❌ 请求失败：${e instanceof Error ? e.message : String(e)}`;
}
