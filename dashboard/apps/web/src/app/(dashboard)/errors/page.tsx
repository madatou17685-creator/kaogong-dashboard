import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, Tags } from "lucide-react";
import { SectionEmpty } from "@/components/db-states";
import { LoadErrorState } from "@/components/load-error-state";
import { Panel } from "@/components/panel";
import { ScopeNotice as SharedScopeNotice } from "@/components/scope-notice";
import { WeaknessSubnav } from "@/components/section-subnav";
import { EmptyState, Skeleton } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { cn } from "@/lib/cn";
import { EMPTY, formatInt, formatPercent } from "@/lib/format";
import { loadErrorsPage } from "@/lib/queries/errors-loader";
import type { ErrorsPageData } from "@/lib/queries/errors";
import { readOverviewLearningSummary } from "@/lib/queries/overview-learning";
import { formatTopCluster } from "@/lib/top-cluster";
import {
  resolveKeypointTutorialLink,
  resolveModuleTutorialLinks,
} from "@kg/tutorial";

export const metadata: Metadata = {
  title: "错题",
};

function Header() {
  return (
    <PageHeader
      eyebrow="数据 / 错题"
      title="错题"
      description="负债、模块分布与多标签聚类；聚类计数不可相加当负债总数。"
      actions={
        <>
          <ButtonLink href="/modules" variant="secondary" size="sm">
            模块考点
          </ButtonLink>
          <ButtonLink href="/plan" variant="secondary" size="sm">
            计划
          </ButtonLink>
        </>
      }
    />
  );
}

/** 口径提示条：常驻，不可关闭 */
function ScopeNotice() {
  return (
    <SharedScopeNotice>
      负债按 <code className="font-mono text-xs">wrong_questions</code>{" "}
      去重；聚类按接口叶子标签多标签计数。两者不是同一个分母。
    </SharedScopeNotice>
  );
}

function moduleLabel(module: string): string {
  return module === "非行测考试大纲的题目" ? "非大纲" : module;
}

function TagCoverageCard({ data }: { data: ErrorsPageData }) {
  const { tagStats } = data;
  return (
    <Stat
      label="标签覆盖"
      value={formatInt(tagStats.taggedQuestions)}
      unit="道"
      note={
        <span className="num">
          全部标签覆盖 {formatInt(tagStats.taggedQuestions)} 道
          <span className="mx-1 text-subtle">·</span>
          叶子 {formatInt(tagStats.leafRows)} 次 /{" "}
          {formatInt(tagStats.leafTaggedQuestions)} 道
          <span className="mx-1 text-subtle">·</span>
          父节点兜底 {formatInt(tagStats.parentOnlyQuestions)} 道
        </span>
      }
    />
  );
}

