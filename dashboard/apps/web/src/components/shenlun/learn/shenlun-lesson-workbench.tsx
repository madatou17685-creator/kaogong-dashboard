"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  CircleDot,
  Grid3X3,
  ListTree,
  Menu,
  MoreHorizontal,
  Sparkles,
  StickyNote,
} from "lucide-react";
import type { LessonStatus, ShenlunQuestionStage } from "@kg/db";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type { ShenlunArsenalCard } from "@kg/tutorial/shenlun-arsenal";
import type { ShenlunCheatsheetTab } from "@kg/tutorial/shenlun-method";
import type {
  ShenlunLesson,
  ShenlunTrack,
} from "@kg/tutorial/shenlun-curriculum";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import {
  ShenlunCheatsheetDrawer,
  ShenlunNotesDrawer,
  ShenlunOutlineDrawer,
  type ShenlunDrawerTab,
  type ShenlunOutlineTrackGroup,
} from "@/components/shenlun/learn/shenlun-lesson-drawers";
import { ShenlunGuidedWalkthrough } from "@/components/shenlun/learn/shenlun-guided-walkthrough";
import type {
  GuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { ShenlunTeachRenderer } from "@/components/shenlun/learn/shenlun-teach-renderer";
import {
  shenlunPaperProvinceDisplay,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";
import "@/components/shenlun/learn/shenlun-learn.css";

export type ShenlunWorkbenchTab = "study" | "practice" | "bank";

const SHENLUN_COURSE_KEY = "shenlun-method";
const SCALE_STEPS = [0.95, 1, 1.1, 1.2] as const;

const STAGE_BADGE: Record<
  ShenlunQuestionStage,
  { label: string; cls: string }
> = {
  "not-started": {
    label: "未练",
    cls: "border-line bg-surface-2 text-subtle",
  },
  drafting: {
    label: "有草稿",
    cls: "border-warning/40 bg-warning/10 text-warning",
  },
  reviewing: {
    label: "待快评",
    cls: "border-accent/40 bg-accent/10 text-accent",
  },
  "needs-revision": {
    label: "待二稿精修",
    cls: "border-negative/40 bg-negative/10 text-negative",
  },
  reviewed: {
    label: "已复盘",
    cls: "border-positive/40 bg-positive/10 text-positive",
  },
  revised: {
    label: "已二稿精修",
    cls: "border-line-strong bg-riso-butter text-riso-ink font-bold",
  },
};

function StatusPill({ status }: { status: LessonStatus }) {
  if (status === "mastered") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
        <CheckCircle2 className="size-3 shrink-0" aria-hidden />
        已过关
      </span>
    );
  }
  if (status === "methods_read") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
        <CircleDot className="size-3 shrink-0" aria-hidden />
        已学方法
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-[1.5px] border-line bg-surface-2 px-2.5 py-0.5 text-2xs font-medium text-subtle">
      <Circle className="size-3 shrink-0" aria-hidden />
      未开始
    </span>
  );
}

