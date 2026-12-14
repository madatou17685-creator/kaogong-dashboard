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

type ViewFilter = "chapters" | "exam" | "weak" | "due" | "unmastered";
type CourseExamScope = "all" | "only" | "exclude";

function StatusBadge({ status }: { status: LessonStatus }) {
  if (status === "mastered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-positive/30 bg-positive-soft px-1.5 py-0.5 text-2xs font-medium text-positive">
        <CheckCircle2 className="size-3" aria-hidden />
        已过关
      </span>
    );
  }
  if (status === "methods_read") {
    return (
      <span className="inline-flex items-center gap-1 rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-2xs font-medium text-accent">
        <CircleDot className="size-3" aria-hidden />
        已学方法
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-subtle">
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
  const { manifest, snapshot, diagnosticOverall, diagnosticsByPath, dueCount, renderedAt } =
    data;
  const [view, setView] = useState<ViewFilter>("chapters");
  const [examScope, setExamScope] = useState<CourseExamScope>("all");
  const [showSource, setShowSource] = useState(false);

  const primaryExamEntry = useMemo(() => {
    const entries = Object.entries(manifest.examTagCounts ?? {});
    if (entries.length === 0) return null;
    const [tag, info] = entries[0]!;
    return { tag, ...info };
  }, [manifest.examTagCounts]);

  const lessonRows = useMemo(() => {
    const dueByLesson = new Map<string, number>();
    const answeredByLesson = new Map<
      string,
      { answered: number; correct: number }
    >();

    for (const qState of Object.values(snapshot.questions)) {
      if (!qState.lessonId) continue;
      if (qState.dueAt !== null && qState.dueAt <= renderedAt) {
        dueByLesson.set(
          qState.lessonId,
          (dueByLesson.get(qState.lessonId) ?? 0) + 1,
        );
      }
      if (qState.currentChoice !== null) {
        const cur = answeredByLesson.get(qState.lessonId) ?? {
          answered: 0,
          correct: 0,
        };
        cur.answered += 1;
        if (qState.currentCorrect) cur.correct += 1;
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
      };
      const due = dueByLesson.get(lesson.lessonId) ?? 0;

      // 取该课节关联考点的最大粉笔缺口
      let maxGapPt = 0;
      let weakestName: string | null = null;
      let weakestAcc: number | null = null;
      for (const kp of lesson.keypoints) {
        const stat = diagnosticsByPath[kp];
        if (!stat || stat.gapPt === null) continue;
        if (stat.gapPt >= maxGapPt) {
          maxGapPt = stat.gapPt;
          weakestName = stat.label;
          weakestAcc = stat.accuracyPct;
        }
      }

      return {
        ...lesson,
        status,
        bookmarked,
        answered: ans.answered,
        correct: ans.correct,
        due,
        maxGapPt,
        weakestName,
        weakestAcc,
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

    const hasPrimaryExam = (l: (typeof lessonRows)[number]) => {
      if (!primaryExamEntry) return false;
      return (
        l.examTag === primaryExamEntry.tag ||
        (l.examTagQuestionCounts?.[primaryExamEntry.tag] ?? 0) > 0
      );
    };

    const examRows = primaryExamEntry ? lessonRows.filter(hasPrimaryExam) : [];
    const examMastered = examRows.filter((l) => l.status === "mastered").length;
    const examAnswered = examRows.reduce((s, l) => s + l.answered, 0);
    const examCorrect = examRows.reduce((s, l) => s + l.correct, 0);
    const examLessonTotalQuestions = examRows.reduce(
      (s, l) => s + l.questionCount,
      0,
    );
    const examTaggedQuestions = primaryExamEntry?.questions ?? examLessonTotalQuestions;
    const examIsEmbedded =
      primaryExamEntry !== null && examTaggedQuestions !== examLessonTotalQuestions;

    return {
      mastered,
      methodsRead,
      totalAnswered,
      accuracyPct:
        totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : null,
      examLessons: examRows.length,
      examMastered,
      examTotalQuestions: examTaggedQuestions,
      examIsEmbedded,
      examAnswered,
      examAccuracyPct:
        examAnswered > 0 ? (examCorrect / examAnswered) * 100 : null,
    };
  }, [lessonRows, primaryExamEntry]);

  const scopedLessonRows = useMemo(() => {
    if (!primaryExamEntry || examScope === "all") return lessonRows;
    const matches = (l: (typeof lessonRows)[number]) =>
      l.examTag === primaryExamEntry.tag ||
      (l.examTagQuestionCounts?.[primaryExamEntry.tag] ?? 0) > 0;
    if (examScope === "only") {
      return lessonRows.filter(matches);
    }
    return lessonRows.filter((l) => !matches(l));
  }, [examScope, lessonRows, primaryExamEntry]);

  const chapters = useMemo(() => {
    const map = new Map<string, typeof lessonRows>();
    for (const row of scopedLessonRows) {
      const key = row.chapterTitle ?? "课程讲义";
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()].map(([title, items]) => ({
      title,
      items,
      examTagLabel:
        items.every((item) => Boolean(item.examTagLabel)) && items[0]?.examTagLabel
          ? items[0].examTagLabel
          : null,
    }));
  }, [scopedLessonRows]);

  const filteredList = useMemo(() => {
    if (view === "exam" && primaryExamEntry) {
      return lessonRows.filter(
        (l) =>
          l.examTag === primaryExamEntry.tag ||
          (l.examTagQuestionCounts?.[primaryExamEntry.tag] ?? 0) > 0,
      );
    }
    if (view === "weak") {
      return [...scopedLessonRows].sort(
        (a, b) => b.maxGapPt - a.maxGapPt || a.order - b.order,
      );
    }
    if (view === "due") {
      return scopedLessonRows.filter((l) => l.due > 0);
    }
    if (view === "unmastered") {
      return scopedLessonRows.filter((l) => l.status !== "mastered");
    }
    return scopedLessonRows;
  }, [lessonRows, primaryExamEntry, scopedLessonRows, view]);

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
            className="inline-flex items-center gap-1 text-muted hover:text-ink"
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
              className="tap-control inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink transition-colors hover:border-line-strong hover:bg-surface-2"
            >
              题型秒判
            </Link>
            {primaryExamEntry ? (
              <Link
                href={`/tutorials/practice?mode=timed&course=${manifest.courseKey}&examScope=only&examTag=${primaryExamEntry.tag}`}
                className="tap-control inline-flex items-center gap-1.5 rounded-control border border-mark/40 bg-mark-soft px-3 py-1.5 text-xs font-medium text-mark transition-colors hover:border-mark"
              >
                专刷{primaryExamEntry.label}
              </Link>
            ) : null}
            {manifest.capabilities.externalDrillHref &&
            !manifest.capabilities.externalDrillHref.startsWith(
              "/tutorials/practice",
            ) ? (
              <Link
                href={manifest.capabilities.externalDrillHref}
                className="tap-control inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-accent transition-colors hover:border-accent/50 hover:bg-surface-2"
              >
                {manifest.capabilities.externalDrillLabel ?? "专项练"} →
              </Link>
            ) : null}
            <Link
              href={continueHref}
              className="tap-control inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong"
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
            {view === "exam" && primaryExamEntry ? stats.examMastered : stats.mastered}
            <span className="ml-1 text-sm font-normal text-subtle">
              /{" "}
              {view === "exam" && primaryExamEntry
                ? stats.examLessons
                : manifest.totals.lessons}{" "}
              节过关
            </span>
          </p>
          <p className="mt-1 font-mono text-2xs num text-muted">
            已学方法 {stats.methodsRead} 节 · 盲测 ≥80% 自动过关
            {primaryExamEntry && view !== "exam" ? (
              <span>
                {" "}
                · {primaryExamEntry.label} {stats.examMastered}/{stats.examLessons} 节
              </span>
            ) : null}
          </p>
        </div>

        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">
            {view === "exam" && primaryExamEntry
              ? `${primaryExamEntry.label}正确率`
              : "本课做题正确率"}
          </p>
          <p className="mt-1 font-mono text-2xl font-medium num text-ink">
            {view === "exam" && primaryExamEntry
              ? stats.examAccuracyPct !== null
                ? `${stats.examAccuracyPct.toFixed(1)}%`
                : "—"
              : stats.accuracyPct !== null
                ? `${stats.accuracyPct.toFixed(1)}%`
                : "—"}
          </p>
          <p className="mt-1 font-mono text-2xs num text-muted">
            {view === "exam" && primaryExamEntry
              ? `当前已答 ${stats.examAnswered} / ${stats.examTotalQuestions} 题`
              : `当前已答 ${stats.totalAnswered} / ${manifest.totals.practiceQuestions} 题`}
          </p>
          {primaryExamEntry && view !== "exam" ? (
            <p className="mt-0.5 font-mono text-2xs num text-mark">
              {primaryExamEntry.label} {stats.examAnswered}/{stats.examTotalQuestions} 题 ·{" "}
              {stats.examAccuracyPct !== null
                ? `正确率 ${stats.examAccuracyPct.toFixed(1)}%`
                : "未作答"}
            </p>
          ) : null}
        </div>

        <div className="riso-card-sm p-4">
          <p className="text-2xs text-subtle">待清错题与复习</p>
          <p
            className={cn(
              "mt-1 font-mono text-2xl font-medium num",
              dueCount > 0 ? "text-mark" : "text-ink",
            )}
          >
            {dueCount} 题
          </p>
          <p className="mt-1 text-2xs text-muted">
            {dueCount > 0 ? (
              <Link
                href={`/tutorials/practice?mode=due&course=${manifest.courseKey}`}
                className="text-accent hover:underline"
              >
                去原地清零 →
              </Link>
            ) : (
              "暂无到期复习题目"
            )}
          </p>
        </div>
      </section>

      {/* ── 任务切入视图条 ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div
          role="tablist"
          aria-label="课节排序与筛选"
          className="flex flex-wrap gap-1.5"
        >
          {(
            [
              ["chapters", "按章节目录", Layers],
              ...(primaryExamEntry
                ? ([
                    [
                      "exam",
                      `${primaryExamEntry.label} (${primaryExamEntry.questions}题)`,
                      null,
                    ],
                  ] as const)
                : []),
              ["weak", "按粉笔缺口排序", null],
              ["due", `待复习课节 (${lessonRows.filter((l) => l.due > 0).length})`, Clock],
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
                "tap-control rounded-control border px-3 py-1.5 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                view === id
                  ? "border-mark bg-mark-soft font-medium text-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {primaryExamEntry && view !== "exam" ? (
            <div className="flex items-center gap-1 rounded-control border border-line bg-surface-2/60 p-0.5 text-2xs">
              {(
                [
                  ["all", "全部"],
                  ["only", `仅${primaryExamEntry.label}`],
                  [
                    "exclude",
                    `不含${primaryExamEntry.label}`,
                  ],
                ] as const
              ).map(([scopeId, label]) => (
                <button
                  key={scopeId}
                  type="button"
                  aria-pressed={examScope === scopeId}
                  onClick={() => setExamScope(scopeId)}
                  className={cn(
                    "rounded-[4px] px-2 py-1 transition-colors",
                    examScope === scopeId
                      ? "bg-surface font-medium text-ink"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setShowSource((v) => !v)}
            className="text-2xs text-subtle hover:text-ink"
          >
            {showSource ? "收起内容说明" : "课程题源说明"}
          </button>
        </div>
      </div>

      {view === "exam" && primaryExamEntry ? (
        <section className="rounded-card border border-mark/35 bg-mark-soft/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-mark">
                {primaryExamEntry.label}专区 · 独立分型刷题与套卷模考
              </p>
              <p className="mt-1 font-mono text-2xs num text-muted">
                {stats.examIsEmbedded ? (
                  <>
                    涉及 {stats.examLessons} 节 · 收录 {primaryExamEntry.label}{" "}
                    {stats.examTotalQuestions} 题 · 已过关 {stats.examMastered}/
                    {stats.examLessons} 节
                  </>
                ) : (
                  <>
                    已过关 {stats.examMastered}/{stats.examLessons} 节 · 已答{" "}
                    {stats.examAnswered}/{stats.examTotalQuestions} 题 · 正确率{" "}
                    {stats.examAccuracyPct !== null
                      ? `${stats.examAccuracyPct.toFixed(1)}%`
                      : "—"}
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/tutorials/practice?mode=timed&course=${manifest.courseKey}&examScope=only&examTag=${primaryExamEntry.tag}`}
                className="rounded-control bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
              >
                随机专刷{primaryExamEntry.label}
              </Link>
              <Link
                href={`/tutorials/practice?mode=recognize&course=${manifest.courseKey}&examScope=only&examTag=${primaryExamEntry.tag}`}
                className="rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink hover:border-line-strong"
              >
                {primaryExamEntry.label}题型秒判
              </Link>
              {primaryExamEntry.years.map((yr) => {
                const yrCount = primaryExamEntry.yearCounts?.[yr];
                return (
                  <Link
                    key={yr}
                    href={`/tutorials/practice?mode=timed&course=${manifest.courseKey}&examScope=only&examTag=${primaryExamEntry.tag}&examYear=${yr}`}
                    className="rounded-control border border-line bg-surface px-2.5 py-1.5 font-mono text-2xs num text-ink hover:border-mark hover:text-mark"
                  >
                    {yr} 卷{yrCount ? ` (${yrCount})` : ""}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {showSource ? (
        <div className="rounded-control border border-line bg-surface-2/60 p-3.5 text-xs leading-6 text-muted">
          <p>{manifest.sourceLabel}</p>
          {manifest.sourceNote ? <p className="mt-1">{manifest.sourceNote}</p> : null}
        </div>
      ) : null}

      {/* ── 课节列表 ───────────────────────────────────────────────── */}
      {view === "chapters" ? (
        <div className="space-y-3">
          {chapters.map((chapter, idx) => {
            const hasActive = chapter.items.some(
              (item) => item.lessonId === activeLessonId,
            );
            const masteredInChap = chapter.items.filter(
              (item) => item.status === "mastered",
            ).length;
            return (
              <details
                key={chapter.title}
                open={hasActive || idx === 0}
                className="rounded-card border border-line bg-surface"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-ink hover:bg-surface-2/40">
                  <span className="flex flex-wrap items-center gap-2">
                    <span>{chapter.title}</span>
                    {chapter.examTagLabel ? (
                      <span className="rounded-[4px] border border-mark/40 bg-mark-soft px-1.5 py-0.5 text-2xs font-medium text-mark">
                        {chapter.examTagLabel}
                      </span>
                    ) : null}
                  </span>
                  <span className="font-mono text-2xs num text-subtle">
                    {masteredInChap}/{chapter.items.length} 节过关
                  </span>
                </summary>
                <ul className="divide-y divide-line border-t border-line">
                  {chapter.items.map((row) => (
                    <li key={row.lessonId}>
                      <Link
                        href={row.href}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={row.status} />
                            {row.examTagLabel ? (
                              <span className="rounded-[4px] border border-mark/40 bg-mark-soft px-1.5 py-0.5 text-2xs font-medium text-mark">
                                {row.examTagLabel}
                              </span>
                            ) : null}
                            <span className="truncate text-sm font-medium text-ink">
                              {row.title}
                            </span>
                            {row.bookmarked ? (
                              <Bookmark
                                className="size-3.5 fill-mark text-mark"
                                aria-label="已加书签"
                              />
                            ) : null}
                            {row.due > 0 ? (
                              <span className="rounded-[4px] bg-mark-soft px-1.5 py-0.5 font-mono text-2xs num text-mark">
                                待复习 {row.due}
                              </span>
                            ) : null}
                          </div>
                          {row.weakestName && row.maxGapPt > 0 ? (
                            <p className="mt-1 text-2xs text-muted num">
                              薄弱关联：{row.weakestName}（正确率{" "}
                              {row.weakestAcc?.toFixed(1)}% · 缺口{" "}
                              {row.maxGapPt.toFixed(1)}pt）
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-3 font-mono text-2xs num text-subtle">
                          <span>
                            {row.questionCount > 0
                              ? `${row.answered}/${row.questionCount} 题`
                              : "方法导学"}
                          </span>
                          {row.sourcePageCount > 0 ? (
                            <span>原稿 {row.sourcePageCount}p</span>
                          ) : null}
                          <ArrowRight className="size-3.5 text-muted" aria-hidden />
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
        <div className="rounded-card border border-line bg-surface p-6 text-center text-sm text-muted">
          当前筛选下暂无课节。
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {filteredList.map((row) => (
            <li key={row.lessonId}>
              <Link
                href={row.href}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={row.status} />
                    {view === "exam" &&
                    primaryExamEntry &&
                    (row.examTagQuestionCounts?.[primaryExamEntry.tag] ?? 0) > 0 ? (
                      <span className="rounded-[4px] border border-mark/40 bg-mark-soft px-1.5 py-0.5 font-mono text-2xs font-medium num text-mark">
                        含 {row.examTagQuestionCounts?.[primaryExamEntry.tag]} 题
                        {primaryExamEntry.label}
                      </span>
                    ) : row.examTagLabel ? (
                      <span className="rounded-[4px] border border-mark/40 bg-mark-soft px-1.5 py-0.5 text-2xs font-medium text-mark">
                        {row.examTagLabel}
                      </span>
                    ) : null}
                    <span className="truncate text-sm font-medium text-ink">
                      {row.title}
                    </span>
                    {row.due > 0 ? (
                      <span className="rounded-[4px] bg-mark-soft px-1.5 py-0.5 font-mono text-2xs num text-mark">
                        待复习 {row.due}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-2xs text-subtle">
                    {row.chapterTitle ?? manifest.title}
                    {row.weakestName && row.maxGapPt > 0 ? (
                      <span className="ml-2 text-negative num">
                        · {row.weakestName} 缺口 {row.maxGapPt.toFixed(1)}pt
                      </span>
                    ) : null}
                  </p>
                </div>
                <span className="font-mono text-2xs num text-accent">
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
