import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, Target } from "lucide-react";
import { VolumeAccuracyChart } from "@/components/charts/volume-accuracy-chart";
import { DbErrorState, NoDataGuide, SectionEmpty } from "@/components/db-states";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { Skeleton } from "@/components/states";
import { SyncBanner } from "@/components/sync-banner";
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
import { sheetTypeLabel } from "@/lib/sheet-type";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "总览 · 考公仪表盘",
};

function PageHeader() {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">总览</h1>
        <p className="mt-1 text-sm text-muted">
          报告口径掌握度 + 单场行为，两个口径分列，不混算。
        </p>
      </div>
      <nav className="flex items-center gap-3 text-xs text-muted">
        <Link href="/trend" prefetch={false} className="hover:text-ink">
          趋势
        </Link>
        <Link href="/modules" prefetch={false} className="hover:text-ink">
          模块考点
        </Link>
      </nav>
    </header>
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
    <div className="rounded-card border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
      <span className="font-medium text-ink">口径</span>
      <span className="mx-2 text-subtle">|</span>
      报告口径 = {quizName ?? "报告快照缺失"}；折算分按{" "}
      {blueprintName ?? "蓝图缺失"} {totalQuestions ?? "—"} 题自算；
      覆盖率分母是题库量（{outlineBank === null ? "—" : formatInt(outlineBank)}），
      不是考试题量。
    </div>
  );
}