export function ShenlunLessonWorkbench({
  lesson,
  track,
  prevLesson,
  nextLesson,
  outlineTracks,
  cheatsheetTabs,
  linkedArsenalCards,
  workedExamples,
  defaultWorkedExampleIndex,
  initialOutlineDrafts = {},
  guidedData,
  guidedUnifiedQuestion = null,
  initialGuidedDraft,
  initialGuidedCompleted,
  practiceQuestions,
  questionStages,
  methodModelKeys,
  initialStatus,
  initialBookmarked,
  initialNoteText,
  initialTab = "study",
  blueprintBadge,
}: {
  lesson: ShenlunLesson;
  track: ShenlunTrack;
  prevLesson: { slug: string; title: string } | null;
  nextLesson: { slug: string; title: string } | null;
  outlineTracks: readonly ShenlunOutlineTrackGroup[];
  cheatsheetTabs: readonly ShenlunCheatsheetTab[];
  linkedArsenalCards: readonly ShenlunArsenalCard[];
  workedExamples: readonly WorkedExampleLoadedItem[];
  defaultWorkedExampleIndex: number;
  initialOutlineDrafts?: Readonly<Record<string, SavedEssayOutlineDraft>>;
  guidedData: GuidedExampleData | null;
  guidedUnifiedQuestion?: ShenlunUnifiedQuestionProjection | null;
  initialGuidedDraft: string;
  initialGuidedCompleted: boolean;
  practiceQuestions: readonly ShenlunBankManifest["questions"][number][];
  questionStages: Readonly<Record<string, ShenlunQuestionStage>>;
  methodModelKeys: readonly string[];
  initialStatus: LessonStatus;
  initialBookmarked: boolean;
  initialNoteText: string;
  initialTab?: ShenlunWorkbenchTab;
  blueprintBadge: "core" | "high-freq" | "extended";
}) {
  const { openMobileNav } = useAppShell();
  const [tab, setTab] = useState<ShenlunWorkbenchTab>(initialTab);
  const [status, setStatus] = useState<LessonStatus>(initialStatus);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [noteText, setNoteText] = useState(initialNoteText);
  const [guidedDone, setGuidedDone] = useState(initialGuidedCompleted);
  const [drawer, setDrawer] = useState<ShenlunDrawerTab>(null);
  const [scaleIdx, setScaleIdx] = useState(1);
  const [moreOpen, setMoreOpen] = useState(false);

  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const studyBottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const modelKeySet = useMemo(() => new Set(methodModelKeys), [methodModelKeys]);

  const [prevSlug, setPrevSlug] = useState(lesson.slug);
  if (prevSlug !== lesson.slug) {
    setPrevSlug(lesson.slug);
    setTab(initialTab);
    setStatus(initialStatus);
    setBookmarked(initialBookmarked);
    setNoteText(initialNoteText);
    setGuidedDone(initialGuidedCompleted);
    setDrawer(null);
  }

  useEffect(() => {
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "visit",
        courseKey: SHENLUN_COURSE_KEY,
        lessonId: lesson.slug,
      }),
    }).catch(() => {});
  }, [lesson.slug]);

  const persistLessonStatus = useCallback(
    (nextStatus: LessonStatus, allowDowngrade = false) => {
      setStatus((cur) => {
        if (!allowDowngrade && cur === "mastered" && nextStatus !== "mastered") {
          return cur;
        }
        return nextStatus;
      });
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "lesson-status",
          courseKey: SHENLUN_COURSE_KEY,
          lessonId: lesson.slug,
          status: nextStatus,
          readPercent: 100,
          allowDowngrade,
        }),
      }).catch(() => {});
    },
    [lesson.slug],
  );

  useEffect(() => {
    if (tab !== "study" || status !== "unstarted") return;
    const node = studyBottomSentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          persistLessonStatus("methods_read");
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [persistLessonStatus, status, tab]);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node)
      ) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [moreOpen]);

  const switchTab = useCallback((nextTab: ShenlunWorkbenchTab) => {
    setTab(nextTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextTab === "study") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", nextTab);
      }
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
      window.scrollTo({ top: 0 });
    }
  }, []);

  const handleGoToPracticeFromStudy = useCallback(() => {
    if (status === "unstarted") {
      persistLessonStatus("methods_read");
    }
    switchTab("practice");
  }, [persistLessonStatus, status, switchTab]);

  const handleToggleBookmark = () => {
    setBookmarked((b) => !b);
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "bookmark",
        courseKey: SHENLUN_COURSE_KEY,
        lessonId: lesson.slug,
      }),
    }).catch(() => {});
  };

  const handleGuidedCompleted = useCallback(() => {
    setGuidedDone(true);
    persistLessonStatus("mastered");
  }, [persistLessonStatus]);

  const practicedBankCount = practiceQuestions.filter((q) => {
    const st = questionStages[q.questionKey];
    return st !== undefined && st !== "not-started";
  }).length;
  const scale = SCALE_STEPS[scaleIdx] ?? 1;
  const hasNote = noteText.trim().length > 0;
  const isWideWorkspaceTab = tab === "study" || tab === "practice";

  return (
    <div
      className="shenlun-workbench tutorial-workbench space-y-5"
      style={{ ["--wb-scale" as string]: String(scale) }}
    >
      {/* ── 沉浸单行合并顶栏（54px） ─────────── */}
      <header className="sticky top-0 z-30 -mx-4 flex h-[54px] items-center justify-between gap-2 border-b border-line-sheet bg-canvas px-3 lg:-mx-10 lg:px-10">
        {/* 左区 */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={openMobileNav}
            aria-label="打开主导航"
            className="riso-tool tap-expand inline-flex size-8 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <Link
            href="/shenlun"
            aria-label="返回申论题型精学"
            className="riso-tool tap-expand inline-flex h-8 shrink-0 items-center justify-center gap-1 px-2.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            <span className="hidden md:inline">题型精学</span>
          </Link>

          <span
            title={lesson.title}
            className="hidden max-w-[190px] truncate text-xs font-semibold text-ink 2xl:inline"
          >
            {lesson.code} · {lesson.shortTitle}
          </span>

          <span className="hidden shrink-0 sm:inline-flex">
            {status === "unstarted" ? (
              <button
                type="button"
                onClick={() => persistLessonStatus("methods_read")}
                title="点击标记本讲为已学方法"
                className="tap-compact inline-flex items-center rounded-full"
              >
                <StatusPill status={status} />
              </button>
            ) : (
              <StatusPill status={status} />
            )}
          </span>
        </div>

        {/* 中区：三段阶梯开关（1·学方法 → 2·例题带练 → 3·真题实战） */}
        <div
          role="tablist"
          aria-label="申论课节三阶段切换"
          className="inline-flex shrink-0 items-center rounded-full border-[1.5px] border-line-strong bg-surface-2 p-0.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "study"}
            onClick={() => switchTab("study")}
            className={cn(
              "tap-compact inline-flex h-7 items-center justify-center whitespace-nowrap rounded-full px-2.5 transition-colors sm:px-3",
              tab === "study"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "font-medium text-muted hover:text-ink",
            )}
          >
            1 · 学方法
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "practice"}
            onClick={() => switchTab("practice")}
            className={cn(
              "tap-compact inline-flex h-7 items-center justify-center whitespace-nowrap rounded-full px-2.5 transition-colors sm:px-3",
              tab === "practice"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "font-medium text-muted hover:text-ink",
            )}
          >
            2 · 例题带练
            {guidedDone ? (
              <CheckCircle2
                className="ml-1 hidden size-3.5 text-positive sm:inline"
                aria-label="已完成带练"
              />
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bank"}
            onClick={() => switchTab("bank")}
            className={cn(
              "tap-compact inline-flex h-7 items-center justify-center whitespace-nowrap rounded-full px-2.5 transition-colors sm:px-3",
              tab === "bank"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "font-medium text-muted hover:text-ink",
            )}
          >
            3 · 真题实战
            <span className="ml-1 hidden font-mono text-2xs num opacity-80 sm:inline">
              ({practicedBankCount}/{practiceQuestions.length})
            </span>
          </button>
        </div>

        {/* 右区：高频工具抽屉 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawer("outline")}
            aria-label="打开课程目录"
            title="6 篇 15 讲目录"
            className="riso-tool tap-expand inline-flex h-8 min-w-8 items-center justify-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
          >
            <ListTree className="size-3.5 shrink-0" aria-hidden />
            <span className="hidden xl:inline">目录</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawer("cheatsheet")}
            aria-label="打开速查口诀卡"
            title="速查口诀与武器卡"
            className="riso-tool tap-expand hidden h-8 min-w-8 items-center justify-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink md:inline-flex"
          >
            <Sparkles className="size-3.5 shrink-0" aria-hidden />
            <span className="hidden lg:inline">口诀速查</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawer("notes")}
            aria-label="打开本讲笔记"
            title="本讲笔记"
            className="riso-tool tap-expand hidden h-8 min-w-8 items-center justify-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink md:inline-flex"
          >
            <StickyNote className="size-3.5 shrink-0" aria-hidden />
            <span className="hidden xl:inline">笔记</span>
            {hasNote ? (
              <span className="size-2 rounded-full bg-accent" aria-hidden />
            ) : null}
          </button>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? "取消收藏本讲" : "收藏本讲"}
            title={bookmarked ? "取消书签" : "收藏本讲"}
            className={cn(
              "riso-tool tap-expand hidden size-8 items-center justify-center md:inline-flex",
              bookmarked
                ? "border-line-strong bg-riso-butter text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <Bookmark
              className={cn("size-3.5", bookmarked && "fill-current")}
              aria-hidden
            />
          </button>

          <button
            type="button"
            onClick={() => setScaleIdx((i) => (i + 1) % SCALE_STEPS.length)}
            aria-label={`切换阅读字号，当前 ${Math.round(scale * 100)}%`}
            title="切换正文与材料阅读字号"
            className="riso-tool tap-expand hidden h-8 shrink-0 items-center justify-center px-2 font-mono text-2xs font-semibold num text-ink hover:bg-surface-2 md:inline-flex"
          >
            A {Math.round(scale * 100)}%
          </button>

          <div className="hidden sm:inline-flex">
            <ThemeToggle />
          </div>

          <div ref={moreMenuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              aria-label="更多课节工具"
              className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-ink hover:bg-riso-butter"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </button>
            {moreOpen ? (
              <div
                role="menu"
                className="riso-card absolute right-0 top-full z-40 mt-2 w-48 space-y-1 p-2"
              >
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-2xs text-subtle">主题</span>
                  <ThemeToggle />
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    setScaleIdx((i) => (i + 1) % SCALE_STEPS.length)
                  }
                  className="tap-control flex w-full items-center justify-between gap-2 rounded-control px-2.5 py-2 text-xs text-ink hover:bg-surface-2"
                >
                  <span>阅读字号</span>
                  <span className="num font-mono text-2xs font-bold text-mark">
                    A {Math.round(scale * 100)}%
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    setDrawer("cheatsheet");
                  }}
                  className="tap-control flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs text-ink hover:bg-surface-2"
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  速查口诀卡
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    setDrawer("notes");
                  }}
                  className="tap-control flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs text-ink hover:bg-surface-2"
                >
                  <StickyNote className="size-3.5" aria-hidden />
                  本讲笔记{hasNote ? "（已有）" : ""}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleToggleBookmark();
                    setMoreOpen(false);
                  }}
                  className="tap-control flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs text-ink hover:bg-surface-2"
                >
                  <Bookmark
                    className={cn("size-3.5", bookmarked && "fill-current")}
                    aria-hidden
                  />
                  {bookmarked ? "取消收藏" : "收藏本讲"}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* ── 课节标题锚点 ──────────────────────────────────────────── */}
      <div
        className={cn(
          "mx-auto space-y-1.5 border-b border-line pb-3.5",
          isWideWorkspaceTab ? "max-w-[1360px]" : "max-w-[840px]",
        )}
      >
        <div className="flex flex-wrap items-center gap-2 text-2xs">
          <span className="font-mono font-bold text-mark">
            {track.ordinal} · {track.title}
          </span>
          <span className="text-subtle">·</span>
          <span className="num text-subtle">
            第 {lesson.code} 讲 · 预计 {lesson.durationMin} 分钟
          </span>
          {blueprintBadge === "high-freq" ? (
            <span className="rounded-full border border-line-strong/30 bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
              本省高频
            </span>
          ) : blueprintBadge === "extended" ? (
            <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-subtle">
              拓展选学
            </span>
          ) : null}
        </div>
        <h1 className="font-display text-2xl font-bold leading-tight text-ink">
          {lesson.title}
        </h1>
        <p className="text-sm text-muted">{lesson.subtitle}</p>
      </div>

      {/* ── 主工作区：1·学方法（宽屏双栏示范） / 2·例题带练（全新真题半脱手） / 3·真题实战 ─────── */}
      {tab === "study" ? (
        <div className="mx-auto max-w-[1360px] space-y-6">
          <ShenlunTeachRenderer
            lesson={lesson}
            workedExamples={workedExamples}
            defaultExampleIndex={defaultWorkedExampleIndex}
            initialOutlineDrafts={initialOutlineDrafts}
            onGoToPractice={handleGoToPracticeFromStudy}
          />
          <div
            ref={studyBottomSentinelRef}
            className="h-px w-full"
            aria-hidden
          />

          <section className="riso-card-active p-5 text-today-ink">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-today-ink">
                  示范真题的 4 步拆解看清了？换一道全新真题，轮到你亲手划线与成稿！
                </p>
                <p className="text-2xs text-today-muted">
                  零选择题干扰：纯白原文自由划线找点 → 25 格/纸笔写稿 → 实时体检 + 同屏对照 + 外部 AI 精批闭环
                </p>
              </div>
              <button
                type="button"
                onClick={handleGoToPracticeFromStudy}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                <BookOpenCheck className="size-3.5" aria-hidden />
                进入 2 · 新真题例题带练
                <ArrowRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </section>
        </div>
      ) : tab === "practice" ? (
        <div className="mx-auto max-w-[1360px]">
          {guidedData ? (
            <ShenlunGuidedWalkthrough
              courseKey={SHENLUN_COURSE_KEY}
              lessonSlug={lesson.slug}
              config={lesson.guidedExample}
              data={guidedData}
              unifiedQuestion={guidedUnifiedQuestion}
              initialDraft={initialGuidedDraft}
              initialCompleted={guidedDone}
              onCompleted={handleGuidedCompleted}
              onGoToBank={() => switchTab("bank")}
            />
          ) : (
            <div className="riso-sheet p-6 text-sm text-muted">
              本讲例题数据尚未就绪，请先构建申论题库与方法模型。
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-[840px] space-y-5">
          <section className="riso-sheet space-y-2 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-ink">
                本讲脱手真题实战（{practicedBankCount}/{practiceQuestions.length}{" "}
                题已练）
              </h2>
              <Link
                href={
                  track.practiceTypeFilter === "all"
                    ? "/shenlun/practice?view=questions"
                    : `/shenlun/practice?view=questions&type=${encodeURIComponent(track.practiceTypeFilter)}`
                }
                className="text-xs font-semibold text-mark hover:underline"
              >
                查看本类全部真题 →
              </Link>
            </div>
            <p className="text-xs leading-6 text-muted">
              以下真题已与「1 · 示范真题」「2 · 例题带练」严格三题分离，并按你的主考省份置顶排序：进考场限时写出初稿 → 10 秒快评标错因 → 红笔二稿看 Diff。
            </p>
          </section>

          <div className="space-y-3">
            {practiceQuestions.map((q) => {
              const qid = q.questionKey.split("/")[1] ?? "q1";
              const st: ShenlunQuestionStage =
                questionStages[q.questionKey] ?? "not-started";
              const badge = STAGE_BADGE[st];
              const hasModel = modelKeySet.has(q.questionKey);
              return (
                <Link
                  key={q.questionKey}
                  href={`/shenlun/q/${q.paperId}/${qid}?returnTo=${encodeURIComponent(`/shenlun/learn/${lesson.slug}?tab=bank`)}`}
                  className="riso-sheet group flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-line-strong hover:bg-surface-2/60"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-2xs">
                      <span className="num font-mono font-bold text-ink">
                        {q.year}{" "}
                        {shenlunPaperProvinceDisplay(q.province, q.paperId)}
                      </span>
                      <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-muted">
                        {q.questionType}
                      </span>
                      {hasModel ? (
                        <span className="rounded-full border border-mark/30 bg-mark/10 px-2 py-0.5 font-medium text-mark">
                          含句级透视模型
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5",
                          badge.cls,
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-ink group-hover:text-accent">
                      {q.title}
                    </p>
                  </div>
                  <span className="riso-pill inline-flex shrink-0 items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink group-hover:bg-riso-coral">
                    <BookOpen className="size-3.5" aria-hidden />
                    {st === "not-started" ? "去考场独立实战" : "继续精修"}
                  </span>
                </Link>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface-2/60 p-4 text-xs">
            <span className="text-muted">
              想进一步练规范表达默写、段落压字或速查公文 5 档格纸？
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/shenlun/arsenal?view=gongwen"
                className="inline-flex items-center gap-1 font-semibold text-mark hover:underline"
              >
                <Grid3X3 className="size-3.5" aria-hidden />
                公文 5 档格纸图鉴
              </Link>
              <Link
                href="/shenlun/arsenal?mode=flashcard"
                className="font-bold text-accent hover:underline"
              >
                规范词与压字 SRS 默写 →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ── 上一讲 / 下一讲底栏 ────────────────────────────────────── */}
      <nav
        aria-label="课节翻页导航"
        className={cn(
          "mx-auto flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4 text-xs",
          isWideWorkspaceTab ? "max-w-[1360px]" : "max-w-[840px]",
        )}
      >
        {prevLesson ? (
          <Link
            href={`/shenlun/learn/${prevLesson.slug}`}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3.5 py-2 font-medium text-ink hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一讲：{prevLesson.title}
          </Link>
        ) : (
          <span />
        )}
        {nextLesson ? (
          <Link
            href={`/shenlun/learn/${nextLesson.slug}`}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-2 font-bold text-riso-ink hover:bg-riso-coral"
          >
            下一讲：{nextLesson.title}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <Link
            href="/shenlun/practice?view=papers"
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-mint px-3.5 py-2 font-bold text-riso-ink hover:bg-riso-butter"
          >
            学完全部 15 讲 · 去整卷模考 →
          </Link>
        )}
      </nav>

      {/* ── 按需工具抽屉 ───────────────────────────────────────────── */}
      <ShenlunOutlineDrawer
        open={drawer === "outline"}
        onClose={() => setDrawer(null)}
        tracks={outlineTracks}
        currentSlug={lesson.slug}
      />
      <ShenlunCheatsheetDrawer
        open={drawer === "cheatsheet"}
        onClose={() => setDrawer(null)}
        tabs={cheatsheetTabs}
        defaultTabId={lesson.cheatsheetTabId}
        linkedCards={linkedArsenalCards}
      />
      <ShenlunNotesDrawer
        open={drawer === "notes"}
        onClose={() => setDrawer(null)}
        courseKey={SHENLUN_COURSE_KEY}
        lessonSlug={lesson.slug}
        lessonTitle={lesson.title}
        initialText={noteText}
        onSaved={setNoteText}
      />
    </div>
  );
}
