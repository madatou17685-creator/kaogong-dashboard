"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Circle,
  CircleDot,
  Clock,
  Layers,
} from "lucide-react";
import type { LessonStatus } from "@kg/db";
import { CheatsheetDrawer } from "@/components/tutorial/cheatsheet-drawer";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import type { CourseWorkbenchData } from "@/lib/queries/tutorial-workbench-core";

type ViewFilter = "chapters" | "weak" | "due" | "unmastered";

function formatChapterCapsuleLabel(title: string): string {
  const strippedPrefix = title
    .replace(/^第\s*[一二三四五六七八九十\d]+\s*[篇章讲箭章]\s*[｜·：:\s]*/u, "")
    .replace(/^高频考点之\s*/u, "")
    // 保留序号括号如「（一）」「（二）」避免同名胶囊冲突，仅精简非序号的冗长副注
    .replace(/（(?![一二三四五六七八九十\d]+）)[^）]*）/gu, "")
    .replace(/\((?![一二三四五六七八九十\d]+\))[^)]*\)/gu, "")
    .trim();
  return strippedPrefix.length > 0 ? strippedPrefix : title;
}

function StatusBadge({ status }: { status: LessonStatus }) {
  if (status === "mastered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
        <CheckCircle2 className="size-3" aria-hidden />
        已过关
      </span>
    );
  }
  if (status === "methods_read") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
        <CircleDot className="size-3" aria-hidden />
        已学方法
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-line bg-surface-2 px-2 py-0.5 text-2xs font-medium text-subtle">
      <Circle className="size-3" aria-hidden />
      未开始
    </span>
  );
}

