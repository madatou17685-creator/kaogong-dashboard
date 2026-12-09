"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  CircleDot,
  FileImage,
  ListTree,
  StickyNote,
  Target,
} from "lucide-react";
import type { CourseLearningSnapshot, LessonStatus } from "@kg/db";
import type { CourseManifestIR, LessonIR } from "@kg/tutorial/ir-types";
import { CheatsheetDrawer } from "@/components/tutorial/cheatsheet-drawer";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { LearningSessionProgressBridge } from "@/components/tutorial/workbench/learning-progress-bridge";
import {
  LessonNotesDrawer,
  LessonOutlineDrawer,
  SourcePagesDrawer,
  type WorkbenchDrawerTab,
} from "@/components/tutorial/workbench/lesson-drawers";
import { PracticeRunner } from "@/components/tutorial/workbench/practice-runner";
import {
  LearningSessionProvider,
  useLearningSession,
} from "@/components/tutorial/workbench/use-learning-session";
import { cn } from "@/lib/cn";
import {
  readWorkbenchScaleIdx,
  writeWorkbenchScaleIdx,
} from "@/lib/workbench-prefs";
import type { FenbiDiagnosticMetric } from "@/lib/queries/tutorial-workbench-core";

export type WorkbenchMode = "study" | "practice";

const SCALE_STEPS = [0.95, 1, 1.1, 1.2] as const;
const scaleListeners = new Set<() => void>();

function readScaleIdxSnapshot(): number {
  if (typeof window === "undefined") return 1;
  return readWorkbenchScaleIdx(SCALE_STEPS.length, 1);
}

function subscribeScaleIdx(listener: () => void): () => void {
  scaleListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      scaleListeners.delete(listener);
    };
  }
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    scaleListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function updateStoredScaleIdx(next: number): void {
  writeWorkbenchScaleIdx(next);
  for (const listener of scaleListeners) listener();
}

function StatusPill({ status }: { status: LessonStatus }) {
  if (status === "mastered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-positive/35 bg-positive-soft px-2 py-0.5 text-2xs font-medium text-positive">
        <CheckCircle2 className="size-3" aria-hidden />
        已过关
      </span>
    );
  }
  if (status === "methods_read") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-accent/35 bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent">
        <CircleDot className="size-3" aria-hidden />
        已学方法
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface-2 px-2 py-0.5 text-2xs text-subtle">
      <Circle className="size-3" aria-hidden />
      未开始
    </span>
  );
}

function SearchParamsBridge({
  onParams,
}: {
  onParams: (params: {
    tab: WorkbenchMode | null;
    q: string | null;
    sourcePage: number | null;
  }) => void;
}) {
  const sp = useSearchParams();
  const tabRaw = sp.get("tab");
  const qRaw = sp.get("q");
  const spRaw = sp.get("sourcePage");

  useEffect(() => {
    const tab: WorkbenchMode | null =
      tabRaw === "practice" ? "practice" : tabRaw === "study" ? "study" : null;
    const q = qRaw && qRaw.trim().length > 0 ? qRaw.trim() : null;
    const parsedPage = spRaw ? Number(spRaw) : NaN;
    const sourcePage =
      Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : null;
    onParams({ tab, q, sourcePage });
  }, [onParams, qRaw, spRaw, tabRaw]);

  return null;
}

