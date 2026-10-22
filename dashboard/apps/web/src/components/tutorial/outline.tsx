"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TutorialIndex } from "@kg/tutorial";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";

export interface OutlineChapterBadge {
  path: string;
  label: string;
  n: number;
  accuracy: number;
  target: number | null;
}

/**
 * 教程目录（T9.8）
 *
 * - 只列实际已导入的页；缺失页不显示
 * - 已读：小圆点；书签：星标
 * - 章节 badge 由 RSC 查询后传入，客户端不查库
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
  const outlinePosition = new Map(
    index.outlinePages.map((page, position) => [page.id, position + 1]),
  );

  return (
    <nav aria-label="教程目录" className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold text-ink">目录</h2>
        <span className="text-[11px] tabular-nums text-subtle">
          {index.pages.length}/{index.totalOutlinePages} 页
        </span>
      </div>

      <ol className="space-y-0.5">
        {index.pages.map((page) => {
          const active = page.id === currentPageId;
          const read = ready && Boolean(progress.pages[page.id]);
          const bookmarked =
            ready && progress.bookmarks.includes(page.id);
          const badges = [...(chapterBadges[page.id] ?? [])].sort(
            (a, b) => a.accuracy - b.accuracy,
          );
          const weakest = badges[0];

          return (
            <li key={page.id}>
              <Link
                href={`${basePath}/${page.id}`}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs leading-5 transition-colors",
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
                  {weakest ? (
                    <span
                      className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] leading-4 text-subtle"
                      title={badges
                        .map(
                          (badge) =>
                            `${badge.path} n=${badge.n} ${badge.accuracy.toFixed(1)}% 目标 ${badge.target ?? "—"}%`,
                        )
                        .join("；")}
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
                    className="size-3 shrink-0 fill-warning text-warning"
                    aria-label="已书签"
                  />
                ) : null}
                {read ? (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-positive"
                    title="已读"
                    aria-label="已读"
                  />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>

      <p className="border-t border-line pt-2 text-[11px] leading-5 text-subtle">
        {basePath === "/tutorials/ziliaofenxi"
          ? "只显示已导入页面；全量抓取：npm run tutorial:import -- --all"
          : "只显示已导入页面；构建：npm run tutorial:build -- --tutorial yanyu --all"}
      </p>
    </nav>
  );
}
