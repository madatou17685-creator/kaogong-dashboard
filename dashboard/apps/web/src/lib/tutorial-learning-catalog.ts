import "server-only";

import { cache } from "react";
import {
  isBlockOfType,
  listTutorialDefinitions,
  type RawBlock,
  type RawTocNode,
} from "@kg/tutorial";
import { getTutorialIndex, getTutorialPage } from "@/lib/tutorial";
import type {
  TutorialLearningBlock,
  TutorialLearningCatalog,
  TutorialLearningPage,
  TutorialLearningTutorial,
} from "@/lib/tutorial-learning";

/**
 * 教程学习目录投影（M15.1，server-only）
 *
 * 只投影首页/复习中心需要的轻量元数据：
 *   tutorialKey / 标题 / 路由 / 页序 / 章组 / block id + type + title + source
 *
 * 不把题干、选项、答案、解析、OCR 全量传给客户端。
 */

interface TocMeta {
  chapterTitle: string | null;
  groupTitle: string | null;
}

function collectTocMeta(
  nodes: readonly RawTocNode[],
  ancestors: readonly string[] = [],
  into = new Map<string, TocMeta>(),
): Map<string, TocMeta> {
  for (const node of nodes) {
    const chain = [...ancestors, node.title];
    if (node.pageId) {
      into.set(node.pageId, {
        chapterTitle: chain[0] ?? null,
        groupTitle: chain.length > 1 ? (chain[chain.length - 1] ?? null) : null,
      });
    }
    if (node.children && node.children.length > 0) {
      collectTocMeta(node.children, chain, into);
    }
  }
  return into;
}

function blockMeta(block: RawBlock): {
  title?: string;
  source?: string;
} {
  let title: string | undefined;
  if ("title" in block && typeof block.title === "string") {
    const value = block.title.trim();
    if (value.length > 0) title = value;
  }
  if (!title && isBlockOfType(block, "pdf-page")) {
    title = `原稿 p${block.pageNumber}`;
  }
  if (!title && isBlockOfType(block, "example-reveal")) {
    title = typeof block.source === "string" ? block.source : "例题";
  }
  if (!title && isBlockOfType(block, "argument-structure")) {
    title = "结构拆解";
  }
  if (!title && isBlockOfType(block, "argument-sort")) {
    title = "分类互动";
  }

  const source =
    isBlockOfType(block, "example-reveal") &&
    typeof block.source === "string" &&
    block.source.trim().length > 0
      ? block.source
      : undefined;

  return {
    ...(title ? { title } : {}),
    ...(source ? { source } : {}),
  };
}

function buildCommand(tutorialKey: string): string {
  return tutorialKey === "ziliaofenxi"
    ? "npm run tutorial:import -- --all"
    : `npm run tutorial:build -- --tutorial ${tutorialKey} --all`;
}

function buildTutorial(
  definition: ReturnType<typeof listTutorialDefinitions>[number],
): TutorialLearningTutorial {
  const index = getTutorialIndex(definition.key);
  if (!index || index.pages.length === 0) {
    return {
      tutorialKey: definition.key,
      title: definition.title,
      subtitle: definition.subtitle,
      basePath: definition.basePath,
      defaultPageId: null,
      totalPages: index?.totalOutlinePages ?? 0,
      importedPages: 0,
      exampleCount: 0,
      pdfPageCount: 0,
      fetchedAt: index?.fetchedAt ?? null,
      buildCommand: buildCommand(definition.key),
      available: false,
      pages: [],
    };
  }

  const tocMeta = collectTocMeta(index.toc);
  const pages: TutorialLearningPage[] = index.pages.map((page, position) => {
    const outlinePosition =
      index.outlinePages.findIndex((entry) => entry.id === page.id) + 1;
    const rawPage = getTutorialPage(definition.key, page.id);
    const blocks: TutorialLearningBlock[] = (rawPage?.blocks ?? []).map(
      (block) => ({
        id: block.id,
        type: block.type,
        ...blockMeta(block),
      }),
    );
    const meta = tocMeta.get(page.id);
    return {
      pageId: page.id,
      title: page.title,
      pageNumber: outlinePosition > 0 ? outlinePosition : position + 1,
      chapterTitle: meta?.chapterTitle ?? null,
      groupTitle: meta?.groupTitle ?? null,
      blocks,
    };
  });

  const allBlocks = pages.flatMap((page) => page.blocks);
  return {
    tutorialKey: definition.key,
    title: definition.title,
    subtitle: definition.subtitle,
    basePath: definition.basePath,
    defaultPageId: index.defaultPageId,
    totalPages: index.totalOutlinePages,
    importedPages: index.pages.length,
    exampleCount: allBlocks.filter((block) => block.type === "example-reveal")
      .length,
    pdfPageCount: allBlocks.filter((block) => block.type === "pdf-page").length,
    fetchedAt: index.fetchedAt,
    buildCommand: buildCommand(definition.key),
    available: true,
    pages,
  };
}

export const buildTutorialLearningCatalog = cache(
  async (): Promise<TutorialLearningCatalog> => ({
    tutorials: listTutorialDefinitions().map(buildTutorial),
  }),
);
