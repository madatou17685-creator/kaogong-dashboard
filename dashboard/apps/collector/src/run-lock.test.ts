/**
 * run-lock.ts 单元测试（M37.4）
 *
 * 用 openTestDb()（:memory: + 真实 migrations），不碰生产库。
 * 覆盖：心跳写入、新鲜拦截、僵尸放行、id < self、续期、locked 不执行 fn。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "../../../packages/db/src/testing.ts";
import {
  beginRun,
  findRunningWrite,
  heartbeatRun,
  runWithLock,
} from "./run-lock.ts";

const NOW = 1_900_000_000_000;
const MIN = 60 * 1000;

test("beginRun: heartbeat_at = started_at，status=running", () => {
  const db = openTestDb();
  try {
    const id = beginRun(db, "test", NOW);
    const row = db
      .prepare("SELECT started_at, heartbeat_at, status FROM sync_runs WHERE id = ?")
      .get(id) as unknown as {
      started_at: number;
      heartbeat_at: number;
      status: string;
    };
    assert.equal(row.started_at, NOW);
    assert.equal(row.heartbeat_at, NOW);
    assert.equal(row.status, "running");
  } finally {
    db.close();
  }
});

test("findRunningWrite: 新鲜的 running 拦截后来者", () => {
  const db = openTestDb();
  try {
    const blocker = beginRun(db, "incremental", NOW);
    const self = beginRun(db, "history", NOW);
    assert.equal(findRunningWrite(db, NOW, self), blocker);
  } finally {
    db.close();
  }
});

test("findRunningWrite: 心跳过期（进程被杀）放行", () => {
  const db = openTestDb();
  try {
    beginRun(db, "incremental", NOW - 4 * MIN);
    const self = beginRun(db, "history", NOW);
    assert.equal(findRunningWrite(db, NOW, self), null);
  } finally {
    db.close();
  }
});

test("findRunningWrite: id < self，后来的 id 不互斥自己", () => {
  const db = openTestDb();
  try {
    const self = beginRun(db, "history", NOW);
    // 更晚的 id（模拟并发的 B）不应让更早的 A 停下
    beginRun(db, "incremental", NOW);
    assert.equal(findRunningWrite(db, NOW, self), null);
  } finally {
    db.close();
  }
});

test("heartbeatRun: 续期后按新心跳判定", () => {
  const db = openTestDb();
  try {
    const blocker = beginRun(db, "incremental", NOW - 4 * MIN);
    const self = beginRun(db, "history", NOW);
    assert.equal(findRunningWrite(db, NOW, self), null); // 已过期
    heartbeatRun(db, blocker, NOW); // 续命
    assert.equal(findRunningWrite(db, NOW, self), blocker);
  } finally {
    db.close();
  }
});

test("runWithLock: 被锁时不执行 fn（daily_rollup.recomputed_at 不变）", () => {
  const db = openTestDb();
  try {
    db.prepare(
      "INSERT INTO daily_rollup (date, recomputed_at) VALUES ('2026-01-01', 111)",
    ).run();
    const blocker = beginRun(db, "incremental", NOW);

    const outcome = runWithLock(
      db,
      "rollup",
      () => {
        db.prepare(
          "UPDATE daily_rollup SET recomputed_at = 222 WHERE date = '2026-01-01'",
        ).run();
      },
      NOW,
    );

    const row = db
      .prepare("SELECT recomputed_at FROM daily_rollup WHERE date = '2026-01-01'")
      .get() as unknown as { recomputed_at: number };
    assert.equal(outcome.ok, false);
    assert.equal(outcome.blockedBy, blocker);
    assert.equal(row.recomputed_at, 111);
  } finally {
    db.close();
  }
});

test("runWithLock: 无冲突时执行 fn 并记 ok", () => {
  const db = openTestDb();
  try {
    db.prepare(
      "INSERT INTO daily_rollup (date, recomputed_at) VALUES ('2026-01-01', 111)",
    ).run();

    const outcome = runWithLock(
      db,
      "rollup",
      () => {
        db.prepare(
          "UPDATE daily_rollup SET recomputed_at = 222 WHERE date = '2026-01-01'",
        ).run();
        return "done";
      },
      NOW,
    );

    const row = db
      .prepare(
        "SELECT recomputed_at FROM daily_rollup WHERE date = '2026-01-01'",
      )
      .get() as unknown as { recomputed_at: number };
    const run = db
      .prepare("SELECT status FROM sync_runs WHERE id = ?")
      .get(outcome.runId) as unknown as { status: string };
    assert.equal(outcome.ok, true);
    assert.equal(outcome.value, "done");
    assert.equal(row.recomputed_at, 222);
    assert.equal(run.status, "ok");
  } finally {
    db.close();
  }
});
