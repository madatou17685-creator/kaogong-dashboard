/**
 * UI — 前端不变量（M38.4 / M40.5，8 条）
 *
 * 全部是行为/不变量断言：读文件计数、读构建产物、导入纯常量/纯函数，
 * 不写 `source.includes("某句注释")` 这类字符串检查。
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import { FAILED_SYNC_STATUSES } from "../../apps/web/src/lib/sync-banner.ts";
import { SYNC_STALE_RUN_MS } from "../../apps/web/src/lib/sync-guard.ts";
import { countOutlineReadPages } from "../../apps/web/src/lib/tutorial-outline-groups.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

const WEB_SRC = path.join(PROJECT_ROOT, "apps/web/src");
const MOTION_FILE = path.join(WEB_SRC, "lib/motion.ts");
const ROUTE_STATS = path.join(
  PROJECT_ROOT,
  "apps/web/.next/diagnostics/route-bundle-stats.json",
);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/u.test(entry)) out.push(full);
  }
  return out;
}

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

function countInFiles(files: readonly string[], needle: string): number {
  let count = 0;
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    count += text.split(needle).length - 1;
  }
  return count;
}

interface RouteBundleStat {
  route: string;
  firstLoadUncompressedJsBytes: number;
}

export const uiGroup: CheckGroup = {
  prefix: "UI",
  label: "前端焦点/动效/边界/同步状态不变量",
  checks: [
    {
      id: "UI-01",
      name: "outline-none 出现次数 = 0",
      run: async () => {
        const count = countInFiles(walk(WEB_SRC), "outline-none");
        return count === 0
          ? ok("apps/web/src 下 outline-none 0 处")
          : fail(
              `outline-none 仍有 ${count} 处`,
              "grep -rn 'outline-none' apps/web/src",
            );
      },
    },
    {
      id: "UI-02",
      name: "globals.css 不含 0.01ms 全局动画压制",
      run: async () => {
        const css = readFileSync(
          path.join(WEB_SRC, "app/globals.css"),
          "utf8",
        );
        const count = css.split("0.01ms").length - 1;
        return count === 0
          ? ok("globals.css 0 处 0.01ms")
          : fail(`globals.css 仍有 ${count} 处 0.01ms`, "grep -n 0.01ms apps/web/src/app/globals.css");
      },
    },
    {
      id: "UI-03",
      name: "error / global-error / loading 边界存在",
      run: async () => {
        const files = [
          "app/(dashboard)/error.tsx",
          "app/global-error.tsx",
          "app/(dashboard)/loading.tsx",
        ].map((rel) => path.join(WEB_SRC, rel));
        const missing = files.filter((file) => !existsSync(file));
        return missing.length === 0
          ? ok("三个边界文件均存在")
          : fail(
              `缺少 ${missing.map((file) => path.relative(PROJECT_ROOT, file)).join(", ")}`,
              "ls apps/web/src/app/'(dashboard)'/error.tsx apps/web/src/app/global-error.tsx apps/web/src/app/'(dashboard)'/loading.tsx",
            );
      },
    },
    {
      id: "UI-04",
      name: "同步横幅包含 4 个载荷异常状态",
      run: async () => {
        const expected = [
          "bad_page",
          "too_many_pages",
          "empty_page",
          "duplicate_exercise",
        ];
        const missing = expected.filter(
          (status) => !(FAILED_SYNC_STATUSES as readonly string[]).includes(status),
        );
        return missing.length === 0
          ? ok(`失败状态 ${FAILED_SYNC_STATUSES.length} 个，含 4 个新增`)
          : fail(
              `缺少 ${missing.join(", ")}`,
              "grep -n FAILED_SYNC_STATUSES apps/web/src/lib/sync-banner.ts",
            );
      },
    },
    {
      id: "UI-05",
      name: "三个阅读器路由 first-load JS ≤ 900KB",
      run: async () => {
        if (!existsSync(ROUTE_STATS)) {
          return fail(
            "route-bundle-stats.json 不存在；先 npm run build",
            "npm run build",
          );
        }
        const stats = JSON.parse(
          readFileSync(ROUTE_STATS, "utf8"),
        ) as RouteBundleStat[];
        const routes = [
          "/tutorials/[tutorialKey]/[pageId]",
          "/tutorials/ziliaofenxi/[pageId]",
          "/shenlun/method/[pageId]",
        ];
        const rows = routes.map((route) => {
          const row = stats.find((item) => item.route === route);
          return { route, kb: row ? Math.round(row.firstLoadUncompressedJsBytes / 1024) : null };
        });
        const bad = rows.filter((row) => row.kb === null || row.kb > 900);
        const detail = rows
          .map((row) => `${row.route}=${row.kb ?? "missing"}KB`)
          .join("；");
        return bad.length === 0
          ? ok(detail)
          : fail(
              `${detail}（阈值 900KB）`,
              "node -e \"const d=require('./apps/web/.next/diagnostics/route-bundle-stats.json'); console.log(d)\"",
            );
      },
    },
    {
      id: "UI-06",
      name: "behavior: smooth 只在 lib/motion.ts",
      run: async () => {
        const pattern = /behavior\s*:\s*["']smooth["']/u;
        const offenders: string[] = [];
        for (const file of walk(WEB_SRC)) {
          if (path.resolve(file) === path.resolve(MOTION_FILE)) continue;
          if (pattern.test(readFileSync(file, "utf8"))) {
            offenders.push(path.relative(PROJECT_ROOT, file));
          }
        }
        return offenders.length === 0
          ? ok("其它文件 0 处 behavior: smooth")
          : fail(offenders.join(", "), "grep -rn 'behavior: \"smooth\"' apps/web/src");
      },
    },
    {
      id: "UI-07",
      name: "SYNC_STALE_RUN_MS 与 collector 3 分钟对齐",
      run: async () =>
        SYNC_STALE_RUN_MS === 3 * 60_000
          ? ok(`SYNC_STALE_RUN_MS=${SYNC_STALE_RUN_MS}`)
          : fail(
              `SYNC_STALE_RUN_MS=${SYNC_STALE_RUN_MS}（期望 180000）`,
              "grep -n SYNC_STALE_RUN_MS apps/web/src/lib/sync-guard.ts",
            ),
    },
    {
      id: "UI-08",
      name: "教程目录已读计数只统计已导入页面",
      run: async () => {
        const pages = [{ id: "p1" }, { id: "p2" }];
        const readPages = { p1: {}, p3: {} };
        const count = countOutlineReadPages(pages, readPages);
        return count === 1
          ? ok("2 个已导入页中 1 页已读；未导入的 p3 不计入")
          : fail(
              `期望 1，实际 ${count}；localStorage 残留未导入页被计入`,
              "node --experimental-strip-types -e \"import('./apps/web/src/lib/tutorial-outline-groups.ts').then(m => console.log(m.countOutlineReadPages([{id:'p1'},{id:'p2'}], {p1:{},p3:{}})))\"",
            );
      },
    },
  ],
};
