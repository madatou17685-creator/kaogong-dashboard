/**
 * UI — 前端不变量（M38.4 / M40.5 / B5，9 条）
 *
 * 全部是行为/不变量断言：读文件计数、读构建产物、导入纯常量/纯函数，
 * 不写 `source.includes("某句注释")` 这类字符串检查。
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import { FAILED_SYNC_STATUSES } from "../../apps/web/src/lib/sync-banner.ts";
import { SYNC_STALE_RUN_MS } from "../../apps/web/src/lib/sync-guard.ts";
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
      name: "核心精学/申论全 6 路由/考场/看板 first-load JS 守门（教程 ≤900KB，/shenlun/arsenal ≤650KB，其余 ≤750KB）",
      run: async () => {
        if (!existsSync(ROUTE_STATS)) {
          return fail(
            "未找到构建产物 apps/web/.next/diagnostics/route-bundle-stats.json；请先在 dashboard/ 下运行 npm run build",
            "npm run build",
          );
        }
        const stats = JSON.parse(
          readFileSync(ROUTE_STATS, "utf8"),
        ) as RouteBundleStat[];
        const budgets: ReadonlyArray<{ route: string; maxKb: number }> = [
          { route: "/tutorials/[tutorialKey]/[pageId]", maxKb: 900 },
          { route: "/shenlun", maxKb: 750 },
          { route: "/shenlun/learn/[slug]", maxKb: 900 },
          { route: "/shenlun/practice", maxKb: 750 },
          { route: "/shenlun/q/[paperId]/[questionId]", maxKb: 750 },
          { route: "/shenlun/review", maxKb: 750 },
          { route: "/shenlun/arsenal", maxKb: 650 },
          { route: "/overview", maxKb: 750 },
          { route: "/speed", maxKb: 750 },
          { route: "/trend", maxKb: 750 },
          { route: "/qbank", maxKb: 750 },
          { route: "/qbank/[bankKey]/set/[setNo]", maxKb: 750 },
          { route: "/qbank/[bankKey]/drill", maxKb: 750 },
        ];
        const rows = budgets.map(({ route, maxKb }) => {
          const row = stats.find((item) => item.route === route);
          return {
            route,
            maxKb,
            kb: row ? Math.round(row.firstLoadUncompressedJsBytes / 1024) : null,
          };
        });
        const bad = rows.filter(
          (row) => row.kb === null || row.kb > row.maxKb,
        );
        const detail = rows
          .map(
            (row) =>
              `${row.route}=${row.kb ?? "missing"}KB(≤${row.maxKb}KB)`,
          )
          .join("；");
        return bad.length === 0
          ? ok(detail)
          : fail(
              detail,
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
      name: "globals.css 中 text-wrap 排版规则位于 @layer base（不覆盖 truncate / whitespace-nowrap）",
      run: async () => {
        const rawCss = readFileSync(
          path.join(WEB_SRC, "app/globals.css"),
          "utf8",
        );
        const css = rawCss.replace(/\/\*[\s\S]*?\*\//gu, "");

        const baseBlocks: string[] = [];
        let outside = "";
        let cursor = 0;
        const headerRe = /@layer\s+base\s*\{/gu;
        let match: RegExpExecArray | null;
        while ((match = headerRe.exec(css)) !== null) {
          outside += css.slice(cursor, match.index);
          const openBraceIdx = match.index + match[0].length - 1;
          let depth = 0;
          let endIdx = -1;
          for (let i = openBraceIdx; i < css.length; i += 1) {
            const ch = css[i];
            if (ch === "{") depth += 1;
            else if (ch === "}") {
              depth -= 1;
              if (depth === 0) {
                endIdx = i;
                break;
              }
            }
          }
          if (endIdx === -1) {
            return fail(
              "globals.css 中 @layer base 花括号未闭合",
              "grep -n '@layer base' apps/web/src/app/globals.css",
            );
          }
          baseBlocks.push(css.slice(openBraceIdx + 1, endIdx));
          cursor = endIdx + 1;
          headerRe.lastIndex = cursor;
        }
        outside += css.slice(cursor);

        const problems: string[] = [];
        const hasBaseTextWrap = baseBlocks.some((b) =>
          /\btext-wrap\s*:/u.test(b),
        );
        if (baseBlocks.length === 0 || !hasBaseTextWrap) {
          problems.push("@layer base 中未找到 text-wrap 规则");
        }
        if (/\btext-wrap\s*:/u.test(outside)) {
          problems.push("@layer base 之外存在未分层的 text-wrap 声明");
        }
        if (/^\s*body\s*\{/mu.test(outside)) {
          problems.push("@layer base 之外存在未分层的 body { 规则");
        }

        return problems.length === 0
          ? ok(
              `@layer base 共 ${baseBlocks.length} 块，text-wrap 与 body 规则均已正确分层`,
            )
          : fail(
              problems.join("；"),
              "grep -nE 'text-wrap|^body\\s*\\{' apps/web/src/app/globals.css",
            );
      },
    },
    {
      id: "UI-09",
      name: "backdrop-blur 仅限模态 .overlay-scrim / 粘性顶栏实底 / 图推零 invert",
      run: async () => {
        const problems: string[] = [];

        // 1. 源码中禁止直接使用 backdrop-blur-* 工具类（含顶栏与正文；模态遮罩统一走语义类 .overlay-scrim）
        const blurOffenders: string[] = [];
        for (const file of walk(WEB_SRC)) {
          const stripped = readFileSync(file, "utf8")
            .replace(/\/\*[\s\S]*?\*\//gu, "")
            .replace(/(^|[^:])\/\/.*$/gmu, "$1");
          if (/\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b/u.test(stripped)) {
            blurOffenders.push(path.relative(PROJECT_ROOT, file));
          }
        }
        if (blurOffenders.length > 0) {
          problems.push(`非语义 backdrop-blur 命中：${blurOffenders.join(", ")}`);
        }

        // 2. globals.css 中 backdrop-filter 仅允许出现在 .overlay-scrim 块内，且禁止 invert(
        const rawCss = readFileSync(
          path.join(WEB_SRC, "app/globals.css"),
          "utf8",
        );
        const css = rawCss.replace(/\/\*[\s\S]*?\*\//gu, "");
        const hasOverlayScrim = /\.overlay-scrim\s*\{[^}]*backdrop-filter\s*:/u.test(
          css,
        );
        const cssWithoutScrim = css.replace(/\.overlay-scrim\s*\{[^}]*\}/gu, "");
        if (!hasOverlayScrim) {
          problems.push("globals.css 缺少 .overlay-scrim 模态遮罩语义类");
        }
        if (/backdrop-filter\s*:/u.test(cssWithoutScrim)) {
          problems.push("globals.css 在 .overlay-scrim 之外存在 backdrop-filter");
        }

        // 3. app-shell.tsx 粘性顶栏必须保持实底 bg-canvas（禁半透明 bg-canvas/xx）
        const appShell = readFileSync(
          path.join(WEB_SRC, "components/app-shell.tsx"),
          "utf8",
        );
        const headerMatch = /<header\b[\s\S]*?>/u.exec(appShell);
        if (!headerMatch) {
          problems.push("app-shell.tsx 未找到 <header>");
        } else if (
          /\bbg-canvas\//u.test(headerMatch[0]) ||
          !headerMatch[0].includes("bg-canvas")
        ) {
          problems.push("app-shell.tsx 粘性顶栏未使用实底 bg-canvas");
        }

        // 4. 暗色图片融底安全底线：globals.css / figure.tsx / zoomable-image.tsx 严禁 CSS invert
        const mediaFiles = [
          "app/globals.css",
          "components/tutorial/figure.tsx",
          "components/tutorial/zoomable-image.tsx",
        ];
        for (const relFile of mediaFiles) {
          const text = readFileSync(path.join(WEB_SRC, relFile), "utf8")
            .replace(/\/\*[\s\S]*?\*\//gu, "")
            .replace(/(^|[^:])\/\/.*$/gmu, "$1");
          if (/\binvert\s*\(|\b(?:dark:)?invert\b/u.test(text)) {
            problems.push(`${relFile} 命中禁止的 CSS invert`);
          }
        }

        return problems.length === 0
          ? ok("仅 .overlay-scrim 含轻度模糊；粘性顶栏实底 bg-canvas；媒体融底 0 invert")
          : fail(
              problems.join("；"),
              "npm run verify -- --only=UI-09",
            );
      },
    },
  ],
};
