/**
 * http.ts 的响应分类单测（M36.4）
 *
 * 用本机 mock server（127.0.0.1 + port 0），复用 scripts/checks/retry.ts 的写法：
 *  - `FENBI_HOST_OVERRIDE` 把请求主机改写到 mock（生产环境会被 http.ts 忽略）
 *  - `FENBI_RETRY_BASE_MS` 把退避压到毫秒级
 *  - 带查询串的模块路径强制重新求值，绕过模块级常量缓存
 *
 * 不读真实 cookie：`FENBI_COOKIE` 设为假值，loadCookie() 优先读它。
 */
import test from "node:test";
import assert from "node:assert/strict";

interface ProbeResult {
  hits: number;
  requests: number;
  retries: number;
  failures: number;
  errorName: string;
  errorMessage: string;
  payload: unknown;
}

async function probe(
  handler: (n: number) => { status: number; contentType: string; body: string },
): Promise<ProbeResult> {
  const { createServer } = await import("node:http");
  const hits = { n: 0 };
  const server = createServer((_req, res) => {
    hits.n += 1;
    const { status, contentType, body } = handler(hits.n);
    res.writeHead(status, { "content-type": contentType });
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr !== null ? addr.port : 0;

  const prev = {
    override: process.env.FENBI_HOST_OVERRIDE,
    base: process.env.FENBI_RETRY_BASE_MS,
    cookie: process.env.FENBI_COOKIE,
  };
  process.env.FENBI_HOST_OVERRIDE = `http://127.0.0.1:${port}`;
  process.env.FENBI_RETRY_BASE_MS = "5";
  process.env.FENBI_COOKIE = "km36=1";

  const nonce = `?t=${Date.now()}-${Math.random()}`;
  const mod = await import(`./http.ts${nonce}`);
  const counter = mod.createRequestCounter();
  mod.setRequestListener(counter.onEvent);

  let errorName = "";
  let errorMessage = "";
  let payload: unknown;
  try {
    payload = await mod.fenbiGet("https://tiku.fenbi.com/api/__m36_probe__");
  } catch (e) {
    errorName = e instanceof Error ? e.name : typeof e;
    errorMessage = e instanceof Error ? e.message : String(e);
  } finally {
    mod.setRequestListener(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prev.override === undefined) delete process.env.FENBI_HOST_OVERRIDE;
    else process.env.FENBI_HOST_OVERRIDE = prev.override;
    if (prev.base === undefined) delete process.env.FENBI_RETRY_BASE_MS;
    else process.env.FENBI_RETRY_BASE_MS = prev.base;
    if (prev.cookie === undefined) delete process.env.FENBI_COOKIE;
    else process.env.FENBI_COOKIE = prev.cookie;
  }

  return {
    hits: hits.n,
    requests: counter.requests,
    retries: counter.retries,
    failures: counter.failures,
    errorName,
    errorMessage,
    payload,
  };
}

test("http: 200 + 非 JSON 重试 3 次后失败，错误含「不是 JSON」", async () => {
  const r = await probe(() => ({
    status: 200,
    contentType: "text/html",
    body: "<html><body>gitlab</body></html>",
  }));
  assert.equal(r.hits, 4, `应请求 4 次（1 + 3 重试），实际 ${r.hits}`);
  assert.equal(r.retries, 3);
  assert.equal(r.failures, 1);
  assert.equal(r.errorName, "FenbiApiError");
  assert.match(r.errorMessage, /不是 JSON/);
});

test("http: 200 + 合法 JSON 行为不变（1 次、解包 data）", async () => {
  const r = await probe(() => ({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ code: 1, data: { value: 42 } }),
  }));
  assert.equal(r.hits, 1);
  assert.equal(r.retries, 0);
  assert.equal(r.failures, 0);
  assert.equal(r.errorName, "");
  assert.deepEqual(r.payload, { value: 42 });
});
