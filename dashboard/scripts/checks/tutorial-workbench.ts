import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { DASHBOARD_ROOT } from "@kg/tutorial";
import type { CheckGroup } from "./types.ts";

const WEB_ROOT = path.join(DASHBOARD_ROOT, "apps", "web", "src");
const WB_DIR = path.join(WEB_ROOT, "components", "tutorial", "workbench");

function readRel(relPath: string): string {
  return readFileSync(path.join(WEB_ROOT, relPath), "utf8");
}

export const tutorialWorkbenchGroup: CheckGroup = {
  prefix: "WB",
  label: "Tutorial 2.0 行测学习工作台（Phase 3）",
  checks: [
    {
      id: "WB-01",
      name: "新工作台组件与申论 0 耦合（0 shenlun-* / 0 tutorialKey 特判）",
      run: async () => {
        if (!existsSync(WB_DIR)) {
          return { ok: false, detail: `缺少目录 ${WB_DIR}` };
        }
        const files = readdirSync(WB_DIR).filter(
          (f) => f.endsWith(".ts") || f.endsWith(".tsx"),
        );
        const offenders: string[] = [];
        for (const file of files) {
          const src = readFileSync(path.join(WB_DIR, file), "utf8");
          if (
            /shenlun-(?:material|practice|review|guided|workbench|method-bridge|review-guide|error-checklist|plan-checklist|question-links)/u.test(
              src,
            )
          ) {
            offenders.push(`${file}: 含 shenlun 专有块引用`);
          }
          if (/tutorialKey\s*===|courseKey\s*===\s*["'](?:ziliaofenxi|panduan)["']/u.test(src)) {
            offenders.push(`${file}: 含课程硬编码分叉`);
          }
        }
        return {
          ok: offenders.length === 0,
          detail:
            offenders.length === 0
              ? `${files.length} 个工作台文件实现 0 申论代码耦合`
              : offenders.join("；"),
        };
      },
    },
    {
      id: "WB-02",
      name: "/tutorials 首页已改用轻量双账本联查（不再透传全量 4,454 块目录）",
      run: async () => {
        const page = readRel("app/(dashboard)/tutorials/page.tsx");
        const usesWorkbench =
          page.includes("loadTutorialWorkbenchHomeData") &&
          page.includes("WorkbenchHome") &&
          !page.includes("buildTutorialLearningCatalog");
        return {
          ok: usesWorkbench,
          detail: usesWorkbench
            ? "page.tsx 已接入 loadTutorialWorkbenchHomeData + WorkbenchHome"
            : "page.tsx 未完成迁移",
        };
      },
    },
    {
      id: "WB-03",
      name: "默认盲测不剧透 + 原稿抽屉/学习库写入接入",
      run: async () => {
        const qView = readFileSync(
          path.join(WB_DIR, "practice-question-view.tsx"),
          "utf8",
        );
        const wb = readFileSync(
          path.join(WB_DIR, "lesson-workbench.tsx"),
          "utf8",
        );
        const session = readFileSync(
          path.join(WB_DIR, "use-learning-session.tsx"),
          "utf8",
        );
        const hasGuard = qView.includes("const revealHint = submitted || showHintBeforeSubmit");
        const hasDualMode =
          wb.includes("1 · 学方法") && wb.includes("2 · 盲测练");
        const writesLearningDb = session.includes('fetch("/api/learning"');
        return {
          ok: hasGuard && hasDualMode && writesLearningDb,
          detail: `blindGuard=${hasGuard}; dualMode=${hasDualMode}; learningApi=${writesLearningDb}`,
        };
      },
    },
    {
      id: "WB-04",
      name: "手写批注画布采用 next/dynamic 按需懒加载（默认 0 Canvas / 0 ResizeObserver）",
      run: async () => {
        const pad = readFileSync(
          path.join(WB_DIR, "lazy-scratchpad.tsx"),
          "utf8",
        );
        const isDynamic =
          pad.includes('dynamic(') &&
          pad.includes('ssr: false') &&
          pad.includes("open ? (");
        return {
          ok: isDynamic,
          detail: isDynamic
            ? "lazy-scratchpad.tsx 仅在 open 时 dynamic 挂载 AnnotationCanvas"
            : "未启用按需动态挂载",
        };
      },
    },
    {
      id: "WB-05",
      name: "修复 mind-map border-l-accent、RichText 资产路径与动态中文标题",
      run: async () => {
        const mindMap = readRel("components/tutorial/blocks/mind-map.tsx");
        const richText = readRel("components/tutorial/rich-text.tsx");
        const pageRoute = readRel("app/(dashboard)/tutorials/[tutorialKey]/[pageId]/page.tsx");

        const mindMapOk =
          !mindMap.includes("border-laccent") &&
          mindMap.includes("border-l-accent");
        const richTextNormalized = richText.replace(/\s+/gu, " ");
        const richTextOk = richTextNormalized.includes(
          "courseKey ? toAssetUrl(token.media.src, courseKey)",
        );
        const titleOk = pageRoute.includes("${lesson.title} · ${manifest.title}");

        return {
          ok: mindMapOk && richTextOk && titleOk,
          detail: `mindMap=${mindMapOk}; richText=${richTextOk}; dynamicTitle=${titleOk}`,
        };
      },
    },
    {
      id: "WB-06",
      name: "本地双模样式使用语义 --wb-scale 变量且无 localStorage 直接写入",
      run: async () => {
        const css = readRel("app/(dashboard)/tutorials/workbench.css");
        const bridge = readFileSync(
          path.join(WB_DIR, "learning-progress-bridge.tsx"),
          "utf8",
        );
        const files = readdirSync(WB_DIR).filter(
          (f) => f.endsWith(".ts") || f.endsWith(".tsx"),
        );
        const lsCalls = files.filter((f) =>
          /\b(?:window\.)?localStorage\.(?:getItem|setItem|removeItem|clear|key)\b/u.test(
            readFileSync(path.join(WB_DIR, f), "utf8"),
          ),
        );
        const ok =
          css.includes("--wb-scale") &&
          bridge.includes("TutorialProgressContext.Provider") &&
          lsCalls.length === 0;
        return {
          ok,
          detail: `workbenchCss=${css.includes("--wb-scale")}; bridge=${bridge.includes("TutorialProgressContext.Provider")}; localStorageRefs=${lsCalls.length}`,
        };
      },
    },
    {
      id: "WB-07",
      name: "全工作台统一 Risograph 纸墨样式 + 通用分篇筛选直达刷题（零 bg-canvas/95 残留）",
      run: async () => {
        const courseView = readRel("components/tutorial/workbench/course-workbench-overview.tsx");
        const lessonView = readRel("components/tutorial/workbench/lesson-workbench.tsx");
        const practiceHub = readRel("components/tutorial/workbench/practice-hub.tsx");
        const practicePage = readRel("app/(dashboard)/tutorials/practice/page.tsx");
        const notebook = readRel("components/tutorial/workbench/notebook-workbench.tsx");

        const noTranslucentHeader = !lessonView.includes("bg-canvas/95");
        const hasRisoAcrossPages =
          courseView.includes("riso-pill") &&
          lessonView.includes("riso-pill") &&
          lessonView.includes("riso-card-active") &&
          practiceHub.includes("riso-pill") &&
          notebook.includes("riso-pill");
        const hasChapterFilter =
          courseView.includes("data-chapter-filter-bar") &&
          courseView.includes("&chapter=") &&
          practicePage.includes("initialChapter={validChapter}");

        const ok = noTranslucentHeader && hasRisoAcrossPages && hasChapterFilter;
        return {
          ok,
          detail: `solidStickyHeader=${noTranslucentHeader}; risoUnified=${hasRisoAcrossPages}; chapterFilterWired=${hasChapterFilter}`,
        };
      },
    },
  ],
};
