"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Star } from "lucide-react";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

/**
 * 阅读器顶部工具条（T9.8）
 *
 * - 当前页滚动进度条；滚动到 85% 且停留 1.5s 标记已读
 * - 书签星标
 * - 「重做本页题目」只清当前页 answers，不动笔记/书签
 */
export function ReaderToolbar({
  pageId,
  questionBlockIds,
  totalPages,
}: {
  pageId: string;
  questionBlockIds: string[];
  totalPages: number;
}) {
  const {
    ready,
    progress,
    setLastPage,
    markPageRead,
    toggleBookmark,
    clearAnswers,
  } = useTutorialProgress();
  const [scrollPercent, setScrollPercent] = useState(0);

  useEffect(() => {
    if (!ready) return;
    setLastPage(pageId);
  }, [ready, pageId, setLastPage]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const percent =
        max <= 0
          ? 100
          : Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
      setScrollPercent(percent);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pageId]);

  useEffect(() => {
    if (!ready || scrollPercent < 85) return;
    const timer = setTimeout(() => {
      markPageRead(pageId, 100);
    }, 1500);
    return () => clearTimeout(timer);
  }, [ready, scrollPercent, pageId, markPageRead]);

  const readCount = Object.keys(progress.pages).length;
  const pageRead = Boolean(progress.pages[pageId]);
  const bookmarked = progress.bookmarks.includes(pageId);

  return (
    <div className="sticky top-14 z-20 rounded-card border border-line bg-canvas px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-subtle">
          <span className="tabular-nums">
            已读 {readCount}/{totalPages}
          </span>
          <span aria-hidden>·</span>
          <span className="tabular-nums">本页 {scrollPercent}%</span>
          {pageRead ? <span className="text-positive">已读</span> : null}
        </div>

        <div className="flex items-center gap-1">
          <TutorialSearch />
          <button
            type="button"
            onClick={() => toggleBookmark(pageId)}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? "取消书签" : "加入书签"}
            className={cn(
              "inline-flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px]",
              bookmarked
                ? "border-warning/40 bg-warning/10 text-warning"
                : "border-line text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Star
              className={cn("size-3", bookmarked ? "fill-warning" : "")}
              aria-hidden
            />
            {bookmarked ? "已书签" : "书签"}
          </button>

          <button
            type="button"
            onClick={() => clearAnswers(questionBlockIds)}
            disabled={questionBlockIds.length === 0}
            className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-1 text-[11px] text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="size-3" aria-hidden />
            重做本页题目
          </button>
        </div>
      </div>

      <div
        className="mt-1.5 h-0.5 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label="本页阅读进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={scrollPercent}
      >
        <div
          className="h-full bg-accent transition-[width] duration-150"
          style={{ width: `${scrollPercent}%` }}
        />
      </div>
    </div>
  );
}
