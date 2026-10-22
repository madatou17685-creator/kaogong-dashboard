"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import type { TutorialIndex } from "@kg/tutorial";
import { Outline, type OutlineChapterBadge } from "@/components/tutorial/outline";

/**
 * 移动端目录抽屉（T9.8）
 * <1024 显示按钮；打开后左侧抽屉 + 遮罩，Esc/遮罩关闭，锁定 body 滚动。
 */
export function MobileOutlineDrawer({
  index,
  currentPageId,
  basePath,
  chapterBadges = {},
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        data-reader-chrome
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="tutorial-outline-drawer"
        className="mb-4 inline-flex items-center gap-1.5 rounded-card border border-line bg-surface px-3 py-2 text-xs text-muted hover:text-ink lg:hidden"
      >
        <Menu className="size-3.5" aria-hidden />
        目录（{index.pages.length}/{index.totalOutlinePages} 页）
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <aside
            id="tutorial-outline-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="教程目录"
            className="relative flex h-full w-[min(84vw,320px)] flex-col border-r border-line bg-canvas"
          >
            <div className="flex h-12 items-center justify-between border-b border-line px-3">
              <span className="text-xs font-semibold text-ink">教程目录</span>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="关闭目录"
                className="inline-flex size-8 items-center justify-center rounded-card text-muted hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <Outline
                index={index}
                currentPageId={currentPageId}
                basePath={basePath}
                chapterBadges={chapterBadges}
              />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
