/**
 * M5 — 打磨阶段的可自动验证契约。
 *
 * M5-01 只测同步横幅的纯函数，不读库：三态、24h 边界、红色优先。
 * 后续卡会在这里追加 M5-02（防抖）、M5-03（备份）、M5-04（无障碍）。
 */
import { resolveSyncBanner } from "../../apps/web/src/lib/sync-banner.ts";
import type { SyncRunSummary } from "../../apps/web/src/lib/sync-types.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const NOW = Date.parse("2026-10-20T12:00:00+08:00");
const HOUR = 60 * 60 * 1000;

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

function shape(state: ReturnType<typeof resolveSyncBanner>): string {
  if (state === null) return "none";
  return `${state.reason}/${state.tone}`;
}

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string): CheckResult {
  return { ok: false, detail, repro: "npm run verify -- --only=M5-01" };
}

export const m5Group: CheckGroup = {
  prefix: "M5",
  label: "M5 打磨（同步状态/防抖/备份/无障碍）",
  checks: [
    {
      id: "M5-01",
      name: "同步横幅：失败红 / 部分黄 / 过期黄 / 24h 边界 / 红色优先",
      run: async () => {
        const cases: Array<{
          name: string;
          actual: string;
          expected: string;
        }> = [
          {
            name: "failed",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("failed"),
                dataAsOf: NOW - HOUR,
                now: NOW,
              }),
            ),
            expected: "failed/negative",
          },
          {
            name: "auth_error",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("auth_error"),
                dataAsOf: NOW - HOUR,
                now: NOW,
              }),
            ),
            expected: "failed/negative",
          },
          {
            name: "cursor_stuck",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("cursor_stuck"),
                dataAsOf: NOW - HOUR,
                now: NOW,
              }),
            ),
            expected: "failed/negative",
          },
          {
            name: "partial",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("partial"),
                dataAsOf: NOW - HOUR,
                now: NOW,
              }),
            ),
            expected: "partial/warning",
          },
          {
            name: "ok+25h",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("ok"),
                dataAsOf: NOW - 25 * HOUR,
                now: NOW,
              }),
            ),
            expected: "stale/warning",
          },
          {
            name: "ok+23h",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("ok"),
                dataAsOf: NOW - 23 * HOUR,
                now: NOW,
              }),
            ),
            expected: "none",
          },
          {
            name: "ok+24h",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("ok"),
                dataAsOf: NOW - 24 * HOUR,
                now: NOW,
              }),
            ),
            expected: "none",
          },
          {
            name: "null-data",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("ok"),
                dataAsOf: null,
                now: NOW,
              }),
            ),
            expected: "stale/warning",
          },
          {
            name: "null-data+no-run",
            actual: shape(
              resolveSyncBanner({
                lastRun: null,
                dataAsOf: null,
                now: NOW,
              }),
            ),
            expected: "stale/warning",
          },
          {
            name: "failed+48h",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("failed"),
                dataAsOf: NOW - 48 * HOUR,
                now: NOW,
              }),
            ),
            expected: "failed/negative",
          },
          {
            name: "running+fresh",
            actual: shape(
              resolveSyncBanner({
                lastRun: run("running", { finishedAt: null }),
                dataAsOf: NOW - HOUR,
                now: NOW,
              }),
            ),
            expected: "none",
          },
        ];

        const bad = cases.filter((c) => c.actual !== c.expected);
        const detail = cases
          .map((c) => `${c.name}=${c.actual}${c.actual === c.expected ? "" : `✗(期望 ${c.expected})`}`)
          .join("；");

        if (bad.length === 0) return ok(detail);
        return fail(detail);
      },
    },
  ],
};
