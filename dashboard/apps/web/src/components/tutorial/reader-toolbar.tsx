"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ListTree,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Star,
} from "lucide-react";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

const FONT_SCALES = [0.9, 1, 1.1, 1.2] as const;
const OUTLINE_STORAGE_KEY = "kg:reader:v1:outline";

function uiStorageKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}:ui`;
}

/**
 * 阅读器顶部工具条（T9.8–T9.13 / T10.1）
 *
 * - 当前页滚动进度条；85% + 1.5s 标记已读
 * - 字号四档（0.9/1/1.1/1.2），CSS 变量 --reader-scale
 * - 禅模式（隐藏全局侧栏/顶栏 + 阅读页目录/页内导航）
 * - 键盘：←/→ 翻页、z 禅模式、+/- 字号、Esc 退出禅/批注/搜索
 * - 有 modal dialog 打开时（搜索/原稿查看器）不抢任何快捷键
 */
export function ReaderToolbar({
  tutorialKey,
  basePath,
  pageId,
  questionBlockIds,
  totalPages,
  prevPageId,
  nextPageId,
}: {
  tutorialKey: string;
  basePath: string;
  pageId: string;
  questionBlockIds: string[];
  totalPages: number;
  prevPageId: string | null;
  nextPageId: string | null;
}) {
  const router = useRouter();
  const {
    ready,
    progress,
    setLastPage,
    markPageRead,
    toggleBookmark,
    clearAnswers,
  } = useTutorialProgress();
  const [scrollPercent, setScrollPercent] = useState(0);
  const [fontScale, setFontScale] = useState<number>(1);
  const [uiReady, setUiReady] = useState(false);
  const [outlineCollapsed, setOutlineCollapsed] = useState(false);
  const [outlineReady, setOutlineReady] = useState(false);
  const [zen, setZen] = useState(false);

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

  // 独立 UI key：只存字号；zen 不持久化
  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(
        window.localStorage.getItem(uiStorageKey(tutorialKey)) ?? "{}",
      );
      const value =
        typeof parsed === "object" && parsed !== null
          ? (parsed as { fontScale?: unknown }).fontScale
          : undefined;
      if (
        typeof value === "number" &&
        FONT_SCALES.includes(value as (typeof FONT_SCALES)[number])
      ) {
        setFontScale(value);
      }
    } catch {
      // 忽略损坏的 UI 设置
    }
    setUiReady(true);
  }, [tutorialKey]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      "--reader-scale",
      String(fontScale),
    );
    if (!uiReady) return;
    try {
      const previous: unknown = JSON.parse(
        window.localStorage.getItem(uiStorageKey(tutorialKey)) ?? "{}",
      );
      const base =
        typeof previous === "object" && previous !== null ? previous : {};
      window.localStorage.setItem(
        uiStorageKey(tutorialKey),
        JSON.stringify({ ...base, fontScale }),
      );
    } catch {
      // localStorage 不可用时仍生效于当前页
    }
  }, [fontScale, uiReady, tutorialKey]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(OUTLINE_STORAGE_KEY) === "collapsed") {
        setOutlineCollapsed(true);
      }
    } catch {
      // localStorage 不可用时保持展开
    }
    setOutlineReady(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (outlineCollapsed) root.dataset.outline = "collapsed";
    else delete root.dataset.outline;
    return () => {
      delete root.dataset.outline;
    };
  }, [outlineCollapsed]);

  useEffect(() => {
    if (!outlineReady) return;
    try {
      window.localStorage.setItem(
        OUTLINE_STORAGE_KEY,
        outlineCollapsed ? "collapsed" : "expanded",
      );
    } catch {
      // 忽略写入失败
    }
  }, [outlineCollapsed, outlineReady]);

  useEffect(() => {
    document.documentElement.dataset.zen = zen ? "true" : "false";
    return () => {
      delete document.documentElement.dataset.zen;
    };
  }, [zen]);

  const stepFont = useCallback((direction: 1 | -1) => {
    setFontScale((current) => {
      const index = FONT_SCALES.indexOf(
        current as (typeof FONT_SCALES)[number],
      );
      const next = Math.min(
        FONT_SCALES.length - 1,
        Math.max(0, (index === -1 ? 1 : index) + direction),
      );
      return FONT_SCALES[next] ?? current;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
        )
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // 搜索弹窗 / 原稿查看器打开时，阅读器不抢 ←/→ 等全局键
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      if (event.key === "ArrowLeft" && prevPageId) {
        event.preventDefault();
        router.push(`${basePath}/${prevPageId}`);
        return;
      }
      if (event.key === "ArrowRight" && nextPageId) {
        event.preventDefault();
        router.push(`${basePath}/${nextPageId}`);
        return;
      }
      if ((event.key === "o" || event.key === "O") && !zen) {
        if (window.matchMedia("(min-width: 1024px)").matches) {
          event.preventDefault();
          setOutlineCollapsed((value) => !value);
          return;
        }
      }
      if (event.key === "z" || event.key === "Z") {
        event.preventDefault();
        setZen((value) => !value);
        return;
      }
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        stepFont(1);
        return;
      }
      if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        stepFont(-1);
        return;
      }
      if (event.key === "Escape") {
        if (
          document.querySelector('[role="dialog"][aria-modal="true"]') ||
          document.querySelector('[data-annotation-editing="true"]')
        ) {
          return;
        }
        setZen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [basePath, nextPageId, prevPageId, router, stepFont, zen]);

  const readCount = Object.keys(progress.pages).length;
  const pageRead = Boolean(progress.pages[pageId]);
  const bookmarked = progress.bookmarks.includes(pageId);
  const scalePercent = Math.round(fontScale * 100);
  const canDecrease = fontScale > FONT_SCALES[0];
  const canIncrease = fontScale < FONT_SCALES[FONT_SCALES.length - 1];

  return (
    <div
      data-reader-toolbar
      className="sticky top-16 z-20 rounded-card border border-line bg-canvas px-3 py-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-subtle">
          <span className="tabular-nums">
            已读 {readCount}/{totalPages}
          </span>
          <span aria-hidden>·</span>
          <span className="tabular-nums">本页 {scrollPercent}%</span>
          {pageRead ? <span className="text-positive">已读</span> : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {zen ? null : (
            <button
              type="button"
              onClick={() => setOutlineCollapsed((value) => !value)}
              aria-label={outlineCollapsed ? "显示目录" : "隐藏目录"}
              aria-expanded={!outlineCollapsed}
              aria-controls="tutorial-outline"
              aria-keyshortcuts="o"
              title={outlineCollapsed ? "显示目录（o）" : "隐藏目录（o）"}
              className={cn(
                "hidden items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] lg:inline-flex",
                outlineCollapsed
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-line text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <ListTree className="size-3" aria-hidden />
              <span className="hidden xl:inline">目录</span>
            </button>
          )}

          <div
            className="inline-flex items-center rounded-[6px] border border-line text-[11px] text-muted"
            aria-label="正文字号"
          >
            <button
              type="button"
              onClick={() => stepFont(-1)}
              disabled={!canDecrease}
              aria-label="缩小字号"
              className="inline-flex size-6 items-center justify-center rounded-l-[5px] hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="size-3" aria-hidden />
            </button>
            <span className="min-w-9 text-center tabular-nums text-subtle">
              {scalePercent}%
            </span>
            <button
              type="button"
              onClick={() => stepFont(1)}
              disabled={!canIncrease}
              aria-label="放大字号"
              className="inline-flex size-6 items-center justify-center rounded-r-[5px] hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-3" aria-hidden />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setZen((value) => !value)}
            aria-pressed={zen}
            aria-label={zen ? "退出禅模式" : "禅模式"}
            className={cn(
              "inline-flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px]",
              zen
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-line text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {zen ? (
              <Minimize2 className="size-3" aria-hidden />
            ) : (
              <Maximize2 className="size-3" aria-hidden />
            )}
            {zen ? "退出禅模式" : "禅模式"}
          </button>

          <TutorialSearch tutorialKey={tutorialKey} basePath={basePath} />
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
