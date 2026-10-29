"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type {
  RawTocNode,
  TutorialIndex,
  TutorialIndexPage,
} from "@kg/tutorial";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";

export interface OutlineChapterBadge {
  path: string;
  label: string;
  n: number;
  accuracy: number;
  target: number | null;
}

interface OutlineGroup {
  id: string;
  title: string;
  pages: TutorialIndexPage[];
  badges: OutlineChapterBadge[];
}

function collectPageIds(node: RawTocNode, into: string[] = []): string[] {
  if (node.pageId) into.push(node.pageId);
  for (const child of node.children ?? []) collectPageIds(child, into);
  return into;
}

/** 同一考点在一组里只保留最弱的一条，避免「中心理解题 78.4%」重复三遍。 */
function dedupeBadges(badges: OutlineChapterBadge[]): OutlineChapterBadge[] {
  const byPath = new Map<string, OutlineChapterBadge>();
  for (const badge of badges) {
    const current = byPath.get(badge.path);
    if (!current || badge.accuracy < current.accuracy) {
      byPath.set(badge.path, badge);
    }
  }
  return [...byPath.values()].sort((a, b) => a.accuracy - b.accuracy);
}

function badgeTitle(badges: OutlineChapterBadge[]): string {
  return badges
    .map(
      (badge) =>
        `${badge.path} n=${badge.n} ${badge.accuracy.toFixed(1)}% 目标 ${badge.target ?? "—"}%`,
    )
    .join("；");
}

