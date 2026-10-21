"use client";

import Link from "next/link";
import { Star } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TutorialIndex } from "@kg/tutorial";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";

/**
 * 教程目录（T9.8）
 *
 * - 只列实际已导入的页；缺失页不显示
 * - 已读：小圆点；书签：星标
 * - 当前页 aria-current="page"
 */
export function Outline({
  index,
  currentPageId,
  className,
}: {
  index: TutorialIndex;
  currentPageId: string;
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

          return (
            <li key={page.id}>
              <Link
                href={`/tutorials/ziliaofenxi/${page.id}`}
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
                <span className="min-w-0 flex-1 break-words">{page.title}</span>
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
        只显示已导入页面；全量抓取：{" "}
        <code className="text-muted">npm run tutorial:import -- --all</code>
      </p>
    </nav>
  );
}
