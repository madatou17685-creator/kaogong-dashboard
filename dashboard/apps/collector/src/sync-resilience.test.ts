import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { openReader } from "@kg/db";
import { openFileTestDb, openTestDb } from "../../../packages/db/src/testing.ts";
import {
  fetchAllHistory,
  shouldStopIncrementalHistoryPage,
} from "./syncHistory.ts";
import { syncIncremental } from "./syncIncremental.ts";
import { runIncrementalOnce, runLockedPhase } from "./watch.ts";

class FakeSignalTarget extends EventEmitter {
  override once(
    signal: NodeJS.Signals,
    listener: (signal: NodeJS.Signals) => void,
  ): this {
    return super.once(signal, listener);
  }
  override off(
    signal: NodeJS.Signals,
    listener: (signal: NodeJS.Signals) => void,
  ): this {
    return super.off(signal, listener);
  }
}

test("shouldStopIncrementalHistoryPage: 正常降序页在末条 < newestInDb 时早停，乱序页不早停", () => {
  // 正常降序页：末条 50 < 120 → 早停
  assert.equal(
    shouldStopIncrementalHistoryPage(
      [{ updatedTime: 200 }, { updatedTime: 150 }, { updatedTime: 50 }],
      120,
    ),
    true,
  );
  // 乱序页：虽然末条 50 < 120，但中间出现 200 > 100 且 max=200 >= 120 → 禁止早停
  assert.equal(
    shouldStopIncrementalHistoryPage(
      [{ updatedTime: 100 }, { updatedTime: 200 }, { updatedTime: 50 }],
      120,
    ),
    false,
  );
  // 乱序页但所有条目的最大时间都 < 120 → 安全早停
  assert.equal(
    shouldStopIncrementalHistoryPage(
      [{ updatedTime: 80 }, { updatedTime: 110 }, { updatedTime: 50 }],
      120,
    ),
    true,
  );
});

test("fetchAllHistory: 乱序页触发防早停保护继续翻第二页；残缺元素拦截为 bad_page", async () => {
  let calls = 0;
  const { items, result } = await fetchAllHistory({
    incremental: true,
    maxPages: 3,
    newestInDb: 200,
    fetchPage: async () => {
      calls += 1;
      if (calls === 1) {
        return {
          // 乱序：第二条 250 > 第一条 180，即使末条 150 < 200 也不应提前结束
          historyItems: [
            { exerciseId: 300, exerciseKey: "k300", sheetName: "s1", updatedTime: 180 },
            { exerciseId: 299, exerciseKey: "k299", sheetName: "s2", updatedTime: 250 },
            { exerciseId: 298, exerciseKey: "k298", sheetName: "s3", updatedTime: 150 },
          ],
          cursor: "298_3",
        };
      }
      return {
        historyItems: [
          { exerciseId: 250, exerciseKey: "k250", sheetName: "s4", updatedTime: 100 },
        ],
        cursor: null,
      };
    },
  });

  assert.equal(result.ok, true);
  assert.equal(calls, 2, "乱序第一页不应早停，应继续翻第二页");
  assert.equal(items.length, 4);

  const bad = await fetchAllHistory({
    fetchPage: async () => ({
      historyItems: [{ exerciseId: "not-a-number", sheetName: "broken" }],
      cursor: null,
    }),
  });
  assert.equal(bad.result.ok, false);
  assert.equal(bad.result.status, "bad_page");
});

