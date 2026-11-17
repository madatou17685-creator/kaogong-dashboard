"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { TutorialIndex } from "@kg/tutorial";
import {
  Eye,
  EyeOff,
  ListTree,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import { MobileOutlineDrawer } from "@/components/tutorial/mobile-outline-drawer";
import { useReaderUiPreferences } from "@/components/tutorial/reader-ui-preferences";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { CheatsheetDrawer } from "@/components/tutorial/cheatsheet-drawer";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import type { OutlineChapterBadge } from "@/components/tutorial/outline";
import type { TutorialLearningBlock } from "@/lib/tutorial-learning";
import { tutorialCourseCode } from "@/lib/tutorial-course-status";
import { cn } from "@/lib/cn";

const FONT_SCALES = [0.9, 1, 1.1, 1.2] as const;
const OUTLINE_STORAGE_KEY = "kg:reader:v1:outline";

function uiStorageKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}:ui`;
}

function focusablesIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => !element.hasAttribute("aria-hidden"));
}

/**
 * 阅读器顶部工具条（T9.8–T9.13 / T10.1 / M15.4 / M35.2）
 *
 * - 当前页滚动进度条；85% + 1.5s 标记已浏览
 * - xl+ 主动作只留：目录、搜索、书签、更多
 * - 「更多」面板全断点可用：字号、禅模式、隐藏提示、重做、快捷键说明
 * - 不再在工具条重复 compact 学习状态与本页百分比
 * - 面板有 Tab 焦点锁与焦点恢复
 * - 键盘：←/→ 翻页、z 禅模式、+/- 字号、Esc 退出禅/批注/搜索
 */
export function ReaderToolbar({
  tutorialKey,
  tutorialTitle,
  basePath,
  pageId,
  interactiveBlocks,
  prevPageId,
  nextPageId,
  index,
  chapterBadges = {},
  compactOutline = false,
}: {
  tutorialKey: string;
  /** 工具栏左侧目录行使用；不参与任何学习记录。 */
  tutorialTitle: string;
  basePath: string;
  pageId: string;
  interactiveBlocks: TutorialLearningBlock[];
  prevPageId: string | null;
  nextPageId: string | null;
  index: TutorialIndex;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  /** 仅 shenlun-fangfa：1024–1279 用抽屉目录，工具栏折叠按钮让位。 */
  compactOutline?: boolean;
}) {
  const router = useRouter();
  const { ready, progress, setLastPage, markPageRead, toggleBookmark, clearAnswers } =
    useTutorialProgress();
  const { hideQuestionHints, setHideQuestionHints } = useReaderUiPreferences();
  const [scrollPercent, setScrollPercent] = useState(0);
  const [fontScale, setFontScale] = useState<number>(1);
  const [uiReady, setUiReady] = useState(false);
  const [outlineCollapsed, setOutlineCollapsed] = useState(false);
  const [outlineReady, setOutlineReady] = useState(false);
  const [zen, setZen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [redoConfirmOpen, setRedoConfirmOpen] = useState(false);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);
  const morePanelRef = useRef<HTMLDivElement | null>(null);
  const redoConfirmRef = useRef<HTMLButtonElement | null>(null);
  const questionBlockIds = interactiveBlocks.map((block) => block.id);
  const isMethodSelfTest = tutorialKey === "shenlun-fangfa";
  const redoLabel = isMethodSelfTest ? "重做本页自测" : "重做本页题目";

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

  useEffect(() => {
    setMoreOpen(false);
    setRedoConfirmOpen(false);
  }, [pageId]);

  useEffect(() => {
    if (!moreOpen) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : moreTriggerRef.current;
    const panel = morePanelRef.current;
    focusablesIn(panel)[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMoreOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusablesIn(panel);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      (moreTriggerRef.current ?? previous)?.focus();
    };
  }, [moreOpen]);

  useEffect(() => {
    if (redoConfirmOpen) redoConfirmRef.current?.focus();
  }, [redoConfirmOpen]);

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
      // 搜索弹窗 / 原稿查看器 / 更多面板打开时，阅读器不抢 ←/→ 等全局键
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

  const bookmarked = progress.bookmarks.includes(pageId);
  const pageNumber =
    index.outlinePages.findIndex((page) => page.id === pageId) + 1;
  const folio = `${tutorialTitle} · 第 ${
    pageNumber > 0 ? pageNumber : "—"
  } / ${index.totalOutlinePages} 页`;
  const shortFolio = `${tutorialCourseCode(tutorialKey)} · ${
    pageNumber > 0 ? pageNumber : "—"
  }/${index.totalOutlinePages}`;
  const scalePercent = Math.round(fontScale * 100);
  const canDecrease = fontScale > FONT_SCALES[0];
  const canIncrease = fontScale < FONT_SCALES[FONT_SCALES.length - 1];
  const answeredCount = questionBlockIds.filter(
    (blockId) => blockId in progress.answers,
  ).length;
  const draftCount = questionBlockIds.filter(
    (blockId) => blockId in progress.drafts,
  ).length;
  const canRedo =
    questionBlockIds.length > 0 && (answeredCount > 0 || draftCount > 0);

  const closeRedoConfirm = () => {
    setRedoConfirmOpen(false);
    window.requestAnimationFrame(() => {
      moreTriggerRef.current?.focus();
    });
  };

  const confirmRedo = () => {
    clearAnswers(questionBlockIds);
    setRedoConfirmOpen(false);
    window.requestAnimationFrame(() => {
      moreTriggerRef.current?.focus();
    });
  };

  return (
    <div
      data-reader-toolbar
      className="sticky top-16 z-20 rounded-card border border-line bg-canvas px-2 py-2 sm:px-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="catalog-no min-w-0 truncate text-2xs" title={folio}>
          <span className="sm:hidden">{shortFolio}</span>
          <span className="hidden sm:inline">{folio}</span>
        </p>
        <div
          data-toolbar-actions
          className="flex shrink-0 items-center gap-1"
        >
          <MobileOutlineDrawer
            index={index}
            currentPageId={pageId}
            basePath={basePath}
            chapterBadges={chapterBadges}
            compactOutline={compactOutline}
          />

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
                "hidden items-center gap-1 rounded-control border px-2 py-1 text-xs",
                compactOutline ? "xl:inline-flex" : "lg:inline-flex",
                outlineCollapsed
                  ? "border-mark/40 bg-mark-soft text-mark"
                  : "border-line text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <ListTree className="size-3" aria-hidden />
              <span className="hidden xl:inline">目录</span>
            </button>
          )}

          <TutorialSearch tutorialKey={tutorialKey} />
          <CheatsheetDrawer tutorialKey={tutorialKey} />

          <button
            type="button"
            onClick={() => toggleBookmark(pageId)}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? "取消书签" : "加入书签"}
            title={bookmarked ? "取消书签" : "加入书签"}
            className={cn(
              "inline-flex size-11 items-center justify-center gap-1 rounded-control border text-xs xl:size-auto xl:px-2 xl:py-1",
              bookmarked
                ? "border-warning/40 bg-warning/10 text-warning"
                : "border-line text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Star
              className={cn("size-3.5", bookmarked ? "fill-warning" : "")}
              aria-hidden
            />
            <span className="hidden xl:inline">
              {bookmarked ? "已书签" : "书签"}
            </span>
          </button>

          <button
            ref={moreTriggerRef}
            type="button"
            data-more-trigger
            onClick={() => setMoreOpen((value) => !value)}
            aria-expanded={moreOpen}
            aria-controls="tutorial-more-panel"
            aria-label="更多阅读设置"
            title="更多阅读设置"
            className={cn(
              "inline-flex size-11 items-center justify-center gap-1 rounded-control border text-muted hover:bg-surface-2 hover:text-ink xl:size-auto xl:px-2 xl:py-1",
              moreOpen
                ? "border-mark/40 bg-mark-soft text-mark"
                : "border-line",
            )}
          >
            <MoreHorizontal className="size-4" aria-hidden />
            <span className="hidden xl:inline">更多</span>
          </button>
        </div>
      </div>

      {redoConfirmOpen ? (
        <div
          role="alertdialog"
          aria-label={`确认${redoLabel}`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              closeRedoConfirm();
            }
          }}
          className="mt-2 rounded-control border border-line bg-surface-2 p-2.5"
        >
          <p className="text-xs leading-5 text-muted">
            只清空本页当前作答与草稿；历史答题、笔记、收藏和批注都会保留。
            {answeredCount > 0
              ? ` 当前有 ${answeredCount} 道已答。`
              : " 当前没有已提交答案。"}
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={closeRedoConfirm}
              className="rounded-[2px] px-2 py-1 text-xs text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              ref={redoConfirmRef}
              type="button"
              onClick={confirmRedo}
              className="rounded-[2px] border border-negative/40 bg-negative/10 px-2 py-1 text-xs text-negative"
            >
              确认重做
            </button>
          </div>
        </div>
      ) : null}

      {moreOpen
        ? createPortal(
            <div data-more-overlay className="fixed inset-0 z-[55]">
              <div
                aria-hidden
                onClick={() => setMoreOpen(false)}
                className="absolute inset-0 bg-black/50"
              />
              <div
                ref={morePanelRef}
                id="tutorial-more-panel"
                role="dialog"
                aria-modal="true"
                aria-label="更多阅读设置"
                className="absolute inset-x-2 top-20 max-h-[70vh] overflow-y-auto rounded-card border border-line bg-canvas p-3 xl:inset-x-auto xl:right-4 xl:w-[22rem]"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-ink">更多阅读设置</p>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    aria-label="关闭更多设置"
                    className="inline-flex size-11 items-center justify-center rounded-control text-muted hover:bg-surface-2 hover:text-ink"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">正文字号</span>
                    <div
                      className="inline-flex items-center rounded-control border border-line text-xs text-muted"
                      aria-label="正文字号"
                    >
                      <button
                        type="button"
                        onClick={() => stepFont(-1)}
                        disabled={!canDecrease}
                        aria-label="缩小字号"
                        className="inline-flex size-11 items-center justify-center rounded-l-[5px] hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="size-3.5" aria-hidden />
                      </button>
                      <span className="min-w-10 text-center num text-subtle">
                        {scalePercent}%
                      </span>
                      <button
                        type="button"
                        onClick={() => stepFont(1)}
                        disabled={!canIncrease}
                        aria-label="放大字号"
                        className="inline-flex size-11 items-center justify-center rounded-r-[5px] hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setZen((value) => !value)}
                    aria-pressed={zen}
                    className={cn(
                      "flex w-full items-center justify-between rounded-control border px-3 py-2 text-xs",
                      zen
                        ? "border-mark/40 bg-mark-soft text-mark"
                        : "border-line text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <span>禅模式</span>
                    {zen ? (
                      <Minimize2 className="size-4" aria-hidden />
                    ) : (
                      <Maximize2 className="size-4" aria-hidden />
                    )}
                  </button>

                  <button
                    type="button"
                    data-hide-hints-toggle
                    onClick={() => setHideQuestionHints(!hideQuestionHints)}
                    aria-pressed={hideQuestionHints}
                    aria-label="隐藏题目提示"
                    title="开启后，未提交的题卡隐藏标题提示；提交后恢复"
                    className={cn(
                      "flex w-full items-center justify-between rounded-control border px-3 py-2 text-xs",
                      hideQuestionHints
                        ? "border-mark/40 bg-mark-soft text-mark"
                        : "border-line text-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <span>隐藏题目提示</span>
                    {hideQuestionHints ? (
                      <EyeOff className="size-4" aria-hidden />
                    ) : (
                      <Eye className="size-4" aria-hidden />
                    )}
                  </button>
                  <p className="text-2xs leading-5 text-subtle">
                    开启后，未提交的题卡隐藏标题提示；提交后恢复。可单题点「显示提示」临时展开。
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      setRedoConfirmOpen(true);
                    }}
                    disabled={!canRedo}
                    className="flex w-full items-center justify-between rounded-control border border-line px-3 py-2 text-xs text-muted hover:bg-surface-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>{redoLabel}</span>
                    <RotateCcw className="size-4" aria-hidden />
                  </button>
                  <p className="text-2xs leading-5 text-subtle">
                    重做只清当前作答与草稿；历史答题、笔记、收藏和批注保留。
                  </p>

                  <div className="border-t border-line pt-2">
                    <p className="text-xs font-semibold text-ink">键盘快捷键</p>
                    <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-2xs text-subtle">
                      <div className="flex items-center justify-between gap-2">
                        <dt>显示/隐藏目录</dt>
                        <dd>
                          <kbd className="rounded border border-line bg-surface-2 px-1">
                            o
                          </kbd>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt>禅模式</dt>
                        <dd>
                          <kbd className="rounded border border-line bg-surface-2 px-1">
                            z
                          </kbd>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt>放大/缩小字号</dt>
                        <dd>
                          <kbd className="rounded border border-line bg-surface-2 px-1">
                            + / −
                          </kbd>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt>上一页/下一页</dt>
                        <dd>
                          <kbd className="rounded border border-line bg-surface-2 px-1">
                            ← / →
                          </kbd>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt>关闭面板/退出禅</dt>
                        <dd>
                          <kbd className="rounded border border-line bg-surface-2 px-1">
                            Esc
                          </kbd>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      <div
        className="mt-1.5 h-0.5 overflow-hidden rounded-full bg-surface-2"
        role="progressbar"
        aria-label="本页阅读进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={scrollPercent}
      >
        <div
          className="h-full bg-mark transition-[width] duration-150 motion-reduce:transition-none"
          style={{ width: `${scrollPercent}%` }}
        />
      </div>
    </div>
  );
}