function buildGroups(
  index: TutorialIndex,
  chapterBadges: Record<string, OutlineChapterBadge[]>,
): OutlineGroup[] {
  const pageById = new Map(index.pages.map((page) => [page.id, page]));
  const covered = new Set<string>();
  const groups: OutlineGroup[] = [];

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

/**
 * 教程目录（T9.8）
 *
 * - 只列实际已导入的页；缺失页不显示
 * - 有 toc 层级时按「箭 / 章」分组，当前组默认展开
 * - 已浏览：小圆点；书签：星标
 * - 章节 badge 由 RSC 查询后传入，客户端不查库
 * - 目录卡内部可滚；切页把当前项滚进可视区
 */
export function Outline({
  index,
  currentPageId,
  basePath,
  chapterBadges = {},
  className,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  className?: string;
}) {
  const { ready, progress } = useTutorialProgress();
  const listRef = useRef<HTMLOListElement | null>(null);
  const lastScrolledRef = useRef<string | null>(null);
  const outlinePosition = new Map(
    index.outlinePages.map((page, position) => [page.id, position + 1]),
  );

  const hasHierarchy = index.toc.some(
    (node) => (node.children?.length ?? 0) > 0,
  );
  const groups = hasHierarchy ? buildGroups(index, chapterBadges) : [];
  const currentGroupId =
    groups.find((group) =>
      group.pages.some((page) => page.id === currentPageId),
    )?.id ?? null;

  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(currentGroupId ? [currentGroupId] : []),
  );

  // 切页时展开新页所在的组；用户仍可手动收起。
  useEffect(() => {
    if (!currentGroupId) return;
    setOpenGroups((previous) => {
      if (previous.has(currentGroupId)) return previous;
      const next = new Set(previous);
      next.add(currentGroupId);
      return next;
    });
  }, [currentGroupId]);

  // 只调整最近的 overflow 祖先，避免顺手把整页滚走。
  // openGroups 变化后再试一次：新组展开前 active link 还不在 DOM 里。
  useEffect(() => {
    if (lastScrolledRef.current === currentPageId) return;
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !active) return;

    let scroller: HTMLElement | null = list.parentElement;
    while (scroller) {
      const overflowY = getComputedStyle(scroller).overflowY;
      if (overflowY === "auto" || overflowY === "scroll") break;
      scroller = scroller.parentElement;
    }
    if (!scroller) return;

    const activeRect = active.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    if (
      activeRect.top < scrollerRect.top ||
      activeRect.bottom > scrollerRect.bottom
    ) {
      scroller.scrollTop += activeRect.top - scrollerRect.top - 8;
    }
    lastScrolledRef.current = currentPageId;
  }, [currentPageId, openGroups]);

  const renderPageLink = (page: TutorialIndexPage, showBadge = false) => {
    const active = page.id === currentPageId;
    const read = ready && Boolean(progress.pages[page.id]);
    const bookmarked = ready && progress.bookmarks.includes(page.id);
    const badges = [...(chapterBadges[page.id] ?? [])].sort(
      (a, b) => a.accuracy - b.accuracy,
    );
    const weakest = badges[0];

    return (
      <Link
        href={`${basePath}/${page.id}`}
        prefetch={false}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-start gap-2 rounded-[6px] px-2 py-1.5 text-xs leading-5 transition-colors",
          active
            ? "bg-surface-2 text-ink"
            : "text-muted hover:bg-surface-2 hover:text-ink",
        )}
      >
        <span
          className={cn(
            "w-6 shrink-0 text-right tabular-nums",
            active ? "text-accent" : "text-subtle",
          )}
        >
          {outlinePosition.get(page.id) ?? "—"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words">{page.title}</span>
          {(showBadge || !hasHierarchy) && weakest ? (
            <span
              className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] leading-4 text-subtle"
              title={badgeTitle(badges)}
            >
              <span className="max-w-full truncate text-muted">
                {weakest.label}
              </span>
              <span className="tabular-nums">
                {weakest.accuracy.toFixed(1)}%
              </span>
              {badges.length > 1 ? (
                <span>+{badges.length - 1}</span>
              ) : null}
            </span>
          ) : null}
        </span>
        {bookmarked ? (
          <Star
            className="mt-1 size-3 shrink-0 fill-warning text-warning"
            aria-label="已书签"
          />
        ) : null}
        {read ? (
          <span
            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-positive"
            title="已浏览"
            aria-label="已浏览"
          />
        ) : null}
      </Link>
    );
  };

  const toggleGroup = (groupId: string) => {
    setOpenGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  return (
    <nav aria-label="教程目录" className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold text-ink">目录</h2>
        <span className="text-[11px] tabular-nums text-subtle">
          {index.pages.length}/{index.totalOutlinePages} 页
        </span>
      </div>

      <ol ref={listRef} className="space-y-0.5">
        {hasHierarchy
          ? groups.map((group) => {
              const open = openGroups.has(group.id);
              const containsCurrent = group.pages.some(
                (page) => page.id === currentPageId,
              );
              const weakest = group.badges[0];
              const readCount = ready
                ? group.pages.filter((page) => Boolean(progress.pages[page.id]))
                    .length
                : 0;

              // 单页章节不再套一层组头，直接显示页面本身。
              if (group.pages.length === 1) {
                return (
                  <li key={group.id}>
                    {renderPageLink(group.pages[0]!, true)}
                  </li>
                );
              }

              return (
                <li key={group.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleGroup(group.id)}
                    className={cn(
                      "flex w-full items-start gap-1.5 rounded-[6px] px-2 py-1.5 text-left text-[11px] leading-5 transition-colors",
                      containsCurrent
                        ? "text-ink"
                        : "text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <ChevronRight
                      className={cn(
                        "mt-1 size-3 shrink-0 text-subtle transition-transform",
                        open ? "rotate-90" : "",
                      )}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">
                        {group.title}
                      </span>
                      <span className="mt-0.5 block text-[10px] tabular-nums text-subtle">
                        {ready
                          ? `已浏览 ${readCount}/${group.pages.length}`
                          : "已浏览 —"}
                      </span>
                      {weakest ? (
                        <span
                          className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] leading-4 text-subtle"
                          title={badgeTitle(group.badges)}
                        >
                          <span className="max-w-full truncate text-muted">
                            {weakest.label}
                          </span>
                          <span className="tabular-nums">
                            {weakest.accuracy.toFixed(1)}%
                          </span>
                          {group.badges.length > 1 ? (
                            <span>+{group.badges.length - 1}</span>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </button>

                  {open ? (
                    <ol className="mt-0.5 space-y-0.5">
                      {group.pages.map((page) => (
                        <li key={page.id}>{renderPageLink(page)}</li>
                      ))}
                    </ol>
                  ) : null}
                </li>
              );
            })
          : index.pages.map((page) => (
              <li key={page.id}>{renderPageLink(page)}</li>
            ))}
      </ol>

      <details className="border-t border-line pt-2 text-[11px] leading-5 text-subtle">
        <summary className="cursor-pointer select-none text-muted hover:text-ink">
          内容信息
        </summary>
        <p className="mt-1">
          {basePath === "/tutorials/ziliaofenxi"
            ? "只显示已导入页面；全量抓取：npm run tutorial:import -- --all"
            : `只显示已导入页面；构建：npm run tutorial:build -- --tutorial ${
                basePath.split("/").filter(Boolean).pop() ?? "yanyu"
              } --all`}
        </p>
      </details>
    </nav>
  );
}
