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
//
// 注意：重试发生在**同一个队列槽位内部**。队列语义不变——任意两个逻辑请求
// 之间仍至少间隔 GAP_MS，全程严格串行；退避（1s/2s/4s）远大于 GAP_MS。
// ---------------------------------------------------------------------------
const MIN_GAP_MS = 150;
const MAX_RETRY_AFTER_MS = 60_000;

function resolveGapMs(): number {
  const raw = Number(process.env.FENBI_REQUEST_GAP_MS);
  return Number.isFinite(raw) && raw >= MIN_GAP_MS ? raw : MIN_GAP_MS;
}

export function createSerialRateLimiter(gapMs?: number) {
  let lastRequestAt = 0;
  let chain: Promise<unknown> = Promise.resolve();

  return function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const effectiveGap = gapMs ?? resolveGapMs();
    const run = chain.then(async () => {
      const wait = lastRequestAt + effectiveGap - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      try {
        return await fn();
      } finally {
        lastRequestAt = Date.now();
      }
    });
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

const enqueue = createSerialRateLimiter();

// ---------------------------------------------------------------------------
// 重试策略（T1.2）
//   - 429 / 5xx / 网络异常 / 超时 → 指数退避，最多重试 3 次（1s / 2s / 4s，±20% 抖动）
//   - 4xx（除 401、429）→ 不重试，直接抛 FenbiApiError
//   - 401 / 登录失效 → 抛 AuthError，不重试
//   - 业务错误 code != 1（HTTP 200）→ 不重试
// ---------------------------------------------------------------------------
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 3;
const RETRY_JITTER = 0.2;

/** 单请求超时（毫秒）。默认 20s；可用 FENBI_TIMEOUT_MS 覆盖（仅用于本地验证） */
const TIMEOUT_MS = (() => {
  const raw = Number(process.env.FENBI_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
})();

/** 退避基数（毫秒）。默认 1000（→ 1s/2s/4s）；可用 FENBI_RETRY_BASE_MS 覆盖（仅用于本地验证） */
const RETRY_BASE_MS = (() => {
  const raw = Number(process.env.FENBI_RETRY_BASE_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 1_000;
})();

/** 第 n 次重试前的等待时长（n 从 1 开始）：1s / 2s / 4s，±20% 抖动 */
export function retryDelayMs(retryIndex: number): number {
  const base = RETRY_BASE_MS * 2 ** (retryIndex - 1);
  const jitter = base * RETRY_JITTER;
  return Math.round(base + (Math.random() * 2 - 1) * jitter);
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) {
    const sec = Number(trimmed);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(sec * 1000, MAX_RETRY_AFTER_MS);
    }
  }
  return undefined;
}

/**
 * 测试钩子：把请求主机整体改写到另一个地址（含端口）。
 *
 * 仅用于本地验证重试与超时（如指向本地 mock 的 500 / 慢响应）。
 * 默认不设置 → 完全不影响正常行为。
 * 例：FENBI_HOST_OVERRIDE=http://127.0.0.1:8099
 *
 * 安全约束：改写后 cookie 会发往目标主机，因此 production 环境一律忽略该变量。
 */
function applyHostOverride(u: URL): void {
  const override = process.env.FENBI_HOST_OVERRIDE;
  if (!override) return;
  if (process.env.NODE_ENV === "production") return;
  const target = new URL(override);
  u.protocol = target.protocol;
  u.host = target.host;
}

// ---------------------------------------------------------------------------
// 请求事件（供 collector 累计 sync_runs.requests）
// ---------------------------------------------------------------------------
export interface RequestEvent {
  /** 完整 URL（含查询串） */
  url: string;
  /** 本次逻辑请求内的第几次尝试，1 起 */
  attempt: number;
  /** HTTP 状态码；网络失败/超时时为 undefined */
  status?: number;
  /** 本次尝试耗时（毫秒） */
  durationMs: number;
  /** 这次尝试是否成功 */
  ok: boolean;
  /** 是否为该逻辑请求的最后一次尝试（成功、或已放弃重试） */
  final: boolean;
  /** 失败原因（ok=false 时） */
  error?: string;
}

export type RequestListener = (event: RequestEvent) => void;

let requestListener: RequestListener | null = null;

/** 注册请求事件监听（传 null 取消）。全局唯一，后注册的覆盖先注册的。 */
export function setRequestListener(listener: RequestListener | null): void {
  requestListener = listener;
}

function emit(event: RequestEvent): void {
  if (!requestListener) return;
  try {
    requestListener(event);
  } catch {
    // 监听器自身的异常不得影响请求
  }
}

/** 请求计数器：直接喂给 setRequestListener 即可统计 requests / retries / failures */
export interface RequestCounter {
  /** 实际发出的 HTTP 请求数（含重试） */
  requests: number;
  /** 重试次数（= requests - 逻辑请求数） */
  retries: number;
  /** 最终失败的逻辑请求数 */
  failures: number;
  onEvent: RequestListener;
  reset: () => void;
}

export function createRequestCounter(): RequestCounter {
  const counter: RequestCounter = {
    requests: 0,
    retries: 0,
    failures: 0,
    onEvent: (event) => {
      counter.requests += 1;
      if (event.attempt > 1) counter.retries += 1;
      if (event.final && !event.ok) counter.failures += 1;
    },
    reset: () => {
      counter.requests = 0;
      counter.retries = 0;
      counter.failures = 0;
    },
  };
  return counter;
}

interface GetOptions {
  /** 附加查询参数；undefined / 空字符串会被忽略 */
  params?: Record<string, string | number | undefined>;
}

/** 单次尝试的结果：既有分类，也带完整的可观测信息 */
interface AttemptResult {
  outcome:
    | { kind: "ok"; payload: unknown }
    | { kind: "retryable"; error: FenbiApiError; status?: number; retryAfterMs?: number }
    | { kind: "fatal"; error: Error; status?: number };
  status?: number;
  durationMs: number;
  error?: string;
}

/** 单次 HTTP 尝试。所有分类都在这里判定，外层只负责重试/抛错。 */
async function attemptOnce(url: URL, cookie: string): Promise<AttemptResult> {
  const startedAt = Date.now();

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        accept: "application/json, text/plain, */*",
        "user-agent": USER_AGENT,
        cookie,
        referer: "https://www.fenbi.com/",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    // 网络异常 / DNS 失败 / 超时：可重试
    const name = e instanceof Error ? e.name : "";
    const reason =
      name === "TimeoutError" || name === "AbortError"
        ? `请求超时（${TIMEOUT_MS}ms）`
        : e instanceof Error
          ? e.message
          : String(e);
    const err = new FenbiApiError(`网络请求失败（${url.host}）：${reason}`);
    return {
      outcome: { kind: "retryable", error: err },
      durationMs: Date.now() - startedAt,
      error: err.message,
    };
  }

  // ── body 读取必须纳入分类（M36.4）─────────────────────────────────────
  // 断连 / 读流超时发生在 res.text() 而不是 fetch()：
  // 旧实现把它放在 try 外，这类失败会直接冒泡成未分类异常（不重试、也不算失败计数）。
  let text: string;
  try {
    text = await res.text();
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    const reason =
      name === "TimeoutError" || name === "AbortError"
        ? `读取响应超时（${TIMEOUT_MS}ms）`
        : e instanceof Error
          ? e.message
          : String(e);
    const durationMs = Date.now() - startedAt;

    // 非 2xx 时保留原有的状态分类：401/453 仍然直接 AuthError（绝不重试）
    if (!res.ok) {
      if (res.status === 401 || res.status === 453) {
        return {
          outcome: {
            kind: "fatal",
            error: new AuthError(`登录已失效（HTTP ${res.status}，响应体读取失败）`),
            status: res.status,
          },
          status: res.status,
          durationMs,
          error: `AuthError: HTTP ${res.status}`,
        };
      }
      if (!isRetryableStatus(res.status)) {
        return {
          outcome: {
            kind: "fatal",
            error: new FenbiApiError(`HTTP ${res.status}（响应体读取失败：${reason}）`, undefined, res.status),
            status: res.status,
          },
          status: res.status,
          durationMs,
          error: `HTTP ${res.status}（响应体读取失败）`,
        };
      }
    }

    const err = new FenbiApiError(`读取响应失败（${url.host}）：${reason}`, undefined, res.status);
    return {
      outcome: { kind: "retryable", error: err, status: res.status },
      status: res.status,
      durationMs,
      error: err.message,
    };
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }

  const obj = json && typeof json === "object" ? (json as Record<string, unknown>) : undefined;
  const durationMs = Date.now() - startedAt;

  if (!res.ok) {
    const msg =
      (typeof obj?.msg === "string" && obj.msg) ||
      (typeof obj?.detail === "string" && obj.detail) ||
      res.statusText ||
      `HTTP ${res.status}`;

    // 登录失效：立即失败，绝不重试（重试只会加重风控）
    //
    // 粉笔对无效 cookie 实测返回 HTTP 453（不是标准 401/403），
    // 因此把 453 一并归为 AuthError；否则场景 1 会被误记为 failed。
    if (
      res.status === 401 ||
      res.status === 453 ||
      /未登录|请登录|登录已过期/.test(msg)
    ) {
      return {
        outcome: {
          kind: "fatal",
          error: new AuthError(`登录已失效（${msg}）`),
          status: res.status,
        },
        status: res.status,
        durationMs,
        error: `AuthError: ${msg}`,
      };
    }

    const code = typeof obj?.code === "number" ? obj.code : undefined;

    if (isRetryableStatus(res.status)) {
      const retryAfterMs =
        res.status === 429
          ? parseRetryAfterMs(res.headers.get("retry-after"))
          : undefined;
      return {
        outcome: {
          kind: "retryable",
          error: new FenbiApiError(msg, code, res.status),
          status: res.status,
          retryAfterMs,
        },
        status: res.status,
        durationMs,
        error: `${msg}（HTTP ${res.status}）`,
      };
    }

    // 4xx（除 401/429）：不重试
    return {
      outcome: {
        kind: "fatal",
        error: new FenbiApiError(msg, code, res.status),
        status: res.status,
      },
      status: res.status,
      durationMs,
      error: `${msg}（HTTP ${res.status}）`,
    };
  }

  if (obj && typeof obj.code === "number") {
    if (obj.code === 1) {
      return { outcome: { kind: "ok", payload: obj.data ?? null }, status: res.status, durationMs };
    }
    const msg = typeof obj.msg === "string" && obj.msg ? obj.msg : `业务错误 code=${obj.code}`;
    // 业务层的「未登录」同样不重试
    if (/未登录|请登录|登录已过期/.test(msg)) {
      return {
        outcome: { kind: "fatal", error: new AuthError(msg), status: res.status },
        status: res.status,
        durationMs,
        error: `AuthError: ${msg}`,
      };
    }
    // 业务错误（HTTP 200 + code != 1）：不重试
    return {
      outcome: {
        kind: "fatal",
        error: new FenbiApiError(msg, obj.code, res.status),
        status: res.status,
      },
      status: res.status,
      durationMs,
      error: msg,
    };
  }

  // ── HTTP 200 但 body 不是 JSON（M36.4）───────────────────────────────
  // 风控 / 网关异常会回 200 + HTML。旧实现把 JSON.parse 失败吞成 undefined，
  // 再以 `{kind:"ok", payload: undefined}` 返回，调用方（getExerciseReport 的
  // `?? null`）会把它判成 absent 并永久排除 —— 数据静默停更。
  // 这里归类为 retryable：重试 3 次仍失败则抛 FenbiApiError，走 error 分支。
  // 默认没有白名单：实测能被 collector 触达的端点不存在「合法空 body」，
  // getExerciseReport 的 200 空 body 只出现在 status=0，而 syncSession 在此之前已跳过。
  if (json === undefined) {
    const err = new FenbiApiError(
      `HTTP 200 但响应不是 JSON（body ${text.length} 字节）`,
      undefined,
      res.status,
    );
    return {
      outcome: { kind: "retryable", error: err, status: res.status },
      status: res.status,
      durationMs,
      error: err.message,
    };
  }

  return { outcome: { kind: "ok", payload: json }, status: res.status, durationMs };
}