async function OverviewContent() {
  await io();

  const result = loadOverview();

  if (!result.ok) {
    return (
      <div className="space-y-4">
        <PageHeader />
        <DbErrorState detail={result.detail} />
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
      <div className="space-y-4">
        <PageHeader />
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
    recentSessions,
  } = data;

  const forecast = snapshot?.forecastScore ?? null;
  const forecastTitle =
    forecast === null ? "报告快照缺失" : String(forecast);

  const projectionScore = projection?.score ?? null;
  const digitalLine = projection?.lines.find((l) => l.module === "数字推理");

  return (
    <div className="space-y-4">
      <PageHeader />
      <SyncBanner state={syncBanner} />
      <ScopeNotice
        quizName={snapshot?.quizName ?? null}
        blueprintName={projection?.blueprintName ?? null}
        totalQuestions={projection?.totalQuestions ?? null}
        outlineBank={coverage?.outlineBank ?? null}
      />

      {/* ── 6 KPI ───────────────────────────────────────────────────── */}
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="核心指标"
      >
        <KpiCard
          title="预测分"
          value={formatScore(forecast, 2)}
          valueTitle={
            forecast === null
              ? forecastTitle
              : `${forecastTitle}（报告原值，页面四舍五入到 2 位）`
          }
          caption={
            <span>
              报告口径
              <span className="mx-1 text-subtle">·</span>
              {snapshot?.quizName ?? "报告快照缺失"}
              <span className="mx-1 text-subtle">·</span>
              快照 {formatDate(snapshot?.capturedAt)}
            </span>
          }
        />

        <KpiCard
          title="江苏A折算分"
          value={formatScore(projectionScore, 2)}
          valueTitle={
            projection === null
              ? "蓝图缺失，无法折算"
              : `${projection.blueprintName} · 加权正确 ${projection.weightedCorrect.toFixed(4)} / ${projection.totalQuestions} 题`
          }
          caption={
            projection === null ? (
              "蓝图缺失，无法折算"
            ) : digitalLine === undefined ? (
              "数字推理无报告数据"
            ) : (
              <span className="tabular-nums">
                数字推理 {digitalLine.questionCount} 题按报告
                {digitalLine.n === null ? "" : ` n=${digitalLine.n}`}
                <span className="mx-1 text-subtle">·</span>
                {formatPercent(digitalLine.accuracy, 1)}
              </span>
            )
          }
        />

        <KpiCard
          title="大纲覆盖率"
          value={percentValue(coverage?.coverage, 2)}
          unit="%"
          valueTitle={
            coverage
              ? `${coverage.outlineAnswered} / ${coverage.outlineBank}`
              : "无报告快照"
          }
          caption={
            coverage ? (
              <span className="tabular-nums">
                {formatInt(coverage.outlineAnswered)}/
                {formatInt(coverage.outlineBank)}，占题库比例
                <span className="mx-1 text-subtle">·</span>
                另 {formatInt(coverage.outsideOutline)} 题在大纲外
              </span>
            ) : (
              "无报告快照"
            )
          }
        />

        <KpiCard
          title="当前连续"
          value={String(habits.streak.current)}
          unit="天"
          valueTitle={`口径：${habits.streak.basis}；最长 ${habits.streak.longest} 天`}
          caption={
            <span className="tabular-nums">
              上次作答 {data.lastAnsweredDate ?? EMPTY}
              {data.daysSinceLastAnswered === null
                ? ""
                : ` · ${data.daysSinceLastAnswered} 天前`}
              <span className="mx-1 text-subtle">·</span>
              最长 {habits.streak.longest} 天
            </span>
          }
        />

        <KpiCard
          title="本周题量"
          value={formatInt(data.weekAnswered)}
          unit="题"
          valueTitle={`本周（周一起）${data.weekAnswered} 题；按完成时间归日（Asia/Shanghai）`}
          caption={
            <span>
              本周（周一起）
              <span className="mx-1 text-subtle">·</span>
              今天 {data.today}
            </span>
          }
        />

        <KpiCard
          title="错题负债"
          value={percentValue(debt.debtRatio, 1)}
          unit="%"
          valueTitle={
            debt.debtRatio === null
              ? "缺报告快照，无法计算"
              : `${debt.active} / ${debt.reportAnswerCount}`
          }
          caption={
            <span className="tabular-nums">
              活跃 {formatInt(debt.active)}/
              {formatInt(debt.reportAnswerCount)}
              <span className="mx-1 text-subtle">·</span>
              观测账龄（非实际错题年龄）
            </span>
          }
        />
      </section>

      {/* ── 近 30 天双轴 ────────────────────────────────────────────── */}
      <Panel
        title="近 30 天题量与正确率"
        description={
          window ? (
            <span className="tabular-nums">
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
            <VolumeAccuracyChart
              data={window.points}
              height={240}
              ariaLabel={`近 30 天日题量与正确率，${window.start} 至 ${window.end}，共 ${window.answered} 题`}
            />
            <p className="mt-2 text-xs leading-5 text-subtle">
              柱 = 当日作答数；线 = 当日正确率（correct/answered）；
              无作答日留空，不补 0。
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

      <div className="grid gap-4 xl:grid-cols-2">
        {/* ── Top5 待修考点 ─────────────────────────────────────────── */}
        <Panel
          title="Top5 待修考点"
          description="按优先级指数降序；指数只用于排序，不是提分预测"
          className="min-w-0"
          actions={
            <Link
              href="/modules"
              className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
            >
              全部考点
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          {topRoi.length === 0 ? (
            <SectionEmpty
              title="暂无可排序考点"
              description="需要一份报告快照，且考点树里至少有一个已作答的叶子节点。"
              command="npm run sync -- --report-snapshot"
            />
          ) : (
            <ol className="divide-y divide-line">
              {topRoi.map((row) => (
                <li key={row.keypointId} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] bg-surface-2 text-[11px] font-medium tabular-nums text-muted">
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {row.name}
                          {row.lowSample ? (
                            <span className="ml-2 rounded-[3px] bg-surface-2 px-1 py-0.5 text-[10px] font-normal text-subtle">
                              样本不足
                            </span>
                          ) : null}
                        </p>
                        <p
                          className="truncate text-xs text-subtle"
                          title={row.path}
                        >
                          {row.path}
                        </p>
                      </div>
                    </div>
                    <span
                      className="shrink-0 font-mono text-[11px] tabular-nums text-subtle"
                      title="优先级指数：排序用，不是提分预测"
                    >
                      {formatIndex(row.roi)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-7 text-xs text-muted">
                    <span>
                      缺口{" "}
                      <span className="tabular-nums text-negative">
                        {(row.gap * 100).toFixed(1)}pt
                      </span>
                    </span>
                    <span>
                      n <span className="tabular-nums text-ink">{row.n}</span>
                    </span>
                    <span>
                      正确率{" "}
                      <span className="tabular-nums text-ink">
                        {formatPercent(row.rawAccuracy, 1)}
                      </span>
                    </span>
                    <span>
                      目标{" "}
                      <span className="tabular-nums text-ink">
                        {formatPercent(row.target, 0)}
                      </span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        {/* ── 最近 5 场 ─────────────────────────────────────────────── */}
        <Panel
          title="最近 5 场"
          description="按最后更新时间倒序；未完成场次不显示分数"
          className="min-w-0"
          bodyClassName="p-0"
        >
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
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p
                        className="truncate text-sm text-ink"
                        title={session.name}
                      >
                        {session.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-subtle">
                        <span>{sheetTypeLabel(session.sheetType)}</span>
                        <span aria-hidden>·</span>
                        <span className="tabular-nums">
                          {formatDateTime(session.updatedTime)}
                        </span>
                        {done && session.questionCount > 0 ? (
                          <>
                            <span aria-hidden>·</span>
                            <span className="tabular-nums">
                              答 {session.answerCount}/{session.questionCount}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium tabular-nums",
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
        </Panel>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-subtle">
        <span className="inline-flex items-center gap-1">
          <Target className="size-3" aria-hidden />
          活跃日 {habits.activeDays.any}（有记录）/ {habits.activeDays.answered}
          （有作答）
        </span>
        <span className="tabular-nums">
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
    <div className="space-y-4">
      <PageHeader />
      <Skeleton className="h-9" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="rounded-card border border-line bg-surface p-4"
          >
            <Skeleton lines={1} />
            <Skeleton className="mt-3 h-9" />
            <Skeleton lines={2} className="mt-3" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[300px]" />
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
