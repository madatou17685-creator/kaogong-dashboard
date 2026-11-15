import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Info, Target } from "lucide-react";
import type { ProjectionResult } from "@kg/db";
import { VolumeAccuracyChart } from "@/components/charts/volume-accuracy-chart";
import {
  BlueprintMissingState,
  DbErrorState,
  NoDataGuide,
  SectionEmpty,
} from "@/components/db-states";
import { Panel } from "@/components/panel";
import { ScoreComposition } from "@/components/score-composition";
import { Skeleton } from "@/components/states";
import { SyncBanner } from "@/components/sync-banner";
import { TodayActionPanel } from "@/components/today-action";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { resolveSyncBanner } from "@/lib/sync-banner";
import {
  EMPTY,
  formatDate,
  formatDateTime,
  formatIndex,
  formatInt,
  formatPercent,
  formatScore,
  percentValue,
} from "@/lib/format";
import { loadOverview } from "@/lib/queries/overview-loader";
import { formatReportSample } from "@/lib/score-provenance";
import { sheetTypeLabel } from "@/lib/sheet-type";
import { pickTodayAction } from "@/lib/today-action";
import type { TodayAction } from "@/lib/today-action";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "总览",
};

function Header() {
  return (
    <PageHeader
      eyebrow="数据 / 总览"
      title="学习总览"
      description="报告口径掌握度 + 单场行为，两个口径分列，不混算。"
      actions={
        <>
          <ButtonLink href="/trend" variant="secondary" size="sm">
            趋势
            <ArrowUpRight className="size-3" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/modules" variant="secondary" size="sm">
            模块考点
            <ArrowUpRight className="size-3" aria-hidden />
          </ButtonLink>
        </>
      }
    />
  );
}

/** 口径提示条：常驻，不可关闭 */
function ScopeNotice({
  quizName,
  blueprintName,
  totalQuestions,
  outlineBank,
}: {
  quizName: string | null;
  blueprintName: string | null;
  totalQuestions: number | null;
  outlineBank: number | null;
}) {
  return (
    <div className="flex items-start gap-2 border-l border-accent/40 pl-3 text-xs leading-5 text-muted">
      <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
      <p>
        <span className="font-medium text-ink">口径</span>
        <span className="mx-2 text-subtle">|</span>
        报告口径 = {quizName ?? "报告快照缺失"}；折算分按{" "}
        {blueprintName ?? "蓝图缺失"} {totalQuestions ?? "—"} 题自算；
        覆盖率分母是题库量（
        {outlineBank === null ? "—" : formatInt(outlineBank)}），
        不是考试题量。
      </p>
    </div>
  );
}

function ScoreBoard({
  forecast,
  forecastTitle,
  quizName,
  capturedAt,
  reportSample,
  projectionScore,
  projectionTitle,
  blueprintName,
  totalQuestions,
  projection,
  todayAction,
}: {
  forecast: number | null;
  forecastTitle: string;
  quizName: string | null;
  capturedAt: number | null;
  reportSample: {
    exerciseCount: number | null;
    answerCount: number | null;
    correctCount: number | null;
  } | null;
  projectionScore: number | null;
  projectionTitle: string;
  blueprintName: string | null;
  totalQuestions: number | null;
  projection: ProjectionResult | null;
  todayAction: TodayAction | null;
}) {
  return (
    <section
      aria-label="两个口径的分数"
      className="grid gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-2"
    >
      <div className="flex flex-col justify-between gap-8 bg-surface p-6 lg:p-8">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted">预测分</p>
          <Badge tone="neutral">报告原值</Badge>
        </div>
        <div>
          <p
            className="font-display text-hero text-ink num"
            title={
              forecast === null
                ? forecastTitle
                : `${forecastTitle}（报告原值，页面四舍五入到 2 位）`
            }
          >
            {formatScore(forecast, 2)}
          </p>
          <p className="mt-3 text-xs text-muted">
            报告口径
            <span className="mx-1.5 text-subtle">·</span>
            {quizName ?? "报告快照缺失"}
          </p>
          <p className="mt-1 text-2xs num text-subtle">
            {reportSample === null
              ? "报告快照缺失"
              : formatReportSample(reportSample)}
            <span className="mx-1">·</span>
            快照 {formatDate(capturedAt)}
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-8 bg-surface p-6 lg:p-8">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted">江苏 A 折算分</p>
          <Badge tone="accent">{formatInt(totalQuestions)} 题加权</Badge>
        </div>
        <div>
          <p
            className="font-display text-hero text-ink num"
            title={projectionTitle}
          >
            {formatScore(projectionScore, 2)}
          </p>
          <p className="mt-3 text-xs text-muted">
            {blueprintName ?? "蓝图缺失"}
            <span className="mx-1.5 text-subtle">·</span>
            {totalQuestions ?? "—"} 题自算
          </p>
          {projection ? <ScoreComposition projection={projection} /> : null}
        </div>
      </div>

      {todayAction ? (
        <Link
          href={todayAction.href}
          data-today-action-compact={todayAction.kind}
          className="flex items-center justify-between gap-3 bg-surface p-5 sm:hidden"
        >
          <span className="min-w-0">
            <span className="block text-2xs text-accent">今天先做</span>
            <span className="mt-0.5 block truncate text-sm font-medium text-ink">
              {todayAction.title}
            </span>
          </span>
          <span className="shrink-0 text-xs text-accent">
            {todayAction.cta} →
          </span>
        </Link>
      ) : null}
    </section>
  );
}

