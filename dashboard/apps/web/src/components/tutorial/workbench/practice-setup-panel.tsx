"use client";

import { ArrowRight, History, Play, Sparkles } from "lucide-react";
import type { LearningDrillRunRecord } from "@kg/db";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type { PracticeExamScope, PracticeMode } from "@/lib/practice-engine";
import type { PracticeHomeData } from "@/lib/queries/tutorial-practice";
import { getErrorTagsForCourse } from "@/lib/tutorial-learning";
import { MODE_OPTIONS } from "@/components/tutorial/workbench/practice-hub-helpers";

export function PracticeModeTabs({
  mode,
  homeData,
  onSelectMode,
}: {
  mode: PracticeMode;
  homeData: PracticeHomeData;
  onSelectMode: (mode: PracticeMode) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="刷题模式"
      className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
    >
      {MODE_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = mode === opt.mode;
        const badge =
          opt.mode === "due" && homeData.totalDue > 0
            ? homeData.totalDue
            : opt.mode === "error-tag" && homeData.totalWrongPool > 0
              ? homeData.totalWrongPool
              : null;
        return (
          <button
            key={opt.mode}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectMode(opt.mode)}
            className={cn(
              "riso-card-sm flex flex-col items-start justify-between p-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              active
                ? "bg-riso-butter/45 text-ink"
                : "bg-surface text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                <Icon
                  className={cn("size-4", active ? "text-mark" : "text-accent")}
                  aria-hidden
                />
                {opt.label}
              </span>
              {badge !== null ? (
                <span className="rounded-[4px] bg-mark px-1.5 py-0.5 font-mono text-2xs num text-mark-ink">
                  {badge}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs leading-5 text-subtle">{opt.desc}</p>
          </button>
        );
      })}
    </div>
  );
}

export function PracticeConfigConsole({
  mode,
  homeData,
  courseKey,
  onChangeCourseKey,
  activeCourseMeta,
  chapterTitle,
  onChangeChapterTitle,
  errorTag,
  onChangeErrorTag,
  size,
  onChangeSize,
  onlyFourOption,
  onChangeOnlyFourOption,
  includeScheduled,
  onChangeIncludeScheduled,
  favoritesOnly,
  onChangeFavoritesOnly,
  enableTimer,
  onChangeEnableTimer,
  availableExamTags,
  primaryExamTagMeta,
  examScope,
  onChangeExamScope,
  examYear,
  onChangeExamYear,
  onChangeExamTag,
  loading,
  hasFetched,
  onStartQueue,
}: {
  mode: PracticeMode;
  homeData: PracticeHomeData;
  courseKey: string;
  onChangeCourseKey: (next: string) => void;
  activeCourseMeta: PracticeHomeData["courses"][number] | null;
  chapterTitle: string;
  onChangeChapterTitle: (next: string) => void;
  errorTag: string;
  onChangeErrorTag: (next: string) => void;
  size: number;
  onChangeSize: (next: number) => void;
  onlyFourOption: boolean;
  onChangeOnlyFourOption: (next: boolean) => void;
  includeScheduled: boolean;
  onChangeIncludeScheduled: (next: boolean) => void;
  favoritesOnly: boolean;
  onChangeFavoritesOnly: (next: boolean) => void;
  enableTimer: boolean;
  onChangeEnableTimer: (next: boolean) => void;
  availableExamTags: ReadonlyArray<{
    tag: string;
    label: string;
    questionCount: number;
    years: number[];
  }>;
  primaryExamTagMeta: {
    tag: string;
    label: string;
    questionCount: number;
    years: number[];
  } | null;
  examScope: PracticeExamScope;
  onChangeExamScope: (next: PracticeExamScope) => void;
  examYear: number | null;
  onChangeExamYear: (next: number | null) => void;
  onChangeExamTag: (next: string | null) => void;
  loading: boolean;
  hasFetched: boolean;
  onStartQueue: (override?: {
    mode?: PracticeMode;
    courseKey?: string;
    keypointPath?: string | null;
  }) => void;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-2xs text-subtle">课程范围</span>
          <select
            value={courseKey}
            onChange={(e) => onChangeCourseKey(e.target.value)}
            className="h-9 rounded-control border border-line bg-surface-2 px-2.5 py-1.5 text-xs leading-5 text-ink"
          >
            <option value="all">
              全部 {homeData.courses.length} 门行测 ({homeData.totalQuestions} 题)
            </option>
            {homeData.courses.map((c) => (
              <option key={c.courseKey} value={c.courseKey}>
                {c.title} ({c.questionCount} 题
                {mode === "due" && c.dueCount > 0 ? ` · 到期 ${c.dueCount}` : ""})
              </option>
            ))}
          </select>
        </label>

        {activeCourseMeta && activeCourseMeta.chapters.length > 0 ? (
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-2xs text-subtle">章节限定</span>
            <select
              value={chapterTitle}
              onChange={(e) => onChangeChapterTitle(e.target.value)}
              className="h-9 max-w-[240px] rounded-control border border-line bg-surface-2 px-2.5 py-1.5 text-xs leading-5 text-ink"
            >
              <option value="">全课程章节均衡抽题</option>
              {activeCourseMeta.chapters.map((ch) => (
                <option key={ch.title} value={ch.title}>
                  {ch.title} ({ch.questionCount} 题)
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {mode === "error-tag" ? (
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-2xs text-subtle">错因筛选</span>
            <select
              value={errorTag}
              onChange={(e) => onChangeErrorTag(e.target.value)}
              className="h-9 rounded-control border border-line bg-surface-2 px-2.5 py-1.5 text-xs leading-5 text-ink"
            >
              <option value="">
                全部错题与待清错因 ({homeData.totalWrongPool})
              </option>
              {getErrorTagsForCourse(courseKey).map((tag) => (
                <option key={tag} value={tag}>
                  {tag} ({homeData.errorTagCounts[tag] ?? 0} 题)
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="flex flex-col gap-1 text-xs">
          <span className="text-2xs text-subtle">本组题量</span>
          <select
            value={size}
            onChange={(e) => onChangeSize(Number(e.target.value))}
            className="h-9 rounded-control border border-line bg-surface-2 px-2.5 py-1.5 font-mono text-xs leading-5 num text-ink"
          >
            {[5, 10, 15, 20, 30].map((n) => (
              <option key={n} value={n}>
                {n} 题
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-3 pb-1 text-xs text-muted">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={onlyFourOption}
              onChange={(e) => onChangeOnlyFourOption(e.target.checked)}
              className="accent-accent"
            />
            仅刷 4 选项公考题
          </label>

          {mode === "due" ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeScheduled}
                onChange={(e) => onChangeIncludeScheduled(e.target.checked)}
                className="accent-accent"
              />
              含未到期已排期题 ({homeData.totalScheduled})
            </label>
          ) : null}

          {mode === "timed" ? (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={favoritesOnly}
                  onChange={(e) => onChangeFavoritesOnly(e.target.checked)}
                  className="accent-accent"
                />
                仅收藏 ({homeData.totalFavorites})
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={enableTimer}
                  onChange={(e) => onChangeEnableTimer(e.target.checked)}
                  className="accent-accent"
                />
                考场倒计时
              </label>
            </>
          ) : null}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => onStartQueue()}
          className="tap-control ml-auto inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Play className="size-3.5" aria-hidden />
          {loading
            ? "正在组卷..."
            : hasFetched
              ? "重新抽题组卷"
              : "开始本组练习"}
        </button>
      </div>

      {primaryExamTagMeta ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3 text-xs">
          {availableExamTags.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-2xs text-subtle">真题考区：</span>
              {availableExamTags.map((meta) => {
                const active =
                  examScope !== "all" && meta.tag === primaryExamTagMeta.tag;
                return (
                  <button
                    key={meta.tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onChangeExamTag(meta.tag);
                      onChangeExamYear(null);
                      if (examScope === "all") onChangeExamScope("only");
                    }}
                    className={cn(
                      "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                      active
                        ? "border-accent bg-accent-soft font-medium text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {meta.label} ({meta.questionCount})
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-2xs text-subtle">专题范围：</span>
            {(
              [
                ["all", `全部（原课+${primaryExamTagMeta.label}）`],
                [
                  "only",
                  `仅${primaryExamTagMeta.label} (${primaryExamTagMeta.questionCount}题)`,
                ],
                ["exclude", `仅原课（不含${primaryExamTagMeta.label}）`],
              ] as const
            ).map(([scopeId, label]) => (
              <button
                key={scopeId}
                type="button"
                aria-pressed={examScope === scopeId}
                onClick={() => {
                  onChangeExamScope(scopeId);
                  onChangeExamTag(primaryExamTagMeta.tag);
                  if (scopeId !== "only") onChangeExamYear(null);
                }}
                className={cn(
                  "rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  examScope === scopeId
                    ? "border-mark bg-mark-soft font-medium text-ink"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {examScope === "only" && primaryExamTagMeta.years.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-2xs text-subtle">年份套卷：</span>
              <button
                type="button"
                aria-pressed={examYear === null}
                onClick={() => onChangeExamYear(null)}
                className={cn(
                  "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                  examYear === null
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                全部年份
              </button>
              {primaryExamTagMeta.years.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={examYear === yr}
                  onClick={() => {
                    onChangeExamYear(yr);
                    if (size < 20) onChangeSize(20);
                  }}
                  className={cn(
                    "rounded-control border px-2 py-0.5 font-mono text-2xs num transition-colors",
                    examYear === yr
                      ? "border-accent bg-accent-soft font-medium text-accent"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {yr}
                </button>
              ))}
            </div>
          ) : null}
          </div>
        </div>
      ) : null}

      {mode === "weak" && homeData.weakTargets.length > 0 ? (() => {
        const courseFiltered =
          courseKey !== "all"
            ? homeData.weakTargets.filter((t) => t.courseKey === courseKey)
            : homeData.weakTargets;
        const shownTargets =
          courseFiltered.length > 0 ? courseFiltered : homeData.weakTargets;
        return (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-2xs">
          <span className="text-subtle">
            {courseKey !== "all" && courseFiltered.length > 0
              ? "本课粉笔高 ROI 缺口："
              : "粉笔高 ROI 缺口参考："}
          </span>
          {shownTargets.slice(0, 4).map((t) => (
            <button
              key={`${t.courseKey}/${t.lessonId}`}
              type="button"
              onClick={() => {
                onChangeCourseKey(t.courseKey);
                onStartQueue({
                  mode: "weak",
                  courseKey: t.courseKey,
                  keypointPath: t.keypointPath,
                });
              }}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink hover:border-accent/50 hover:text-accent"
            >
              <span>
                {t.courseTitle} · {t.title}
              </span>
              <span className="font-mono num text-negative">
                -{t.gapPt.toFixed(1)}pt
              </span>
            </button>
          ))}
        </div>
        );
      })() : null}
    </section>
  );
}

export function PracticeReadyCard({
  mode,
  onStart,
}: {
  mode: PracticeMode;
  onStart: () => void;
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
            <Sparkles className="size-3.5" aria-hidden />
            按需组卷已就绪（{MODE_OPTIONS.find((m) => m.mode === mode)?.label}）
          </p>
          <h2 className="font-display text-lg text-ink">
            选好上方条件后点击「开始本组练习」
          </h2>
          <p className="text-xs text-muted">
            每次仅拉取当前一组题包，保持首屏轻快；所有提交与错因直接落入本机{" "}
            <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-2xs">
              learning.db
            </code>
            。
          </p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="tap-control inline-flex items-center gap-1.5 rounded-control bg-mark px-4 py-2 text-xs font-medium text-mark-ink transition-opacity hover:opacity-90"
        >
          立即抽题开练
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </section>
  );
}

export function PracticeRecentRuns({
  recentRuns,
  courseTitleMap,
}: {
  recentRuns: readonly LearningDrillRunRecord[];
  courseTitleMap: Readonly<Record<string, string>>;
}) {
  if (recentRuns.length === 0) return null;
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <h2 className="flex items-center gap-1.5 text-xs font-medium text-subtle">
        <History className="size-3.5" aria-hidden />
        最近刷题记录（learning.db）
      </h2>
      <ul className="mt-3 divide-y divide-line text-xs">
        {recentRuns.slice(0, 6).map((run) => {
          const acc =
            run.size > 0 ? Math.round((run.correct / run.size) * 100) : 0;
          return (
            <li
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted">
                  {run.courseKey === "all"
                    ? "全站"
                    : (courseTitleMap[run.courseKey] ?? run.courseKey)}
                </span>
                <span className="font-medium text-ink">
                  {MODE_OPTIONS.find(
                    (m) => m.mode === run.kind.replace("practice:", ""),
                  )?.label ?? run.kind.replace("practice:", "")}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono text-2xs num text-muted">
                <span>
                  {run.correct}/{run.size}（{acc}%）
                </span>
                <span>{(run.durationMs / 1000).toFixed(0)}s</span>
                <span className="text-subtle">{formatDateTime(run.at)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
