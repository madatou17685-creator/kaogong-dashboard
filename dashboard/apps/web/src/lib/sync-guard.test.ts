import test from "node:test";
import assert from "node:assert/strict";
import {
  SYNC_DEBOUNCE_MS,
  SYNC_STALE_RUN_MS,
  evaluateSyncGuard,
  retryAfterSeconds,
} from "./sync-guard.ts";

const NOW = Date.parse("2026-10-20T12:00:00+08:00");

function guard(overrides: Partial<Parameters<typeof evaluateSyncGuard>[0]> = {}) {
  return evaluateSyncGuard({
    now: NOW,
    lastStartedAt: 0,
    inFlight: false,
    recentRun: null,
    ...overrides,
  });
}

test("guard: inFlight 优先于 recent completed 与 60s 剩余时间", () => {
  const result = guard({
    inFlight: true,
    lastStartedAt: NOW - 10_000,
    recentRun: { id: 41, status: "ok", startedAt: NOW - 30_000 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.retryAfterMs, 5_000);
    assert.equal(result.runningRunId, undefined);
    assert.match(result.message, /正在进行/);
  }
});

test("Retry-After: 向上取整且最小 1 秒", () => {
  assert.equal(retryAfterSeconds(1), 1);
  assert.equal(retryAfterSeconds(1_000), 1);
  assert.equal(retryAfterSeconds(1_001), 2);
  assert.equal(retryAfterSeconds(41_755), 42);
});

test("guard: 空闲 → 放行", () => {
  assert.deepEqual(guard(), { ok: true });
});

test("guard: inFlight → 429（优先于 60s）", () => {
  const result = guard({
    inFlight: true,
    lastStartedAt: NOW - 1,
    recentRun: { id: 7, status: "running", startedAt: NOW - 1 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "busy");
    assert.equal(result.retryAfterMs, 5_000);
    assert.match(result.message, /正在进行/);
  }
});

test("guard: 60s 边界：59.999s 拒绝，恰好 60s 放行", () => {
  const almost = guard({ lastStartedAt: NOW - (SYNC_DEBOUNCE_MS - 1) });
  assert.equal(almost.ok, false);
  if (!almost.ok) {
    assert.equal(almost.retryAfterMs, 1);
    assert.match(almost.message, /刚刚同步过/);
  }

  assert.deepEqual(guard({ lastStartedAt: NOW - SYNC_DEBOUNCE_MS }), {
    ok: true,
  });
});

test("guard: 5 分钟前 running → 429 + runningRunId", () => {
  const result = guard({
    recentRun: { id: 42, status: "running", startedAt: NOW - 5 * 60_000 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.runningRunId, 42);
    assert.equal(result.retryAfterMs, 5_000);
  }
});

test("guard: running 的 10 分钟僵尸边界", () => {
  const exactly = guard({
    recentRun: {
      id: 43,
      status: "running",
      startedAt: NOW - SYNC_STALE_RUN_MS,
    },
  });
  assert.equal(exactly.ok, false);

  assert.deepEqual(
    guard({
      recentRun: {
        id: 44,
        status: "running",
        startedAt: NOW - SYNC_STALE_RUN_MS - 1,
      },
    }),
    { ok: true },
  );
});

test("guard: 30 秒前 completed → 429", () => {
  const result = guard({
    recentRun: { id: 45, status: "ok", startedAt: NOW - 30_000 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.runningRunId, undefined);
    assert.equal(result.retryAfterMs, 30_000);
  }
});

test("guard: 60 秒前 completed → 放行", () => {
  assert.deepEqual(
    guard({
      recentRun: { id: 46, status: "ok", startedAt: NOW - SYNC_DEBOUNCE_MS },
    }),
    { ok: true },
  );
});