async function OverviewContent() {
  await io();

  const result = loadOverview();

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        {result.kind === "blueprint-missing" ? (
          <BlueprintMissingState />
        ) : (
          <DbErrorState detail={result.detail} />
        )}
      </div>
    );
  }

  const data = result.data;
  const syncBanner = resolveSyncBanner({
    lastRun: data.lastRun,
    dataAsOf: data.dataAsOf,
    now: Date.now(),
  });

  if (data.snapshot === null && data.coverage === null) {
    return (
      <div className="space-y-6">
        <Header />
        <SyncBanner state={syncBanner} />
        <NoDataGuide scope="报告快照" />
      </div>
    );
  }

  const {
    snapshot,
    projection,
    coverage,
    habits,
    debt,
    window,
    topRoi,
    latestIncomplete,
    recentSessions,
  } = data;

  const forecast = snapshot?.forecastScore ?? null;
  const forecastTitle =
    forecast === null ? "报告快照缺失" : String(forecast);

  const projectionScore = projection?.score ?? null;
  const projectionTitle =
    projection === null
      ? "蓝图缺失，无法折算"
      : `${projection.blueprintName} · 加权正确 ${projection.weightedCorrect.toFixed(4)} / ${projection.totalQuestions} 题`;
  const todayAction = pickTodayAction({ topRoi, latestIncomplete });
  const reportSample =
    snapshot === null
      ? null
      : {
          exerciseCount: snapshot.exerciseCount,
          answerCount: snapshot.answerCount,
          correctCount: snapshot.correctCount,
        };

  return (
    <div className="space-y-6">
      <Header />
      <SyncBanner state={syncBanner} />
      <ScopeNotice
        quizName={snapshot?.quizName ?? null}
        blueprintName={projection?.blueprintName ?? null}
        totalQuestions={projection?.totalQuestions ?? null}
        outlineBank={coverage?.outlineBank ?? null}
      />

      <ScoreBoard
        forecast={forecast}
        forecastTitle={forecastTitle}
        quizName={snapshot?.quizName ?? null}
        capturedAt={snapshot?.capturedAt ?? null}
        reportSample={reportSample}
        projectionScore={projectionScore}
        projectionTitle={projectionTitle}
        blueprintName={projection?.blueprintName ?? null}
        totalQuestions={projection?.totalQuestions ?? null}
        projection={projection}
        todayAction={todayAction}
      />

      <StatRibbon label="核心指标" columns={4}>
        <Stat
          label="大纲覆盖率"
          value={percentValue(coverage?.coverage, 2)}
          unit="%"
          progress={
            coverage === null || coverage.coverage === null
              ? undefined
              : Math.max(0, coverage.coverage * 100)
          }
          progressLabel="大纲覆盖率"
          note={
            coverage ? (
              <span className="num">
                {formatInt(coverage.outlineAnswered)}/
                {formatInt(coverage.outlineBank)}，占题库比例 · 另{" "}
                {formatInt(coverage.outsideOutline)} 题在大纲外
              </span>
            ) : (
              "无报告快照"
            )
          }
        />
        <Stat
          label="当前连续"
          value={String(habits.streak.current)}
          unit="天"
          note={
            <span className="num">
              上次作答 {data.lastAnsweredDate ?? EMPTY}
              {data.daysSinceLastAnswered === null
                ? ""
                : ` · ${data.daysSinceLastAnswered} 天前`}
              <span className="mx-1 text-subtle">·</span>
              最长 {habits.streak.longest} 天
            </span>
          }
        />
        <Stat
          label="本周题量"
          value={formatInt(data.weekAnswered)}
          unit="题"
          note={
            <span>
              本周（周一起）
              <span className="mx-1 text-subtle">·</span>
              今天 {data.today}
            </span>
          }
        />
        <Stat
          label="错题负债"
          value={percentValue(debt.debtRatio, 1)}
          unit="%"
          progress={
            debt.debtRatio === null
              ? undefined
              : Math.max(0, debt.debtRatio * 100)
          }
          progressLabel="错题负债"
          note={
            <span className="num">
              活跃 {formatInt(debt.active)}/{formatInt(debt.reportAnswerCount)}
              <span className="mx-1 text-subtle">·</span>
              观测账龄（非实际错题年龄）
            </span>
          }
        />
      </StatRibbon>

      {todayAction ? (
        <div className="hidden sm:block">
          <TodayActionPanel action={todayAction} />
        </div>
      ) : null}

      {/* ── 近 30 天双轴 ────────────────────────────────────────────── */}
      <Panel
        title="近 30 天题量与正确率"
        description={
          window ? (
            <span className="num">
              {window.start} → {window.end}
              <span className="mx-1 text-subtle">·</span>
              共 {formatInt(window.answered)} 题
              <span className="mx-1 text-subtle">·</span>
              正确率 {formatPercent(window.accuracy, 1)}
              <span className="mx-1 text-subtle">·</span>
              窗口终点为最近作答日，不是今天
            </span>
          ) : (
            "无日汇总"
          )
        }
      >
        {window ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-4 text-2xs text-subtle">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-sm bg-accent/40"
                  aria-hidden
                />
                题量
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full bg-accent"
                  aria-hidden
                />
                正确率
              </span>
              <span className="ml-auto">无作答日留空，不补 0</span>
            </div>
            <VolumeAccuracyChart
              data={window.points}
              height={240}
              ariaLabel={`近 30 天日题量与正确率，${window.start} 至 ${window.end}，共 ${window.answered} 题`}
            />
            <p className="mt-3 text-2xs leading-5 text-subtle">
              柱 = 当日作答数；线 = 当日正确率（correct/answered）。
            </p>
          </>
        ) : (
          <SectionEmpty
            title="暂无日汇总"
            description="daily_rollup 为空，先跑一次重算。"
            command="npm run sync -- --rollup"
          />
        )}
      </Panel>

      <div className="grid gap-8 xl:grid-cols-2">
        {/* ── Top5 待修考点 ─────────────────────────────────────────── */}
        <section className="min-w-0" aria-labelledby="top-roi-title">
          <SectionHeader
            id="top-roi-title"
            title="Top5 待修考点"
            description="按优先级指数降序；指数只用于排序，不是提分预测"
            actions={
              <Link
                href="/modules"
                className="inline-flex items-center gap-1 text-xs text-accent transition-colors hover:text-accent-strong"
              >
                全部考点
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            }
          />
          {topRoi.length === 0 ? (
            <SectionEmpty
              title="暂无可排序考点"
              description="需要一份报告快照，且考点树里至少有一个已作答的叶子节点。"
              command="npm run sync -- --report-snapshot"
            />
          ) : (
            <ol className="divide-y divide-line">
              {topRoi.map((row) => (
                <li key={row.keypointId}>
                  <Link
                    href="/modules#keypoints"
                    className="group -mx-2 block rounded-lg px-2 py-4 transition-colors hover:bg-surface-2/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 font-mono text-xs num text-muted">
                          {row.rank}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                            {row.name}
                            {row.lowSample ? (
                              <Badge tone="warning" className="ml-2">
                                样本不足
                              </Badge>
                            ) : null}
                          </p>
                          <p
                            className="truncate text-2xs text-subtle"
                            title={row.path}
                          >
                            {row.path}
                          </p>
                        </div>
                      </div>
                      <span
                        className="shrink-0 font-mono text-2xs num text-subtle"
                        title="优先级指数：排序用，不是提分预测"
                      >
                        {formatIndex(row.roi)}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-9 text-xs text-muted">
                      <span>
                        缺口{" "}
                        <span className="num text-negative">
                          {(row.gap * 100).toFixed(1)}pt
                        </span>
                      </span>
                      <span>
                        n <span className="num text-ink">{row.n}</span>
                      </span>
                      <span>
                        正确率{" "}
                        <span className="num text-ink">
                          {formatPercent(row.rawAccuracy, 1)}
                        </span>
                      </span>
                      <span>
                        目标{" "}
                        <span className="num text-ink">
                          {formatPercent(row.target, 0)}
                        </span>
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* ── 最近 5 场 ─────────────────────────────────────────────── */}
        <section className="min-w-0" aria-labelledby="recent-sessions-title">
          <SectionHeader
            id="recent-sessions-title"
            title="最近 5 场"
            description="按最后更新时间倒序；未完成场次不显示分数"
          />
          {recentSessions.length === 0 ? (
            <SectionEmpty
              title="暂无练习记录"
              description="sessions 为空，先回填练习历史。"
              command="npm run sync -- --history"
            />
          ) : (
            <ul className="divide-y divide-line">
              {recentSessions.map((session) => {
                const done = session.status === 1;
                const scoreText = !done
                  ? "未完成"
                  : session.score > 0
                    ? formatScore(session.score, 1)
                    : `${session.correctCount}/${session.questionCount}`;

                return (
                  <li
                    key={session.exerciseId}
                    className="flex items-start justify-between gap-3 py-4"
                  >
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm text-ink"
                        title={session.name}
                      >
                        {session.name}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-2xs text-subtle">
                        <span>{sheetTypeLabel(session.sheetType)}</span>
                        <span aria-hidden>·</span>
                        <span className="num">
                          {formatDateTime(session.updatedTime)}
                        </span>
                        {done && session.questionCount > 0 ? (
                          <>
                            <span aria-hidden>·</span>
                            <span className="num">
                              答 {session.answerCount}/{session.questionCount}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium num",
                        done ? "text-ink" : "text-subtle",
                      )}
                      title={
                        done
                          ? session.score > 0
                            ? "报告 score 原值"
                            : "该类型无 score，显示 正确/卷面"
                          : "status=0：未完成"
                      }
                    >
                      {scoreText}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-4 text-2xs text-subtle">
        <span className="inline-flex items-center gap-1">
          <Target className="size-3" aria-hidden />
          活跃日 {habits.activeDays.any}（有记录）/ {habits.activeDays.answered}
          （有作答）
        </span>
        <span className="num">
          报告快照 {formatDateTime(data.reportSnapshotAt)}
          <span className="mx-1">·</span>
          汇总重算 {formatDateTime(data.rollupAt)}
          <span className="mx-1">·</span>
          append-only
        </span>
      </footer>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <Header />
      <Skeleton className="h-10" />
      <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="bg-surface p-6 lg:p-8">
            <Skeleton lines={1} className="w-24" />
            <Skeleton className="mt-8 h-16 w-44" />
            <Skeleton lines={2} className="mt-4" />
          </div>
        ))}
      </div>
      <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="bg-surface p-5">
            <Skeleton lines={1} className="w-20" />
            <Skeleton className="mt-4 h-8 w-28" />
            <Skeleton lines={2} className="mt-3" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[320px]" />
    </div>
  );
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}
