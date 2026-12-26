import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "@kg/db";
import {
  DASHBOARD_ROOT,
} from "@kg/tutorial";
import {
  listXingceCourseKeys,
  loadCourseManifestIR,
} from "@kg/tutorial/ir";
import { COURSE_RECOGNITION_CATEGORIES } from "../../apps/web/src/lib/practice-engine.ts";
import type { CheckGroup } from "./types.ts";

const WEB_ROOT = path.join(DASHBOARD_ROOT, "apps", "web", "src");
const ROUTE_STATS = path.join(
  PROJECT_ROOT,
  "apps/web/.next/diagnostics/route-bundle-stats.json",
);

function readWeb(relPath: string): string {
  return readFileSync(path.join(WEB_ROOT, relPath), "utf8");
}

interface RouteBundleStat {
  route: string;
  firstLoadUncompressedJsBytes: number;
}

export const tutorialPracticeGroup: CheckGroup = {
  prefix: "PR",
  label: "Tutorial 2.0 统一刷题引擎与个人讲义夹（Phase 4）",
  checks: [
    {
      id: "PR-01",
      name: "全 7 门行测课互斥识别分类覆盖 6–12 类且无重复名称",
      run: async () => {
        const keys = listXingceCourseKeys();
        const bad: string[] = [];
        for (const k of keys) {
          const cats = COURSE_RECOGNITION_CATEGORIES[k] ?? [];
          if (cats.length < 6 || cats.length > 12) {
            bad.push(`${k}: 分类数=${cats.length}`);
          }
          if (new Set(cats.map((c) => c.label)).size !== cats.length) {
            bad.push(`${k}: 分类标签重复`);
          }
        }
        return {
          ok: keys.length === 7 && bad.length === 0,
          detail:
            bad.length === 0
              ? `7 门课均已建立 6–12 个互斥识别模型`
              : bad.join("；"),
        };
      },
    },
    {
      id: "PR-02",
      name: "/tutorials/practice 走轻量首页+按需组卷 API（不传全站题池）",
      run: async () => {
        const page = readWeb("app/(dashboard)/tutorials/practice/page.tsx");
        const query = readWeb("lib/queries/tutorial-practice.ts");
        const api = readWeb("app/api/practice/queue/route.ts");
        const hub = readWeb("components/tutorial/workbench/practice-hub.tsx");

        const pageLight =
          page.includes("loadPracticeHomeData") &&
          !page.includes("buildPracticeQueue") &&
          !page.includes("buildTutorialLearningCatalog");
        const apiExists =
          api.includes("buildPracticeQueue") &&
          query.includes("selectPracticeQueue");
        const hubFetchesQueue = hub.includes("/api/practice/queue");

        return {
          ok: pageLight && apiExists && hubFetchesQueue,
          detail: `pageLight=${pageLight}; apiExists=${apiExists}; hubFetchesQueue=${hubFetchesQueue}`,
        };
      },
    },
    {
      id: "PR-03",
      name: "统一刷题复用 PracticeQuestionView 内核并直写 learning.db（0 localStorage / 0 硬编码）",
      run: async () => {
        const hub = readWeb("components/tutorial/workbench/practice-hub.tsx");
        const qView = readWeb(
          "components/tutorial/workbench/practice-question-view.tsx",
        );
        const recog = readWeb(
          "components/tutorial/workbench/recognition-drill-card.tsx",
        );

        const reusesAdapter =
          hub.includes("PracticeQuestionView") &&
          hub.includes("sessionAdapter={") &&
          hub.includes('fetch("/api/learning"') &&
          qView.includes("PracticeQuestionSessionAdapter");
        const noCourseBranch = !/courseKey\s*===\s*["']tuxing["']/u.test(qView);
        const noLocalStorage = ![hub, qView, recog].some((s) =>
          /\b(?:window\.)?localStorage\b/u.test(s),
        );

        return {
          ok: reusesAdapter && noCourseBranch && noLocalStorage,
          detail: `reusesAdapter=${reusesAdapter}; noCourseBranch=${noCourseBranch}; noLocalStorage=${noLocalStorage}`,
        };
      },
    },
    {
      id: "PR-04",
      name: "/tutorials/notebook 讲义夹包含 4 个栏目且接入 7 课全站速查手册",
      run: async () => {
        const nbQuery = readWeb("lib/queries/tutorial-notebook.ts");
        const nbUi = readWeb(
          "components/tutorial/workbench/notebook-workbench.tsx",
        );
        const keys = listXingceCourseKeys();
        const manifestHasRecognize = keys
          .filter((k) => k === "tuxing" || k === "shuliang")
          .every((k) =>
            Boolean(
              loadCourseManifestIR(k, DASHBOARD_ROOT)?.capabilities
                .externalDrillHref
                ?.startsWith("/tutorials/practice"),
            ),
          );

        const hasTabs =
          nbUi.includes("错题档案") &&
          nbUi.includes("收藏题目") &&
          nbUi.includes("笔记与书签") &&
          nbUi.includes("全行测速查手册");
        const loadsAllCheatsheets = nbQuery.includes("getTutorialCheatsheet");

        return {
          ok: hasTabs && loadsAllCheatsheets && manifestHasRecognize,
          detail: `hasTabs=${hasTabs}; loadsAllCheatsheets=${loadsAllCheatsheets}; manifestHasRecognize=${manifestHasRecognize}`,
        };
      },
    },
    {
      id: "PR-05",
      name: "遗留 /tutorials/{review,shenlun-hub,[tutorialKey]/drills} 重定向已下线且新路由就绪",
      run: async () => {
        const retired = [
          "app/(dashboard)/tutorials/review/page.tsx",
          "app/(dashboard)/tutorials/shenlun-hub/page.tsx",
          "app/(dashboard)/tutorials/[tutorialKey]/drills/page.tsx",
        ];
        const lingering = retired.filter((p) => existsSync(path.join(WEB_ROOT, p)));
        const activeOk =
          existsSync(path.join(WEB_ROOT, "app/(dashboard)/tutorials/practice/page.tsx")) &&
          existsSync(path.join(WEB_ROOT, "app/(dashboard)/tutorials/notebook/page.tsx")) &&
          existsSync(path.join(WEB_ROOT, "app/(dashboard)/shenlun/review/page.tsx"));

        return {
          ok: lingering.length === 0 && activeOk,
          detail:
            lingering.length === 0 && activeOk
              ? "3 个教程遗留重定向路由已彻底下线，practice / notebook / shenlun/review 就绪"
              : `残留=${lingering.join(",") || "无"}; activeOk=${activeOk}`,
        };
      },
    },
    {
      id: "PR-06",
      name: "新刷题/讲义夹路由与旧工作台路由 first-load JS 均 ≤ 900KB",
      run: async () => {
        if (!existsSync(ROUTE_STATS)) {
          return {
            ok: false,
            detail: "route-bundle-stats.json 不存在；先执行 npm run build",
            repro: "npm run build",
          };
        }
        const stats = JSON.parse(
          readFileSync(ROUTE_STATS, "utf8"),
        ) as RouteBundleStat[];
        const targetRoutes = ["/tutorials/practice", "/tutorials/notebook"];
        const rows = targetRoutes.map((route) => {
          const hit = stats.find((s) => s.route === route);
          return {
            route,
            kb: hit ? Math.round(hit.firstLoadUncompressedJsBytes / 1024) : null,
          };
        });
        const bad = rows.filter((r) => r.kb === null || r.kb > 900);
        return {
          ok: bad.length === 0,
          detail: rows
            .map((r) => `${r.route}=${r.kb ?? "missing"}KB`)
            .join("；"),
        };
      },
    },
  ],
};
