"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import {
  buildTutorialOutlineGroups,
  countOutlineReadPages,
  type OutlineChapterBadge,
} from "@/lib/tutorial-outline-groups";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";

export type { OutlineChapterBadge } from "@/lib/tutorial-outline-groups";

/** 同一考点在一组里只保留最弱的一条，避免「中心理解题 78.4%」重复三遍。 */
function badgeTitle(badges: OutlineChapterBadge[]): string {
  return badges
    .map(
      (badge) =>
        `${badge.path} n=${badge.n} ${badge.accuracy.toFixed(1)}% 目标 ${badge.target ?? "—"}%`,
    )
    .join("；");
}

/**
 * 教程目录（T9.8 / M40.5）
 *
 * - 表头是纸质目录的「已读进度」：sticky，滚长目录时不丢上下文。
 * - 章节行宋体 14px + 已读 x/y；只有展开章显示「最弱考点 + 正确率 + n」。
 * - 页行无衬线 12.5px；箭头与全局页码共用 20px 标记列，标题从同一 x 起排。
 * - 已读点/书签星收进固定尾槽，不再上下堆叠。
 * - 只列实际已导入的页；缺失页不显示。
 * - 章节 badge 由 RSC 查询后传入，客户端不查库。
 * - 目录卡内部可滚；切页把当前项滚进可视区（扣掉 sticky 表头高度）。
 */
