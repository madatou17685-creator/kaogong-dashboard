"use client";

import { useMemo } from "react";
import { BookOpen, ChevronRight, ClipboardList, Clock3 } from "lucide-react";
import { EmptyState } from "@/components/states";
import { ExportProgressButton } from "@/components/tutorial/export-progress-button";
import { ImportProgressButton } from "@/components/tutorial/import-progress-button";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import {
  formatTutorialTime,
  type TutorialLearningCatalog,
  type TutorialLearningStats,
  type TutorialLearningTutorial,
} from "@/lib/tutorial-learning";

function SkeletonLine({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block animate-pulse rounded-md bg-surface-2 ${className}`}
    />
  );
}

function formatRate(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function TutorialRow({
  tutorial,
  stats,
  ready,
  index,
}: {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats | null;
  ready: boolean;
  index: number;
}) {
  const firstPage = tutorial.pages[0];
  const primaryPageId =
    stats?.lastPageId ?? tutorial.defaultPageId ?? firstPage?.pageId ?? null;
  const canStart = tutorial.available && primaryPageId !== null;
  const primaryLabel =
    stats?.hasPageActivity && stats.lastPageNumber
      ? stats.lastPageFallback
        ? "回到默认页"
        : `继续上次第 ${stats.lastPageNumber} 页`
      : "开始学习";
  const showFirstPage =
    canStart && firstPage !== undefined && firstPage.pageId !== primaryPageId;
  const readPct =
    tutorial.importedPages > 0
      ? Math.min(100, ((stats?.readPages ?? 0) / tutorial.importedPages) * 100)
      : 0;
  const answeredPct =
    tutorial.exampleCount > 0
      ? Math.min(
          100,
          ((stats?.answeredExamples ?? 0) / tutorial.exampleCount) * 100,
        )
      : 0;

  return (
    <li className="px-5 py-5 transition-colors hover:bg-surface-2/30">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 gap-4">
          <span className="mt-0.5 font-mono text-2xs num text-subtle">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold tracking-tight text-ink">
                {tutorial.title}
              </h2>
              {tutorial.subtitle ? (
                <p className="text-xs text-muted">{tutorial.subtitle}</p>
              ) : null}
            </div>

            {!tutorial.available ? (
              <p className="mt-2 text-xs leading-5 text-muted">
                还没有导入这一教程 · 运行{" "}
                <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-ink">
                  {tutorial.buildCommand}
                </code>{" "}
                后再回来。
              </p>
            ) : !ready || !stats ? (
              <div className="mt-4 space-y-2">
                <SkeletonLine className="h-1 w-full" />
                <SkeletonLine className="h-3 w-2/3" />
              </div>
            ) : (
              <>
                <div className="mt-3 flex items-center gap-3">
                  <span className="w-8 shrink-0 text-2xs text-subtle">阅读</span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${readPct}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-2xs num text-subtle">
                    已读 {stats.readPages}/{tutorial.importedPages} 页
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <span className="w-8 shrink-0 text-2xs text-subtle">练习</span>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full bg-positive/70"
                      style={{ width: `${answeredPct}%` }}
                    />
                  </div>
                  <span className="shrink-0 text-2xs num text-subtle">
                    已答 {stats.answeredExamples}/{tutorial.exampleCount} 题
                  </span>
                </div>
                <p className="mt-1 text-2xs text-subtle">
                  已导入 {tutorial.importedPages}/{tutorial.totalPages} 页 ·
                  未导入页不计入未读
                </p>

                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-2xs text-muted">
                  <span>
                    首答正确率{" "}
                    <span className="num text-ink">
                      {formatRate(stats.firstAttemptAccuracy)}
                    </span>
                    <span className="ml-1 text-subtle">
                      n={stats.firstAttemptSamples}
                    </span>
                  </span>
                  <span>
                    最近答对率{" "}
                    <span className="num text-ink">
                      {formatRate(stats.recentAccuracy)}
                    </span>
                    <span className="ml-1 text-subtle">
                      n={stats.answeredExamples}
                    </span>
                  </span>
                  <span>
                    今天待复习{" "}
                    <span className="num text-ink">{stats.reviewCount}</span> 题
                  </span>
                  <span className="text-subtle">
                    已排期{" "}
                    <span className="num text-ink">
                      {stats.scheduledReviewCount}
                    </span>{" "}
                    题
                  </span>
                </div>
                <p className="mt-1 text-2xs text-subtle">
                  本机教程作答；首答与最近答对分开计数，n=0 显示 —。
                </p>
                {stats.firstAttemptSamples !== stats.answeredExamples ? (
                  <p className="mt-1 text-2xs text-subtle">
                    首答可追溯 {stats.firstAttemptSamples}/
                    {stats.answeredExamples} 题：旧记录曾被截断，其余题不计入首答率。
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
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
          {showFirstPage ? (
            <ButtonLink
              href={`${tutorial.basePath}/${firstPage.pageId}`}
              prefetch={false}
              variant="ghost"
              size="sm"
            >
              从第一页开始
            </ButtonLink>
          ) : null}
          <span className="text-2xs text-subtle">
            {tutorial.exampleCount} 道例题 · {tutorial.importedPages}/
            {tutorial.totalPages} 页已导入
          </span>
        </div>
      </div>

      {tutorial.available ? (
        <details className="mt-3 text-2xs leading-5 text-subtle">
          <summary className="cursor-pointer select-none text-muted transition-colors hover:text-ink">
            内容信息
          </summary>
          <div className="mt-2 space-y-1">
            <p>
              已导入 {tutorial.importedPages}/{tutorial.totalPages} 页 · 例题{" "}
              {tutorial.exampleCount} · 原稿页 {tutorial.pdfPageCount}
            </p>
            <p>
              构建时间{" "}
              {tutorial.fetchedAt
                ? formatTutorialTime(Date.parse(tutorial.fetchedAt))
                : "—"}{" "}
              · 维护命令{" "}
              <code className="text-muted">{tutorial.buildCommand}</code>
            </p>
          </div>
        </details>
      ) : null}
    </li>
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
  const { ready, statsByKey, continueTarget } =
    useTutorialLearning(visibleCatalog);
  const { review: fullReview } = useTutorialLearning(catalog);
  const availableCount = visibleTutorials.filter(
    (tutorial) => tutorial.available,
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="学习 / 教程"
        title="教程"
        description="学习中心：继续上次页面、回看错题与笔记；学习记录只保存在本机浏览器。"
        actions={
          reviewHref ? (
            <ButtonLink
              href={reviewHref}
              prefetch={false}
              variant="secondary"
              size="sm"
            >
              <ClipboardList className="size-3.5" aria-hidden />
              复习中心
            </ButtonLink>
          ) : undefined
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
      ) : continueTarget ? (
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
                第 {continueTarget.pageNumber} 页 · {continueTarget.pageTitle}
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
                catalog.tutorials.find(
                  (tutorial) =>
                    tutorial.tutorialKey === continueTarget.tutorialKey,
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
                  : "开始第一页"}
              <ChevronRight className="size-4" aria-hidden />
            </ButtonLink>
          </div>
        </section>
      ) : (
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="还没有可学习的教程内容"
            description="先按下方任一教程的提示运行构建命令；内容导入后这里会显示真实续学入口。"
          />
        </section>
      )}

      {visibleTutorials.length === 0 ? (
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="暂无教程"
            description="教程目录为空；先构建内容再回到本页。"
          />
        </section>
      ) : (
        <section
          aria-label="教程列表"
          className="overflow-hidden rounded-card border border-line bg-surface"
        >
          <ul className="divide-y divide-line">
            {visibleTutorials.map((tutorial, index) => (
              <TutorialRow
                key={tutorial.tutorialKey}
                tutorial={tutorial}
                stats={statsByKey[tutorial.tutorialKey] ?? null}
                ready={ready}
                index={index}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">复习与回看</h2>
          <p className="mt-1 text-2xs leading-5 text-subtle">
            {ready
              ? fullReview.totalDue === 0
                ? `今天没有到期复习 · 已排期 ${fullReview.totalScheduled} 道 · 收藏 ${fullReview.favorites.length} · 笔记 ${fullReview.notes.length} · 书签 ${fullReview.bookmarks.length}`
                : `今天待复习 ${fullReview.totalDue} 道 · 已排期 ${fullReview.totalScheduled} 道 · 收藏 ${fullReview.favorites.length} · 笔记 ${fullReview.notes.length} · 书签 ${fullReview.bookmarks.length}`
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

      {availableCount === 0 ? (
        <p className="text-2xs leading-5 text-subtle">
          当前没有已导入内容；运行各教程行里的构建命令后再刷新。库为空不显示假数字。
        </p>
      ) : null}
    </div>
  );
}
