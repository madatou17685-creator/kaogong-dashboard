import type {
  RawTocNode,
  TutorialIndex,
  TutorialIndexPage,
} from "@kg/tutorial";

/** 章节行展示的最弱考点 badge；由阅读页 RSC 查询后传入，首页/详情页不查询。 */
export interface OutlineChapterBadge {
  path: string;
  label: string;
  n: number;
  accuracy: number;
  target: number | null;
}

export interface TutorialOutlineGroup {
  id: string;
  title: string;
  /** 只含当前已导入的页；顺序沿用 outline。 */
  pages: TutorialIndexPage[];
  badges: OutlineChapterBadge[];
}

/**
 * 目录已读计数：只统计实际已导入的页。
 *
 * localStorage 可能留着已删除/未导入页的记录，不能直接数 key，
 * 否则表头的「已读 x / y」会超过分母。
 */
export function countOutlineReadPages(
  pages: readonly Pick<TutorialIndexPage, "id">[],
  readPages: Readonly<Record<string, unknown>>,
): number {
  let count = 0;
  for (const page of pages) {
    if (readPages[page.id]) count += 1;
  }
  return count;
}

function collectPageIds(node: RawTocNode, into: string[] = []): string[] {
  if (node.pageId) into.push(node.pageId);
  for (const child of node.children ?? []) collectPageIds(child, into);
  return into;
}

/** 同一考点在一组里只保留最弱的一条，避免「中心理解题 78.4%」重复三遍。 */
function dedupeBadges(
  badges: OutlineChapterBadge[],
): OutlineChapterBadge[] {
  const byPath = new Map<string, OutlineChapterBadge>();
  for (const badge of badges) {
    const current = byPath.get(badge.path);
    if (!current || badge.accuracy < current.accuracy) {
      byPath.set(badge.path, badge);
    }
  }
  return [...byPath.values()].sort((a, b) => a.accuracy - b.accuracy);
}

/**
 * 按站方 toc 顶层节点分组（M35.1 从 outline.tsx 抽出的共享纯函数）。
 *
 * - 只列实际已导入的页；缺失页不显示
 * - 同一页只归入第一个命中的顶层组
 * - toc 外的页统一进「其他页面」
 * - 无 toc 时返回单个「其他页面」组，保证详情页仍有完整页行
 */
export function buildTutorialOutlineGroups(
  index: TutorialIndex,
  chapterBadges: Record<string, OutlineChapterBadge[]> = {},
): TutorialOutlineGroup[] {
  if (index.toc.length === 0) {
    if (index.pages.length === 0) return [];
    return [
      {
        id: "__all",
        title: "全部页面",
        pages: [...index.pages],
        badges: dedupeBadges(
          index.pages.flatMap((page) => chapterBadges[page.id] ?? []),
        ),
      },
    ];
  }

  const pageById = new Map(index.pages.map((page) => [page.id, page]));
  const covered = new Set<string>();
  const groups: TutorialOutlineGroup[] = [];

  for (const node of index.toc) {
    const pages: TutorialIndexPage[] = [];
    for (const id of new Set(collectPageIds(node))) {
      const page = pageById.get(id);
      if (page && !covered.has(page.id)) pages.push(page);
    }
    if (pages.length === 0) continue;
    for (const page of pages) covered.add(page.id);
    groups.push({
      id: node.id,
      title: node.title,
      pages,
      badges: dedupeBadges(
        pages.flatMap((page) => chapterBadges[page.id] ?? []),
      ),
    });
  }

  const ungrouped = index.pages.filter((page) => !covered.has(page.id));
  if (ungrouped.length > 0) {
    groups.push({
      id: "__ungrouped",
      title: "其他页面",
      pages: ungrouped,
      badges: dedupeBadges(
        ungrouped.flatMap((page) => chapterBadges[page.id] ?? []),
      ),
    });
  }

  return groups;
}
