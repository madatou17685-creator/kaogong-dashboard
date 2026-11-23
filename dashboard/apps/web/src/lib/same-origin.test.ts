import assert from "node:assert/strict";
import test from "node:test";
import { isSameOrigin } from "./same-origin.ts";

function makeRequest(url: string, headers: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    headers,
  });
}

test("Next.js 丢端口的 request.url 下，Host 与 Origin 同源应放行", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    origin: "http://127.0.0.1:3108",
  });
  assert.equal(isSameOrigin(req), true);
});

test("localhost 与非默认端口匹配应放行", () => {
  const req = makeRequest("http://localhost/api/learning", {
    host: "localhost:3108",
    origin: "http://localhost:3108",
  });
  assert.equal(isSameOrigin(req), true);
});

test("X-Forwarded-Host（含省略或显式默认端口）应放行", () => {
  const reqImplicit = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "mac.tailnet.ts.net",
    origin: "https://mac.tailnet.ts.net",
  });
  assert.equal(isSameOrigin(reqImplicit), true);

  const reqExplicit = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "mac.tailnet.ts.net:443",
    origin: "https://mac.tailnet.ts.net",
  });
  assert.equal(isSameOrigin(reqExplicit), true);
});

test("跨站 Origin 应拒绝", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    origin: "https://evil.example",
  });
  assert.equal(isSameOrigin(req), false);
});

test("Origin 为 null 应拒绝", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    origin: "null",
  });
  assert.equal(isSameOrigin(req), false);
});

test("Sec-Fetch-Site 为 cross-site 时即使无 Origin 也应拒绝", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "sec-fetch-site": "cross-site",
  });
  assert.equal(isSameOrigin(req), false);
});

test("无 Origin 时校验 Referer 同源/跨源", () => {
  const sameRef = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    referer: "http://127.0.0.1:3108/tutorials/ziliaofenxi/ziliaofenxi-c11-p1",
  });
  assert.equal(isSameOrigin(sameRef), true);

  const crossRef = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    referer: "https://evil.example/attack",
  });
  assert.equal(isSameOrigin(crossRef), false);
});

test("无 Origin 且无 Referer（curl/本地脚本）且非 cross-site 应放行", () => {
  const req = makeRequest("http://127.0.0.1:3108/api/learning", {
    host: "127.0.0.1:3108",
  });
  assert.equal(isSameOrigin(req), true);
});

test("缺少 Host 头时回退到 request.url 的 host", () => {
  const matchReq = makeRequest("http://127.0.0.1:3108/api/learning", {
    origin: "http://127.0.0.1:3108",
  });
  assert.equal(isSameOrigin(matchReq), true);

  const mismatchReq = makeRequest("http://127.0.0.1:3108/api/learning", {
    origin: "http://127.0.0.1:9999",
  });
  assert.equal(isSameOrigin(mismatchReq), false);
});
