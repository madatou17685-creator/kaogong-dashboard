import test from "node:test";
import assert from "node:assert/strict";
import { resolveSyncBanner } from "./sync-banner.ts";
import type { SyncRunSummary } from "./sync-types.ts";

const NOW = Date.parse("2026-10-20T12:00:00+08:00");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function run(
  status: string,
  overrides: Partial<SyncRunSummary> = {},
): SyncRunSummary {
  return {
    id: 1,
    mode: "incremental",
    status,
    startedAt: NOW - HOUR,
    finishedAt: NOW - HOUR,
    requests: 3,
    failed: status === "ok" ? 0 : 1,
    error: null,
    ...overrides,
  };
}

test("banner: failed → 红色", () => {
  const state = resolveSyncBanner({
    lastRun: run("failed"),
    dataAsOf: NOW - HOUR,
    now: NOW,
  });
  assert.equal(state?.tone, "negative");
  assert.equal(state?.reason, "failed");
});

test("banner: auth_error / cursor_stuck 也走红色", () => {
  for (const status of ["auth_error", "cursor_stuck"]) {
    const state = resolveSyncBanner({
      lastRun: run(status),
      dataAsOf: NOW - HOUR,
      now: NOW,
    });
    assert.equal(state?.tone, "negative", status);
    assert.equal(state?.reason, "failed", status);
  }
});

test("banner: bad_page / too_many_pages / empty_page / duplicate_exercise 也走红色", () => {
  for (const status of [
    "bad_page",
    "too_many_pages",
    "empty_page",
    "duplicate_exercise",
  ]) {
    const state = resolveSyncBanner({
      lastRun: run(status),
      dataAsOf: NOW - HOUR,
      now: NOW,
    });
    assert.equal(state?.tone, "negative", status);
    assert.equal(state?.reason, "failed", status);
  }
});

test("banner: partial → 黄色（即使数据还很新）", () => {
  const state = resolveSyncBanner({
    lastRun: run("partial"),
    dataAsOf: NOW - HOUR,
    now: NOW,
  });
  assert.equal(state?.tone, "warning");
  assert.equal(state?.reason, "partial");
});

test("banner: failed 优先于 stale", () => {
  const state = resolveSyncBanner({
    lastRun: run("failed"),
    dataAsOf: NOW - 48 * HOUR,
    now: NOW,
  });
  assert.equal(state?.tone, "negative");
  assert.equal(state?.reason, "failed");
});

test("banner: ok 且 25h → 黄色 stale", () => {
  const state = resolveSyncBanner({
    lastRun: run("ok"),
    dataAsOf: NOW - 25 * HOUR,
    now: NOW,
  });
  assert.equal(state?.tone, "warning");
  assert.equal(state?.reason, "stale");
});

test("banner: 恰好 24h 不显示（阈值是 >24h）", () => {
  const state = resolveSyncBanner({
    lastRun: run("ok"),
    dataAsOf: NOW - DAY,
    now: NOW,
  });
  assert.equal(state, null);
});

test("banner: 23h 且 ok → 不显示", () => {
  const state = resolveSyncBanner({
    lastRun: run("ok"),
    dataAsOf: NOW - 23 * HOUR,
    now: NOW,
  });
  assert.equal(state, null);
});

test("banner: dataAsOf 为 null → 黄色 stale", () => {
  const state = resolveSyncBanner({
    lastRun: run("ok"),
    dataAsOf: null,
    now: NOW,
  });
  assert.equal(state?.tone, "warning");
  assert.equal(state?.reason, "stale");
  if (state?.reason === "stale") {
    assert.equal(state.dataAsOf, null);
    assert.equal(state.ageMs, null);
  }
});

test("banner: 无任何 run 且 dataAsOf 为 null → 黄色 stale", () => {
  const state = resolveSyncBanner({
    lastRun: null,
    dataAsOf: null,
    now: NOW,
  });
  assert.equal(state?.tone, "warning");
  assert.equal(state?.reason, "stale");
  if (state?.reason === "stale") assert.equal(state.run, null);
});

test("banner: running 且数据新鲜 → 不显示", () => {
  const state = resolveSyncBanner({
    lastRun: run("running", { finishedAt: null }),
    dataAsOf: NOW - HOUR,
    now: NOW,
  });
  assert.equal(state, null);
});

test("banner: locked 且数据过期 → 黄色 stale（不是失败）", () => {
  const state = resolveSyncBanner({
    lastRun: run("locked"),
    dataAsOf: NOW - 30 * HOUR,
    now: NOW,
  });
  assert.equal(state?.tone, "warning");
  assert.equal(state?.reason, "stale");
});
