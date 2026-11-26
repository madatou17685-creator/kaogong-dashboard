import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { richTextToPlain } from "../interactive-blocks.ts";
import { isBlockOfType } from "../raw-types.ts";
import type {
  RawOutline,
  RawPage,
  RawTocNode,
  TutorialManifest,
} from "../raw-types.ts";
import { aggregateTutorialCounts } from "../stats.ts";
import { KETUI_SVG_ASSETS } from "./assets-svg.ts";
import { KETUI_LESSONS } from "./course.ts";

export interface KetuiBuildSummary {
  contentDir: string;
  pagesWritten: number;
  questionCount: number;
  optionNoteCount: number;
  assetCount: number;
  dryRun: boolean;
}

const PLACEHOLDER_RE = /待复核|待核|待补充|TODO|TBD|暂缺|来源待考|example-reveal|block\s*id/iu;
const LEAK_ID_RE = /\b(?:qq\d+|q\d{2,3})\b/iu;

const SKIP_SCAN_KEYS = new Set([
  "id",
  "type",
  "src",
  "style",
  "tone",
  "variant",
  "key",
  "href",
  "targetBlockId",
  "targetPageId",
  "markerId",
  "markerTone",
  "diagramKind",
  "drillKind",
  "ratio",
  "mediaType",
  "maxWidth",
  "sourceQuestionId",
  "recognitionCategoryKey",
  "kind",
  "status",
  "checks",
  "optionKey",
  "answer",
  "isAnswer",
]);

function scanVisibleText(node: unknown, loc: string): void {
  if (typeof node === "string") {
    if (PLACEHOLDER_RE.test(node)) {
      throw new Error(`${loc}: 含未清理占位词 "${node.match(PLACEHOLDER_RE)?.[0]}"`);
    }
    if (LEAK_ID_RE.test(node)) {
      throw new Error(`${loc}: 含内部编号泄漏 "${node.match(LEAK_ID_RE)?.[0]}"`);
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      scanVisibleText(node[i], `${loc}[${i}]`);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_SCAN_KEYS.has(k)) continue;
      scanVisibleText(v, `${loc}.${k}`);
    }
  }
}

function sha256Text(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function validateLessons(pages: readonly RawPage[]): {
  questionCount: number;
  optionNoteCount: number;
} {
  let questionCount = 0;
  let optionNoteCount = 0;
  const pageIds = new Set<string>();
  const assetSrcSet = new Set(KETUI_SVG_ASSETS.map((a) => a.src));

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`ketui 存在重复页面 id：${page.id}`);
    }
    pageIds.add(page.id);

    scanVisibleText(page, page.id);

    const blockIds = new Set<string>();
    const questionIds = new Set<string>();
    const workedExamples: Array<{
      id: string;
      sourceQuestionId?: string;
      steps?: unknown[];
      takeaway?: string;
    }> = [];

    for (const block of page.blocks) {
      if (blockIds.has(block.id)) {
        throw new Error(`${page.id}: 重复 block id ${block.id}`);
      }
      blockIds.add(block.id);

      if (isBlockOfType(block, "worked-example")) {
        workedExamples.push(block);
      }

      if (isBlockOfType(block, "example-reveal")) {
        questionIds.add(block.id);
        questionCount += 1;
        if (!block.isRealQuestion) {
          throw new Error(`${page.id}#${block.id}: isRealQuestion 应为 true`);
        }
        if (block.stemMedia && !assetSrcSet.has(block.stemMedia.src)) {
          throw new Error(
            `${page.id}#${block.id}: stemMedia.src=${block.stemMedia.src} 未在 KETUI_SVG_ASSETS 中声明`,
          );
        }
        const options = block.options ?? [];
        if (options.length !== 4) {
          throw new Error(
            `${page.id}#${block.id}: 选项数 ${options.length}，期望 4`,
          );
        }
        if (!options.some((opt) => opt.key === block.answer)) {
          throw new Error(
            `${page.id}#${block.id}: answer=${block.answer} 不在 options 内`,
          );
        }
        if (richTextToPlain(block.analysis).length === 0) {
          throw new Error(`${page.id}#${block.id}: analysis 为空`);
        }
        for (const opt of options) {
          const noteText =
            opt.note !== undefined ? richTextToPlain(opt.note) : "";
          if (noteText.length === 0) {
            throw new Error(
              `${page.id}#${block.id}.${opt.key}: 缺少选项诊断 note`,
            );
          }
          optionNoteCount += 1;
          const expectedTone =
            opt.key === block.answer ? "positive" : "negative";
          if (opt.noteTone !== expectedTone) {
            throw new Error(
              `${page.id}#${block.id}.${opt.key}: noteTone=${String(opt.noteTone)}，期望 ${expectedTone}`,
            );
          }
        }
      }
    }

    for (const we of workedExamples) {
      if (!we.sourceQuestionId || !questionIds.has(we.sourceQuestionId)) {
        throw new Error(
          `${page.id}#${we.id}: worked-example sourceQuestionId=${String(we.sourceQuestionId)} 不在本页题池内`,
        );
      }
      if (!Array.isArray(we.steps) || we.steps.length < 2) {
        throw new Error(`${page.id}#${we.id}: worked-example 至少需要 2 步推演`);
      }
      if (!we.takeaway || we.takeaway.trim().length === 0) {
        throw new Error(`${page.id}#${we.id}: worked-example 缺少 takeaway`);
      }
    }

    if (questionIds.size > 0 && workedExamples.length === 0) {
      throw new Error(`${page.id}: 有题课节至少需要 1 个 worked-example`);
    }

    if (page.sectionNav) {
      for (const nav of page.sectionNav.items) {
        if (!blockIds.has(nav.targetBlockId)) {
          throw new Error(
            `${page.id}: sectionNav targetBlockId 不存在：${nav.targetBlockId}`,
          );
        }
      }
    }
  }

  return { questionCount, optionNoteCount };
}