test("watch: 非 --json 模式 runIncrementalOnce 与 runLockedPhase 在 SIGINT 时释放 sync_runs 锁", async () => {
  const db = openTestDb();
  const signals = new FakeSignalTarget();
  let exitCode: number | null = null;

  try {
    let releaseWork!: () => void;
    const workGate = new Promise<void>((resolve) => {
      releaseWork = resolve;
    });

    // 1. 测试 runLockedPhase 收到 SIGINT 释放写锁（不关闭内存库以便断言）
    const phasePromise = runLockedPhase(
      db,
      "history",
      { runExplicitRollup: false },
      async () => {
        signals.emit("SIGINT", "SIGINT");
        await workGate;
        return "continue";
      },
      {
        signalTarget: signals,
        closeDbOnSignal: false,
        exitProcess: (code) => {
          exitCode = code;
          releaseWork();
        },
      },
    );

    await phasePromise;
    assert.equal(exitCode, 130);
    const phaseRow = db
      .prepare("SELECT status, finished_at, error FROM sync_runs WHERE mode = 'history' ORDER BY id DESC LIMIT 1")
      .get() as { status: string; finished_at: number | null; error: string | null };
    assert.equal(phaseRow.status, "failed");
    assert.ok(phaseRow.finished_at !== null);
    assert.match(phaseRow.error ?? "", /SIGINT/);

    // 2. 测试非 --json 模式 runIncrementalOnce 收到 SIGTERM 释放锁并持久化
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "kaogong-b3-sig-"));
    const tmpFile = path.join(tmpDir, "fenbi.db");
    const signals2 = new FakeSignalTarget();
    let exitCode2: number | null = null;
    const abortHandle: { current: ((sig: NodeJS.Signals) => void) | null } = {
      current: null,
    };

    try {
      let releaseSync!: () => void;
      const syncPromise = runIncrementalOnce({
        json: false,
        manageSignals: true,
        abortHandle,
        openDb: () => openFileTestDb(tmpFile),
        signalTarget: signals2,
        exitProcess: (code) => {
          exitCode2 = code;
          releaseSync();
        },
        runSync: async () => {
          await new Promise<void>((resolve) => {
            releaseSync = resolve;
            signals2.emit("SIGTERM", "SIGTERM");
          });
          throw new Error("interrupted");
        },
      });

      await syncPromise;
      assert.equal(exitCode2, 143);
      assert.equal(abortHandle.current, null);

      const reader = openReader(tmpFile);
      try {
        const incRow = reader
          .prepare(
            "SELECT status, finished_at, error FROM sync_runs WHERE mode = 'incremental' ORDER BY id DESC LIMIT 1",
          )
          .get() as { status: string; finished_at: number | null; error: string | null };
        assert.equal(incRow.status, "failed");
        assert.ok(incRow.finished_at !== null);
        assert.match(incRow.error ?? "", /SIGTERM/);
      } finally {
        reader.close();
      }
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  } finally {
    db.close();
  }
});

test("syncIncremental: syncReport 与 syncErrors 抛出非 AuthError 异常时补写 sync_runs 失败记录", async () => {
  const db = openTestDb();
  try {
    const result = await syncIncremental(db, {
      deps: {
        syncHistory: async () => ({
          ok: true,
          status: "ok",
          requests: 1,
          received: 0,
          unique: 0,
          inserted: 0,
          updated: 0,
          deduped: 0,
          firstPageAt: null,
          lastPageAt: null,
          error: null,
        }),
        syncSession: async () => ({
          ok: true,
          status: "ok",
          requests: 0,
          okCount: 0,
          absentCount: 0,
          invalidCount: 0,
          errorCount: 0,
          skippedCount: 0,
          remaining: 0,
          failures: [],
          applied: [],
          error: null,
        }),
        syncDetail: async () => ({
          ok: true,
          status: "ok",
          requests: 0,
          okCount: 0,
          absentCount: 0,
          invalidCount: 0,
          errorCount: 0,
          skippedCount: 0,
          notApplicableCount: 0,
          missingSkeletonCount: 0,
          updatedRows: 0,
          timedRows: 0,
          orphanEntries: 0,
          remaining: 0,
          failures: [],
          error: null,
        }),
        syncReport: async () => {
          throw new Error("report network timeout");
        },
        syncErrors: async () => {
          throw new Error("wrong tree 502 bad gateway");
        },
      },
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, "partial");
    assert.equal(result.snapshot.ok, false);
    assert.equal(result.errors.ok, false);

    const snapRun = db
      .prepare(
        "SELECT status, failed, error FROM sync_runs WHERE mode = 'report_snapshot' ORDER BY id DESC LIMIT 1",
      )
      .get() as { status: string; failed: number; error: string | null } | undefined;
    assert.equal(snapRun?.status, "failed");
    assert.equal(snapRun?.failed, 1);
    assert.match(snapRun?.error ?? "", /report network timeout/);

    const errRun = db
      .prepare(
        "SELECT status, failed, error FROM sync_runs WHERE mode = 'wrong_questions' ORDER BY id DESC LIMIT 1",
      )
      .get() as { status: string; failed: number; error: string | null } | undefined;
    assert.equal(errRun?.status, "failed");
    assert.equal(errRun?.failed, 1);
    assert.match(errRun?.error ?? "", /502 bad gateway/);
  } finally {
    db.close();
  }
});
