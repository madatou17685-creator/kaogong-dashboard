"use client";

import Link from "next/link";
import { BookOpen, ChevronRight, ClipboardList, Clock3 } from "lucide-react";
import { EmptyState } from "@/components/states";
import { ShenlunHubCard } from "@/components/shenlun-hub/hub-card";
import { ExportProgressButton } from "@/components/tutorial/export-progress-button";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import {
  useShenlunProgressSnapshot,
  type ShenlunProgressSnapshot,
} from "@/components/tutorial/use-shenlun-progress";
import {
  buildShenlunStats,
  listShenlunOrphanAttempts,
  pickShenlunNextAction,
  type ShenlunPaperMeta,
} from "@/lib/shenlun-learning";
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
      className={`block animate-pulse rounded-[4px] bg-surface-2 ${className}`}
    />
  );
}

function StatSkeleton() {
  return (
    <div className="mt-5 grid grid-cols-2 gap-3">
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

/** 申论卡：下一步动作 + 已浏览/已作答/完成复盘/待改进；不出现「最近答对/正确率」 */
function ShenlunStats({
  tutorial,
  stats,
  snapshot,
}: {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats;
  snapshot: ShenlunProgressSnapshot;
}) {
  const counts = tutorial.shenlunCounts;
  if (!snapshot.ready) return <StatSkeleton />;

  const meta: ShenlunPaperMeta | null = counts
    ? {
        paperId: counts.paperId,
        questions: counts.questions,
        referenceGroups: counts.referenceGroups,
      }
    : null;
  const shenlunStats = meta
    ? buildShenlunStats(meta, snapshot.progress)
    : null;
  const orphans = meta
    ? listShenlunOrphanAttempts(snapshot.progress, meta)
    : [];
  const nextAction = shenlunStats
    ? pickShenlunNextAction(shenlunStats)
    : null;
  const nextQuestion = nextAction
    ? counts?.questions.find(
        (question) => question.questionId === nextAction.questionId,
      )
    : null;
  const nextHref = nextQuestion
    ? `${tutorial.basePath}/c2-p${nextQuestion.ordinal}`
    : null;
  const nextCopy =
    nextAction?.kind === "review"
      ? `第 ${nextQuestion?.ordinal ?? "—"} 题还有 ${nextAction.count} 项未自评`
      : nextAction?.kind === "revise"
        ? `第 ${nextQuestion?.ordinal ?? "—"} 题有 ${nextAction.count} 项待改进`
        : nextAction?.kind === "draft"
          ? `第 ${nextQuestion?.ordinal ?? "—"} 题有未提交草稿`
          : nextAction?.kind === "retest"
            ? "全卷已复盘，可挑一题闭卷重做"
            : nextAction?.kind === "rework"
              ? `第 ${nextQuestion?.ordinal ?? "—"} 题按当前题面重新作答`
              : nextAction?.kind === "start"
                ? `下一题：第 ${nextQuestion?.ordinal ?? "—"} 题`
                : null;
  const nextLabel =
    nextAction?.kind === "review"
      ? "去完成自评"
      : nextAction?.kind === "revise"
        ? "去针对性改写"
        : nextAction?.kind === "draft"
          ? "继续草稿"
          : nextAction?.kind === "retest"
            ? "去闭卷重做"
            : nextAction?.kind === "rework"
              ? "去重做"
              : "开始作答";

  return (
    <>
      {snapshot.error ? (
        <p
          role="alert"
          className="mt-4 rounded-[4px] border border-negative/40 bg-negative/10 px-2 py-2 text-[11px] leading-5 text-negative"
        >
          {snapshot.error}
        </p>
      ) : null}
      {nextAction && nextCopy && nextHref ? (
        <div
          data-home-shenlun="next-action"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-accent/30 bg-accent/5 px-3 py-2.5"
        >
          <div>
            <p className="text-[10px] tracking-wide text-accent">下一步</p>
            <p className="mt-0.5 text-[12px] font-medium text-ink">
              {nextCopy}
            </p>
          </div>
          <Link
            href={nextHref}
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-[4px] border border-accent/40 bg-surface px-2 py-1 text-[10px] text-accent hover:bg-accent/10"
          >
            {nextLabel}
            <ChevronRight className="size-3" aria-hidden />
          </Link>
        </div>
      ) : null}
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">已浏览</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
            {stats.readPages}/{tutorial.importedPages}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">本机阅读记录</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">已作答</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="answered"
          >
            {shenlunStats?.answeredQuestions ?? 0}/
            {shenlunStats?.totalQuestions ?? counts?.questionCount ?? 0}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">至少提交一次</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">完成复盘</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="reviewed"
          >
            {shenlunStats?.reviewedQuestions ?? 0}/
            {shenlunStats?.totalQuestions ?? counts?.questionCount ?? 0}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">最新一次全部评点</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">待改进</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="pending"
          >
            {shenlunStats?.pendingReviewPoints ?? 0}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">
            最新稿 partial / missed / 待改进
          </p>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
        <span>
          待自评{" "}
          <span
            className="font-medium tabular-nums text-ink"
            data-home-shenlun="unreviewed"
          >
            {shenlunStats?.unreviewedPointCount ?? 0}
          </span>
          <span className="ml-1 text-subtle">
            项 · 未评完不会算完成复盘
          </span>
        </span>
        <span>
          人工判断覆盖{" "}
          <span
            className="font-medium tabular-nums text-ink"
            data-home-shenlun="coverage"
          >
            {shenlunStats && shenlunStats.selfCoverage !== null
              ? `${shenlunStats.coveredPointCount}/${shenlunStats.reviewedPointCount}`
              : "—"}
          </span>
          <span className="ml-1 text-subtle">
            · 不是正确率或得分 · 内容点 {counts?.rubricPointCount ?? 0} 个 ·
            篇章维度{" "}
            {counts?.questions.reduce(
              (sum, question) => sum + question.criterionIds.length,
              0,
            ) ?? 0}{" "}
            个
          </span>
        </span>
        <span className="text-subtle">
          材料 {counts?.materialCount ?? 0} · 题目 {counts?.questionCount ?? 0} ·
          参考答案 {counts?.referenceCount ?? 0}（同源组{" "}
          {counts?.referenceGroupCount ?? 0}）
        </span>
      </div>
      {orphans.length > 0 ? (
        <p
          data-home-shenlun="orphans"
          className="mt-2 rounded-[4px] border border-accent/30 bg-accent/5 px-2 py-1.5 text-[10px] leading-4 text-muted"
        >
          本机另有 {orphans.length} 组旧作答不属于当前卷（内容更新后保留，不删除、不计入上方统计）。
          打开全卷复盘可查看。
        </p>
      ) : null}
    </>
  );
}

function TutorialCard({
  tutorial,
  stats,
  ready,
  shenlunSnapshot,
}: {
  tutorial: TutorialLearningTutorial;
  stats: TutorialLearningStats | null;
  ready: boolean;
  shenlunSnapshot: ShenlunProgressSnapshot;
}) {
  const isShenlun = tutorial.tutorialKey === "shenlun";
  const firstPage = tutorial.pages[0];
  const primaryPageId =
    stats?.lastPageId ?? tutorial.defaultPageId ?? firstPage?.pageId ?? null;
  const canStart = tutorial.available && primaryPageId !== null;
  const primaryLabel =
    stats?.hasPageActivity && stats.lastPageNumber
      ? stats.lastPageFallback
        ? "回到默认页"
        : `继续第 ${stats.lastPageNumber} 页`
      : "开始学习";
  const showFirstPage =
    canStart && firstPage !== undefined && firstPage.pageId !== primaryPageId;

  return (
    <section className="rounded-card border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] tracking-wide text-subtle">教程</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            {tutorial.title}
          </h2>
          {tutorial.subtitle ? (
            <p className="mt-1 text-sm text-muted">{tutorial.subtitle}</p>
          ) : null}
        </div>
      </div>

      {!tutorial.available ? (
        <div className="mt-4 border-t border-line pt-4">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="还没有导入这一教程"
            description={
              <span>
                运行 <code className="text-muted">{tutorial.buildCommand}</code>{" "}
                后再回到本页；库为空不显示假数字。
              </span>
            }
          />
        </div>
      ) : !ready || !stats ? (
        <StatSkeleton />
      ) : (
        <>
          {isShenlun ? (
            <ShenlunStats
              tutorial={tutorial}
              stats={stats}
              snapshot={shenlunSnapshot}
            />
          ) : (
            <>
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">已浏览</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                {stats.readPages}/{tutorial.importedPages}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">本机阅读记录</p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">教程已答</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                {stats.answeredExamples}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">至少作答一次</p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">最近答对</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                {stats.latestCorrectExamples}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">每道例题最近一次</p>
            </div>
            <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
              <dt className="text-[11px] text-subtle">待复习</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
                {stats.reviewCount}
              </dd>
              <p className="mt-0.5 text-[10px] text-subtle">最近一次答错</p>
            </div>
          </dl>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
            <span>
              最近作答正确率{" "}
              <span className="font-medium tabular-nums text-ink">
                {stats.accuracy === null
                  ? "—"
                  : `${(stats.accuracy * 100).toFixed(1)}%`}
              </span>
              <span className="ml-1 text-subtle">
                本机教程作答 · n={stats.answeredExamples}
              </span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-1 text-subtle">
              <Clock3 className="size-3 shrink-0" aria-hidden />
              <span className="truncate">
                {stats.lastPageTitle ?? "—"} ·{" "}
                {formatTutorialTime(stats.lastVisitedAt)}
              </span>
            </span>
          </div>
            </>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canStart ? (
              <Link
                href={`${tutorial.basePath}/${primaryPageId}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-accent/15"
              >
                {primaryLabel}
                <ChevronRight className="size-3" aria-hidden />
              </Link>
            ) : null}
            {showFirstPage ? (
              <Link
                href={`${tutorial.basePath}/${firstPage.pageId}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                从第一页开始
              </Link>
            ) : null}
            <span className="text-[10px] text-subtle">
              {isShenlun
                ? `共 ${tutorial.shenlunCounts?.questionCount ?? 0} 道申论题 · ${tutorial.importedPages}/${tutorial.totalPages} 页已导入`
                : `共 ${tutorial.exampleCount} 道例题 · ${tutorial.importedPages}/${tutorial.totalPages} 页已导入`}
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
            {isShenlun
              ? `已导入 ${tutorial.importedPages}/${tutorial.totalPages} 页 · 材料 ${tutorial.shenlunCounts?.materialCount ?? 0} · 题目 ${tutorial.shenlunCounts?.questionCount ?? 0} · 参考答案 ${tutorial.shenlunCounts?.referenceCount ?? 0} · 内容点 ${tutorial.shenlunCounts?.rubricPointCount ?? 0}`
              : `已导入 ${tutorial.importedPages}/${tutorial.totalPages} 页 · 例题 ${tutorial.exampleCount} · 原稿页 ${tutorial.pdfPageCount}`}
          </p>
          <p>
            构建时间{" "}
            {tutorial.fetchedAt
              ? formatTutorialTime(Date.parse(tutorial.fetchedAt))
              : "—"}{" "}
            · 维护命令 <code className="text-muted">{tutorial.buildCommand}</code>
          </p>
        </div>
      </details>
    </section>
  );
}

export function TutorialHome({
  catalog,
  reviewHref = null,
}: {
  catalog: TutorialLearningCatalog;
  reviewHref?: string | null;
}) {
  const { ready, statsByKey, progressByKey, continueTarget, review } =
    useTutorialLearning(catalog);
  const shenlunSnapshot = useShenlunProgressSnapshot();
  const availableCount = catalog.tutorials.filter(
    (tutorial) => tutorial.available,
  ).length;
  const shenlunTutorial =
    catalog.tutorials.find((tutorial) => tutorial.tutorialKey === "shenlun") ??
    null;
  const methodTutorial =
    catalog.tutorials.find(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ) ?? null;
  const mergeShenlun = shenlunTutorial !== null && methodTutorial !== null;
  const visibleTutorials = mergeShenlun
    ? catalog.tutorials.filter(
        (tutorial) =>
          tutorial.tutorialKey !== "shenlun" &&
          tutorial.tutorialKey !== "shenlun-fangfa",
      )
    : catalog.tutorials;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">教程</h1>
        <p className="text-xs leading-5 text-muted">
          学习中心：继续上次页面、回看错题与笔记；学习记录只保存在本机浏览器。
        </p>
      </header>

      {!ready ? (
        <section className="rounded-card border border-accent/30 bg-surface p-5">
          <SkeletonLine className="h-3 w-20" />
          <SkeletonLine className="mt-3 h-5 w-52" />
          <SkeletonLine className="mt-2 h-3 w-72" />
          <div className="mt-4 flex gap-2">
            <SkeletonLine className="h-8 w-28" />
            <SkeletonLine className="h-8 w-24" />
          </div>
        </section>
      ) : continueTarget ? (
        <section className="rounded-card border border-accent/30 bg-surface p-5">
          <p className="text-[11px] font-medium tracking-wide text-accent">
            {continueTarget.isContinue ? "继续学习" : "开始学习"}
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
            {continueTarget.tutorialTitle}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            第 {continueTarget.pageNumber} 页 · {continueTarget.pageTitle}
            {continueTarget.fallback
              ? "（上次页面已不在目录，已回到默认页）"
              : ""}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href={`${
                catalog.tutorials.find(
                  (tutorial) =>
                    tutorial.tutorialKey === continueTarget.tutorialKey,
                )?.basePath ?? "/tutorials"
              }/${continueTarget.pageId}`}
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15"
            >
              {continueTarget.fallback
                ? "回到默认页"
                : continueTarget.isContinue
                  ? "继续这一页"
                  : "开始第一页"}
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
            <span className="inline-flex items-center gap-1 text-[11px] text-subtle">
              <Clock3 className="size-3" aria-hidden />
              {formatTutorialTime(continueTarget.lastVisitedAt)}
            </span>
          </div>
        </section>
      ) : (
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            icon={<BookOpen className="size-5" aria-hidden />}
            title="还没有可学习的教程内容"
            description="先按下方任一教程的提示运行构建命令；内容导入后这里会显示真实续学入口。"
          />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {mergeShenlun && shenlunTutorial && methodTutorial ? (
          <ShenlunHubCard
            shenlunTutorial={shenlunTutorial}
            methodTutorial={methodTutorial}
            shenlunTutorialStats={statsByKey["shenlun"] ?? null}
            methodTutorialStats={statsByKey["shenlun-fangfa"] ?? null}
            shenlunProgress={progressByKey["shenlun"] ?? null}
            snapshot={shenlunSnapshot}
            ready={ready}
          />
        ) : null}
        {visibleTutorials.map((tutorial) => (
          <TutorialCard
            key={tutorial.tutorialKey}
            tutorial={tutorial}
            stats={statsByKey[tutorial.tutorialKey] ?? null}
            ready={ready}
            shenlunSnapshot={shenlunSnapshot}
          />
        ))}
      </div>

      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">复习与回看</h2>
            <p className="mt-1 text-[11px] leading-5 text-subtle">
              {ready
                ? `待复习 ${review.totalPending} 道 · 收藏 ${review.favorites.length} · 笔记 ${review.notes.length} · 书签 ${review.bookmarks.length}`
                : "正在读取本机学习记录…"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {reviewHref ? (
              <Link
                href={reviewHref}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
              >
                <ClipboardList className="size-3" aria-hidden />
                打开复习中心
              </Link>
            ) : null}
            <ExportProgressButton
              tutorialKeys={catalog.tutorials.map(
                (tutorial) => tutorial.tutorialKey,
              )}
            />
          </div>
        </div>
      </section>

      {availableCount === 0 ? (
        <p className="text-[11px] leading-5 text-subtle">
          当前没有已导入内容；运行各教程卡里的构建命令后再刷新。库为空不显示假数字。
        </p>
      ) : null}
    </div>
  );
}
