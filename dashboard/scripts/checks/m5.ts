/**
 * M5 — 打磨阶段的可自动验证契约。
 *
 * M5-01 只测同步横幅的纯函数，不读库：三态、24h 边界、红色优先。
 * 后续卡会在这里追加 M5-02（防抖）、M5-03（备份）、M5-04（无障碍）。
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import { KEEP, selectBackupsToDelete } from "../backup.ts";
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

function readSource(relativePath: string): string {
  return readFileSync(path.join(PROJECT_ROOT, relativePath), "utf8");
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
    {
      id: "M5-02",
      name: "手动同步：60s 防抖 / 仅 POST / 同源 / Retry-After / 无排队",
      run: async () => {
        const guard = readSource("apps/web/src/lib/sync-guard.ts");
        const route = readSource("apps/web/src/app/api/sync/route.ts");
        const manual = readSource("apps/web/src/lib/manual-sync.ts");
        const auto = readSource("apps/web/src/components/auto-refresh.tsx");
        const focus = readSource("apps/web/src/lib/focus-guard.ts");

        const exportedFunctions = [
          ...route.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g),
        ].map((match) => match[1]);

        const rows: Array<[string, boolean, string]> = [
          [
            "DEBOUNCE_MS=60_000",
            /DEBOUNCE_MS\s*=\s*60_000/.test(guard),
            "sync-guard.ts",
          ],
          [
            "仅 POST",
            exportedFunctions.length === 1 && exportedFunctions[0] === "POST",
            exportedFunctions.join(",") || "(none)",
          ],
          [
            "无 GET/PUT/PATCH/DELETE",
            !/export\s+(?:async\s+)?(?:const|function)\s+(GET|PUT|PATCH|DELETE)\b/.test(
              route,
            ),
            "route.ts",
          ],
          [
            "AutoRefresh 不含 /api/sync",
            !auto.includes("/api/sync"),
            "auto-refresh.tsx",
          ],
          [
            "range 不阻塞自动刷新",
            focus.includes('type !== "range"'),
            "focus-guard.ts",
          ],
          [
            "PROJECT_ROOT + spawn",
            manual.includes("PROJECT_ROOT") && manual.includes("spawn("),
            "manual-sync.ts",
          ],
          [
            "cwd/env/stdin",
            manual.includes("cwd: PROJECT_ROOT") &&
              manual.includes("...process.env") &&
              manual.includes('stdin.end("{}")'),
            "manual-sync.ts",
          ],
          [
            "Origin 校验",
            route.includes("Origin") && route.includes("isSameOrigin"),
            "route.ts",
          ],
          [
            "Retry-After",
            route.includes("Retry-After"),
            "route.ts",
          ],
          [
            "256KB/8KB 限长",
            manual.includes("256 * 1024") && manual.includes("8 * 1024"),
            "manual-sync.ts",
          ],
          [
            "600s + SIGKILL",
            manual.includes("10 * 60 * 1000") &&
              manual.includes('"SIGKILL"'),
            "manual-sync.ts",
          ],
          [
            "stdout 取最后一行",
            manual.includes(".at(-1)"),
            "manual-sync.ts",
          ],
          [
            "无排队逻辑",
            !/Array|queue|\.push\(/i.test(manual),
            "manual-sync.ts",
          ],
        ];

        const bad = rows.filter(([, pass]) => !pass);
        const detail = rows
          .map(([name, pass, value]) => `${name}=${pass ? "✓" : `✗(${value})`}`)
          .join("；");

        if (bad.length === 0) return ok(detail);
        return {
          ok: false,
          detail,
          repro: "npm run verify -- --only=M5-02",
        };
      },
    },
    {
      id: "M5-03",
      name: "备份/恢复：VACUUM INTO / 保留 14 份 / 恢复校验 / backups 命名",
      run: async () => {
        const backup = readSource("scripts/backup.ts");
        const restore = readSource("scripts/restore.ts");
        const pkg = JSON.parse(readSource("package.json")) as {
          scripts?: Record<string, string>;
        };
        const restoreScript = pkg.scripts?.restore ?? "";

        // M39: vacuous → behavior。原实现只看真实 backups/ 目录，
        // 目录为空时 existing.length <= 14 恒真。改为在 /tmp 建 15 个
        // fake .db，直接调用 selectBackupsToDelete，断言只删最旧 1 个。
        const backupDir = mkdtempSync(path.join(tmpdir(), "kg-backup-"));
        let pruneOk = false;
        let pruneDetail = "";
        try {
          for (let i = 1; i <= 15; i += 1) {
            const day = String(i).padStart(2, "0");
            writeFileSync(
              path.join(backupDir, `fenbi-202601${day}-000000.db`),
              "",
            );
          }
          const files = readdirSync(backupDir).filter((file) =>
            file.endsWith(".db"),
          );
          const deleted = selectBackupsToDelete(files, KEEP);
          pruneOk =
            files.length === 15 &&
            deleted.length === 1 &&
            deleted[0] === "fenbi-20260101-000000.db";
          pruneDetail =
            `${files.length} 个 → 删 ${deleted.length}（${deleted.join(",") || "-"}）` +
            `，保留 ${files.length - deleted.length} / KEEP=${KEEP}`;
        } finally {
          rmSync(backupDir, { recursive: true, force: true });
        }

        const rows: Array<[string, boolean, string]> = [
          [
            "backup VACUUM INTO",
            backup.includes("VACUUM INTO"),
            "scripts/backup.ts",
          ],
          ["KEEP = 14", /KEEP = 14/.test(backup), "scripts/backup.ts"],
          [
            "fenbi-YYYYMMDD-HHmmss.db",
            backup.includes("^fenbi-\\d{8}-\\d{6}\\.db$"),
            "scripts/backup.ts",
          ],
          [
            "restore integrity_check",
            restore.includes("integrity_check"),
            "scripts/restore.ts",
          ],
          [
            "restore schema_migrations",
            restore.includes("schema_migrations"),
            "scripts/restore.ts",
          ],
          [
            "restore renameSync",
            restore.includes("renameSync("),
            "scripts/restore.ts",
          ],
          [
            "package restore",
            restoreScript.includes("scripts/restore.ts"),
            restoreScript || "(missing)",
          ],
          ["保留 14 份（临时目录 15 个 fake .db）", pruneOk, pruneDetail],
        ];

        const bad = rows.filter(([, pass]) => !pass);
        const detail = rows
          .map(([name, pass, value]) => `${name}=${pass ? "✓" : `✗(${value})`}`)
          .join("；");

        if (bad.length === 0) return ok(detail);
        return {
          ok: false,
          detail,
          repro: "npm run verify -- --only=M5-03",
        };
      },
    },
    {
      id: "M5-04",
      name: "无障碍：skip link / 图表 role=img / 表格 caption+scope / 焦点环",
      run: async () => {
        const shell = readSource("apps/web/src/components/app-shell.tsx");
        const css = readSource("apps/web/src/app/globals.css");
        const plan = readSource("apps/web/src/app/(dashboard)/plan/page.tsx");
        const errors = readSource("apps/web/src/app/(dashboard)/errors/page.tsx");
        const blueprint = readSource("apps/web/src/components/blueprint-form.tsx");

        const charts = [
          "cumulative-chart",
          "daily-area-chart",
          "module-treemap",
          "monthly-bar-chart",
          "speed-scatter-chart",
          "time-of-day-chart",
          "volume-accuracy-chart",
          "weekday-radar-chart",
        ];

        const chartRows = charts.map((name) => {
          const source = readSource(`apps/web/src/components/charts/${name}.tsx`);
          return [
            name,
            source.includes('role="img"') && source.includes("aria-label"),
            name,
          ] as const;
        });

        const rows: Array<[string, boolean, string]> = [
          [
            "skip link",
            shell.includes('href="#main-content"'),
            "app-shell.tsx",
          ],
          [
            "main id",
            shell.includes('id="main-content"') && shell.includes("tabIndex={-1}"),
            "app-shell.tsx",
          ],
          ...chartRows.map(([name, pass, value]) => [
            `chart ${name}`,
            pass,
            value,
          ] as [string, boolean, string]),
          [
            "plan caption+scope",
            plan.includes("<caption") && plan.includes('scope="col"'),
            "plan/page.tsx",
          ],
          [
            "errors caption+scope",
            errors.includes("<caption") && errors.includes('scope="col"'),
            "errors/page.tsx",
          ],
          [
            "blueprint caption+scope",
            blueprint.includes("<caption") &&
              blueprint.includes('scope="col"'),
            "blueprint-form.tsx",
          ],
          [
            "focus-visible 规则",
            css.includes(":focus-visible") && css.includes("outline: 2px solid var(--accent)"),
            "globals.css",
          ],
        ];

        const bad = rows.filter(([, pass]) => !pass);
        const detail = rows
          .map(([name, pass, value]) => `${name}=${pass ? "✓" : `✗(${value})`}`)
          .join("；");

        if (bad.length === 0) return ok(detail);
        return {
          ok: false,
          detail,
          repro: "npm run verify -- --only=M5-04",
        };
      },
    },
  ],
};
