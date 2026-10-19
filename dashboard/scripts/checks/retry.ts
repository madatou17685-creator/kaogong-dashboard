/**
 * RTY — 请求封装的重试策略（5 条）
 *
 * 用进程内 mock server，不碰粉笔、不依赖外网。退避基数临时调成 20ms，
 * 让 4 次尝试的总耗时落在几百毫秒内，避免拖慢 verify。
 *
 * ⚠️ server 在每次 run() 内部创建与关闭，**不在模块顶层**：
 *    这样 --only=!RTY 时完全不起 server（不占端口、不产生日志噪音）。
 */
import type { CheckGroup, CheckResult } from "./types.ts";

interface RetryProbe {
  status: number;
  requests: number;
  retries: number;
  failures: number;
  elapsedMs: number;
  errorName: string;
  errorMessage: string;
}

async function probeRetry(
  handler: (n: number) => { status: number; body: string },
  opts: { retryBaseMs?: number } = {},
): Promise<RetryProbe> {
  const { createServer } = await import("node:http");

  const hits = { n: 0 };
  const server = createServer((_req, res) => {
    hits.n += 1;
    const { status, body } = handler(hits.n);
    res.writeHead(status, { "content-type": "application/json" });
    res.end(body);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr !== null ? addr.port : 0;

  const prevOverride = process.env.FENBI_HOST_OVERRIDE;
  const prevBase = process.env.FENBI_RETRY_BASE_MS;
  process.env.FENBI_HOST_OVERRIDE = `http://127.0.0.1:${port}`;
  process.env.FENBI_RETRY_BASE_MS = String(opts.retryBaseMs ?? 20);

  // 模块级常量在首次 import 时固化，必须用一个带查询串的模块路径强制重新求值
  const nonce = `?t=${Date.now()}-${Math.random()}`;
  const mod = await import(`../../packages/fenbi/src/http.ts${nonce}`);
  const counter = mod.createRequestCounter();
  mod.setRequestListener(counter.onEvent);

  const startedAt = Date.now();
  let errorName = "";
  let errorMessage = "";
  try {
    await mod.fenbiGet("https://tiku.fenbi.com/api/__retry_probe__");
  } catch (e) {
    errorName = e instanceof Error ? e.name : typeof e;
    errorMessage = e instanceof Error ? e.message : String(e);
  } finally {
    mod.setRequestListener(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevOverride === undefined) delete process.env.FENBI_HOST_OVERRIDE;
    else process.env.FENBI_HOST_OVERRIDE = prevOverride;
    if (prevBase === undefined) delete process.env.FENBI_RETRY_BASE_MS;
    else process.env.FENBI_RETRY_BASE_MS = prevBase;
  }

  return {
    status: hits.n,
    requests: counter.requests,
    retries: counter.retries,
    failures: counter.failures,
    elapsedMs: Date.now() - startedAt,
    errorName,
    errorMessage,
  };
}

/** 包一层 try/catch：探针自身抛错时也产出 CheckResult 而不是让整组崩掉 */
async function safeProbe(
  handler: (n: number) => { status: number; body: string },
): Promise<{ probe: RetryProbe | null; error: string | null }> {
  try {
    return { probe: await probeRetry(handler), error: null };
  } catch (e) {
    return { probe: null, error: e instanceof Error ? e.message : String(e) };
  }
}

const reproOf = (id: string) => `npm run verify -- --only=${id}`;

export const retryGroup: CheckGroup = {
  prefix: "RTY",
  label: "重试策略（本地 mock）",
  checks: [
    {
      id: "RTY-01",
      name: "500 重试 3 次后失败",
      run: async (): Promise<CheckResult> => {
        const { probe, error } = await safeProbe(() => ({
          status: 500,
          body: JSON.stringify({ code: 500, msg: "sim-500" }),
        }));
        if (!probe) return { ok: false, detail: error ?? "探针失败", repro: reproOf("RTY-01") };
        return {
          ok:
            probe.requests === 4 &&
            probe.retries === 3 &&
            probe.failures === 1 &&
            probe.errorName === "FenbiApiError",
          detail: `HTTP ${probe.requests} 次（重试 ${probe.retries}）、失败 ${probe.failures}、${probe.elapsedMs}ms、${probe.errorName}: ${probe.errorMessage}`,
          repro: reproOf("RTY-01"),
        };
      },
    },
    {
      id: "RTY-02",
      name: "429 重试 3 次后失败",
      run: async (): Promise<CheckResult> => {
        const { probe, error } = await safeProbe(() => ({
          status: 429,
          body: JSON.stringify({ code: 429, msg: "sim-429" }),
        }));
        if (!probe) return { ok: false, detail: error ?? "探针失败", repro: reproOf("RTY-02") };
        return {
          ok: probe.requests === 4 && probe.retries === 3,
          detail: `HTTP ${probe.requests} 次（重试 ${probe.retries}）、${probe.elapsedMs}ms`,
          repro: reproOf("RTY-02"),
        };
      },
    },
    {
      id: "RTY-03",
      name: "404 不重试",
      run: async (): Promise<CheckResult> => {
        const { probe, error } = await safeProbe(() => ({
          status: 404,
          body: JSON.stringify({ code: 404, msg: "sim-404" }),
        }));
        if (!probe) return { ok: false, detail: error ?? "探针失败", repro: reproOf("RTY-03") };
        return {
          ok: probe.requests === 1 && probe.retries === 0 && probe.errorName === "FenbiApiError",
          detail: `HTTP ${probe.requests} 次（重试 ${probe.retries}）、${probe.elapsedMs}ms、${probe.errorMessage}`,
          repro: reproOf("RTY-03"),
        };
      },
    },
    {
      id: "RTY-04",
      name: "401 不重试并抛 AuthError",
      run: async (): Promise<CheckResult> => {
        const { probe, error } = await safeProbe(() => ({
          status: 401,
          body: JSON.stringify({ code: 401, msg: "未登录" }),
        }));
        if (!probe) return { ok: false, detail: error ?? "探针失败", repro: reproOf("RTY-04") };
        return {
          ok: probe.requests === 1 && probe.retries === 0 && probe.errorName === "AuthError",
          detail: `HTTP ${probe.requests} 次、${probe.elapsedMs}ms、${probe.errorName}: ${probe.errorMessage}`,
          repro: reproOf("RTY-04"),
        };
      },
    },
    {
      id: "RTY-05",
      name: "500 两次后恢复",
      run: async (): Promise<CheckResult> => {
        const { probe, error } = await safeProbe((n) =>
          n <= 2
            ? { status: 500, body: JSON.stringify({ code: 500, msg: "flaky" }) }
            : { status: 200, body: JSON.stringify({ code: 1, data: { recovered: true } }) },
        );
        if (!probe) return { ok: false, detail: error ?? "探针失败", repro: reproOf("RTY-05") };
        return {
          ok:
            probe.requests === 3 &&
            probe.retries === 2 &&
            probe.failures === 0 &&
            probe.errorName === "",
          detail: `HTTP ${probe.requests} 次（重试 ${probe.retries}）、失败 ${probe.failures}、${probe.elapsedMs}ms`,
          repro: reproOf("RTY-05"),
        };
      },
    },
  ],
};