function WorkbenchBody({
  manifest,
  lesson,
  prevLesson,
  nextLesson,
  lessonDiagnostics,
  courseDiagnostic,
  initialTab = "study",
  initialQuestionId = null,
  initialSourcePage = null,
  teachSlot,
}: {
  manifest: CourseManifestIR;
  lesson: LessonIR;
  prevLesson: { lessonId: string; title: string } | null;
  nextLesson: { lessonId: string; title: string } | null;
  lessonDiagnostics: FenbiDiagnosticMetric[];
  courseDiagnostic: FenbiDiagnosticMetric | null;
  initialTab?: WorkbenchMode;
  initialQuestionId?: string | null;
  initialSourcePage?: number | null;
  teachSlot: ReactNode;
}) {
  const {
    snapshot,
    syncError,
    dismissSyncError,
    recordVisit,
    setLessonStatus,
    toggleBookmark,
  } = useLearningSession();

  const [mode, setMode] = useState<WorkbenchMode>(initialTab);
  const [targetQuestionId, setTargetQuestionId] = useState<string | null>(
    initialQuestionId,
  );
  const [drawer, setDrawer] = useState<WorkbenchDrawerTab>(
    initialSourcePage !== null && lesson.sourcePages.length > 0
      ? "source"
      : null,
  );
  const [sourceTargetPage, setSourceTargetPage] = useState<number | null>(
    initialSourcePage,
  );
  const scaleIdx = useSyncExternalStore(
    subscribeScaleIdx,
    readScaleIdxSnapshot,
    () => 1,
  );
  const studyBottomSentinelRef = useRef<HTMLDivElement | null>(null);

  const lessonState = snapshot.lessons[lesson.lessonId];
  const status: LessonStatus = lessonState?.status ?? "unstarted";
  const bookmarked = lessonState?.bookmarked ?? false;

  const lessonNotesCount = useMemo(() => {
    let count =
      (snapshot.notes[`lesson:${lesson.lessonId}`]?.noteText?.trim().length ?? 0) > 0
        ? 1
        : 0;
    for (const q of lesson.practiceQuestions) {
      if ((snapshot.notes[q.id]?.noteText?.trim().length ?? 0) > 0) {
        count += 1;
      }
    }
    return count;
  }, [lesson.lessonId, lesson.practiceQuestions, snapshot.notes]);

  const lessonSyncKey = `${lesson.lessonId}:${initialSourcePage ?? ""}:${initialQuestionId ?? ""}:${initialTab}`;
  const [prevLessonSyncKey, setPrevLessonSyncKey] = useState(lessonSyncKey);
  if (prevLessonSyncKey !== lessonSyncKey) {
    setPrevLessonSyncKey(lessonSyncKey);
    setDrawer(
      initialSourcePage !== null && lesson.sourcePages.length > 0
        ? "source"
        : null,
    );
    setSourceTargetPage(initialSourcePage);
    setTargetQuestionId(initialQuestionId);
    setMode(initialTab);
  }

  useEffect(() => {
    recordVisit(lesson.lessonId);
  }, [lesson.lessonId, recordVisit]);

  const handleUrlParams = useCallback(
    (next: {
      tab: WorkbenchMode | null;
      q: string | null;
      sourcePage: number | null;
    }) => {
      if (next.tab) setMode(next.tab);
      if (next.q) {
        setTargetQuestionId(next.q);
        setMode("practice");
      }
      if (next.sourcePage !== null && lesson.sourcePages.length > 0) {
        setSourceTargetPage(next.sourcePage);
        setDrawer("source");
      }
    },
    [lesson.sourcePages.length],
  );

  // 滚到方法区底部自动标记「已学方法」
  useEffect(() => {
    if (mode !== "study" || status !== "unstarted") return;
    const node = studyBottomSentinelRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLessonStatus(lesson.lessonId, "methods_read", 100);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [lesson.lessonId, mode, setLessonStatus, status]);

  const syncModeUrl = useCallback((nextMode: WorkbenchMode) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (nextMode === "practice") {
      url.searchParams.set("tab", "practice");
    } else {
      url.searchParams.delete("tab");
      url.searchParams.delete("q");
    }
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  const openStudyTab = () => {
    setMode("study");
    syncModeUrl("study");
  };

  const openPracticeTab = () => {
    setLessonStatus(lesson.lessonId, "methods_read", 100);
    setMode("practice");
    syncModeUrl("practice");
    window.scrollTo({ top: 0 });
  };

  const handleCompletionEvaluated = useCallback(
    (latestAccuracyPct: number) => {
      if (latestAccuracyPct >= 80) {
        setLessonStatus(lesson.lessonId, "mastered", 100);
      } else {
        setLessonStatus(lesson.lessonId, "methods_read", 100);
      }
    },
    [lesson.lessonId, setLessonStatus],
  );

  const openSourcePage = useCallback((pageNumber: number) => {
    setSourceTargetPage(pageNumber);
    setDrawer("source");
  }, []);

  const primaryDiag = lessonDiagnostics[0] ?? courseDiagnostic;
  const scale = SCALE_STEPS[scaleIdx] ?? 1;

  return (
    <div
      className="tutorial-workbench space-y-6"
      style={{ ["--wb-scale" as string]: String(scale) }}
    >
      <Suspense fallback={null}>
        <SearchParamsBridge onParams={handleUrlParams} />
      </Suspense>
      {/* ── 极简单行粘性工作台顶栏 ─────────────────────────────────── */}
      <header className="sticky top-[60px] z-20 -mx-5 border-b border-line bg-canvas/95 px-5 py-2.5 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* 左：返回课程 + 课节标题 + 状态 */}
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={manifest.basePath}
              className="tap-control inline-flex shrink-0 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">{manifest.title}</span>
            </Link>
            <span
              title={lesson.title}
              className="hidden max-w-[200px] truncate text-xs font-medium text-ink md:inline xl:max-w-[280px]"
            >
              {lesson.title}
            </span>
            {status === "unstarted" ? (
              <button
                type="button"
                onClick={() => setLessonStatus(lesson.lessonId, "methods_read", 100)}
                title="点击标记本节为「已学方法」"
                className="rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <StatusPill status={status} />
              </button>
            ) : (
              <StatusPill status={status} />
            )}
          </div>

          {/* 中：学方法 ↔ 盲测练 双模开关 */}
          <div
            role="tablist"
            aria-label="学习与练习模式切换"
            className="inline-flex rounded-control border border-line bg-surface-2 p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "study"}
              onClick={openStudyTab}
              className={cn(
                "rounded-[4px] px-3 py-1 transition-colors",
                mode === "study"
                  ? "bg-surface font-medium text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              1 · 学方法
            </button>
            {lesson.practiceQuestions.length > 0 ? (
              <button
                type="button"
                role="tab"
                aria-selected={mode === "practice"}
                onClick={openPracticeTab}
                className={cn(
                  "rounded-[4px] px-3 py-1 transition-colors",
                  mode === "practice"
                    ? "bg-surface font-medium text-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                2 · 盲测练（{lesson.practiceQuestions.length}）
              </button>
            ) : null}
          </div>

          {/* 右：按需抽屉 + 工具 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDrawer("outline")}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-xs text-muted hover:text-ink"
              title="课程目录"
            >
              <ListTree className="size-3.5" aria-hidden />
              <span className="hidden xl:inline">目录</span>
            </button>

            <CheatsheetDrawer tutorialKey={manifest.courseKey} />

            {lesson.sourcePages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSourceTargetPage(lesson.sourcePages[0]?.pageNumber ?? null);
                  setDrawer("source");
                }}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-xs text-muted hover:text-ink"
                title="查看讲义原稿"
              >
                <FileImage className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">
                  原稿({lesson.sourcePages.length})
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setDrawer("notes")}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-xs text-muted hover:text-ink"
              title="本节笔记"
            >
              <StickyNote className="size-3.5" aria-hidden />
              <span className="hidden xl:inline">笔记</span>
              {lessonNotesCount > 0 ? (
                <span className="rounded-full bg-accent/15 px-1.5 py-px font-mono text-2xs font-semibold num text-accent">
                  {lessonNotesCount}
                </span>
              ) : null}
            </button>

            <TutorialSearch
              tutorialKey={manifest.courseKey}
              defaultScope="current"
            />

            <button
              type="button"
              onClick={() => toggleBookmark(lesson.lessonId)}
              aria-pressed={bookmarked}
              title={bookmarked ? "取消书签" : "收藏本节"}
              className={cn(
                "rounded-control border px-2 py-1 text-xs",
                bookmarked
                  ? "border-mark/50 bg-mark-soft text-mark"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Bookmark
                className={cn("size-3.5", bookmarked && "fill-mark")}
                aria-hidden
              />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = (scaleIdx + 1) % SCALE_STEPS.length;
                updateStoredScaleIdx(next);
              }}
              title="切换正文阅读字号"
              className="hidden rounded-control border border-line bg-surface px-2 py-1 font-mono text-2xs text-muted hover:text-ink sm:inline-flex"
            >
              A {Math.round(scale * 100)}%
            </button>
          </div>
        </div>
      </header>

      {syncError ? (
        <div className="flex items-center justify-between gap-2 rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2 text-xs text-negative">
          <span>{syncError}</span>
          <button
            type="button"
            onClick={dismissSyncError}
            className="underline"
          >
            关闭
          </button>
        </div>
      ) : null}

      {/* ── 标题与单一精简考情锚点 ─────────────────────────────────── */}
      <div className="mx-auto max-w-[840px] space-y-2 border-b border-line pb-4">
        {lesson.chapterTitle ? (
          <p className="text-2xs text-subtle">{lesson.chapterTitle}</p>
        ) : null}
        <h1 className="font-display text-2xl leading-tight text-ink">
          {lesson.title}
        </h1>
        {lesson.subtitle ? (
          <p className="text-sm text-muted">{lesson.subtitle}</p>
        ) : null}

        {primaryDiag && primaryDiag.n !== null && primaryDiag.n > 0 ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 font-mono text-2xs num text-muted">
            <span className="inline-flex items-center gap-1 text-accent">
              <Target className="size-3" aria-hidden />
              考情对接：{primaryDiag.label}
            </span>
            <span>
              粉笔正确率 {primaryDiag.accuracyPct?.toFixed(1)}% / 目标{" "}
              {primaryDiag.targetPct?.toFixed(0)}%
            </span>
            <span>样本 n {primaryDiag.n}</span>
            {(primaryDiag.gapPt ?? 0) > 0 ? (
              <span className="text-negative">
                缺口 {primaryDiag.gapPt?.toFixed(1)}pt
              </span>
            ) : (
              <span className="text-positive">已达目标</span>
            )}
          </p>
        ) : null}
      </div>

      {/* ── 主工作区：学方法（服务端 RSC 槽） vs 盲测练 ──────────────── */}
      {mode === "study" ? (
        <div className="mx-auto max-w-[760px] space-y-8">
          <div className="workbench-prose">{teachSlot}</div>
          <div ref={studyBottomSentinelRef} className="h-px w-full" aria-hidden />

          {/* 学完方法收口引导 */}
          <section className="rounded-card border border-accent/35 bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-ink">
                  {lesson.practiceQuestions.length > 0
                    ? `方法看完后立刻检验（${lesson.practiceQuestions.length} 题盲测，提交前隐藏解法标签）`
                    : "本讲为方法导学页，可直接标记过关并进入下一讲"}
                </p>
                <p className="mt-1 text-2xs text-muted">
                  作答记录与 3/7/14 天遗忘调度自动保存至本机 learning.db
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {manifest.capabilities.externalDrillHref ? (
                  <Link
                    href={manifest.capabilities.externalDrillHref}
                    className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs text-accent hover:border-accent/50"
                  >
                    {manifest.capabilities.externalDrillLabel ?? "专项练"} →
                  </Link>
                ) : null}

                {lesson.practiceQuestions.length > 0 ? (
                  <button
                    type="button"
                    onClick={openPracticeTab}
                    className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-strong"
                  >
                    <BookOpenCheck className="size-3.5" aria-hidden />
                    看懂了，进入盲测练（{lesson.practiceQuestions.length} 题）
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setLessonStatus(lesson.lessonId, "mastered", 100)
                    }
                    className="inline-flex items-center gap-1.5 rounded-control bg-positive px-4 py-2 text-xs font-medium text-accent-ink hover:opacity-90"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    {status === "mastered" ? "本讲已过关 ✓" : "标记本讲已过关"}
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div
          className={
            lesson.practiceGroups.some((g) => Boolean(g.materialGroupId))
              ? "mx-auto max-w-[1200px]"
              : "mx-auto max-w-[840px]"
          }
        >
          <PracticeRunner
            courseKey={manifest.courseKey}
            lessonId={lesson.lessonId}
            basePath={manifest.basePath}
            questions={lesson.practiceQuestions}
            groups={lesson.practiceGroups}
            hasFiveOptionExt={manifest.capabilities.hasFiveOptionExt}
            targetQuestionId={targetQuestionId}
            nextLesson={nextLesson}
            onOpenSourcePage={
              lesson.sourcePages.length > 0 ? openSourcePage : undefined
            }
            onCompletionEvaluated={handleCompletionEvaluated}
          />
        </div>
      )}

      {/* ── 上一讲 / 下一讲底栏 ────────────────────────────────────── */}
      <nav
        aria-label="课节翻页导航"
        className="mx-auto flex max-w-[840px] flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs"
      >
        {prevLesson ? (
          <Link
            href={`${manifest.basePath}/${prevLesson.lessonId}`}
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一讲：{prevLesson.title}
          </Link>
        ) : (
          <span />
        )}

        {nextLesson ? (
          <Link
            href={`${manifest.basePath}/${nextLesson.lessonId}`}
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-ink hover:border-accent/60 hover:text-accent"
          >
            下一讲：{nextLesson.title}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <Link
            href={manifest.basePath}
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-ink hover:text-accent"
          >
            回到课程目录 →
          </Link>
        )}
      </nav>

      {/* ── 按需抽屉 ───────────────────────────────────────────────── */}
      <LessonOutlineDrawer
        open={drawer === "outline"}
        onClose={() => setDrawer(null)}
        manifest={manifest}
        currentLessonId={lesson.lessonId}
      />
      <SourcePagesDrawer
        open={drawer === "source"}
        onClose={() => setDrawer(null)}
        courseKey={manifest.courseKey}
        sourcePages={lesson.sourcePages}
        targetPageNumber={sourceTargetPage}
      />
      <LessonNotesDrawer
        open={drawer === "notes"}
        onClose={() => setDrawer(null)}
        lesson={lesson}
      />
    </div>
  );
}

export function LessonWorkbench({
  manifest,
  lesson,
  prevLesson,
  nextLesson,
  initialSnapshot,
  lessonDiagnostics,
  courseDiagnostic,
  initialTab = "study",
  initialQuestionId = null,
  initialSourcePage = null,
  teachSlot,
}: {
  manifest: CourseManifestIR;
  lesson: LessonIR;
  prevLesson: { lessonId: string; title: string } | null;
  nextLesson: { lessonId: string; title: string } | null;
  initialSnapshot: CourseLearningSnapshot;
  lessonDiagnostics: FenbiDiagnosticMetric[];
  courseDiagnostic: FenbiDiagnosticMetric | null;
  initialTab?: WorkbenchMode;
  initialQuestionId?: string | null;
  initialSourcePage?: number | null;
  teachSlot: ReactNode;
}) {
  return (
    <LearningSessionProvider initialSnapshot={initialSnapshot}>
      <LearningSessionProgressBridge lessonId={lesson.lessonId}>
        <WorkbenchBody
          manifest={manifest}
          lesson={lesson}
          prevLesson={prevLesson}
          nextLesson={nextLesson}
          lessonDiagnostics={lessonDiagnostics}
          courseDiagnostic={courseDiagnostic}
          initialTab={initialTab}
          initialQuestionId={initialQuestionId}
          initialSourcePage={initialSourcePage}
          teachSlot={teachSlot}
        />
      </LearningSessionProgressBridge>
    </LearningSessionProvider>
  );
}
