import assert from "node:assert/strict";
import test from "node:test";
import {
  buildServerActionAllowedOrigins,
  isSameOrigin,
  parseAllowedHosts,
} from "./same-origin.ts";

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

test("不再信任 X-Forwarded-Host（无反向代理）", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "evil.example",
    origin: "https://evil.example",
  });
  assert.equal(isSameOrigin(req), false);
});

test("非 loopback Host 即使与 Origin 匹配也应拒绝（防 DNS Rebinding）", () => {
  const req = makeRequest("http://127.0.0.1/api/learning", {
    host: "evil.example:3108",
    origin: "http://evil.example:3108",
  });
  assert.equal(isSameOrigin(req), false);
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

test("缺少 Host 头时回退到 request.url 的 loopback host", () => {
  const matchReq = makeRequest("http://127.0.0.1:3108/api/learning", {
    origin: "http://127.0.0.1:3108",
  });
  assert.equal(isSameOrigin(matchReq), true);

  const mismatchReq = makeRequest("http://127.0.0.1:3108/api/learning", {
    origin: "http://127.0.0.1:9999",
  });
  assert.equal(isSameOrigin(mismatchReq), false);
});

test("配置 KG_ALLOWED_HOSTS 后，tailscale serve 转发的 X-Forwarded-Host 与 Origin 匹配应放行", () => {
  const allowed = parseAllowedHosts("https://kaogong.tail1234.ts.net, 100.64.1.2:3108");

  const serveReq = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "kaogong.tail1234.ts.net",
    origin: "https://kaogong.tail1234.ts.net",
  });
  assert.equal(isSameOrigin(serveReq, allowed), true);

  const serveReqWith443 = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "kaogong.tail1234.ts.net:443",
    origin: "https://kaogong.tail1234.ts.net",
  });
  assert.equal(isSameOrigin(serveReqWith443, allowed), true);

  const directIpReq = makeRequest("http://100.64.1.2:3108/api/learning", {
    host: "100.64.1.2:3108",
    origin: "http://100.64.1.2:3108",
  });
  assert.equal(isSameOrigin(directIpReq, allowed), true);
});

test("配置 KG_ALLOWED_HOSTS 后，未在白名单中的 X-Forwarded-Host 或跨站 Origin 仍应拒绝", () => {
  const allowed = parseAllowedHosts("kaogong.tail1234.ts.net");

  const spoofedForwarded = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "evil.example",
    origin: "https://evil.example",
  });
  assert.equal(isSameOrigin(spoofedForwarded, allowed), false);

  const crossOrigin = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "kaogong.tail1234.ts.net",
    origin: "https://evil.example",
  });
  assert.equal(isSameOrigin(crossOrigin, allowed), false);

  const crossSiteHeader = makeRequest("http://127.0.0.1/api/learning", {
    host: "127.0.0.1:3108",
    "x-forwarded-host": "kaogong.tail1234.ts.net",
    origin: "https://kaogong.tail1234.ts.net",
    "sec-fetch-site": "cross-site",
  });
  assert.equal(isSameOrigin(crossSiteHeader, allowed), false);
});

test("[::1] IPv6 loopback 同源校验与 serverActions.allowedOrigins 保持一致", () => {
  const allowedOrigins = buildServerActionAllowedOrigins(
    "127.0.0.1:3199, [::1]:3199, https://kaogong.tail1234.ts.net",
  );
  assert.ok(allowedOrigins.includes("[::1]:3108"));
  assert.ok(allowedOrigins.includes("[::1]:3107"));
  assert.ok(allowedOrigins.includes("127.0.0.1:3108"));
  assert.ok(allowedOrigins.includes("localhost:3108"));
  assert.ok(allowedOrigins.includes("[::1]:3199"));
  assert.ok(allowedOrigins.includes("kaogong.tail1234.ts.net"));

  const ipv6SameOrigin = makeRequest("http://[::1]:3108/settings", {
    host: "[::1]:3108",
    origin: "http://[::1]:3108",
  });
  assert.equal(isSameOrigin(ipv6SameOrigin), true);

  const ipv6CrossOrigin = makeRequest("http://[::1]:3108/settings", {
    host: "[::1]:3108",
    origin: "https://evil.example",
  });
  assert.equal(isSameOrigin(ipv6CrossOrigin), false);
});
