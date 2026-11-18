"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, ClipboardList, Star, Target } from "lucide-react";
import { CourseStatusBadge } from "@/components/tutorial/course-status-badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { SectionHeader } from "@/components/ui/section";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import {
  formatTutorialTime,
  type TutorialLearningCatalog,
  type TutorialLearningStats,
  type TutorialLearningTutorial,
  type TutorialProgress,
} from "@/lib/tutorial-learning";
import {
  buildTutorialOutlineGroups,
  type TutorialOutlineGroup,
} from "@/lib/tutorial-outline-groups";
import {
  formatEstimatedMinutes,
  resolveTutorialCourseStatus,
  tutorialCourseCode,
} from "@/lib/tutorial-course-status";
import { cn } from "@/lib/cn";
import type { TutorialIndex } from "@kg/tutorial";

function formatRate(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

function CourseChapter({
  group,
  open,
  onToggle,
  tutorial,
  pageNumbers,
  exampleCounts,
  stats,
  progress,
}: {
  group: TutorialOutlineGroup;
  open: boolean;
  onToggle: () => void;
  tutorial: TutorialLearningTutorial;
  pageNumbers: Map<string, number>;
  exampleCounts: Map<string, number>;
  stats: TutorialLearningStats | null;
  progress: TutorialProgress | null;
}) {
  const numbers = group.pages
    .map((page) => pageNumbers.get(page.id))
    .filter((value): value is number => typeof value === "number");
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  const range =
    first === undefined
      ? "—"
      : last === undefined || last === first
        ? `第 ${first} 页`
        : `第 ${first}–${last} 页`;
  const readCount = progress
    ? group.pages.filter((page) => Boolean(progress.pages[page.id])).length
    : 0;
  const exampleCount = group.pages.reduce(
    (sum, page) => sum + (exampleCounts.get(page.id) ?? 0),
    0,
  );

  return (
    <div data-course-chapter={group.id}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          "flex w-full items-start gap-2 px-4 py-3 text-left transition-colors hover:bg-surface-2/60",
          open ? "text-ink" : "text-muted",
        )}
      >
        <ChevronRight
          className={cn(
            "mt-1 size-3 shrink-0 text-subtle transition-transform motion-reduce:transition-none",
            open ? "rotate-90" : "",
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium">
            {group.title}
          </span>
          <span className="mt-0.5 block text-2xs num text-subtle">
            {range} · 已读 {readCount}/{group.pages.length} ·{" "}
            {exampleCount} 例题
          </span>
        </span>
      </button>

      {open ? (
        <ol className="border-t border-line px-2 py-1">
          {group.pages.map((page) => {
            const pageNumber = pageNumbers.get(page.id);
            const read = progress ? Boolean(progress.pages[page.id]) : false;
            const bookmarked = progress
              ? progress.bookmarks.includes(page.id)
              : false;
            const isLast = stats?.lastPageId === page.id;
            const examples = exampleCounts.get(page.id) ?? 0;
            return (
              <li key={page.id}>
                <Link
                  href={`${tutorial.basePath}/${page.id}`}
                  prefetch={false}
                  data-course-page-row={page.id}
                  data-last-page={isLast ? "true" : undefined}
                  className={cn(
                    "tap-control flex items-start gap-2 rounded-[2px] px-2 py-1.5 text-xs leading-5 transition-colors",
                    isLast
                      ? "bg-mark-soft text-ink"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "w-7 shrink-0 text-right num",
                      isLast ? "text-mark" : "text-subtle",
                    )}
                  >
                    {pageNumber ?? "—"}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    {page.title}
                  </span>
                  {isLast ? (
                    <span className="shrink-0 text-2xs text-mark">上次</span>
                  ) : null}
                  <span
                    className={cn(
                      "shrink-0 text-2xs num",
                      isLast ? "text-muted" : "text-subtle",
                    )}
                  >
                    {examples > 0 ? `${examples} 题` : ""}
                  </span>
                  {bookmarked ? (
                    <Star
                      className="mt-1 size-3 shrink-0 fill-warning text-warning"
                      aria-label="已书签"
                    />
                  ) : null}
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      read ? "bg-positive" : "bg-transparent",
                    )}
                    title={read ? "已浏览" : undefined}
                    aria-label={read ? "已浏览" : undefined}
                  />
                </Link>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

export function TutorialCourseDetail({
  tutorial,
  index,
  sourceLabel,
  sourceNote = null,
  reviewHref = null,
}: {
  tutorial: TutorialLearningTutorial;
  index: TutorialIndex;
  sourceLabel: string;
  sourceNote?: string | null;
  reviewHref?: string | null;
}) {
  const singleCatalog = useMemo<TutorialLearningCatalog>(
    () => ({ tutorials: [tutorial] }),
    [tutorial],
  );
  const { ready, statsByKey, progressByKey } =
    useTutorialLearning(singleCatalog);
  const stats = statsByKey[tutorial.tutorialKey] ?? null;
  const progress = progressByKey[tutorial.tutorialKey] ?? null;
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

  const groups = useMemo(
    () => buildTutorialOutlineGroups(index),
    [index],
  );
  const pageNumbers = useMemo(
    () =>
      new Map(
        index.outlinePages.map((page, position) => [page.id, position + 1]),
      ),
    [index.outlinePages],
  );
  const exampleCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const page of tutorial.pages) {
      map.set(
        page.pageId,
        page.blocks.filter((block) => block.type === "example-reveal").length,
      );
    }
    return map;
  }, [tutorial.pages]);

  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!ready) return;
    const lastPageId = stats?.lastPageId ?? null;
    const targetGroup =
      (lastPageId
        ? groups.find((group) =>
            group.pages.some((page) => page.id === lastPageId),
          )
        : null) ?? groups[0];
    if (!targetGroup) return;
    setOpenGroups((previous) => {
      if (previous.size > 0) return previous;
      return new Set([targetGroup.id]);
    });
  }, [ready, stats?.lastPageId, groups]);

  const firstPageId = tutorial.pages[0]?.pageId ?? null;
  const targetPageId =
    stats?.lastPageId ?? tutorial.defaultPageId ?? firstPageId;
  const primaryLabel =
    stats?.hasPageActivity && stats.lastPageNumber
      ? stats.lastPageFallback
        ? "回到默认页"
        : `继续上次第 ${stats.lastPageNumber} 页`
      : "开始学习";

  const metaParts = [
    `${groups.length} 组`,
    `${tutorial.totalPages} 页`,
    `${tutorial.exampleCount} 例题`,
    `${tutorial.keypointCount ?? 0} 考点`,
  ];
  const estimate = formatEstimatedMinutes(tutorial.estimatedMinutes);
  if (estimate) metaParts.push(estimate);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((previous) => {
      const next = new Set(previous);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  return (
    <div data-tutorial-course-detail className="space-y-8">
      <PageHeader
        eyebrow={tutorial.moduleName ?? "学习 / 教程"}
        title={tutorial.title}
        description={tutorial.subtitle}
        catalog={
          <>
            <span>课程代码 {tutorialCourseCode(tutorial.tutorialKey)}</span>
            <span>
              已导入 {tutorial.importedPages}/{tutorial.totalPages} 页
            </span>
            {status ? (
              <CourseStatusBadge status={status} />
            ) : (
              <span>正在读取学习记录…</span>
            )}
          </>
        }
        meta={<span>{metaParts.join(" · ")}</span>}
        actions={
          <>
            {ready && targetPageId ? (
              <ButtonLink
                href={`${tutorial.basePath}/${targetPageId}`}
                prefetch={false}
                variant="mark"
                size="md"
              >
                {primaryLabel}
                <ChevronRight className="size-4" aria-hidden />
              </ButtonLink>
            ) : (
              <span className="text-xs text-subtle">正在读取学习记录…</span>
            )}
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
            {tutorial.tutorialKey === "shuliang" ||
            tutorial.tutorialKey === "tuxing" ? (
              <ButtonLink
                href={`${tutorial.basePath}/drills`}
                prefetch={false}
                variant="secondary"
                size="sm"
              >
                <Target className="size-3.5" aria-hidden />
                训练场
              </ButtonLink>
            ) : null}
          </>
        }
      />

      <section
        data-course-progress
        className="grid gap-4 sm:grid-cols-2"
      >
        <div className="rounded-card border border-line bg-surface p-5">
          <p className="catalog-no">READ / 阅读进度</p>
          <p className="mt-2 font-display text-2xl tracking-tight text-ink num">
            {stats?.readPages ?? 0}
            <span className="text-base text-subtle">
              /{tutorial.importedPages}
            </span>
            <span className="ml-1 text-sm text-muted">页</span>
          </p>
          <Progress
            value={
              tutorial.importedPages > 0
                ? Math.min(
                    100,
                    ((stats?.readPages ?? 0) / tutorial.importedPages) * 100,
                  )
                : 0
            }
            label="已读页数"
            className="mt-3"
          />
          <p className="mt-2 text-2xs text-subtle">
            已导入 {tutorial.importedPages}/{tutorial.totalPages} 页
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface p-5">
          <p className="catalog-no">PRACTICE / 练习进度</p>
          <p className="mt-2 font-display text-2xl tracking-tight text-ink num">
            {stats?.answeredExamples ?? 0}
            <span className="text-base text-subtle">
              /{tutorial.exampleCount}
            </span>
            <span className="ml-1 text-sm text-muted">题</span>
          </p>
          <Progress
            value={
              tutorial.exampleCount > 0
                ? Math.min(
                    100,
                    ((stats?.answeredExamples ?? 0) / tutorial.exampleCount) *
                      100,
                  )
                : 0
            }
            tone="positive"
            label="已答例题数"
            className="mt-3"
          />
          <p className="mt-2 text-2xs text-subtle">
            已答口径按历史 attempt；重做不回退
          </p>
        </div>
      </section>

      {ready && stats ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-subtle">
          {stats.firstAttemptSamples > 0 ? (
            <span>
              首答正确率{" "}
              <span className="num text-ink">
                {formatRate(stats.firstAttemptAccuracy)}
              </span>{" "}
              <span className="num">n={stats.firstAttemptSamples}</span>
            </span>
          ) : null}
          {stats.answeredExamples > 0 ? (
            <span>
              最近答对率{" "}
              <span className="num text-ink">
                {formatRate(stats.recentAccuracy)}
              </span>{" "}
              <span className="num">n={stats.answeredExamples}</span>
            </span>
          ) : null}
          {stats.reviewCount > 0 ? (
            <span className="text-warning">
              待复习 <span className="num">{stats.reviewCount}</span> 题 ·
              已排期 <span className="num">{stats.scheduledReviewCount}</span>{" "}
              题
            </span>
          ) : null}
          {stats.firstAttemptSamples === 0 &&
          stats.answeredExamples === 0 ? (
            <span>还没有作答记录；完成例题后这里显示正确率。</span>
          ) : null}
        </div>
      ) : null}

      <section aria-label="章节目录" className="space-y-3">
        <SectionHeader
          title="章节目录"
          description={`${groups.length} 组 · ${index.pages.length} 页已导入`}
        />
        {groups.length === 0 ? (
          <p className="text-xs text-subtle">当前没有可显示的页面。</p>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {groups.map((group) => (
              <CourseChapter
                key={group.id}
                group={group}
                open={openGroups.has(group.id)}
                onToggle={() => toggleGroup(group.id)}
                tutorial={tutorial}
                pageNumbers={pageNumbers}
                exampleCounts={exampleCounts}
                stats={stats}
                progress={progress}
              />
            ))}
          </div>
        )}
      </section>

      <details className="rounded-card border border-line bg-surface px-5 py-4 text-2xs leading-5 text-subtle">
        <summary className="cursor-pointer select-none text-muted transition-colors hover:text-ink">
          内容信息与来源
        </summary>
        <div className="mt-2 space-y-1">
          <p>来源：{sourceLabel}</p>
          {sourceNote ? <p>来源口径：{sourceNote}</p> : null}
          <p className="num">
            已导入 {tutorial.importedPages}/{tutorial.totalPages} 页 · 例题{" "}
            {tutorial.exampleCount} · 考点 {tutorial.keypointCount ?? 0}
          </p>
          {tutorial.coverage ? (
            <div
              data-coverage-summary
              className="mt-2 space-y-1 border-t border-line pt-2"
            >
              <p className="num">
                原稿覆盖：已导入 {tutorial.coverage.totals.imported}/
                {tutorial.coverage.totals.uniqueExamples} 个不同例（
                {tutorial.coverage.totals.coveragePct}%）· 未导入{" "}
                {tutorial.coverage.totals.deferred}
                {tutorial.coverage.totals.needsReview > 0
                  ? ` · 待复核 ${tutorial.coverage.totals.needsReview}`
                  : ""}
                {tutorial.coverage.totals.duplicate > 0
                  ? ` · 重复 ${tutorial.coverage.totals.duplicate}`
                  : ""}
              </p>
              <details>
                <summary className="cursor-pointer select-none text-muted hover:text-ink">
                  逐讲覆盖（{tutorial.coverage.chapters.length} 讲）
                </summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[28rem] border-collapse text-left text-2xs">
                    <thead className="text-subtle">
                      <tr className="border-b border-line">
                        <th className="py-1 pr-2 font-medium">讲</th>
                        <th className="py-1 pr-2 font-medium">原稿页</th>
                        <th className="py-1 pr-2 text-right font-medium">
                          例题
                        </th>
                        <th className="py-1 pr-2 text-right font-medium">
                          已导入
                        </th>
                        <th className="py-1 text-right font-medium">未导入</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tutorial.coverage.chapters.map((chapter) => (
                        <tr
                          key={chapter.chapter}
                          className="border-b border-line/60 last:border-0"
                        >
                          <td className="py-1 pr-2 text-ink">
                            第 {chapter.chapter} 讲 · {chapter.topic}
                          </td>
                          <td className="py-1 pr-2 num">
                            p.{chapter.fromPage}–{chapter.toPage}
                          </td>
                          <td className="py-1 pr-2 text-right num">
                            {chapter.examples}
                          </td>
                          <td className="py-1 pr-2 text-right num">
                            {chapter.imported}
                          </td>
                          <td className="py-1 text-right num">
                            {chapter.deferred}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              {tutorial.coverage.needsReview.length > 0 ? (
                <ul className="space-y-1 text-warning">
                  {tutorial.coverage.needsReview.map((item) => (
                    <li
                      key={`${item.printedPage}-${item.label}-${item.title}`}
                    >
                      待复核 p.{item.printedPage} {item.label} · {item.title}
                      {item.reason ? `：${item.reason}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <p>
            构建时间{" "}
            {tutorial.fetchedAt
              ? formatTutorialTime(Date.parse(tutorial.fetchedAt))
              : "—"}
          </p>
          <p>
            维护命令 <code className="text-muted">{tutorial.buildCommand}</code>
          </p>
        </div>
      </details>
    </div>
  );
}
