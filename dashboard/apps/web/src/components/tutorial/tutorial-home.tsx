"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronRight,
  ClipboardList,
  Clock3,
} from "lucide-react";
import { EmptyState } from "@/components/states";
import { ExportProgressButton } from "@/components/tutorial/export-progress-button";
import { ImportProgressButton } from "@/components/tutorial/import-progress-button";
import { TutorialSearch } from "@/components/tutorial/search-dialog";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SectionHeader } from "@/components/ui/section";
import {
  formatTutorialTime,
  selectContinueTarget,
  type TutorialLearningCatalog,
  type TutorialLearningStats,
  type TutorialLearningTutorial,
} from "@/lib/tutorial-learning";
import {
  countReviewItemsForKeys,
  formatEstimatedMinutes,
  groupTutorialsByModule,
  resolveTutorialCourseStatus,
  TUTORIAL_COURSE_STATUS_LABEL,
  type TutorialCourseStatus,
} from "@/lib/tutorial-course-status";

function SkeletonLine({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block animate-pulse rounded-md bg-surface-2 ${className}`}
    />
  );
}

const STATUS_CLASS: Record<TutorialCourseStatus, string> = {
  unimported: "border-line bg-surface-2 text-subtle",
  "not-started": "border-line bg-surface-2 text-muted",
  "in-progress": "border-accent/30 bg-accent-soft text-accent",
  "review-due": "border-warning/30 bg-warning-soft text-warning",
  completed: "border-positive/30 bg-positive-soft text-positive",
};

function CourseStatusBadge({ status }: { status: TutorialCourseStatus }) {
  return (
    <span
      data-course-status={status}
      className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-2xs font-medium leading-4 ${STATUS_CLASS[status]}`}
    >
      {TUTORIAL_COURSE_STATUS_LABEL[status]}
    </span>
  );
}

