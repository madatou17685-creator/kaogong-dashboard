import assert from "node:assert/strict";
import test from "node:test";
import { readJsonBodyWithLimit, safeErrorMessage } from "./api-body.ts";

test("readJsonBodyWithLimit 接受上限内的合法 JSON", async () => {
  const req = new Request("http://127.0.0.1:3108/api/learning", {
    method: "POST",
    body: JSON.stringify({ action: "visit", count: 1 }),
  });
  const res = await readJsonBodyWithLimit(req, 1024);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.body, { action: "visit", count: 1 });
  }
});

test("readJsonBodyWithLimit 超出字节上限返回 413", async () => {
  const req = new Request("http://127.0.0.1:3108/api/learning", {
    method: "POST",
    body: JSON.stringify({ text: "a".repeat(2048) }),
  });
  const res = await readJsonBodyWithLimit(req, 512);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 413);
  }
});

test("readJsonBodyWithLimit 非法 JSON 返回 400", async () => {
  const req = new Request("http://127.0.0.1:3108/api/learning", {
    method: "POST",
    body: "{bad",
  });
  const res = await readJsonBodyWithLimit(req, 1024);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 400);
  }
});

test("safeErrorMessage 在生产环境隐藏内部错误细节", () => {
  const prev = process.env.NODE_ENV;
  try {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const msg = safeErrorMessage(new Error("/secret/path sqlite error"), "安全提示");
    assert.equal(msg, "安全提示");
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = prev;
  }
});
