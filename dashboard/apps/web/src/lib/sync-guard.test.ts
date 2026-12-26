import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  SYNC_DEBOUNCE_MS,
  SYNC_STALE_RUN_MS,
  evaluateSyncGuard,
  readRecentIncrementalRunFromDb,
  retryAfterSeconds,
  shouldRollbackManualSyncCooldown,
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

test("guard: 窗口内 running → 429 + runningRunId", () => {
  const result = guard({
    recentRun: {
      id: 42,
      status: "running",
      startedAt: NOW - (SYNC_STALE_RUN_MS - 60_000),
    },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.runningRunId, 42);
    assert.equal(result.retryAfterMs, 5_000);
  }
});

test("guard: running 的 3 分钟僵尸边界", () => {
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

test("guard: started_at 很旧但 heartbeat 新鲜 → busy", () => {
  const result = guard({
    recentRun: {
      id: 47,
      status: "running",
      startedAt: NOW - 10 * 60_000,
      heartbeatAt: NOW - 10_000,
    },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.reason, "busy");
    assert.equal(result.runningRunId, 47);
    assert.equal(result.retryAfterMs, 5_000);
  }
});

test("guard: heartbeat 也过期 → 不 busy", () => {
  assert.deepEqual(
    guard({
      recentRun: {
        id: 48,
        status: "running",
        startedAt: NOW - 10 * 60_000,
        heartbeatAt: NOW - 5 * 60_000,
      },
    }),
    { ok: true },
  );
});

test("guard: DB 查询用 COALESCE(heartbeat_at, started_at) 判 running", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      heartbeat_at INTEGER
    )
  `);

  try {
    db.prepare(
      `INSERT INTO sync_runs (mode, status, started_at, heartbeat_at)
       VALUES ('incremental', 'running', ?, ?)`,
    ).run(NOW - 10 * 60_000, NOW - 10_000);
    const fresh = readRecentIncrementalRunFromDb(db, NOW);
    assert.equal(fresh?.id, 1);
    assert.equal(fresh?.heartbeatAt, NOW - 10_000);

    db.prepare(
      `UPDATE sync_runs SET heartbeat_at = ? WHERE id = 1`,
    ).run(NOW - 5 * 60_000);
    // 心跳也过期后，running 与 60s 防抖两条都不满足。
    assert.equal(readRecentIncrementalRunFromDb(db, NOW), null);
  } finally {
    db.close();
  }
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

test("guard: 非增量模式 running（history/wrong_questions/settings）也必须拦锁", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      heartbeat_at INTEGER
    )
  `);

  try {
    db.prepare(
      `INSERT INTO sync_runs (mode, status, started_at, heartbeat_at)
       VALUES ('history', 'running', ?, ?)`,
    ).run(NOW - 30_000, NOW - 5_000);
    const active = readRecentIncrementalRunFromDb(db, NOW);
    assert.equal(active?.id, 1);
    assert.equal(active?.status, "running");

    const decision = guard({ recentRun: active });
    assert.equal(decision.ok, false);
    if (!decision.ok) {
      assert.equal(decision.runningRunId, 1);
      assert.match(decision.message, /正在进行/);
    }
  } finally {
    db.close();
  }
});

test("guard: locked / auth_error 不误占 60s 冷却窗口", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      heartbeat_at INTEGER
    )
  `);

  try {
    db.prepare(
      `INSERT INTO sync_runs (mode, status, started_at, heartbeat_at)
       VALUES ('incremental', 'locked', ?, ?),
              ('incremental', 'auth_error', ?, ?)`,
    ).run(NOW - 10_000, NOW - 10_000, NOW - 5_000, NOW - 5_000);

    assert.equal(readRecentIncrementalRunFromDb(db, NOW), null);
    assert.deepEqual(
      guard({
        recentRun: { id: 1, status: "locked", startedAt: NOW - 10_000 },
      }),
      { ok: true },
    );
    assert.deepEqual(
      guard({
        recentRun: { id: 2, status: "auth_error", startedAt: NOW - 5_000 },
      }),
      { ok: true },
    );
  } finally {
    db.close();
  }

  assert.equal(
    shouldRollbackManualSyncCooldown({ kind: "busy", reason: "locked" }),
    true,
  );
  assert.equal(
    shouldRollbackManualSyncCooldown({ kind: "done", status: "auth_error" }),
    true,
  );
  assert.equal(
    shouldRollbackManualSyncCooldown({ kind: "done", status: "ok" }),
    false,
  );
});
