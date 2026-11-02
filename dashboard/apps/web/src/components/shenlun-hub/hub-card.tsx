"use client";

import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/states";
import { HubNextAction } from "@/components/shenlun-hub/hub-next-action";
import { HubStats } from "@/components/shenlun-hub/hub-stats";
import type { ShenlunProgressSnapshot } from "@/components/tutorial/use-shenlun-progress";
import { buildShenlunHubSummary } from "@/lib/shenlun-hub-next-action";
import type {
  TutorialLearningStats,
  TutorialLearningTutorial,
  TutorialProgress,
} from "@/lib/tutorial-learning";

function SkeletonLine({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block animate-pulse rounded-[4px] bg-surface-2 ${className}`}
    />
  );
}

function StatSkeleton() {
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="rounded-[6px] border border-line bg-surface-2 px-3 py-2"
        >
          <SkeletonLine className="h-2.5 w-14" />
          <SkeletonLine className="mt-2 h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

/**
 * 首页「申论学习中心」合并卡（M19.1）
 *
 * 只消费 buildShenlunHubSummary；方法阅读来自 useTutorialLearning，
 * 真题作答/复盘/待改进来自 buildShenlunStats，不另写统计口径。
 */
export function ShenlunHubCard({
  shenlunTutorial,
  methodTutorial,
  shenlunTutorialStats,
  methodTutorialStats,
  shenlunProgress,
  snapshot,
  ready,
}: {
  shenlunTutorial: TutorialLearningTutorial | null;
  methodTutorial: TutorialLearningTutorial | null;
  shenlunTutorialStats: TutorialLearningStats | null;
  methodTutorialStats: TutorialLearningStats | null;
  shenlunProgress: TutorialProgress | null;
  snapshot: ShenlunProgressSnapshot;
  ready: boolean;
}) {
  const summary = buildShenlunHubSummary({
    shenlunTutorial,
    methodTutorial,
    methodTutorialStats,
    shenlunProgress: snapshot.progress,
  });
  const counts = shenlunTutorial?.shenlunCounts ?? null;
  const hasAnyContent =
    shenlunTutorial?.available === true || methodTutorial?.available === true;
  const contentPageCount = counts
    ? counts.materialCount + counts.questionCount + 2
    : 0;
  const contentPageIds =
    shenlunTutorial?.pages
      .filter((page) => /^c[0-9]+-p[0-9]+$/u.test(page.pageId))
      .map((page) => page.pageId) ?? [];
  const contentPagesRead = shenlunProgress
    ? contentPageIds.filter(
        (pageId) => shenlunProgress.pages[pageId]?.readAt !== undefined,
      ).length
    : 0;
  const lastShenlunPage =
    shenlunTutorial &&
    shenlunTutorialStats?.hasPageActivity &&
    shenlunTutorialStats.lastPageId
      ? {
          href: `${shenlunTutorial.basePath}/${shenlunTutorialStats.lastPageId}`,
          label: shenlunTutorialStats.lastPageNumber
            ? `继续第 ${shenlunTutorialStats.lastPageNumber} 页`
            : "继续上次页面",
        }
      : null;

  return (
    <section className="rounded-card border border-line bg-surface p-5 lg:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] tracking-wide text-accent">学习中心</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            申论 · 方法 + 真题
          </h2>
          <p className="mt-1 text-sm text-muted">
            方法论 {methodTutorial?.importedPages ?? 0} 节 · 真题{" "}
            {summary.totalQuestions} 题 · 训练闭环
          </p>
        </div>
        <Link
          href="/tutorials/shenlun-hub"
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-accent/10"
        >
          进入申论学习中心
          <ChevronRight className="size-3" aria-hidden />
        </Link>
      </div>

      {!ready || !snapshot.ready ? (
        <StatSkeleton />
      ) : !hasAnyContent ? (
        <div className="mt-4 border-t border-line pt-4">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="申论内容还没有导入"
            description={
              <span>
                先运行{" "}
                <code className="text-muted">
                  npm run tutorial:build:shenlun-fangfa
                </code>{" "}
                与{" "}
                <code className="text-muted">
                  npm run tutorial:build:shenlun
                </code>{" "}
                构建内容；库为空不显示假数字。
              </span>
            }
          />
        </div>
      ) : (
        <>
          {snapshot.error ? (
            <p
              role="alert"
              className="mt-4 rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-2 text-[11px] leading-5 text-negative"
            >
              {snapshot.error}
            </p>
          ) : null}
          <HubStats summary={summary} />
          <HubNextAction action={summary.nextAction} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {lastShenlunPage ? (
              <Link
                href={lastShenlunPage.href}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-accent/10"
              >
                {lastShenlunPage.label}
                <ChevronRight className="size-3" aria-hidden />
              </Link>
            ) : null}
            {methodTutorial?.available ? (
              <Link
                href={methodTutorial.basePath}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                打开方法论
              </Link>
            ) : null}
            {shenlunTutorial?.available ? (
              <Link
                href={shenlunTutorial.basePath}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                打开真题卷
              </Link>
            ) : null}
            <span className="text-[10px] text-subtle">
              内容页已浏览 {contentPagesRead}/{contentPageCount}（材料 + 作答 +
              导览/复盘） · 材料 {counts?.materialCount ?? 0} · 题目{" "}
              {counts?.questionCount ?? 0} · 参考答案{" "}
              {counts?.referenceCount ?? 0}（同源组{" "}
              {counts?.referenceGroupCount ?? 0}）
            </span>
          </div>
        </>
      )}

      <details className="mt-4 border-t border-line pt-3 text-[11px] leading-5 text-subtle">
        <summary className="cursor-pointer select-none text-muted hover:text-ink">
          内容信息
        </summary>
        <div className="mt-2 space-y-1">
          <p>
            方法论 {methodTutorial?.importedPages ?? 0}/
            {methodTutorial?.totalPages ?? 0} 页 · 真题卷{" "}
            {shenlunTutorial?.importedPages ?? 0}/
            {shenlunTutorial?.totalPages ?? 0} 页
          </p>
          <p>
            构建命令{" "}
            <code className="text-muted">
              npm run tutorial:build:shenlun-fangfa
            </code>{" "}
            /{" "}
            <code className="text-muted">npm run tutorial:build:shenlun</code>
          </p>
        </div>
      </details>
    </section>
  );
}