function buildOutline(): RawOutline {
  const tocByChapter = new Map<string, RawTocNode>();
  const pages: RawOutline["pages"] = [];

  for (const lesson of KETUI_LESSONS) {
    let chapterNode = tocByChapter.get(lesson.chapterTitle);
    if (!chapterNode) {
      chapterNode = {
        id: `ketui-chap-${tocByChapter.size + 1}`,
        title: lesson.chapterTitle,
        level: 0,
        children: [],
      };
      tocByChapter.set(lesson.chapterTitle, chapterNode);
    }

    chapterNode.children!.push({
      id: lesson.id,
      title: lesson.title,
      level: 1,
      pageId: lesson.id,
      accessLevel: "full",
      accessible: true,
    });

    pages.push({
      id: lesson.id,
      nodeId: lesson.id,
      title: lesson.title,
      accessLevel: "full",
      accessible: true,
    });
  }

  return {
    tutorial: {
      id: 9004,
      tutorialKey: "ketui",
      title: "科学推理 · 广东省考突破",
      subtitle: "判断推理 · 6 章 14 讲 / 物理·化学·生物·地理 & 85 道广东真题",
      description:
        "基于《科学推理物理笔记》《科学推理彩绘笔记》与 52 份专项考点，融合 2019–2026 年广东省考（省市/县级/乡镇）最新真题精讲，全面覆盖物理力热光电、化学变化溶液、生物代谢生态遗传及地理地图气象 44 个考点路径。",
      categoryCode: "xingce-panduan-ketui",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: KETUI_LESSONS[0]!.id,
    toc: [...tocByChapter.values()],
    pages,
  };
}

export function buildKetuiTutorial(options: {
  contentDir: string;
  dryRun?: boolean;
  fetchedAt?: string;
}): KetuiBuildSummary {
  const pages = KETUI_LESSONS.map((lesson) => lesson.page);
  const { questionCount, optionNoteCount } = validateLessons(pages);

  const outline = buildOutline();
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pagePayloads = pages.map((page) => ({
    id: page.id,
    json: `${JSON.stringify(page, null, 2)}\n`,
  }));

  const assetsHashInput = KETUI_SVG_ASSETS.map(
    (a) => `${a.fileName}:${sha256Text(a.svgContent)}`,
  ).join("\n");

  const manifest: TutorialManifest = {
    source: "packages/tutorial/src/ketui/course.ts",
    tutorialKey: "ketui",
    fetchedAt: options.fetchedAt ?? new Date().toISOString(),
    outlinePageCount: pages.length,
    importedPageCount: pages.length,
    pages: pages.map((p) => p.id),
    counts: aggregateTutorialCounts(pages),
    missingAssets: [],
    hashes: {
      outline: sha256Text(outlineJson),
      pages: sha256Text(pagePayloads.map((p) => p.json).join("\n")),
      assets: sha256Text(assetsHashInput),
    },
  };

  const dryRun = options.dryRun === true;
  if (!dryRun) {
    const pagesDir = path.join(options.contentDir, "pages");
    const assetsDir = path.join(options.contentDir, "assets");
    rmSync(pagesDir, { recursive: true, force: true });
    rmSync(assetsDir, { recursive: true, force: true });
    mkdirSync(pagesDir, { recursive: true });
    mkdirSync(assetsDir, { recursive: true });

    writeFileSync(path.join(options.contentDir, "outline.json"), outlineJson, "utf8");
    writeFileSync(
      path.join(options.contentDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    for (const item of pagePayloads) {
      writeFileSync(path.join(pagesDir, `${item.id}.json`), item.json, "utf8");
    }
    for (const asset of KETUI_SVG_ASSETS) {
      writeFileSync(path.join(assetsDir, asset.fileName), asset.svgContent, "utf8");
    }
  }

  return {
    contentDir: options.contentDir,
    pagesWritten: pages.length,
    questionCount,
    optionNoteCount,
    assetCount: KETUI_SVG_ASSETS.length,
    dryRun,
  };
}