function ModuleDistribution({ data }: { data: ErrorsPageData }) {
  const rows = data.moduleDistribution;
  const total = data.debt.moduleDistributionSum;

  return (
    <Panel
      title="模块分布"
      description={
        <span className="num">
          {rows.length} 类，合计 {formatInt(total)} 道唯一题
          <span className="mx-1 text-subtle">·</span>
          含「非行测考试大纲的题目」，不过滤
        </span>
      }
      className="min-w-0"
    >
      <ul className="space-y-3">
        {rows.map((row) => {
          const pct = total > 0 ? row.active / total : 0;
          const moduleTutorials = resolveModuleTutorialLinks(
            row.module,
            data.activePresetId,
          );
          const primaryTutorial = moduleTutorials[0] ?? null;
          const subTutorials = moduleTutorials.slice(1);
          return (
            <li key={row.module} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span
                    className="min-w-0 truncate text-ink"
                    title={row.module}
                  >
                    {moduleLabel(row.module)}
                  </span>
                  {primaryTutorial ? (
                    <Link
                      href={primaryTutorial.href}
                      data-inline-trigger="true"
                      className="shrink-0 text-2xs text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      学方法 →
                    </Link>
                  ) : null}
                  {subTutorials.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      data-inline-trigger="true"
                      className="shrink-0 text-2xs text-muted hover:text-ink hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {sub.label} →
                    </Link>
                  ))}
                </div>
                <span className="shrink-0 num text-muted">
                  <span className="text-ink">{formatInt(row.active)}</span> 道
                  <span className="mx-1 text-subtle">·</span>
                  {formatPercent(pct, 1)}
                </span>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"
                role="img"
                aria-label={`${moduleLabel(row.module)} ${row.active} 道，占 ${formatPercent(pct, 1)}`}
              >
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.max(pct * 100, row.active > 0 ? 1 : 0)}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-line pt-3 text-2xs leading-5 text-subtle">
        模块分布按 <code className="font-mono text-xs">wrong_questions.module</code>{" "}
        分组，一题只归一个一级模块；7 类之和必须等于活跃错题数。
      </p>
    </Panel>
  );
}

function WeeklyAndAging({ data }: { data: ErrorsPageData }) {
  const { debt } = data;
  const weekly = debt.weekly;
  const maxAge = Math.max(...debt.ageBuckets.map((b) => b.count), 1);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel
        title="本周新增 / 清除"
        description="只统计本周（周一起，Asia/Shanghai）"
        className="min-w-0"
      >
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-xs text-muted">本周新增</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight num text-ink">
              {weekly.available ? formatInt(weekly.newCount) : EMPTY}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              按 first_seen_at
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">本周清除</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight num text-ink">
              {weekly.available ? formatInt(weekly.clearedCount) : EMPTY}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              按 cleared_at
            </p>
          </div>
        </div>

        {!weekly.available ? (
          <p className="mt-4 flex items-start gap-2 text-2xs leading-5 text-muted">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0 text-warning"
              aria-hidden
            />
            <span>
              {debt.trackingDays < 7
                ? `自 ${debt.trackingSinceDate ?? EMPTY} 起跟踪，不足 7 天${debt.trackingDays > 0 ? `（tracking_days=${debt.trackingDays}）` : ""}；`
                : `自 ${debt.trackingSinceDate ?? EMPTY} 起已跟踪 ${debt.trackingDays} 天，当前仅成功观测 ${debt.observationCount} 次（需至少 2 次错题本同步）；`}
              本周新增/清除返回「—」，不返回 0。
            </span>
          </p>
        ) : (
          <p className="mt-4 text-2xs leading-5 num text-subtle">
            成功观测 {debt.observationCount} 次；tracking_days=
            {debt.trackingDays}。
          </p>
        )}
      </Panel>

      <Panel
        title="观测账龄，非实际错题年龄"
        description={
          <span>
            0–6 天 {formatInt(debt.ageBuckets[0]?.count ?? 0)} 道
            <span className="mx-1 text-subtle">·</span>
            从首次同步起算
          </span>
        }
        className="min-w-0"
      >
        <ul className="space-y-3">
          {debt.ageBuckets.map((bucket) => {
            const pct = bucket.count / maxAge;
            return (
              <li key={bucket.label} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-ink">{bucket.label}</span>
                  <span className="num text-muted">
                    {formatInt(bucket.count)} 道
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      bucket.count > 0 ? "bg-accent" : "bg-transparent",
                    )}
                    style={{ width: `${Math.max(pct * 100, bucket.count > 0 ? 1 : 0)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 border-t border-line pt-3 text-2xs leading-5 text-subtle">
          粉笔接口不提供错题实际产生时间；这里只能从首次同步{" "}
          {debt.trackingSinceDate ?? EMPTY} 起算观测账龄，不能叫「错题年龄」。
        </p>
      </Panel>
    </div>
  );
}

function ClusterTable({ data }: { data: ErrorsPageData }) {
  if (!data.tagsReady) {
    return (
      <SectionEmpty
        title="聚类标签尚未同步"
        description="wrong_question_tags 为空；先跑一次错题同步回填接口树成员。"
        command="npm run sync -- --errors"
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-sm sm:min-w-[560px] sm:table-auto">
          <caption className="sr-only">
            错题聚类：叶子考点、模块、题数与占活跃错题比例
          </caption>
          <thead className="bg-surface-2/60">
            <tr className="border-b border-line text-left">
              <th scope="col" className="w-8 px-4 py-2.5 text-xs font-medium tracking-wide text-muted">#</th>
              <th scope="col" className="px-4 py-2.5 text-xs font-medium tracking-wide text-muted">
                聚类（叶子考点）
              </th>
              <th scope="col" className="hidden w-28 px-4 py-2.5 text-xs font-medium tracking-wide text-muted sm:table-cell">
                模块
              </th>
              <th scope="col" className="w-14 px-4 py-2.5 text-right text-xs font-medium tracking-wide text-muted">
                题数
              </th>
              <th scope="col" className="w-20 px-4 py-2.5 text-right text-xs font-medium tracking-wide text-muted sm:w-24">
                占活跃错题
              </th>
            </tr>
          </thead>
          <tbody>
            {data.clusters.map((row, index) => {
              const tutorial = resolveKeypointTutorialLink(row.path);
              return (
                <tr
                  key={`${row.keypointId}-${row.path}`}
                  className="border-b border-line transition-colors last:border-b-0 hover:bg-surface-2/40"
                >
                  <td className="px-4 py-3 num text-subtle">
                    {index + 1}
                  </td>
                  <td className="min-w-0 px-4 py-3">
                    <div className="flex items-baseline gap-2">
                      <p className="min-w-0 truncate text-ink" title={row.path}>
                        {row.leafName}
                      </p>
                      {tutorial ? (
                        <Link
                          href={tutorial.href}
                          className="tap-control inline-flex shrink-0 items-center rounded-control border border-line px-1.5 py-0.5 text-2xs text-accent hover:border-accent/50 hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                          title={`前往${tutorial.label}`}
                        >
                          教程 →
                        </Link>
                      ) : null}
                    </div>
                    <p
                      className="hidden truncate text-2xs text-subtle sm:block"
                      title={row.path}
                    >
                      {row.path}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 text-xs text-muted sm:table-cell">
                    {moduleLabel(row.module)}
                  </td>
                  <td className="px-4 py-3 text-right font-medium num text-ink">
                    {formatInt(row.n)}
                  </td>
                  <td className="px-4 py-3 text-right num text-muted">
                    {formatPercent(row.share, 2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-1 border-t border-line px-6 py-4 text-2xs leading-5 text-subtle">
        <p className="num">
          多标签叶子，合计 {formatInt(data.tagStats.leafRows)} 次 /{" "}
          {formatInt(data.tagStats.leafTaggedQuestions)} 道唯一题，不可相加当负债总数
          <span className="mx-1">·</span>
          Top10 合计 {formatInt(data.clusterTopSum)} 次
        </p>
        <p>
          标签表共 {formatInt(data.tagStats.allRows)} 条节点成员，整体覆盖{" "}
          {formatInt(data.tagStats.taggedQuestions)} 道唯一题；另有{" "}
          {formatInt(data.tagStats.parentOnlyQuestions)} 道只挂父节点，不进入 Top
          聚类。负债卡与模块分布仍按 wrong_questions 去重为{" "}
          {formatInt(data.debt.active)} 道。
        </p>
      </div>
    </>
  );
}

async function ErrorsContent() {
  await io();
  const result = loadErrorsPage();

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <LoadErrorState failure={result} />
      </div>
    );
  }

  const data = result.data;
  const learningSummary = readOverviewLearningSummary();
  const { debt } = data;
  const topCluster = data.clusters[0] ?? null;

  if (debt.active === 0) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<Tags className="size-5" aria-hidden />}
            title="当前没有活跃错题"
            description={
              <>
                wrong_questions 里所有题的 cleared_at 都非空，或错题本尚未同步。
                先跑一次错题同步，再回来看负债与聚类。
              </>
            }
            action={
              <code className="rounded-control bg-surface-2 px-3 py-1.5 font-mono text-xs text-muted">
                npm run sync -- --errors
              </code>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Header />
      <WeaknessSubnav />
      <ScopeNotice />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3.5 py-2.5 text-xs">
        <span className="text-muted">
          跨模块复盘（<span className="font-medium text-ink">独立口径</span>
          ，不与粉笔错题混算）
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/tutorials/notebook"
            className="tap-control inline-flex items-center rounded-control border border-line bg-surface-2/60 px-2.5 py-1 text-2xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            行测教程错题与 SRS →
          </Link>
          <Link
            href="/tutorials/practice?mode=due"
            className="tap-control inline-flex items-center rounded-control border border-line bg-surface-2/60 px-2.5 py-1 text-2xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            行测到期复习 →
          </Link>
          <Link
            href="/shenlun/review?tab=errors"
            className="tap-control inline-flex items-center rounded-control border border-line bg-surface-2/60 px-2.5 py-1 text-2xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            申论错因档案
            {learningSummary.shenlun.weakItemCount > 0
              ? `（${formatInt(learningSummary.shenlun.weakItemCount)} 条待修）`
              : ""}{" "}
            →
          </Link>
        </div>
      </div>

      <StatRibbon label="错题负债指标" columns={3}>
        <Stat
          label="活跃错题"
          value={formatInt(debt.active)}
          unit="道"
          note={
            <span className="num">
              {formatInt(debt.active)} /{" "}
              {formatInt(debt.reportAnswerCount)} ={" "}
              {formatPercent(debt.debtRatio, 1)}
              <span className="mx-1 text-subtle">·</span>
              分母是报告累计答题，不是 sessions.answer_count
            </span>
          }
        />
        <Stat
          label="已清除"
          value={formatInt(debt.cleared)}
          unit="道"
          note={
            <span className="num">
              总记录 {formatInt(debt.total)} 道
              <span className="mx-1 text-subtle">·</span>
              活跃与清除分开计数，不用总数反推
            </span>
          }
        />
        <TagCoverageCard data={data} />
      </StatRibbon>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ModuleDistribution data={data} />
        <WeeklyAndAging data={data} />
      </div>

      <Panel
        title="Top 错题聚类（多标签叶子）"
        description={
          <span>
            按接口叶子考点统计；一题可进多个聚类
            <span className="mx-1 text-subtle">·</span>
            {topCluster ? formatTopCluster(topCluster) : "聚类标签未同步"}
          </span>
        }
        className="min-w-0"
        bodyClassName="p-0"
      >
        <ClusterTable data={data} />
      </Panel>
    </div>
  );
}

function ErrorsSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-12" />
      <Skeleton className="h-10" />
      <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="bg-surface p-5">
            <Skeleton lines={1} />
            <Skeleton className="mt-3 h-8" />
            <Skeleton lines={2} className="mt-2" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}

export default function ErrorsPage() {
  return (
    <Suspense fallback={<ErrorsSkeleton />}>
      <ErrorsContent />
    </Suspense>
  );
}
