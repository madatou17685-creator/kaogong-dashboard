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
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { cn } from "@/lib/cn";
import { EMPTY, formatInt, formatPercent } from "@/lib/format";
import { loadErrorsPage } from "@/lib/queries/errors-loader";
import type { ErrorsPageData } from "@/lib/queries/errors";
import {
  readOverviewLearningSummary,
  type OverviewLearningSummary,
} from "@/lib/queries/overview-learning";
import { hasFenbiDbFile } from "@/lib/queries/user-exam-prefs";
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
      eyebrow="备考 / 错题"
      title="错题"
      description="负债、模块分布与多标签聚类；聚类计数不可相加当负债总数。"
    />
  );
}

/** 口径提示条：常驻，不可关闭 */
function ScopeNotice() {
  return (
    <SharedScopeNotice>
      错题负债按唯一题目去重统计；下方聚类按细分子考点多标签计数（一道题可能归入多个考点），两者不可直接相加。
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
        模块分布按一级学科归类，每道错题只归入一个模块；各模块之和等于全部活跃错题数。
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
              按首次同步记录时间统计
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">本周清除</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight num text-ink">
              {weekly.available ? formatInt(weekly.clearedCount) : EMPTY}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              按移出错题本时间统计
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
                ? `自 ${debt.trackingSinceDate ?? EMPTY} 起跟踪，不足 7 天${debt.trackingDays > 0 ? `（已跟踪 ${debt.trackingDays} 天）` : ""}；`
                : `自 ${debt.trackingSinceDate ?? EMPTY} 起已跟踪 ${debt.trackingDays} 天，当前仅成功观测 ${debt.observationCount} 次（需至少 2 次错题本同步）；`}
              本周新增/清除返回「—」，不返回 0。
            </span>
          </p>
        ) : (
          <p className="mt-4 text-2xs leading-5 num text-subtle">
            已成功观测 {debt.observationCount} 次，连续跟踪 {debt.trackingDays} 天。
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
        description="错题考点标签尚未同步；先跑一次错题同步拉取细分子考点归属。"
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
          共记录 {formatInt(data.tagStats.allRows)} 条考点归属，整体覆盖{" "}
          {formatInt(data.tagStats.taggedQuestions)} 道唯一题；另有{" "}
          {formatInt(data.tagStats.parentOnlyQuestions)} 道仅归属上级分类，不计入细分
          Top 聚类。上方负债卡与模块分布均按唯一错题去重为{" "}
          {formatInt(data.debt.active)} 道。
        </p>
      </div>
    </>
  );
}