function formatRate(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function courseMeta(tutorial: TutorialLearningTutorial): string {
  const parts = [
    `${tutorial.chapterCount ?? 0} 组`,
    `${tutorial.totalPages} 页`,
    `${tutorial.exampleCount} 例题`,
    `${tutorial.keypointCount ?? 0} 考点`,
  ];
  const estimate = formatEstimatedMinutes(tutorial.estimatedMinutes);
  if (estimate) parts.push(estimate);
  return parts.join(" · ");
}

function CourseProgress({
  tutorial,
  stats,
}: {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats;
}) {
  const readPct =
    tutorial.importedPages > 0
      ? Math.min(100, (stats.readPages / tutorial.importedPages) * 100)
      : 0;
  const answeredPct =
    tutorial.exampleCount > 0
      ? Math.min(100, (stats.answeredExamples / tutorial.exampleCount) * 100)
      : 0;
  return (
    <div className="mt-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="w-8 shrink-0 text-2xs text-subtle">阅读</span>
        <Progress
          value={readPct}
          label="已读页数"
          className="min-w-0 flex-1"
        />
        <span className="shrink-0 text-2xs num text-subtle">
          已读 {stats.readPages}/{tutorial.importedPages} 页
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-8 shrink-0 text-2xs text-subtle">练习</span>
        <Progress
          value={answeredPct}
          tone="positive"
          label="已答例题数"
          className="min-w-0 flex-1"
        />
        <span className="shrink-0 text-2xs num text-subtle">
          已答 {stats.answeredExamples}/{tutorial.exampleCount} 题
        </span>
      </div>
    </div>
  );
}

function TutorialCourseCard({
  tutorial,
  stats,
  ready,
}: {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats | null;
  ready: boolean;
}) {
  const status = stats
    ? resolveTutorialCourseStatus({
        available: tutorial.available,
        importedPages: tutorial.importedPages,
        exampleCount: tutorial.exampleCount,
        readPages: stats.readPages,
        answeredExamples: stats.answeredExamples,
        dueReviews: stats.reviewCount,
      })
    : null;
  const firstPageId = tutorial.pages[0]?.pageId ?? null;
  const primaryPageId =
    stats?.lastPageId ?? tutorial.defaultPageId ?? firstPageId;
  const canStart = tutorial.available && primaryPageId !== null;
  const primaryLabel =
    stats?.hasPageActivity && stats.lastPageNumber
      ? stats.lastPageFallback
        ? "回到默认页"
        : `继续上次第 ${stats.lastPageNumber} 页`
      : "开始学习";
  const hasStarted =
    status === "in-progress" ||
    status === "review-due" ||
    status === "completed";
  const lastVisitedAt = stats?.lastVisitedAt ?? null;

  return (
    <article
      data-course-card={tutorial.tutorialKey}
      className="flex h-full flex-col rounded-card border border-line bg-surface p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {tutorial.moduleName ? (
            <p className="text-2xs font-medium uppercase tracking-[0.12em] text-subtle">
              {tutorial.moduleName}
            </p>
          ) : null}
          <h3 className="mt-1.5 text-base font-semibold tracking-tight text-ink">
            <Link
              href={tutorial.basePath}
              prefetch={false}
              className="tap-control inline-flex items-center transition-colors hover:text-accent"
            >
              {tutorial.title}
            </Link>
          </h3>
          {tutorial.subtitle ? (
            <p className="mt-1 text-xs leading-5 text-muted">
              {tutorial.subtitle}
            </p>
          ) : null}
        </div>
        {status ? (
          <CourseStatusBadge status={status} />
        ) : (
          <SkeletonLine className="h-5 w-14" />
        )}
      </div>

      {tutorial.available ? (
        <p className="mt-3 text-2xs num text-subtle">{courseMeta(tutorial)}</p>
      ) : (
        <p className="mt-3 text-2xs text-subtle">
          本地尚未导入；构建命令在页面底部「内容信息」。
        </p>
      )}

      {!ready || !stats ? (
        <div className="mt-4 space-y-2">
          <SkeletonLine className="h-1 w-full" />
          <SkeletonLine className="h-1 w-4/5" />
        </div>
      ) : hasStarted ? (
        <CourseProgress tutorial={tutorial} stats={stats} />
      ) : null}

      {ready && stats && hasStarted ? (
        <div className="mt-3 space-y-1 text-2xs">
          <p className={stats.reviewCount > 0 ? "text-warning" : "text-subtle"}>
            今天待复习{" "}
            <span className="num text-ink">{stats.reviewCount}</span> 题
            <span className="text-subtle">
              {" "}
              · 已排期{" "}
              <span className="num text-ink">{stats.scheduledReviewCount}</span>{" "}
              题
            </span>
          </p>
          {stats.firstAttemptSamples > 0 || stats.answeredExamples > 0 ? (
            <p className="text-subtle">
              首答正确率{" "}
              <span className="num text-ink">
                {formatRate(stats.firstAttemptAccuracy)}
              </span>{" "}
              <span className="num">n={stats.firstAttemptSamples}</span>
              <span aria-hidden> · </span>
              最近答对率{" "}
              <span className="num text-ink">
                {formatRate(stats.recentAccuracy)}
              </span>{" "}
              <span className="num">n={stats.answeredExamples}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {ready && lastVisitedAt !== null && lastVisitedAt > 0 ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-2xs text-subtle">
          <Clock3 className="size-3" aria-hidden />
          上次学习 {formatTutorialTime(lastVisitedAt)}
          {stats?.lastPageNumber && !stats.lastPageFallback
            ? ` · 第 ${stats.lastPageNumber} 页`
            : ""}
        </p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        {canStart ? (
          <ButtonLink
            href={`${tutorial.basePath}/${primaryPageId}`}
            prefetch={false}
            variant="secondary"
            size="sm"
          >
            {primaryLabel}
            <ChevronRight className="size-3" aria-hidden />
          </ButtonLink>
        ) : null}
        <ButtonLink
          href={tutorial.basePath}
          prefetch={false}
          variant="ghost"
          size="sm"
        >
          课程目录
        </ButtonLink>
      </div>
    </article>
  );
}

export function TutorialHome({
  catalog,
  reviewHref = null,
}: {
  catalog: TutorialLearningCatalog;
  reviewHref?: string | null;
}) {
  // 申论已独立为 /shenlun 一级入口：教程页永久只保留 6 张行测卡。
  const visibleTutorials = useMemo(
    () =>
      catalog.tutorials.filter(
        (tutorial) =>
          tutorial.tutorialKey !== "shenlun" &&
          tutorial.tutorialKey !== "shenlun-fangfa",
      ),
    [catalog],
  );
  const visibleCatalog = useMemo(
    () => ({ ...catalog, tutorials: visibleTutorials }),
    [catalog, visibleTutorials],
  );
  // 只调用一次：读全量 catalog 以便保留 fullReview 兼容口径；
  // 卡片与 footer 只消费 6 门行测，申论不计入首页任何数字。
  const { ready, statsByKey, progressByKey, review: fullReview } =
    useTutorialLearning(catalog);
  const continueTarget = useMemo(
    () =>
      ready ? selectContinueTarget(visibleCatalog, progressByKey) : null,
    [ready, visibleCatalog, progressByKey],
  );
  const visibleKeys = useMemo(
    () => new Set(visibleTutorials.map((tutorial) => tutorial.tutorialKey)),
    [visibleTutorials],
  );
  const reviewCounts = useMemo(
    () => countReviewItemsForKeys(fullReview, visibleKeys),
    [fullReview, visibleKeys],
  );
  const moduleGroups = useMemo(
    () => groupTutorialsByModule(visibleTutorials),
    [visibleTutorials],
  );
  const allUnavailable =
    ready &&
    visibleTutorials.length > 0 &&
    visibleTutorials.every((tutorial) => !tutorial.available);

  return (
    <div data-tutorial-home className="space-y-8">
      <PageHeader
        eyebrow="学习 / 教程"
        title="教程"
        description="学习中心：继续上次页面、回看错题与笔记；学习记录只保存在本机浏览器。"
        actions={
          <>
            <TutorialSearch defaultScope="all" />
            {reviewHref ? (
              <ButtonLink
                href={reviewHref}
                prefetch={false}
                variant="secondary"
                size="sm"
              >
                <ClipboardList className="size-3.5" aria-hidden />
                复习中心
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {!ready ? (
        <section className="rounded-card border border-line bg-surface p-6">
          <SkeletonLine className="h-3 w-20" />
          <SkeletonLine className="mt-3 h-6 w-52" />
          <SkeletonLine className="mt-2 h-3 w-72" />
          <div className="mt-4 flex gap-2">
            <SkeletonLine className="h-9 w-28" />
            <SkeletonLine className="h-9 w-24" />
          </div>
        </section>
      ) : allUnavailable || visibleTutorials.length === 0 ? (
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="还没有可学习的教程内容"
            description="内容导入后，这里会按模块显示 6 门行测课程与真实进度；构建命令见页面底部「内容信息」。"
          />
        </section>
      ) : (
        <>
          {continueTarget ? (
            <section className="rounded-card border border-line bg-surface p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                  <p className="eyebrow text-accent">
                    {continueTarget.isContinue ? "继续学习" : "开始学习"}
                  </p>
                  <h2 className="mt-2 font-display text-2xl tracking-tight text-ink">
                    {continueTarget.tutorialTitle}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    第 {continueTarget.pageNumber} 页 ·{" "}
                    {continueTarget.pageTitle}
                    {continueTarget.fallback
                      ? "（上次页面已不在目录，已回到默认页）"
                      : ""}
                  </p>
                  {continueTarget.lastVisitedAt !== null &&
                  Number.isFinite(continueTarget.lastVisitedAt) &&
                  continueTarget.lastVisitedAt > 0 ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-2xs text-subtle">
                      <Clock3 className="size-3" aria-hidden />
                      {formatTutorialTime(continueTarget.lastVisitedAt)}
                    </p>
                  ) : null}
                </div>
                <ButtonLink
                  href={`${
                    visibleTutorials.find(
                      (tutorial) =>
                        tutorial.tutorialKey ===
                        continueTarget.tutorialKey,
                    )?.basePath ?? "/tutorials"
                  }/${continueTarget.pageId}`}
                  prefetch={false}
                  variant="primary"
                  size="md"
                >
                  {continueTarget.fallback
                    ? "回到默认页"
                    : continueTarget.isContinue
                      ? "继续这一页"
                      : "从第一门开始"}
                  <ChevronRight className="size-4" aria-hidden />
                </ButtonLink>
              </div>
            </section>
          ) : (
            <section className="rounded-card border border-line bg-surface px-5 py-10">
              <EmptyState
                icon={<BookOpen className="size-5" aria-hidden />}
                title="还没有可学习的教程内容"
                description="先在页面底部查看构建命令；内容导入后这里会显示真实续学入口。"
              />
            </section>
          )}

          <div className="space-y-8">
            {moduleGroups.map((group) => (
              <section
                key={group.moduleName}
                data-course-group={group.moduleName}
                className="space-y-3"
              >
                <SectionHeader
                  title={group.moduleName}
                  description={`${group.tutorials.length} 门课程`}
                />
                <div className="grid gap-4 xl:grid-cols-2">
                  {group.tutorials.map((tutorial) => (
                    <TutorialCourseCard
                      key={tutorial.tutorialKey}
                      tutorial={tutorial}
                      stats={statsByKey[tutorial.tutorialKey] ?? null}
                      ready={ready}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <section
        data-tutorial-review-footer
        className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6"
      >
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">复习与回看</h2>
          <p className="mt-1 text-2xs leading-5 text-subtle">
            {ready
              ? reviewCounts.due === 0
                ? `全部教程：今天没有到期复习 · 已排期 ${reviewCounts.scheduled} 道 · 收藏 ${reviewCounts.favorites} · 笔记 ${reviewCounts.notes} · 书签 ${reviewCounts.bookmarks}`
                : `全部教程：待复习 ${reviewCounts.due} 道 · 已排期 ${reviewCounts.scheduled} 道 · 收藏 ${reviewCounts.favorites} · 笔记 ${reviewCounts.notes} · 书签 ${reviewCounts.bookmarks}`
              : "正在读取本机学习记录…"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {reviewHref ? (
            <ButtonLink
              href={reviewHref}
              prefetch={false}
              variant="secondary"
              size="sm"
            >
              <ClipboardList className="size-3" aria-hidden />
              打开复习中心
            </ButtonLink>
          ) : null}
          <ImportProgressButton
            tutorials={visibleTutorials.map((tutorial) => ({
              key: tutorial.tutorialKey,
              title: tutorial.title,
            }))}
          />
          <ExportProgressButton
            tutorialKeys={visibleTutorials.map(
              (tutorial) => tutorial.tutorialKey,
            )}
          />
        </div>
      </section>

      <details
        data-tutorial-content-info
        className="rounded-card border border-line bg-surface px-5 py-4 text-2xs leading-5 text-subtle"
      >
        <summary className="cursor-pointer select-none text-muted transition-colors hover:text-ink">
          内容信息
        </summary>
        <ul className="mt-3 space-y-2">
          {visibleTutorials.map((tutorial) => (
            <li key={tutorial.tutorialKey} className="min-w-0">
              <span className="text-ink">{tutorial.title}</span>
              <span className="ml-2">
                已导入 {tutorial.importedPages}/{tutorial.totalPages} 页
              </span>
              <span className="ml-2">
                快照{" "}
                {tutorial.fetchedAt
                  ? formatTutorialTime(Date.parse(tutorial.fetchedAt))
                  : "—"}
              </span>
              <code className="ml-2 text-muted">{tutorial.buildCommand}</code>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
