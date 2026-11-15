import test from "node:test";
import assert from "node:assert/strict";
import { syncResultToHttp } from "./sync-http.ts";
import type { ManualSyncResult } from "./manual-sync.ts";

function done(
  status: string,
  ok = status === "ok",
): ManualSyncResult {
  return {
    kind: "done",
    ok,
    status,
    requests: 3,
    failed: ok ? 0 : 1,
    durationMs: 1234,
    error: ok ? null : `${status} error`,
  };
}

test("sync-http: ok / partial 都是 200", () => {
  for (const status of ["ok", "partial"]) {
    const mapped = syncResultToHttp(done(status));
    assert.equal(mapped.status, 200, status);
    assert.equal(mapped.body.status, status);
    assert.equal(mapped.retryAfterSeconds, undefined);
  }
});

test("sync-http: locked → 409 + Retry-After", () => {
  const mapped = syncResultToHttp({
    kind: "busy",
    reason: "locked",
    retryAfterMs: 5_000,
    message: "同步正在进行",
  });
  assert.equal(mapped.status, 409);
  assert.equal(mapped.retryAfterSeconds, 5);
  assert.equal(mapped.body.reason, "locked");
});

test("sync-http: 普通 busy → 429 + Retry-After", () => {
  const mapped = syncResultToHttp({
    kind: "busy",
    reason: "busy",
    retryAfterMs: 30_000,
    message: "刚刚同步过，请稍后再试",
  });
  assert.equal(mapped.status, 429);
  assert.equal(mapped.retryAfterSeconds, 30);
  assert.equal(mapped.body.reason, "busy");
});

test("sync-http: auth_error → 401，failed → 502", () => {
  assert.equal(syncResultToHttp(done("auth_error")).status, 401);
  assert.equal(syncResultToHttp(done("failed")).status, 502);
});

test("sync-http: timeout 504 / collector_failed 500 保留", () => {
  assert.equal(
    syncResultToHttp({
      kind: "timeout",
      message: "同步超时",
      durationMs: 600_000,
    }).status,
    504,
  );
  assert.equal(
    syncResultToHttp({
      kind: "collector_failed",
      message: "collector 输出无法解析",
    }).status,
    500,
  );
});