function CrossModuleReviewHub({
  learningSummary,
  fenbiActiveWrong,
}: {
  learningSummary: OverviewLearningSummary;
  fenbiActiveWrong: number | null;
}) {
  const unifiedDue =
    learningSummary.tutorial.dueReviews + learningSummary.qbank.dueReviews;
  const qbankBanks = learningSummary.qbank.banks;

  return (
    <section
      aria-labelledby="cross-module-review-title"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2
            id="cross-module-review-title"
            className="text-sm font-bold text-ink"
          >
            全站 5 大错题与复习资产
          </h2>
          <span className="text-2xs text-subtle">
            独立口径聚合展示，不与粉笔错题混算
          </span>
        </div>
        <Link
          href="/tutorials/practice?mode=due"
          className="tap-control inline-flex items-center text-2xs font-semibold text-accent hover:underline"
        >
          一键合流盲测到期复习（{formatInt(unifiedDue)} 题）→
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {/* 1. 粉笔错题 */}
        <div className="riso-card-sm flex flex-col justify-between p-4">
          <div>
            <p className="text-xs font-bold text-muted">1 · 粉笔错题</p>
            <p className="mt-2 font-display text-xl font-bold num text-ink">
              {fenbiActiveWrong !== null
                ? `${formatInt(fenbiActiveWrong)} 道`
                : "未绑定"}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              {fenbiActiveWrong !== null
                ? "下方展示模块分布与多标签聚类"
                : "绑定粉笔后自动同步云端错题本"}
            </p>
          </div>
          {fenbiActiveWrong === null ? (
            <Link
              href="/settings#fenbi-sync"
              className="tap-control mt-2 inline-flex items-center text-2xs font-semibold text-accent hover:underline"
            >
              绑定指引 →
            </Link>
          ) : (
            <a
              href="#fenbi-clusters"
              className="tap-control mt-2 inline-flex items-center text-2xs font-semibold text-accent hover:underline"
            >
              查看聚类明细 →
            </a>
          )}
        </div>

        {/* 2. 行测教程错题与到期复习 */}
        <div className="riso-card-sm flex flex-col justify-between p-4">
          <div>
            <p className="text-xs font-bold text-muted">2 · 行测教程复习</p>
            <p className="mt-2 font-display text-xl font-bold num text-ink">
              到期 {formatInt(learningSummary.tutorial.dueReviews)} 题
            </p>
            <p className="mt-1 text-2xs leading-4 num text-subtle">
              当前未清错题 {formatInt(learningSummary.tutorial.wrongCount)} 题 · 含合流排期
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-2xs font-semibold">
            <Link
              href="/tutorials/practice?mode=due"
              className="tap-control inline-flex items-center text-accent hover:underline"
            >
              到期复习 →
            </Link>
            <Link
              href="/tutorials/notebook"
              className="tap-control inline-flex items-center text-muted hover:text-ink hover:underline"
            >
              错题与笔记 →
            </Link>
          </div>
        </div>

        {/* 3. 独立题库错题（资料 600 + 图推 700 实时计数与直达） */}
        <div className="riso-card-sm flex flex-col justify-between p-4">
          <div>
            <p className="text-xs font-bold text-muted">3 · 独立题库错题</p>
            <p className="mt-2 font-display text-xl font-bold num text-ink">
              {formatInt(learningSummary.qbank.wrongCount)} 题
            </p>
            <p className="mt-1 text-2xs leading-4 num text-subtle">
              到期 {formatInt(learningSummary.qbank.dueReviews)} 题（已排除进行中模考）
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 text-2xs font-semibold">
            {qbankBanks.length > 0 ? (
              qbankBanks.map((bank) => (
                <Link
                  key={bank.bankKey}
                  href={`/qbank/${encodeURIComponent(bank.bankKey)}/drill?mode=review&tab=wrong`}
                  className="tap-control inline-flex items-center text-accent hover:underline num"
                >
                  {bank.subjectLabel}({formatInt(bank.wrongCount)}) →
                </Link>
              ))
            ) : (
              <Link
                href="/qbank"
                className="tap-control inline-flex items-center text-accent hover:underline"
              >
                前往题库 →
              </Link>
            )}
          </div>
        </div>

        {/* 4. 速算待重练 */}
        <div className="riso-card-sm flex flex-col justify-between p-4">
          <div>
            <p className="text-xs font-bold text-muted">4 · 速算待重练</p>
            <p className="mt-2 font-display text-xl font-bold num text-ink">
              {formatInt(learningSummary.suansuan.wrongCount)} 题
            </p>
            <p className="mt-1 text-2xs leading-4 num text-subtle">
              近 7 天已练 {formatInt(learningSummary.suansuan.last7dQuestions)} 题
            </p>
          </div>
          <Link
            href={
              learningSummary.suansuan.wrongCount > 0
                ? "/suansuan/infinite?mode=review"
                : "/suansuan"
            }
            className="tap-control mt-2 inline-flex items-center text-2xs font-semibold text-accent hover:underline"
          >
            {learningSummary.suansuan.wrongCount > 0
              ? "重练速算错题 →"
              : "进入速算训练 →"}
          </Link>
        </div>

        {/* 5. 申论错因档案 */}
        <div className="riso-card-sm flex flex-col justify-between p-4">
          <div>
            <p className="text-xs font-bold text-muted">5 · 申论错因档案</p>
            <p className="mt-2 font-display text-xl font-bold num text-ink">
              {formatInt(learningSummary.shenlun.weakItemCount)} 条
            </p>
            <p className="mt-1 text-2xs leading-4 num text-subtle">
              待自批 {formatInt(learningSummary.shenlun.pendingDiagnosis)} · 待二稿{" "}
              {formatInt(learningSummary.shenlun.pendingRevision)}
            </p>
          </div>
          <Link
            href="/shenlun/review?tab=errors"
            className="tap-control mt-2 inline-flex items-center text-2xs font-semibold text-accent hover:underline"
          >
            查看错因档案 →
          </Link>
        </div>
      </div>
    </section>
  );
}

async function ErrorsContent() {
  await io();
  const learningSummary = readOverviewLearningSummary();
  const fenbiExists = hasFenbiDbFile();

  if (!fenbiExists) {
    return (
      <div className="space-y-8">
        <Header />
        <WeaknessSubnav />
        <ScopeNotice />
        <CrossModuleReviewHub
          learningSummary={learningSummary}
          fenbiActiveWrong={null}
        />
        <section className="riso-sheet bg-surface px-5 py-8 text-center">
          <p className="text-sm font-bold text-ink">
            当前为本机模式（尚未绑定粉笔错题本）
          </p>
          <p className="mx-auto mt-1.5 max-w-lg text-xs leading-5 text-muted">
            上方已实时聚合你的本机行测教程、独立题库、速算与申论错因档案；如需查看粉笔云端错题负债与多标签聚类，可在设置页查看绑定指引。
          </p>
          <div className="mt-4">
            <Link
              href="/settings#fenbi-sync"
              className="riso-pill inline-flex h-9 items-center bg-surface-2 px-4 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
            >
              前往设置查看绑定指引 →
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const result = loadErrorsPage();

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <CrossModuleReviewHub
          learningSummary={learningSummary}
          fenbiActiveWrong={null}
        />
        <LoadErrorState failure={result} />
      </div>
    );
  }

  const data = result.data;
  const { debt } = data;
  const topCluster = data.clusters[0] ?? null;

  if (debt.active === 0) {
    return (
      <div className="space-y-6">
        <Header />
        <WeaknessSubnav />
        <ScopeNotice />
        <CrossModuleReviewHub
          learningSummary={learningSummary}
          fenbiActiveWrong={0}
        />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<Tags className="size-5" aria-hidden />}
            title="当前没有活跃粉笔错题"
            description={
              <>
                当前所有记录的粉笔错题都已清除，或错题本尚未同步。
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
      <CrossModuleReviewHub
        learningSummary={learningSummary}
        fenbiActiveWrong={debt.active}
      />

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
              分母为能力报告累计作答题数（不含未交卷暂存题）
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

      <div id="fenbi-clusters" className="scroll-mt-20">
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