export function CourseWorkbenchOverview({
  data,
}: {
  data: CourseWorkbenchData;
}) {
  const {
    manifest,
    snapshot,
    diagnosticOverall,
    diagnosticsByPath,
    dueCount,
    renderedAt,
    suansuanSummary,
    suansuanEcho,
  } = data;
  const [view, setView] = useState<ViewFilter>("chapters");
  const [selectedChapter, setSelectedChapter] = useState<string>("all");
  const [showSource, setShowSource] = useState(false);

  const lessonRows = useMemo(() => {
    const dueByLesson = new Map<string, number>();
    const wrongByLesson = new Map<string, number>();
    const answeredByLesson = new Map<
      string,
      { answered: number; correct: number; firstAnswered: number; firstCorrect: number }
    >();

    for (const qState of Object.values(snapshot.questions)) {
      if (!qState.lessonId) continue;
      if (qState.dueAt !== null && qState.dueAt <= renderedAt) {
        dueByLesson.set(
          qState.lessonId,
          (dueByLesson.get(qState.lessonId) ?? 0) + 1,
        );
      }
      if (qState.currentChoice !== null || qState.firstAttemptCorrect !== null) {
        const cur = answeredByLesson.get(qState.lessonId) ?? {
          answered: 0,
          correct: 0,
          firstAnswered: 0,
          firstCorrect: 0,
        };
        if (qState.currentChoice !== null) {
          cur.answered += 1;
          if (qState.currentCorrect) cur.correct += 1;
          else {
            wrongByLesson.set(
              qState.lessonId,
              (wrongByLesson.get(qState.lessonId) ?? 0) + 1,
            );
          }
        }
        if (qState.firstAttemptCorrect !== null) {
          cur.firstAnswered += 1;
          if (qState.firstAttemptCorrect) cur.firstCorrect += 1;
        }
        answeredByLesson.set(qState.lessonId, cur);
      }
    }

    return manifest.lessons.map((lesson) => {
      const progress = snapshot.lessons[lesson.lessonId];
      const status: LessonStatus = progress?.status ?? "unstarted";
      const bookmarked = progress?.bookmarked ?? false;
      const ans = answeredByLesson.get(lesson.lessonId) ?? {
        answered: 0,
        correct: 0,
        firstAnswered: 0,
        firstCorrect: 0,
      };
      const due = dueByLesson.get(lesson.lessonId) ?? 0;
      const wrong = wrongByLesson.get(lesson.lessonId) ?? 0;
      const estimatedMinutes = Math.max(
        8,
        Math.round(6 + lesson.questionCount * 1.4),
      );

      // 取该课节关联考点的最大粉笔缺口（忽略 n=0 零样本节点，避免伪造 0.0% / 70pt 缺口）
      let maxGapPt = 0;
      let weakestName: string | null = null;
      let weakestAcc: number | null = null;
      let weakestTarget: number | null = null;
      let weakestN: number | null = null;
      let firstZeroSampleName: string | null = null;
      for (const kp of lesson.keypoints) {
        const stat = diagnosticsByPath[kp];
        if (!stat) continue;
        if (stat.n === 0 || stat.accuracyPct === null || stat.gapPt === null) {
          if (!firstZeroSampleName) firstZeroSampleName = stat.label;
          continue;
        }
        if (stat.gapPt >= maxGapPt) {
          maxGapPt = stat.gapPt;
          weakestName = stat.label;
          weakestAcc = stat.accuracyPct;
          weakestTarget = stat.targetPct;
          weakestN = stat.n;
        }
      }
      if (!weakestName && firstZeroSampleName) {
        weakestName = firstZeroSampleName;
        weakestN = 0;
      }

      return {
        ...lesson,
        status,
        bookmarked,
        answered: ans.answered,
        correct: ans.correct,
        firstAnswered: ans.firstAnswered,
        firstCorrect: ans.firstCorrect,
        due,
        wrong,
        estimatedMinutes,
        maxGapPt,
        weakestName,
        weakestAcc,
        weakestTarget,
        weakestN,
        href: `${manifest.basePath}/${lesson.lessonId}`,
      };
    });
  }, [diagnosticsByPath, manifest.basePath, manifest.lessons, renderedAt, snapshot]);

  const stats = useMemo(() => {
    const mastered = lessonRows.filter((l) => l.status === "mastered").length;
    const methodsRead = lessonRows.filter(
      (l) => l.status === "methods_read",
    ).length;
    const totalAnswered = lessonRows.reduce((s, l) => s + l.answered, 0);
    const totalCorrect = lessonRows.reduce((s, l) => s + l.correct, 0);
    const totalFirstAnswered = lessonRows.reduce((s, l) => s + l.firstAnswered, 0);
    const totalFirstCorrect = lessonRows.reduce((s, l) => s + l.firstCorrect, 0);
    const activeWrong = lessonRows.reduce((s, l) => s + l.wrong, 0);
    let scheduledFuture = 0;
    for (const qState of Object.values(snapshot.questions)) {
      if (qState.dueAt !== null && qState.dueAt > renderedAt) {
        scheduledFuture += 1;
      }
    }

    return {
      mastered,
      methodsRead,
      totalAnswered,
      activeWrong,
      scheduledFuture,
      accuracyPct:
        totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : null,
      firstAccuracyPct:
        totalFirstAnswered > 0
          ? (totalFirstCorrect / totalFirstAnswered) * 100
          : null,
    };
  }, [lessonRows, renderedAt, snapshot.questions]);

  const chapters = useMemo(() => {
    const map = new Map<string, typeof lessonRows>();
    for (const row of lessonRows) {
      const key = row.chapterTitle ?? "课程讲义";
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()].map(([title, items]) => ({
      title,
      shortLabel: formatChapterCapsuleLabel(title),
      items,
      questionCount: items.reduce((sum, item) => sum + item.questionCount, 0),
    }));
  }, [lessonRows]);

  const scopedLessonRows = useMemo(() => {
    if (selectedChapter === "all") return lessonRows;
    return lessonRows.filter(
      (row) => (row.chapterTitle ?? "课程讲义") === selectedChapter,
    );
  }, [lessonRows, selectedChapter]);

  const visibleChapters = useMemo(() => {
    if (selectedChapter === "all") return chapters;
    return chapters.filter((ch) => ch.title === selectedChapter);
  }, [chapters, selectedChapter]);

  const selectedChapterMeta = useMemo(
    () =>
      selectedChapter === "all"
        ? null
        : (chapters.find((ch) => ch.title === selectedChapter) ?? null),
    [chapters, selectedChapter],
  );

  const filteredList = useMemo(() => {
    if (view === "weak") {
      return [...scopedLessonRows].sort(
        (a, b) => b.maxGapPt - a.maxGapPt || a.order - b.order,
      );
    }
    if (view === "due") {
      return scopedLessonRows.filter((l) => l.due > 0 || l.wrong > 0);
    }
    if (view === "unmastered") {
      return scopedLessonRows.filter((l) => l.status !== "mastered");
    }
    return scopedLessonRows;
  }, [scopedLessonRows, view]);

  const activeLessonId =
    snapshot.lastLessonId &&
    lessonRows.some((l) => l.lessonId === snapshot.lastLessonId)
      ? snapshot.lastLessonId
      : lessonRows[0]?.lessonId ?? "";
  const continueHref = activeLessonId
    ? `${manifest.basePath}/${activeLessonId}`
    : manifest.basePath;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link
            href="/tutorials"
            className="tap-control inline-flex items-center gap-1 text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3" aria-hidden />
            行测学习台
          </Link>
        }
        title={manifest.title}
        description={manifest.subtitle ?? `${manifest.moduleName}专项方法与盲测训练`}
        actions={
          <>
            <TutorialSearch
              tutorialKey={manifest.courseKey}
              defaultScope="current"
            />
            <CheatsheetDrawer tutorialKey={manifest.courseKey} alwaysShowLabel />
            <Link
              href={`/tutorials/practice?mode=recognize&course=${manifest.courseKey}`}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              题型秒判
            </Link>
            <Link
              href={`/tutorials/notebook?course=${manifest.courseKey}`}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              讲义夹
            </Link>
            {manifest.capabilities.externalDrillHref &&
            !manifest.capabilities.externalDrillHref.startsWith(
              "/tutorials/practice",
            ) ? (
              <Link
                href={manifest.capabilities.externalDrillHref}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3.5 py-1.5 text-xs font-semibold text-accent hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {manifest.capabilities.externalDrillLabel ?? "专项练"} →
              </Link>
            ) : null}
            <Link
              href={continueHref}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {snapshot.lastLessonId ? "继续学习" : "开始第 1 讲"}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </>
        }
      />

      {/* ── 双账本课程摘要 ─────────────────────────────────────────── */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">
            {diagnosticOverall?.label ?? "粉笔考情（报告口径）"}
          </p>
          {diagnosticOverall && diagnosticOverall.n ? (
            <>
              <p className="mt-1 font-mono text-2xl font-medium num text-ink">
                {diagnosticOverall.accuracyPct?.toFixed(1)}%
              </p>
              <p className="mt-1 font-mono text-2xs num text-muted">
                目标 {diagnosticOverall.targetPct?.toFixed(0)}% · 缺口{" "}
                <span
                  className={
                    (diagnosticOverall.gapPt ?? 0) > 0
                      ? "text-negative"
                      : "text-positive"
                  }
                >
                  {(diagnosticOverall.gapPt ?? 0).toFixed(1)}pt
                </span>{" "}
                · n {diagnosticOverall.n}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-subtle">暂无报告快照数据</p>
          )}
        </div>

        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">课节掌握（本机进度）</p>
          <p className="mt-1 font-mono text-2xl font-medium num text-ink">
            {stats.mastered}
            <span className="ml-1 text-sm font-normal text-subtle">
              / {manifest.totals.lessons} 节过关
            </span>
          </p>
          <p className="mt-1 font-mono text-2xs num text-muted">
            已学方法 {stats.methodsRead} 节 · 盲测 ≥80% 自动过关
          </p>
        </div>

        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">
            {stats.firstAccuracyPct !== null ? "本课首答正确率" : "本课做题正确率"}
          </p>
          <p className="mt-1 font-mono text-2xl font-medium num text-ink">
            {stats.firstAccuracyPct !== null
              ? `${stats.firstAccuracyPct.toFixed(1)}%`
              : stats.accuracyPct !== null
                ? `${stats.accuracyPct.toFixed(1)}%`
                : "—"}
          </p>
          <p className="mt-1 font-mono text-2xs num text-muted">
            当前已答 {stats.totalAnswered} / {manifest.totals.practiceQuestions} 题
            {stats.firstAccuracyPct !== null &&
            stats.accuracyPct !== null &&
            Math.abs(stats.accuracyPct - stats.firstAccuracyPct) >= 0.05
              ? ` · 订正后 ${stats.accuracyPct.toFixed(1)}%`
              : ""}
          </p>
        </div>

        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">待清错题与复习</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-medium num",
              stats.activeWrong > 0 || dueCount > 0 ? "text-mark" : "text-ink",
            )}
          >
            {stats.activeWrong > 0 ? `${stats.activeWrong} 错题` : `${dueCount} 到期`}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-2xs num text-muted">
            {stats.activeWrong > 0 ? (
              <Link
                href={`/tutorials/practice?mode=error-tag&course=${manifest.courseKey}`}
                className="font-sans font-semibold text-accent hover:underline"
              >
                原地清零 →
              </Link>
            ) : null}
            {dueCount > 0 ? (
              <Link
                href={`/tutorials/practice?mode=due&course=${manifest.courseKey}`}
                className="font-sans text-accent hover:underline"
              >
                今日到期 {dueCount} 题 →
              </Link>
            ) : stats.scheduledFuture > 0 ? (
              <span>已排期 {stats.scheduledFuture} 题（次日起到期）</span>
            ) : stats.activeWrong === 0 ? (
              <span>暂无待清错题或到期复习</span>
            ) : null}
          </p>
        </div>
      </section>

      {/* ── 速算训练营近 7 天联动条（仅含速算能力/摘要的课程渲染） ─────── */}
      {suansuanEcho !== undefined && suansuanEcho !== null ? (
        (() => {
          const sum = suansuanEcho.summary;
          const total7dRuns = sum.last7dRuns + suansuanEcho.infiniteDrill7dRuns;
          const total7dQuestions =
            sum.last7dQuestions + suansuanEcho.infiniteDrill7dQuestions;
          const total7dCorrect =
            sum.last7dCorrect + suansuanEcho.infiniteDrill7dCorrect;
          const slowest = suansuanEcho.slowestType;
          return (
            <section
              data-suansuan-echo
              aria-label="速算训练营联动"
              className="riso-card-sm flex flex-wrap items-center justify-between gap-3 bg-surface-2/60 px-4 py-3 text-xs"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-ink">
                    速算训练营 · 近 7 天手速联动
                  </p>
                  {slowest ? (
                    <span className="rounded-full border border-warning/40 bg-warning-soft px-2 py-0.5 font-mono text-2xs font-medium num text-warning">
                      最慢/薄弱：{slowest.label}
                      {slowest.medianMs > 0
                        ? ` · 中位 ${(slowest.medianMs / 1000).toFixed(1)}s/题`
                        : ""}
                      {slowest.accuracyPct !== null
                        ? ` · 正确率 ${slowest.accuracyPct.toFixed(0)}%`
                        : ""}
                    </span>
                  ) : null}
                </div>
                <p className="font-mono text-2xs num text-muted">
                  {total7dRuns > 0 ? (
                    <>
                      近 7 天合并完成 {total7dRuns} 组 · {total7dQuestions} 题 · 正确率{" "}
                      {total7dQuestions > 0
                        ? `${((total7dCorrect / total7dQuestions) * 100).toFixed(1)}%`
                        : "—"}
                      {suansuanEcho.infiniteDrill7dRuns > 0
                        ? `（含高频无限练 ${suansuanEcho.infiniteDrill7dRuns} 组）`
                        : ""}
                      {sum.totalRuns > 0
                        ? ` · 题库累计 ${sum.totalRuns} 组 / ${sum.totalQuestions} 题`
                        : ""}
                    </>
                  ) : sum.totalRuns > 0 ? (
                    <>
                      近 7 天暂未热身（题库累计 {sum.totalRuns} 组 /{" "}
                      {sum.totalQuestions} 题）· 建议刷套题前先做 1 组 5 分钟热身
                    </>
                  ) : (
                    "本机尚无速算训练记录 · 建议每天配合第 2 章做 1 组假设分配 / 除法拆分热身"
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {slowest ? (
                  <Link
                    href={slowest.drillHref}
                    className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral px-3 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    专项练「{slowest.label}」
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                ) : null}
                <Link
                  href="/suansuan"
                  className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  进入速算训练营
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </section>
          );
        })()
      ) : suansuanSummary !== undefined && suansuanSummary !== null ? (
        <section
          data-suansuan-echo
          aria-label="速算训练营联动"
          className="riso-card-sm flex flex-wrap items-center justify-between gap-3 bg-surface-2/60 px-4 py-3 text-xs"
        >
          <p className="font-semibold text-ink">速算训练营 · 近 7 天手速联动</p>
          <Link
            href="/suansuan"
            className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            进入速算训练营
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
      ) : null}

      {/* ── 分篇 / 子题型快捷筛选胶囊 ────────────────────────────────── */}
      {chapters.length >= 2 ? (
        <section
          data-chapter-filter-bar
          aria-label="按分篇或子题型筛选"
          className="riso-card-sm space-y-2.5 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-2xs font-semibold uppercase tracking-wide text-subtle">
              分篇 / 子题型直达（{chapters.length} 篇）
            </span>
            {selectedChapterMeta ? (
              <Link
                href={`/tutorials/practice?mode=weak&course=${manifest.courseKey}&chapter=${encodeURIComponent(selectedChapterMeta.title)}`}
                className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral px-3 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                只刷「{selectedChapterMeta.shortLabel}」专项（
                {selectedChapterMeta.questionCount} 题）
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={selectedChapter === "all"}
              onClick={() => setSelectedChapter("all")}
              className={cn(
                "riso-pill tap-control inline-flex items-center gap-1.5 px-3 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selectedChapter === "all"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "bg-surface font-medium text-ink hover:bg-surface-2",
              )}
            >
              <span>全部</span>
              <span className="font-mono text-2xs num opacity-80">
                {lessonRows.length}
              </span>
            </button>
            {chapters.map((chapter) => {
              const active = selectedChapter === chapter.title;
              return (
                <button
                  key={chapter.title}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedChapter(chapter.title)}
                  className={cn(
                    "riso-pill tap-control inline-flex items-center gap-1.5 px-3 py-1 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    active
                      ? "bg-riso-butter font-bold text-riso-ink"
                      : "bg-surface font-medium text-ink hover:bg-surface-2",
                  )}
                >
                  <span>{chapter.shortLabel}</span>
                  <span className="font-mono text-2xs num opacity-80">
                    {chapter.items.length}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ── 任务切入视图条 ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div
          role="tablist"
          aria-label="课节排序与筛选"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["chapters", "按章节目录", Layers],
              ["weak", "按粉笔缺口排序", null],
              [
                "due",
                `待清错题/复习 (${scopedLessonRows.filter((l) => l.due > 0 || l.wrong > 0).length})`,
                Clock,
              ],
              ["unmastered", "未过关课节", null],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={cn(
                "riso-pill tap-control px-3.5 py-1.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                view === id
                  ? "bg-riso-mint font-bold text-riso-ink"
                  : "bg-surface font-medium text-ink hover:bg-surface-2",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-expanded={showSource}
          onClick={() => setShowSource((v) => !v)}
          className="text-2xs font-medium text-subtle hover:text-ink"
        >
          {showSource ? "收起内容说明" : "课程题源说明"}
        </button>
      </div>

      {showSource ? (
        <div className="riso-card-sm bg-surface-2 p-4 text-xs leading-6 text-muted">
          <p>{manifest.sourceLabel}</p>
          {manifest.sourceNote ? <p className="mt-1">{manifest.sourceNote}</p> : null}
        </div>
      ) : null}

      {/* ── 课节列表 ───────────────────────────────────────────────── */}
      {view === "chapters" ? (
        <div className="space-y-4">
          {visibleChapters.map((chapter, idx) => {
            const hasActive = chapter.items.some(
              (item) => item.lessonId === activeLessonId,
            );
            const masteredInChap = chapter.items.filter(
              (item) => item.status === "mastered",
            ).length;
            return (
              <details
                key={chapter.title}
                open={selectedChapter !== "all" || hasActive || idx === 0}
                className="riso-card-sm overflow-hidden"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-surface-2 px-4 py-3 text-sm font-bold text-ink hover:bg-riso-butter/35">
                  <span className="min-w-0 truncate">{chapter.title}</span>
                  <span className="shrink-0 rounded-full border-[1.5px] border-line-strong bg-surface px-2.5 py-0.5 font-mono text-2xs font-semibold num text-ink">
                    {masteredInChap}/{chapter.items.length} 节过关
                  </span>
                </summary>
                <ul className="divide-y divide-line border-t-2 border-line-strong bg-surface">
                  {chapter.items.map((row) => (
                    <li key={row.lessonId}>
                      <Link
                        href={row.href}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-riso-butter/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={row.status} />
                            <span className="truncate text-sm font-semibold text-ink">
                              {row.title}
                            </span>
                            {row.bookmarked ? (
                              <Bookmark
                                className="size-3.5 fill-mark text-mark"
                                aria-label="已加书签"
                              />
                            ) : null}
                            {row.wrong > 0 ? (
                              <span className="rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                                活跃错题 {row.wrong}
                              </span>
                            ) : null}
                            {row.due > 0 ? (
                              <span className="rounded-full border-[1.5px] border-line-strong bg-riso-coral px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                                到期复习 {row.due}
                              </span>
                            ) : null}
                          </div>
                          {row.weakestName && row.weakestN === 0 ? (
                            <p className="mt-1 text-2xs text-subtle">
                              关联考点：{row.weakestName}（暂无粉笔作答样本）
                            </p>
                          ) : row.weakestName && row.maxGapPt > 0 ? (
                            <p className="mt-1 text-2xs text-muted num">
                              薄弱关联：{row.weakestName}（正确率{" "}
                              {row.weakestAcc?.toFixed(1)}%
                              {row.weakestTarget !== null
                                ? ` / 报告目标 ${row.weakestTarget.toFixed(0)}%`
                                : ""}{" "}
                              · 缺口 {row.maxGapPt.toFixed(1)}pt
                              {row.weakestN !== null && row.weakestN < 5
                                ? ` · 小样本 n=${row.weakestN}`
                                : ""}
                              ）
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-3 font-mono text-2xs num text-subtle">
                          <span>约 {row.estimatedMinutes} 分钟</span>
                          <span>
                            {row.questionCount > 0
                              ? `${row.answered}/${row.questionCount} 题`
                              : "方法导学"}
                          </span>
                          {row.sourcePageCount > 0 ? (
                            <span>原稿 {row.sourcePageCount}p</span>
                          ) : null}
                          <ArrowRight className="size-3.5 text-ink" aria-hidden />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      ) : filteredList.length === 0 ? (
        <div className="riso-card-sm p-6 text-center text-sm text-muted">
          当前筛选下暂无课节。
        </div>
      ) : (
        <ul className="riso-card-sm divide-y divide-line overflow-hidden">
          {filteredList.map((row) => (
            <li key={row.lessonId}>
              <Link
                href={row.href}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-riso-butter/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={row.status} />
                    <span className="truncate text-sm font-semibold text-ink">
                      {row.title}
                    </span>
                    {row.wrong > 0 ? (
                      <span className="rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                        活跃错题 {row.wrong}
                      </span>
                    ) : null}
                    {row.due > 0 ? (
                      <span className="rounded-full border-[1.5px] border-line-strong bg-riso-coral px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                        到期复习 {row.due}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-2xs text-subtle">
                    {row.chapterTitle ?? manifest.title}
                    {row.weakestName && row.weakestN === 0 ? (
                      <span className="ml-2 text-subtle">
                        · {row.weakestName}（暂无粉笔作答样本）
                      </span>
                    ) : row.weakestName && row.maxGapPt > 0 ? (
                      <span className="ml-2 font-semibold text-negative num">
                        · {row.weakestName} 缺口 {row.maxGapPt.toFixed(1)}pt
                        {row.weakestN !== null && row.weakestN < 5
                          ? `（小样本 n=${row.weakestN}）`
                          : ""}
                      </span>
                    ) : null}
                  </p>
                </div>
                <span className="font-mono text-2xs font-bold num text-accent">
                  {row.questionCount > 0
                    ? `去学习 (${row.answered}/${row.questionCount}) →`
                    : "考情地图 →"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
