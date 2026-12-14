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
import { SHULIANG_SVG_ASSETS } from "./assets.ts";
import { SHULIANG_LESSONS } from "./course.ts";

export interface ShuliangBuildSummary {
  contentDir: string;
  pagesWritten: number;
  questionCount: number;
  optionNoteCount: number;
  recognitionTaggedCount: number;
  examYearCount: number;
  guangdongExamCount: number;
  stepDrillCount: number;
  visualLabCount: number;
  mindMapCount: number;
  assetCount: number;
  dryRun: boolean;
}

const PLACEHOLDER_RE =
  /待复核|待核|待补充|TODO|TBD|暂缺|来源待考|example-reveal|block\s*id|上岸村|小桥资源库|软抱熊熊|小红书|公众号|微信|下单看详情页|自动发货/iu;
const MUNICIPALITY_PROVINCE_TYPO_RE =
  /(?:北京|上海|天津|重庆|广州|深圳)省考/u;
const FOOTER_FLOW_DUP_NUM_RE = /^\d+[\.、\s]/u;

export const VALID_SHULIANG_RECOGNITION_KEYS = new Set([
  "sl-div-ratio",
  "sl-eq",
  "sl-seq-extreme",
  "sl-inclusion",
  "sl-work",
  "sl-profit",
  "sl-mix",
  "sl-travel",
  "sl-perm",
  "sl-prob",
  "sl-geo",
  "sl-cycle-special",
]);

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
  "reviewOf",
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
        `${loc}: 含未清理占位或水印词 "${node.match(PLACEHOLDER_RE)?.[0]}"`,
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
  optionNoteCount: number;
  recognitionTaggedCount: number;
  examYearCount: number;
  guangdongExamCount: number;
  stepDrillCount: number;
  visualLabCount: number;
  mindMapCount: number;
} {
  let questionCount = 0;
  let optionNoteCount = 0;
  let recognitionTaggedCount = 0;
  let examYearCount = 0;
  let guangdongExamCount = 0;
  let stepDrillCount = 0;
  let visualLabCount = 0;
  let mindMapCount = 0;

  const pageIds = new Set<string>();
  const assetSrcSet = new Set(SHULIANG_SVG_ASSETS.map((a) => a.src));
  const stemFingerprints = new Map<string, { pageId: string; qid: string }>();

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`shuliang 存在重复页面 id：${page.id}`);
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

      if (block.type === "pdf-page") {
        throw new Error(`${page.id}#${block.id}: 不允许包含原始 pdf-page 扫图块`);
      }

      if (isBlockOfType(block, "media")) {
        if (!assetSrcSet.has(block.src)) {
          throw new Error(
            `${page.id}#${block.id}: media.src=${block.src} 未在 SHULIANG_SVG_ASSETS 中声明`,
          );
        }
      }

      if (isBlockOfType(block, "visual-lab")) {
        visualLabCount += 1;
      }

      if (isBlockOfType(block, "step-drill")) {
        stepDrillCount += 1;
        if (block.preserveInTeach !== true) {
          throw new Error(`${page.id}#${block.id}: step-drill 必须设置 preserveInTeach: true`);
        }
        for (const step of block.steps) {
          if (!step.options.some((o) => o.key === step.answer)) {
            throw new Error(
              `${page.id}#${block.id}.${step.id}: answer=${step.answer} 不在 options 内`,
            );
          }
        }
      }

      if (isBlockOfType(block, "mind-map")) {
        mindMapCount += 1;
        if (block.footerFlow?.steps) {
          for (const step of block.footerFlow.steps) {
            if (FOOTER_FLOW_DUP_NUM_RE.test(step.title.trim())) {
              throw new Error(
                `${page.id}#${block.id}: mind-map footerFlow 步骤「${step.title}」不得含手工序号前缀`,
              );
            }
          }
        }
      }

      if (isBlockOfType(block, "worked-example")) {
        workedExamples.push(block);
      }

      if (isBlockOfType(block, "example-reveal")) {
        questionIds.add(block.id);
        questionCount += 1;

        if (block.stemMedia && !assetSrcSet.has(block.stemMedia.src)) {
          throw new Error(
            `${page.id}#${block.id}: stemMedia.src=${block.stemMedia.src} 未在资产清单中声明`,
          );
        }

        if (!block.recognitionCategoryKey) {
          throw new Error(
            `${page.id}#${block.id}: 缺少显式 recognitionCategoryKey`,
          );
        }
        if (!VALID_SHULIANG_RECOGNITION_KEYS.has(block.recognitionCategoryKey)) {
          throw new Error(
            `${page.id}#${block.id}: 未注册的 recognitionCategoryKey "${block.recognitionCategoryKey}"`,
          );
        }
        recognitionTaggedCount += 1;

        if (typeof block.examYear === "number") examYearCount += 1;
        if (block.examTag === "guangdong") guangdongExamCount += 1;

        if (!block.source?.trim()) {
          throw new Error(`${page.id}#${block.id}: 缺少题目来源 source`);
        }
        if (MUNICIPALITY_PROVINCE_TYPO_RE.test(block.source)) {
          throw new Error(
            `${page.id}#${block.id}: 考区写法有误 "${block.source}"`,
          );
        }

        const stemPlain =
          typeof block.stem === "string"
            ? block.stem
            : richTextToPlain(block.stem);
        const stemNorm = stemPlain.replace(
          /[\s，。、“”""（）()：:；;？！?!]/gu,
          "",
        );
        if (stemNorm.length >= 36) {
          const fp = stemNorm.slice(6, 42);
          const prev = stemFingerprints.get(fp);
          if (prev && !block.reviewOf) {
            throw new Error(
              `${page.id}#${block.id}: 与 ${prev.pageId}#${prev.qid} 题干高度重复但未标注 reviewOf`,
            );
          }
          if (!prev) {
            stemFingerprints.set(fp, { pageId: page.id, qid: block.id });
          }
        }

        const options = block.options ?? [];
        if (options.length !== 4) {
          throw new Error(`${page.id}#${block.id}: 选项数 ${options.length}，期望 4`);
        }
        if (options.map((o) => o.key).join("") !== "ABCD") {
          throw new Error(`${page.id}#${block.id}: 选项顺序必须为 ABCD`);
        }
        if (!["A", "B", "C", "D"].includes(block.answer)) {
          throw new Error(`${page.id}#${block.id}: 非法答案 ${block.answer}`);
        }
        if (richTextToPlain(block.analysis).trim().length === 0) {
          throw new Error(`${page.id}#${block.id}: analysis 为空`);
        }
        for (const opt of options) {
          const noteText =
            opt.note !== undefined ? richTextToPlain(opt.note).trim() : "";
          if (noteText.length < 8) {
            throw new Error(
              `${page.id}#${block.id}.${opt.key}: 选项诊断过短 (${noteText.length}字)`,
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
          `${page.id}#${we.id}: worked-example sourceQuestionId=${String(we.sourceQuestionId)} 未指向同页题目`,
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

  return {
    questionCount,
    optionNoteCount,
    recognitionTaggedCount,
    examYearCount,
    guangdongExamCount,
    stepDrillCount,
    visualLabCount,
    mindMapCount,
  };
}

function buildOutline(questionCount: number): RawOutline {
  const tocByChapter = new Map<string, RawTocNode>();
  const pages: RawOutline["pages"] = [];

  for (const lesson of SHULIANG_LESSONS) {
    let chapterNode = tocByChapter.get(lesson.chapterTitle);
    if (!chapterNode) {
      chapterNode = {
        id: `shuliang-ch-${tocByChapter.size + 1}`,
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
      id: 4,
      tutorialKey: "shuliang",
      title: "数量关系（王炎＋小P）",
      subtitle: `数学运算 · 7 篇 ${SHULIANG_LESSONS.length} 讲 / 实战 ${questionCount} 题`,
      description:
        "以王炎《27数量关系大满贯》15 节体系为主骨架，融合小P 独有高频专题（溶液/最不利/周期/立体几何/特殊题型）与 2022–2026 广东省考近 5 年数学运算真题重构，内置三档考场取舍标记、秒杀/方程双路径解析与 4 个交互教具，全面对齐粉笔「数量关系 > 数学运算」全部 67 个细分考点。",
      categoryCode: "xingce-shuliang",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: SHULIANG_LESSONS[0]!.id,
    toc: [...tocByChapter.values()],
    pages,
  };
}

export function buildShuliangTutorial(options: {
  contentDir: string;
  dryRun?: boolean;
  fetchedAt?: string;
}): ShuliangBuildSummary {
  const pages = SHULIANG_LESSONS.map((lesson) => lesson.page);
  const stats = validateLessons(pages);

  const outline = buildOutline(stats.questionCount);
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pagePayloads = pages.map((page) => ({
    id: page.id,
    json: `${JSON.stringify(page, null, 2)}\n`,
  }));

  const assetsHashInput = SHULIANG_SVG_ASSETS.map(
    (a) => `${a.fileName}:${sha256Text(a.svgContent)}`,
  ).join("\n");

  const manifest: TutorialManifest = {
    source: "packages/tutorial/src/shuliang/course.ts",
    tutorialKey: "shuliang",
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
    rmSync(options.contentDir, { recursive: true, force: true });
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
    for (const asset of SHULIANG_SVG_ASSETS) {
      writeFileSync(
        path.join(assetsDir, asset.fileName),
        asset.svgContent,
        "utf8",
      );
    }
  }

  return {
    contentDir: options.contentDir,
    pagesWritten: pages.length,
    ...stats,
    assetCount: SHULIANG_SVG_ASSETS.length,
    dryRun,
  };
}