export function Outline({
  index,
  currentPageId,
  basePath,
  chapterBadges = {},
  className,
  variant = "card",
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  className?: string;
  /** drawer：移动抽屉已自带「教程目录」标题，表头只留已读进度。 */
  variant?: "card" | "drawer";
}) {
  const { ready, progress } = useTutorialProgress();
  const listRef = useRef<HTMLOListElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledRef = useRef<string | null>(null);
  const outlinePosition = new Map(
    index.outlinePages.map((page, position) => [page.id, position + 1]),
  );
  const isDrawer = variant === "drawer";

  const hasHierarchy = index.toc.some(
    (node) => (node.children?.length ?? 0) > 0,
  );
  const groups = hasHierarchy
    ? buildTutorialOutlineGroups(index, chapterBadges)
    : [];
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

    const headerHeight = headerRef.current?.offsetHeight ?? 0;
    const activeRect = active.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    const top = scrollerRect.top + headerHeight;
    if (activeRect.top < top || activeRect.bottom > scrollerRect.bottom) {
      scroller.scrollTop += activeRect.top - top - 8;
    }
    lastScrolledRef.current = currentPageId;
  }, [currentPageId, openGroups]);

  const totalRead = ready
    ? countOutlineReadPages(index.pages, progress.pages)
    : 0;
  const readPercent =
    ready && index.pages.length > 0
      ? Math.min(100, Math.round((totalRead / index.pages.length) * 100))
      : 0;

  const renderPageLink = (page: TutorialIndexPage, showBadge = false) => {
    const active = page.id === currentPageId;
    const read = ready && Boolean(progress.pages[page.id]);
    const bookmarked = ready && progress.bookmarks.includes(page.id);
    const badges = showBadge
      ? [...(chapterBadges[page.id] ?? [])].sort(
          (a, b) => a.accuracy - b.accuracy,
        )
      : [];
    const weakest = badges[0];

    return (
      <Link
        href={`${basePath}/${page.id}`}
        prefetch={false}
        aria-current={active ? "page" : undefined}
        className={cn(
          "tap-control relative flex items-start gap-1 rounded-[2px] py-1.5 pl-0.5 pr-1 text-xs leading-5 transition-colors",
          active
            ? "bg-mark-soft text-ink"
            : "text-muted hover:bg-ink/5 hover:text-ink",
        )}
      >
        {active ? (
          <span
            className="absolute left-0 top-1/2 h-6 w-px -translate-y-1/2 rounded-full bg-mark"
            aria-hidden
          />
        ) : null}
        <span
          className={cn(
            "w-5 shrink-0 text-right font-mono text-2xs leading-5 num",
            active ? "text-mark" : "text-subtle",
          )}
        >
          {outlinePosition.get(page.id) ?? "—"}
        </span>
        <span className="min-w-0 flex-1 text-[12.5px] leading-5">
          <span className="block break-words">{page.title}</span>
          {weakest ? (
            <span
              className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-2xs leading-4 text-subtle"
              title={badgeTitle(badges)}
            >
              <span>最弱</span>
              <span className="min-w-0 truncate text-muted">
                {weakest.label}
              </span>
              <span className="num text-ink">
                {weakest.accuracy.toFixed(1)}%
              </span>
              <span className="num">· n={weakest.n}</span>
            </span>
          ) : null}
        </span>
        <span className="flex w-5 shrink-0 items-center justify-end gap-0.5 pt-1">
          {bookmarked ? (
            <Star
              className="size-3 shrink-0 fill-warning text-warning"
              aria-label="已书签"
            />
          ) : null}
          {read ? (
            <span
              className="size-1.5 shrink-0 rounded-full bg-positive"
              title="已浏览"
              aria-label="已浏览"
            />
          ) : null}
        </span>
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
      <div
        ref={headerRef}
        className={cn(
          "sticky -top-3 z-10 -mx-3 -mt-3 px-3 pb-2.5 pt-3",
          isDrawer ? "bg-canvas" : "bg-surface",
        )}
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-ink">
            {isDrawer ? "已读" : "目录"}
          </h2>
          <span className="font-mono text-2xs num text-subtle">
            {isDrawer ? null : "已读 "}
            <span className={ready ? "text-ink" : undefined}>
              {ready ? totalRead : "—"}
            </span>
            {" / "}
            {index.pages.length}
          </span>
        </div>
        <div
          className="mt-2 h-1 overflow-hidden rounded-full bg-surface-3"
          aria-hidden
        >
          <span
            className="block h-full rounded-full bg-mark transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${readPercent}%` }}
          />
        </div>
      </div>

      <ol ref={listRef} className="space-y-0.5">
        {hasHierarchy
          ? groups.map((group) => {
              const open = openGroups.has(group.id);
              const containsCurrent = group.pages.some(
                (page) => page.id === currentPageId,
              );
              const weakest = group.badges[0];
              const groupRead = ready
                ? countOutlineReadPages(group.pages, progress.pages)
                : 0;
              const complete =
                ready && groupRead > 0 && groupRead === group.pages.length;

              // 单页章节不再套一层组头，直接显示页面本身。
              if (group.pages.length === 1) {
                return (
                  <li key={group.id}>
                    {renderPageLink(group.pages[0]!, containsCurrent)}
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
                      "tap-control flex w-full items-start gap-1 rounded-[2px] py-1.5 pl-0.5 pr-1 text-left transition-colors",
                      open || containsCurrent
                        ? "text-ink"
                        : "text-muted hover:bg-ink/5 hover:text-ink",
                    )}
                  >
                    <span className="flex w-5 shrink-0 justify-center pt-1">
                      <ChevronRight
                        className={cn(
                          "size-3 text-subtle transition-transform motion-reduce:transition-none",
                          open ? "rotate-90" : "",
                        )}
                        aria-hidden
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 break-words font-display text-sm leading-5">
                          {group.title}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 font-mono text-2xs leading-5 num",
                            complete ? "text-positive" : "text-subtle",
                          )}
                        >
                          <span className="sr-only">已浏览 </span>
                          {ready ? `${groupRead}/${group.pages.length}` : "—"}
                        </span>
                      </span>
                      {open && weakest ? (
                        <span
                          className="mt-0.5 flex flex-wrap items-baseline gap-x-1 text-2xs leading-4 text-subtle"
                          title={badgeTitle(group.badges)}
                        >
                          <span>最弱</span>
                          <span className="min-w-0 truncate text-muted">
                            {weakest.label}
                          </span>
                          <span className="num text-ink">
                            {weakest.accuracy.toFixed(1)}%
                          </span>
                          <span className="num">· n={weakest.n}</span>
                        </span>
                      ) : null}
                    </span>
                  </button>

                  {open ? (
                    <ol className="ml-3 mt-0.5 space-y-0.5 border-l border-line pl-1">
                      {group.pages.map((page) => (
                        <li key={page.id}>{renderPageLink(page)}</li>
                      ))}
                    </ol>
                  ) : null}
                </li>
              );
            })
          : index.pages.map((page) => (
              <li key={page.id}>
                {renderPageLink(page, page.id === currentPageId)}
              </li>
            ))}
      </ol>

      <details className="border-t border-line pt-2 text-xs leading-5 text-subtle">
        <summary className="cursor-pointer select-none text-muted hover:text-ink">
          内容信息
        </summary>
        <p className="mt-1 font-mono num">
          已导入 {index.pages.length} / {index.totalOutlinePages} 页
        </p>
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
