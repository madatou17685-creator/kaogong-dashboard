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
import { DINGYI_LESSONS } from "./course.ts";

export interface DingyiBuildSummary {
  contentDir: string;
  pagesWritten: number;
  questionCount: number;
  optionNoteCount: number;
  dryRun: boolean;
}

const PLACEHOLDER_RE = /待复核|待核|待补充|TODO|TBD|暂缺|来源待考/u;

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

  for (const page of pages) {
    if (pageIds.has(page.id)) {
      throw new Error(`dingyi 存在重复页面 id：${page.id}`);
    }
    pageIds.add(page.id);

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

      const plain = richTextToPlain(block);
      if (PLACEHOLDER_RE.test(plain)) {
        throw new Error(`${page.id}#${block.id}: 含未清理占位词`);
      }

      if (isBlockOfType(block, "worked-example")) {
        workedExamples.push(block);
      }

      if (isBlockOfType(block, "example-reveal")) {
        questionIds.add(block.id);
        questionCount += 1;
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

  for (const lesson of DINGYI_LESSONS) {
    let chapterNode = tocByChapter.get(lesson.chapterTitle);
    if (!chapterNode) {
      chapterNode = {
        id: `dingyi-chap-${tocByChapter.size + 1}`,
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
      id: 9001,
      tutorialKey: "dingyi",
      title: "定义判断 · 江苏 A 突破（6 讲）",
      subtitle: "判断推理 · 单定义 6 要素 & 多定义秒排",
      description:
        "直击江苏 A 定义判断高频失分点：主客体/大前提、方式目的/原因结果、高频复合句式、拆词与故事类、多定义常规与特殊问法。",
      categoryCode: "xingce-panduan-dingyi",
      accessMode: "full",
    },
    product: null,
    unlocked: true,
    defaultPageId: DINGYI_LESSONS[0]!.id,
    toc: [...tocByChapter.values()],
    pages,
  };
}

export function buildDingyiTutorial(options: {
  contentDir: string;
  dryRun?: boolean;
  fetchedAt?: string;
}): DingyiBuildSummary {
  const pages = DINGYI_LESSONS.map((lesson) => lesson.page);
  const { questionCount, optionNoteCount } = validateLessons(pages);

  const outline = buildOutline();
  const outlineJson = `${JSON.stringify(outline, null, 2)}\n`;
  const pagePayloads = pages.map((page) => ({
    id: page.id,
    json: `${JSON.stringify(page, null, 2)}\n`,
  }));

  const manifest: TutorialManifest = {
    source: "packages/tutorial/src/dingyi/course.ts",
    tutorialKey: "dingyi",
    fetchedAt: options.fetchedAt ?? new Date().toISOString(),
    outlinePageCount: pages.length,
    importedPageCount: pages.length,
    pages: pages.map((p) => p.id),
    counts: aggregateTutorialCounts(pages),
    missingAssets: [],
    hashes: {
      outline: sha256Text(outlineJson),
      pages: sha256Text(pagePayloads.map((p) => p.json).join("\n")),
      assets: sha256Text("empty"),
    },
  };

  const dryRun = options.dryRun === true;
  if (!dryRun) {
    const pagesDir = path.join(options.contentDir, "pages");
    rmSync(pagesDir, { recursive: true, force: true });
    mkdirSync(pagesDir, { recursive: true });

    writeFileSync(path.join(options.contentDir, "outline.json"), outlineJson, "utf8");
    writeFileSync(
      path.join(options.contentDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    for (const item of pagePayloads) {
      writeFileSync(path.join(pagesDir, `${item.id}.json`), item.json, "utf8");
    }
  }

  return {
    contentDir: options.contentDir,
    pagesWritten: pages.length,
    questionCount,
    optionNoteCount,
    dryRun,
  };
}
