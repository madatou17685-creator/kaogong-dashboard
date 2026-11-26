import assert from "node:assert/strict";
import test from "node:test";
import { hasIncrementalWrites } from "./rollup-guard.ts";
import type { SyncIncrementalResult } from "./syncIncremental.ts";

function makeBaseResult(
  overrides: Partial<SyncIncrementalResult> = {},
): SyncIncrementalResult {
  return {
    ok: true,
    status: "ok",
    now: 1_760_000_000_000,
    history: {
      requests: 1,
      received: 30,
      inserted: 0,
      updated: 0,
      truncated: false,
    },
    report: {
      requests: 0,
      ok: 0,
      remaining: 0,
      absent: 0,
      invalid: 0,
      error: 0,
      skipped: 0,
    },
    detail: {
      requests: 0,
      ok: 0,
      remaining: 0,
      absent: 0,
      invalid: 0,
      error: 0,
      skipped: 0,
    },
    snapshot: {
      ran: false,
      ok: true,
      snapshotId: null,
      skippedReason: "fresh",
      error: null,
    },
    errors: {
      ran: false,
      ok: true,
      present: 0,
      cleared: 0,
      skippedReason: "fresh",
      error: null,
    },
    totalRequests: 1,
    error: null,
    ...overrides,
  };
}

test("hasIncrementalWrites: 空跑与 locked 不触发 daily_rollup 重算", () => {
  assert.equal(hasIncrementalWrites(makeBaseResult()), false);
  assert.equal(
    hasIncrementalWrites(
      makeBaseResult({
        status: "locked",
        history: {
          requests: 0,
          received: 0,
          inserted: 2,
          updated: 0,
          truncated: false,
        },
      }),
    ),
    false,
  );
});

test("hasIncrementalWrites: history/report/detail 有任意写入即触发重算", () => {
  assert.equal(
    hasIncrementalWrites(
      makeBaseResult({
        history: {
          requests: 1,
          received: 1,
          inserted: 1,
          updated: 0,
          truncated: false,
        },
      }),
    ),
    true,
  );
  assert.equal(
    hasIncrementalWrites(
      makeBaseResult({
        report: {
          requests: 1,
          ok: 1,
          remaining: 0,
          absent: 0,
          invalid: 0,
          error: 0,
          skipped: 0,
        },
      }),
    ),
    true,
  );
  assert.equal(
    hasIncrementalWrites(
      makeBaseResult({
        detail: {
          requests: 1,
          ok: 1,
          remaining: 0,
          absent: 0,
          invalid: 0,
          error: 0,
          skipped: 0,
        },
      }),
    ),
    true,
  );
});
