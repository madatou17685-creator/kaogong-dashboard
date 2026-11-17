import "server-only";

import {
  getTutorialCoverage,
  isBlockOfType,
  listTutorialDefinitions,
  tutorialContentDir,
  type RawBlock,
  type RawTocNode,
} from "@kg/tutorial";
import {
  createTutorialCatalogCache,
  readTutorialCatalogVersion,
  selectTutorialDefinitions,
} from "@/lib/tutorial-catalog-version";
import { getTutorialIndex, getTutorialPage } from "@/lib/tutorial";
import { buildTutorialOutlineGroups } from "@/lib/tutorial-outline-groups";
import type {
  ShenlunCatalogCounts,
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
  if (!title && isBlockOfType(block, "step-drill")) {
    title = "分步推演";
  }
  if (!title && isBlockOfType(block, "calc-input")) {
    title = "估算填空";
  }
  if (!title && isBlockOfType(block, "shenlun-material")) {
    title = block.label;
  }
  if (!title && isBlockOfType(block, "shenlun-practice")) {
    title = `第 ${block.ordinal} 题`;
  }
  if (!title && isBlockOfType(block, "shenlun-review")) {
    title = "全卷复盘";
  }

  const source =
    (isBlockOfType(block, "example-reveal") ||
      isBlockOfType(block, "calc-input")) &&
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
  if (tutorialKey === "ziliaofenxi") return "npm run tutorial:import -- --all";
  if (tutorialKey === "shenlun") return "npm run tutorial:build:shenlun";
  if (tutorialKey === "shenlun-fangfa") {
    return "npm run tutorial:build:shenlun-fangfa";
  }
  return `npm run tutorial:build -- --tutorial ${tutorialKey} --all`;
}

function buildTutorial(
  definition: ReturnType<typeof listTutorialDefinitions>[number],
): TutorialLearningTutorial {
  const keypointCount = new Set(
    Object.values(definition.keypoints).flat(),
  ).size;
  const estimatedMinutes = definition.estimatedMinutes ?? null;
  const coverage = getTutorialCoverage(definition.key);
  const coverageSummary = coverage
    ? {
        totals: coverage.totals,
        chapters: coverage.chapters,
        needsReview: coverage.pages.flatMap((page) =>
          page.items
            .filter((item) => item.status === "needs-review")
            .map((item) => ({
              printedPage: page.printedPage,
              label: item.label,
              title: item.title,
              ...(item.reason ? { reason: item.reason } : {}),
            })),
        ),
      }
    : null;
  const index = getTutorialIndex(definition.key);
  if (!index || index.pages.length === 0) {
    return {
      tutorialKey: definition.key,
      title: definition.title,
      subtitle: definition.subtitle,
      basePath: definition.basePath,
      moduleName: definition.moduleName,
      chapterCount: 0,
      keypointCount,
      estimatedMinutes,
      defaultPageId: null,
      totalPages: index?.totalOutlinePages ?? 0,
      importedPages: 0,
      exampleCount: 0,
      pdfPageCount: 0,
      fetchedAt: index?.fetchedAt ?? null,
      buildCommand: buildCommand(definition.key),
      available: false,
      pages: [],
      coverage: coverageSummary,
    };
  }

  const tocMeta = collectTocMeta(index.toc);
  const shenlunState: {
    projection: {
      paperId: string;
      referenceGroups: string[];
      questions: ShenlunCatalogCounts["questions"];
    } | null;
  } = { projection: null };
  const pages: TutorialLearningPage[] = index.pages.map((page, position) => {
    const outlinePosition =
      index.outlinePages.findIndex((entry) => entry.id === page.id) + 1;
    const rawPage = getTutorialPage(definition.key, page.id);
    const blocks: TutorialLearningBlock[] = (rawPage?.blocks ?? []).map(
      (block) => {
        if (isBlockOfType(block, "shenlun-review")) {
          shenlunState.projection = {
            paperId: block.paperId,
            referenceGroups: block.referenceGroups,
            questions: block.questions.map((question) => ({
              questionId: question.questionId,
              ordinal: question.ordinal,
              questionHash: question.questionHash,
              rubricVersion: question.rubricVersion,
              pointIds: question.points.map((point) => point.pointId),
              criterionIds: question.essayCriteria.map(
                (criterion) => criterion.criterionId,
              ),
              referenceCount: question.referenceCount,
            })),
          };
        }
        return {
          id: block.id,
          type: block.type,
          ...blockMeta(block),
        };
      },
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
  const projection = shenlunState.projection;
  const shenlunCounts: ShenlunCatalogCounts | undefined =
    definition.key === "shenlun" && projection
      ? {
          paperId: projection.paperId,
          materialCount: index.manifest?.counts.shenlunMaterials ?? 0,
          questionCount: index.manifest?.counts.shenlunQuestions ?? 0,
          referenceCount: index.manifest?.counts.shenlunReferences ?? 0,
          referenceGroupCount: projection.referenceGroups.length,
          rubricPointCount: index.manifest?.counts.shenlunRubricPoints ?? 0,
          referenceGroups: projection.referenceGroups,
          questions: projection.questions,
        }
      : undefined;

  return {
    tutorialKey: definition.key,
    title: definition.title,
    subtitle: definition.subtitle,
    basePath: definition.basePath,
    moduleName: definition.moduleName,
    chapterCount: buildTutorialOutlineGroups(index).length,
    keypointCount,
    estimatedMinutes,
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
    coverage: coverageSummary,
    ...(shenlunCounts ? { shenlunCounts } : {}),
  };
}

const getCachedCatalog = createTutorialCatalogCache<TutorialLearningCatalog>({
  build: (definitions) => ({
    tutorials: definitions.map(buildTutorial),
  }),
  versionOf: (definitions) =>
    definitions
      .map(
        (definition) =>
          `${definition.key}:${readTutorialCatalogVersion(
            tutorialContentDir(definition),
          )}`,
      )
      .join("|"),
});

/**
 * 教程学习目录入口（M38.2）。
 *
 * 不传 keys → 全量（首页/复习中心）；传 keys → 只构建这些教程。
 * 模块级缓存按 key 集合 + 内容版本键命中，进程重启清空。
 */
export async function buildTutorialLearningCatalog(
  keys?: readonly string[],
): Promise<TutorialLearningCatalog> {
  const definitions = selectTutorialDefinitions(
    listTutorialDefinitions(),
    keys,
  );
  return getCachedCatalog(definitions);
}