/**
 * 调用粉笔 JSON 接口：
 *  - 自动附带公共参数与 Cookie
 *  - 自动拆 package：{code:1, data} → data；裸 JSON 原样返回
 *  - 20s 超时；429/5xx/网络异常 退避重试 3 次（1s/2s/4s，±20% 抖动）
 *  - 4xx（除 401/429）与业务错误不重试
 *  - code != 1 → 抛 FenbiApiError；登录失效 → 抛 AuthError（不重试）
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
    applyHostOverride(u);

    const href = u.toString();

    for (let attempt = 1; ; attempt += 1) {
      const { outcome, status, durationMs, error } = await attemptOnce(u, cookie);

      if (outcome.kind === "ok") {
        emit({ url: href, attempt, status, durationMs, ok: true, final: true });
        return outcome.payload as T;
      }

      if (outcome.kind === "fatal") {
        emit({
          url: href,
          attempt,
          status,
          durationMs,
          ok: false,
          final: true,
          error: error ?? outcome.error.message,
        });
        throw outcome.error;
      }

      // retryable
      const exhausted = attempt > MAX_RETRIES;
      emit({
        url: href,
        attempt,
        status,
        durationMs,
        ok: false,
        final: exhausted,
        error: error ?? outcome.error.message,
      });

      if (exhausted) {
        const detail = status !== undefined ? `，HTTP ${status}` : "";
        throw new FenbiApiError(
          `重试 ${MAX_RETRIES} 次后仍失败：${outcome.error.message}${detail}`,
          outcome.error.code,
          outcome.error.httpStatus,
        );
      }

      const waitMs =
        outcome.retryAfterMs !== undefined
          ? Math.max(outcome.retryAfterMs, retryDelayMs(attempt))
          : retryDelayMs(attempt);
      await new Promise((r) => setTimeout(r, waitMs));
    }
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
