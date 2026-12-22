import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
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
import { listRegisteredChartAssets, ZLX_SVG_ASSETS } from "./assets.ts";
import { ZLX_LESSONS } from "./course.ts";

export interface ZlxBuildSummary {
  contentDir: string;
  pagesWritten: number;
  questionCount: number;
  workedExampleDedupCount: number;
  optionNoteCount: number;
  calcInputCount: number;
  stepDrillCount: number;
  visualLabCount: number;
  materialHighlightCount: number;
  assetCount: number;
  dryRun: boolean;
}

const PLACEHOLDER_RE =
  /待复核|待核|待补充|TODO|TBD|暂缺|来源待考|example-reveal|block\s*id|软抱熊熊|小红书|公众号|微信|下单看详情页|自动发货/iu;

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
  "labKind",
  "hintTerms",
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
      throw new Error(
        `${loc}: 含未清理占位或营销词 "${node.match(PLACEHOLDER_RE)?.[0]}"`,
      );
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
  workedExampleDedupCount: number;
  optionNoteCount: number;
  calcInputCount: number;
  stepDrillCount: number;
  visualLabCount: number;
  materialHighlightCount: number;
} {
  let questionCount = 0;
  let workedExampleDedupCount = 0;
  let optionNoteCount = 0;
  let calcInputCount = 0;
  let stepDrillCount = 0;
  let visualLabCount = 0;
  let materialHighlightCount = 0;
  const pageIds = new Set<string>();
  const chartAssets = listRegisteredChartAssets();
  const usedAssetSrcs = new Set<string>();
  const assetSrcSet = new Set<string>([
    ...ZLX_SVG_ASSETS.map((a) => a.src),
    ...chartAssets.map((a) => a.src),
  ]);

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`ziliaofenxi 存在重复页面 id：${page.id}`);
    }
    pageIds.add(page.id);

    scanVisibleText(page, page.id);

    const secMatch = /^(\d+\.\d+)\s/u.exec(page.title);
    const expectedSec = secMatch?.[1] ?? null;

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

      if (isBlockOfType(block, "section-heading") && expectedSec) {
        const hm = /(?:^|\s)(\d+\.\d+)(?:\.\d+)?/u.exec(block.title);
        if (hm && hm[1] !== expectedSec && !block.title.includes("第")) {
          throw new Error(
            `${page.id}#${block.id}: 小节标题编号 ${hm[1]} 与所属课节 ${expectedSec} 不一致（${block.title}）`,
          );
        }
      }

      if (isBlockOfType(block, "worked-example")) {
        workedExamples.push(block);
      }

      if (isBlockOfType(block, "media")) {
        if (!assetSrcSet.has(block.src)) {
          throw new Error(
            `${page.id}#${block.id}: media.src=${block.src} 未在资产清单中声明`,
          );
        }
        usedAssetSrcs.add(block.src);
      }

      if (isBlockOfType(block, "calc-input")) {
        calcInputCount += 1;
        if (
          !Number.isFinite(block.answerValue) ||
          !Number.isFinite(block.tolerance) ||
          block.tolerance <= 0
        ) {
          throw new Error(
            `${page.id}#${block.id}: calc-input answerValue/tolerance 非法`,
          );
        }
      }

      if (isBlockOfType(block, "visual-lab")) {
        visualLabCount += 1;
      }

      if (isBlockOfType(block, "material-highlight")) {
        materialHighlightCount += 1;
        const markerIds = new Set<string>();
        for (const para of block.paragraphs) {
          for (const tok of para.content) {
            if (tok.markerId) markerIds.add(tok.markerId);
          }
        }
        for (const ctrl of block.controls) {
          if (!markerIds.has(ctrl.id)) {
            throw new Error(
              `${page.id}#${block.id}: material-highlight control.id=${ctrl.id} 未在段落 markerId 中出现`,
            );
          }
        }
      }

      if (isBlockOfType(block, "step-drill")) {
        stepDrillCount += 1;
        for (const step of block.steps) {
          if (!step.options.some((o) => o.key === step.answer)) {
            throw new Error(
              `${page.id}#${block.id}.${step.id}: answer=${step.answer} 不在 options 内`,
            );
          }
        }
      }

      if (isBlockOfType(block, "example-reveal")) {
        questionIds.add(block.id);
        questionCount += 1;
        if (block.stemMedia) {
          if (!assetSrcSet.has(block.stemMedia.src)) {
            throw new Error(
              `${page.id}#${block.id}: stemMedia.src=${block.stemMedia.src} 未在资产清单中声明`,
            );
          }
          usedAssetSrcs.add(block.stemMedia.src);
        }
        if (block.materialGroup?.stemMedia) {
          if (!assetSrcSet.has(block.materialGroup.stemMedia.src)) {
            throw new Error(
              `${page.id}#${block.id}: materialGroup.stemMedia.src=${block.materialGroup.stemMedia.src} 未在资产清单中声明`,
            );
          }
          usedAssetSrcs.add(block.materialGroup.stemMedia.src);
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
          if (opt.media) {
            if (!assetSrcSet.has(opt.media.src)) {
              throw new Error(
                `${page.id}#${block.id}.${opt.key}: media.src=${opt.media.src} 未在资产清单中声明`,
              );
            }
            usedAssetSrcs.add(opt.media.src);
          }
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

    const uniqueWeSourceIds = new Set<string>();
    for (const we of workedExamples) {
      if (!we.sourceQuestionId || !questionIds.has(we.sourceQuestionId)) {
        throw new Error(
          `${page.id}#${we.id}: worked-example sourceQuestionId=${String(we.sourceQuestionId)} 不在本页题池内`,
        );
      }
      uniqueWeSourceIds.add(we.sourceQuestionId);
      if (!Array.isArray(we.steps) || we.steps.length < 2) {
        throw new Error(
          `${page.id}#${we.id}: worked-example 至少需要 2 步推演`,
        );
      }
      if (!we.takeaway || we.takeaway.trim().length === 0) {
        throw new Error(`${page.id}#${we.id}: worked-example 缺少 takeaway`);
      }
    }
    workedExampleDedupCount += uniqueWeSourceIds.size;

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

  // Validate all cta-panel actions and ensure zero unused registered assets
  for (const page of pages) {
    for (const block of page.blocks) {
      if (isBlockOfType(block, "cta-panel")) {
        for (const action of block.actions) {
          if (action.href) {
            if (!action.href.startsWith("/")) {
              throw new Error(
                `${page.id}#${block.id}: cta-panel href 必须以 / 开头：${action.href}`,
              );
            }
            continue;
          }
          if (!action.targetPageId || !pageIds.has(action.targetPageId)) {
            throw new Error(
              `${page.id}#${block.id}: cta-panel targetPageId 不存在：${String(action.targetPageId)}`,
            );
          }
        }
      }
    }
  }

  for (const asset of chartAssets) {
    if (!usedAssetSrcs.has(asset.src)) {
      throw new Error(`chart-assets 存在未引用资产：${asset.id}`);
    }
  }

  return {
    questionCount,
    workedExampleDedupCount,
    optionNoteCount,
    calcInputCount,
    stepDrillCount,
    visualLabCount,
    materialHighlightCount,
  };
}

function buildOutline(
  questionCount: number,
  calcInputCount: number,
): RawOutline {
  const tocByChapter = new Map<string, RawTocNode>();
  const pages: RawOutline["pages"] = [];

  for (const lesson of ZLX_LESSONS) {
    let chapterNode = tocByChapter.get(lesson.chapterTitle);
    if (!chapterNode) {
      chapterNode = {
        id: `zlx-chap-${tocByChapter.size + 1}`,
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
      id: 14,
      tutorialKey: "ziliaofenxi",
      title: "资料分析（花生十三）",
      subtitle: `资料分析 · 8 章 ${ZLX_LESSONS.length} 讲 / 实战 ${questionCount} 题 + 速算微练 ${calcInputCount} 题`,
      description:
        "以花生十三 26下/27新版系统班资料理论讲义与完整复盘笔记为主干，融合误差控制、拉平增长率与差分/基准线场景化外挂，全面对齐粉笔「资料分析」全部 33 个细分考点，并与站内 /suansuan 速算训练营无缝联动。",
      categoryCode: "xingce-ziliaofenxi",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: ZLX_LESSONS[0]!.id,
    toc: [...tocByChapter.values()],
    pages,
  };
}

export function buildZiliaofenxiTutorial(options: {
  contentDir: string;
  dryRun?: boolean;
  fetchedAt?: string;
}): ZlxBuildSummary {
  const pages = ZLX_LESSONS.map((lesson) => lesson.page);
  const {
    questionCount,
    workedExampleDedupCount,
    optionNoteCount,
    calcInputCount,
    stepDrillCount,
    visualLabCount,
    materialHighlightCount,
  } = validateLessons(pages);
  const chartAssets = listRegisteredChartAssets();

  const outline = buildOutline(questionCount, calcInputCount);
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pagePayloads = pages.map((page) => ({
    id: page.id,
    json: `${JSON.stringify(page, null, 2)}\n`,
  }));

  const assetsHashInput = [
    ...ZLX_SVG_ASSETS.map((a) => `${a.fileName}:${sha256Text(a.svgContent)}`),
    ...chartAssets.map((a) => `${a.fileName}:${a.sha256}`),
  ].join("\n");

  const manifest: TutorialManifest = {
    source: "packages/tutorial/src/ziliaofenxi/course.ts",
    tutorialKey: "ziliaofenxi",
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

    writeFileSync(
      path.join(options.contentDir, "outline.json"),
      outlineJson,
      "utf8",
    );
    writeFileSync(
      path.join(options.contentDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    for (const item of pagePayloads) {
      writeFileSync(path.join(pagesDir, `${item.id}.json`), item.json, "utf8");
    }
    for (const asset of ZLX_SVG_ASSETS) {
      writeFileSync(
        path.join(assetsDir, asset.fileName),
        asset.svgContent,
        "utf8",
      );
    }
    for (const asset of chartAssets) {
      copyFileSync(asset.sourceFile, path.join(assetsDir, asset.fileName));
    }
  }

  return {
    contentDir: options.contentDir,
    pagesWritten: pages.length,
    questionCount,
    workedExampleDedupCount,
    optionNoteCount,
    calcInputCount,
    stepDrillCount,
    visualLabCount,
    materialHighlightCount,
    assetCount: ZLX_SVG_ASSETS.length + chartAssets.length,
    dryRun,
  };
}
