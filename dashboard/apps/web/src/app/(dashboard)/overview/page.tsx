import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Sparkles, Target } from "lucide-react";
import { VolumeAccuracyChart } from "@/components/charts/dynamic-charts";
import {
  BlueprintMissingState,
  NoDataGuide,
  SectionEmpty,
} from "@/components/db-states";
import { Panel } from "@/components/panel";
import { ScopeNotice as SharedScopeNotice } from "@/components/scope-notice";
import { ScoreBoard } from "@/components/score-board";
import { Skeleton } from "@/components/states";
import { SyncBanner } from "@/components/sync-banner";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { formatExamCountdown } from "@/lib/exam-countdown";
import { resolveSyncBanner } from "@/lib/sync-banner";
import {
  EMPTY,
  formatDateTime,
  formatIndex,
  formatInt,
  formatPercent,
  formatScore,
  percentValue,
} from "@/lib/format";
import { loadOverview } from "@/lib/queries/overview-loader";
import {
  readOverviewLearningSummary,
  type OverviewLearningSummary,
} from "@/lib/queries/overview-learning";
import {
  hasFenbiDbFile,
  readEffectiveExamPrefs,
} from "@/lib/queries/user-exam-prefs";
import { sheetTypeLabel } from "@/lib/sheet-type";
import {
  buildTodayStudyFlow,
  pickTodayAction,
  pickTodayActions,
  type TodayStudyFlowStep,
} from "@/lib/today-action";
import { XINGCE_NON_EXAM_COURSES_BY_PRESET } from "@/lib/queries/tutorial-workbench-core";
import { resolveKeypointTutorialLink } from "@kg/tutorial";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "今日作战台",
};

const RANK_INK_CLASS = [
  "bg-riso-coral",
  "bg-riso-mint",
  "bg-riso-butter",
] as const;

function Header() {
  return (
    <PageHeader
      eyebrow="作战台 / 总览"
      title="今日作战台"
      description="报告口径掌握度、单场行为与本机工坊进度分栏呈现，永不混算。"
      actions={
        <>
          <ButtonLink href="/plan" variant="secondary" size="sm">
            备考计划
            <ArrowUpRight className="size-3.5" aria-hidden />
          </ButtonLink>
          <ButtonLink href="/modules" variant="mark" size="sm">
            薄弱与错题
            <ArrowUpRight className="size-3.5" aria-hidden />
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
    <SharedScopeNotice>
      报告口径 = {quizName ?? "报告快照缺失"}；折算分按{" "}
      {blueprintName ?? "蓝图缺失"} {totalQuestions ?? "—"} 题自算；
      覆盖率分母是题库量（
      {outlineBank === null ? "—" : formatInt(outlineBank)}），
      不是考试题量。
    </SharedScopeNotice>
  );
}

function TodayStudyFlowSection({
  steps,
  compact = false,
}: {
  steps: readonly TodayStudyFlowStep[];
  compact?: boolean;
}) {
  if (steps.length === 0) return null;
  return (
    <section aria-labelledby="today-flow-title" className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-line pb-2.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2
            id="today-flow-title"
            className="font-display text-[19px] font-bold tracking-tight text-ink"
          >
            今日备考任务流
          </h2>
          <span className="text-2xs text-subtle">
            按优先级自动编排 {steps.length} 步闭环 · 一键按步开练
          </span>
        </div>
        <Link
          href="/errors"
          className="tap-control inline-flex items-center gap-1 text-2xs font-semibold text-accent hover:text-accent-strong"
        >
          全站清错入口 →
        </Link>
      </div>
      <ol
        className={cn(
          "grid gap-3",
          compact
            ? "sm:grid-cols-2 lg:grid-cols-4"
            : "sm:grid-cols-2 xl:grid-cols-5",
        )}
      >
        {steps.map((step) => {
          const isFirst = step.stepNo === 1;
          return (
            <li key={step.id} className="flex">
              <Link
                href={step.href}
                className={cn(
                  "paper-card-interactive group flex w-full flex-col justify-between p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  isFirst && compact ? "riso-card-active" : "riso-card-sm",
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-2xs font-bold text-ink">
                      <span
                        className={cn(
                          "grid size-5 place-items-center rounded-full border border-line-strong text-2xs font-bold num text-riso-ink",
                          step.priority === "urgent"
                            ? "bg-riso-coral"
                            : step.priority === "core"
                              ? "bg-riso-butter"
                              : "bg-riso-mint",
                        )}
                      >
                        {step.stepNo}
                      </span>
                      {step.tag}
                    </span>
                    <span className="text-2xs num text-subtle">
                      {step.durationHint}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm font-bold leading-snug text-ink transition-colors group-hover:text-accent">
                    {step.title}
                  </p>
                  <p className="mt-1.5 text-2xs leading-5 text-muted">
                    {step.detail}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent group-hover:underline">
                  {step.cta}
                  <ArrowRight className="size-3.5" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LocalWorkshopsGrid({
  learningSummary,
  countdown,
}: {
  learningSummary: OverviewLearningSummary;
  countdown: ReturnType<typeof formatExamCountdown>;
}) {
  const unifiedDueCount =
    learningSummary.tutorial.dueReviews + learningSummary.qbank.dueReviews;
  return (
    <section aria-labelledby="workshop-summary-title" className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-line pb-2.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2
            id="workshop-summary-title"
            className="font-display text-[19px] font-bold tracking-tight text-ink"
          >
            本机工坊进度
          </h2>
          <span className="text-2xs text-subtle">
            本机学习记录 · 独立口径，不与粉笔采集混算
          </span>
        </div>
        {countdown.status === "unset" || countdown.status === "passed" ? (
          <Link
            href="/settings#exam-date"
            className="tap-control inline-flex items-center text-2xs font-semibold num text-accent transition-colors hover:text-accent-strong"
            title={countdown.note}
          >
            {countdown.label} →
          </Link>
        ) : (
          <Link
            href="/settings#exam-date"
            className="tap-control inline-flex items-center text-2xs font-medium num text-subtle transition-colors hover:text-ink"
            title={countdown.note}
          >
            {countdown.label}
          </Link>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          href={
            unifiedDueCount > 0 ? "/tutorials/practice?mode=due" : "/tutorials"
          }
          className="riso-card-sm paper-card-interactive group p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted">行测教程</span>
            {unifiedDueCount > 0 ? (
              <Badge tone="warning">
                待复习 {formatInt(unifiedDueCount)}
              </Badge>
            ) : (
              <Badge tone="positive">复习已清</Badge>
            )}
          </div>
          <p className="mt-3 font-display text-xl font-bold tracking-tight num text-ink transition-colors duration-[160ms] group-hover:text-accent">
            已掌握 {formatInt(learningSummary.tutorial.masteredLessons)} 课
          </p>
          <p className="mt-1.5 text-2xs num text-subtle">
            已开启 {formatInt(learningSummary.tutorial.startedLessons)} 课 · 累计作答{" "}
            {formatInt(learningSummary.tutorial.answeredQuestions)} 题
          </p>
        </Link>

        <div className="riso-card-sm paper-card-interactive group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/shenlun"
              className="tap-control inline-flex items-center text-xs font-bold text-muted hover:text-ink"
            >
              申论工坊
            </Link>
            {learningSummary.shenlun.pendingDiagnosis > 0 ? (
              <Link
                href="/shenlun/review?tab=pending"
                className="transition-opacity hover:opacity-80"
              >
                <Badge tone="warning">
                  待自批 {formatInt(learningSummary.shenlun.pendingDiagnosis)} 题 →
                </Badge>
              </Link>
            ) : learningSummary.shenlun.pendingRevision > 0 ? (
              <Link
                href="/shenlun/review?tab=pending"
                className="transition-opacity hover:opacity-80"
              >
                <Badge tone="warning">
                  待二稿 {formatInt(learningSummary.shenlun.pendingRevision)} 题 →
                </Badge>
              </Link>
            ) : learningSummary.shenlun.daysSinceLastShenlun !== null &&
              learningSummary.shenlun.daysSinceLastShenlun >= 5 ? (
              <Badge tone="warning">
                已 {formatInt(learningSummary.shenlun.daysSinceLastShenlun)} 天未练
              </Badge>
            ) : (
              <Badge tone="neutral">闭环中</Badge>
            )}
          </div>
          <Link href="/shenlun" className="block">
            <p className="mt-3 font-display text-xl font-bold tracking-tight num text-ink transition-colors duration-[160ms] group-hover:text-accent">
              已练 {formatInt(learningSummary.shenlun.answeredQuestions)} 题 · 课程{" "}
              {formatInt(learningSummary.shenlun.masteredLessons)}/
              {formatInt(learningSummary.shenlun.totalLessons)}
            </p>
            <p className="mt-1.5 text-2xs num text-subtle">
              已提交作答 {formatInt(learningSummary.shenlun.totalAttempts)} 次 ·
              待二稿 {formatInt(learningSummary.shenlun.pendingRevision)} 题 ·{" "}
              {learningSummary.shenlun.arsenalReviewedCount === 0 &&
              learningSummary.shenlun.arsenalSrsDue >= 20
                ? `规范词库 ${formatInt(learningSummary.shenlun.arsenalSrsDue)} 张（推荐首刷 10 张）`
                : `素材待背 ${formatInt(learningSummary.shenlun.arsenalSrsDue)} 张`}
            </p>
          </Link>
        </div>

        <Link
          href="/suansuan"
          className="riso-card-sm paper-card-interactive group p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-muted">速算练习</span>
            <Badge tone="neutral">
              近 7 天 {formatInt(learningSummary.suansuan.last7dRuns)} 轮
            </Badge>
          </div>
          <p className="mt-3 font-display text-xl font-bold tracking-tight num text-ink transition-colors duration-[160ms] group-hover:text-accent">
            近 7 天 {formatInt(learningSummary.suansuan.last7dQuestions)} 题
          </p>
          <p className="mt-1.5 text-2xs num text-subtle">
            累计 {formatInt(learningSummary.suansuan.totalRuns)} 轮
            {learningSummary.suansuan.last7dQuestions > 0
              ? ` · 近 7 天正确率 ${formatPercent(
                  learningSummary.suansuan.last7dCorrect /
                    learningSummary.suansuan.last7dQuestions,
                  0,
                )}`
              : " · 点击进入资料速算与无限练习"}
          </p>
        </Link>

        <div className="riso-card-sm paper-card-interactive group flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/qbank"
              className="tap-control inline-flex items-center text-xs font-bold text-muted hover:text-ink"
            >
              独立题库实战
            </Link>
            {learningSummary.qbank.activeMockSetNo !== null ? (
              <Link
                href={`/qbank/${learningSummary.qbank.activeMockBankKey ?? learningSummary.qbank.bankKey}/set/${learningSummary.qbank.activeMockSetNo}?mode=mock`}
                className="transition-opacity hover:opacity-80"
              >
                <Badge tone="warning">
                  继续第 {String(learningSummary.qbank.activeMockSetNo).padStart(2, "0")} 套 →
                </Badge>
              </Link>
            ) : learningSummary.qbank.dueReviews > 0 ? (
              <Link
                href={`/qbank/${learningSummary.qbank.dueBankKey ?? learningSummary.qbank.bankKey}/drill?mode=review&tab=due`}
                className="transition-opacity hover:opacity-80"
              >
                <Badge tone="warning">
                  到期复习 {formatInt(learningSummary.qbank.dueReviews)} →
                </Badge>
              </Link>
            ) : (
              <Badge tone="neutral">
                {learningSummary.qbank.activeBankCount > 1
                  ? `${learningSummary.qbank.activeBankCount} 套题库`
                  : `${formatInt(learningSummary.qbank.totalQuestions)} 题`}
              </Badge>
            )}
          </div>
          <Link href="/qbank" className="block">
            <p className="mt-3 font-display text-xl font-bold tracking-tight num text-ink transition-colors duration-[160ms] group-hover:text-accent">
              已作答 {formatInt(learningSummary.qbank.answeredQuestions)}/
              {formatInt(learningSummary.qbank.totalQuestions)} 题
            </p>
            <p className="mt-1.5 text-2xs num text-subtle">
              首答率{" "}
              {learningSummary.qbank.firstAttemptPct !== null
                ? `${learningSummary.qbank.firstAttemptPct}%`
                : "—"}
              {learningSummary.qbank.latestDeltaLabel
                ? ` · ${learningSummary.qbank.latestDeltaLabel}`
                : ` · 模考 ${formatInt(learningSummary.qbank.completedMockSessions)} 次`}
              {learningSummary.qbank.wrongCount > 0
                ? ` · 错题 ${formatInt(learningSummary.qbank.wrongCount)}`
                : ""}
            </p>
          </Link>
        </div>
      </div>
    </section>
  );
}

function LocalColdStartOverview({
  learningSummary,
}: {
  learningSummary: OverviewLearningSummary;
}) {
  const prefs = readEffectiveExamPrefs();
  const countdown = formatExamCountdown(prefs.examDate, prefs.daysLeft);
  const nonExamCourseKeys = XINGCE_NON_EXAM_COURSES_BY_PRESET[prefs.presetId];
  const flowSteps = buildTodayStudyFlow({
    topRoi: [],
    latestIncomplete: null,
    daysLeft: prefs.daysLeft,
    dueReviewCount: learningSummary.tutorial.dueReviews,
    qbankDueReviewCount: learningSummary.qbank.dueReviews,
    activeQbankMockBankKey: learningSummary.qbank.activeMockBankKey,
    activeQbankMockSetNo: learningSummary.qbank.activeMockSetNo,
    pendingShenlunDiagnosis: learningSummary.shenlun.pendingDiagnosis,
    pendingShenlunRevision: learningSummary.shenlun.pendingRevision,
    shenlunArsenalSrsDue: learningSummary.shenlun.arsenalSrsDue,
    shenlunArsenalReviewedCount: learningSummary.shenlun.arsenalReviewedCount,
    daysSinceLastShenlun: learningSummary.shenlun.daysSinceLastShenlun,
    suansuanLast7dRuns: learningSummary.suansuan.last7dRuns,
    suansuanWrongCount: learningSummary.suansuan.wrongCount,
    lastTutorialCourseKey: learningSummary.tutorial.lastCourseKey,
    lastTutorialLessonId: learningSummary.tutorial.lastLessonId,
    nonExamCourseKeys,
  });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="作战台 / 本机模式"
        title="今日作战台"
        description="零依赖开箱即用：行测教程、独立题库、申论工坊与速算训练全部本机运行，随时按步开练。"
        actions={
          <>
            <ButtonLink href="/settings#exam-preset" variant="secondary" size="sm">
              {prefs.preset.shortLabel} · 切换考区
            </ButtonLink>
            <ButtonLink href="/tutorials" variant="mark" size="sm">
              开始学课程
              <ArrowUpRight className="size-3.5" aria-hidden />
            </ButtonLink>
          </>
        }
      />

      <section className="riso-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line-sheet bg-riso-mint/35 px-2.5 py-0.5 text-2xs font-bold text-ink">
              <Sparkles className="size-3" aria-hidden />
              开箱即用 · 当前目标：{prefs.preset.name}
            </span>
            <h2 className="font-display text-xl font-bold tracking-tight text-ink">
              {learningSummary.hasData
                ? "欢迎回来，继续今天的本机备考闭环"
                : "无需配置外部账号，现在即可开始第一轮高效备考"}
            </h2>
            <p className="max-w-2xl text-xs leading-5 text-muted">
              当前处于本机模式（{countdown.label}）。所有行测方法课、独立套题模考、申论精批工作台与速算练习记录均自动保存在本机学习库，并可在设置页随时一键 JSON 备份。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink href="/settings#exam-date" variant="secondary" size="sm">
              {countdown.status === "unset" ? "设置考期" : countdown.label}
            </ButtonLink>
            <ButtonLink href="/errors" variant="secondary" size="sm">
              全站清错入口
            </ButtonLink>
          </div>
        </div>
      </section>

      <TodayStudyFlowSection steps={flowSteps} compact />
      <LocalWorkshopsGrid learningSummary={learningSummary} countdown={countdown} />

      <details className="riso-sheet bg-surface-2/50 px-4 py-3 text-xs text-muted">
        <summary className="cursor-pointer select-none font-semibold text-ink">
          绑定粉笔解锁考情诊断与预测分（可选）
        </summary>
        <div className="mt-3 space-y-2 border-t border-line pt-3 text-xs leading-5 text-muted">
          <p>
            本机 4 大备考工坊完全不依赖粉笔数据。如果你同时在粉笔刷题，可以按指引在本机配置粉笔 Cookie 并拉取一次历史记录，即可在作战台额外解锁预测分、蓝图折算分、Top5 提分考点与套卷配速分析。
          </p>
          <p>
            <Link
              href="/settings#fenbi-sync"
              className="font-semibold text-accent hover:underline"
            >
              前往设置页查看分步绑定指引 →
            </Link>
          </p>
        </div>
      </details>
    </div>
  );
}

async function OverviewContent() {
  await io();

  const learningSummary = readOverviewLearningSummary();
  const fenbiExists = hasFenbiDbFile();

  if (!fenbiExists) {
    return <LocalColdStartOverview learningSummary={learningSummary} />;
  }

  const result = loadOverview();

  if (!result.ok) {
    if (result.kind === "blueprint-missing") {
      return (
        <div className="space-y-6">
          <Header />
          <BlueprintMissingState />
        </div>
      );
    }
    return <LocalColdStartOverview learningSummary={learningSummary} />;
  }

  const data = result.data;
  const syncBanner = resolveSyncBanner({
    lastRun: data.lastRun,
    dataAsOf: data.dataAsOf,
    now: result.loadedAt,
  });

  if (data.snapshot === null && data.coverage === null) {
    return (
      <div className="space-y-6">
        <Header />
        <SyncBanner state={syncBanner} />
        <LocalWorkshopsGrid
          learningSummary={learningSummary}
          countdown={formatExamCountdown(data.examDate, data.daysLeft)}
        />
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
  const effectivePrefs = readEffectiveExamPrefs();
  const effectiveExamDate = data.examDate ?? effectivePrefs.examDate;
  const effectiveDaysLeft = data.daysLeft ?? effectivePrefs.daysLeft;
  const nonExamCourseKeys = data.activePresetId
    ? XINGCE_NON_EXAM_COURSES_BY_PRESET[data.activePresetId]
    : undefined;
  const actionInput = {
    topRoi: data.actionTopRoi,
    latestIncomplete,
    daysLeft: effectiveDaysLeft,
    dueReviewCount: learningSummary.tutorial.dueReviews,
    qbankDueReviewCount: learningSummary.qbank.dueReviews,
    activeQbankMockBankKey: learningSummary.qbank.activeMockBankKey,
    activeQbankMockSetNo: learningSummary.qbank.activeMockSetNo,
    pendingShenlunDiagnosis: learningSummary.shenlun.pendingDiagnosis,
    pendingShenlunRevision: learningSummary.shenlun.pendingRevision,
    shenlunArsenalSrsDue: learningSummary.shenlun.arsenalSrsDue,
    shenlunArsenalReviewedCount: learningSummary.shenlun.arsenalReviewedCount,
    daysSinceLastShenlun: learningSummary.shenlun.daysSinceLastShenlun,
    suansuanLast7dRuns: learningSummary.suansuan.last7dRuns,
    suansuanWrongCount: learningSummary.suansuan.wrongCount,
    lastTutorialCourseKey: learningSummary.tutorial.lastCourseKey,
    lastTutorialLessonId: learningSummary.tutorial.lastLessonId,
    activeWrong: debt.active,
    dataAnalysisPaceRatio: data.dataAnalysisPaceRatio,
    nonExamCourseKeys,
  };
  const todayAction = pickTodayAction(actionInput);
  const secondaryActions = pickTodayActions(actionInput).filter(
    (item) =>
      !todayAction ||
      item.kind !== todayAction.kind ||
      item.href !== todayAction.href,
  );
  const studyFlowSteps = buildTodayStudyFlow(actionInput);
  const reportSample =
    snapshot === null
      ? null
      : {
          exerciseCount: snapshot.exerciseCount,
          answerCount: snapshot.answerCount,
          correctCount: snapshot.correctCount,
        };

  const countdown = formatExamCountdown(effectiveExamDate, effectiveDaysLeft);

  return (
    <div className="space-y-8">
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
        secondaryActions={secondaryActions}
        daysLeft={effectiveDaysLeft}
      />

      <TodayStudyFlowSection steps={studyFlowSteps} />
      <LocalWorkshopsGrid learningSummary={learningSummary} countdown={countdown} />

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
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <span
                  className="size-2.5 rounded-[3px] border border-line-strong bg-riso-butter"
                  aria-hidden
                />
                题量
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <span
                  className="h-0.5 w-4 rounded-full bg-riso-coral"
                  aria-hidden
                />
                正确率
              </span>
              <span className="ml-auto font-mono">无作答日留空，不补 0</span>
            </div>
            <VolumeAccuracyChart
              data={window.points}
              height={240}
              ariaLabel={`近 30 天日题量与正确率，${window.start} 至 ${window.end}，共 ${window.answered} 题`}
            />
            <p className="mt-3 text-2xs leading-5 text-subtle">
              柱形 = 当日作答数；折线 = 当日正确率（答对题数 ÷ 作答题数）。
            </p>
          </>
        ) : (
          <SectionEmpty
            title="暂无每日汇总"
            description="每日练习汇总为空，请先同步或重算一次记录。"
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
                className="riso-pill inline-flex items-center gap-1 bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
              >
                全部考点
                <ArrowUpRight className="size-3.5" aria-hidden />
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
              {topRoi.map((row, idx) => {
                const tutorial = resolveKeypointTutorialLink(row.path);
                const rankBg = RANK_INK_CLASS[idx % RANK_INK_CLASS.length];
                return (
                  <li
                    key={row.keypointId}
                    className="flex items-start justify-between gap-2 py-4"
                  >
                    <Link
                      href={`/modules/${encodeURIComponent(row.module)}?kp=${row.keypointId}`}
                      className="group -mx-2 -my-1.5 min-w-0 flex-1 rounded-control px-2.5 py-1.5 transition-[background-color,color] duration-[160ms] hover:bg-surface-2/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={cn(
                              "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-2 border-line-strong font-mono text-xs font-bold num text-riso-ink",
                              rankBg,
                            )}
                          >
                            {row.rank}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink transition-colors group-hover:text-accent">
                              {row.name}
                              {row.lowSample ? (
                                <Badge tone="warning" className="ml-2">
                                  样本不足
                                </Badge>
                              ) : null}
                            </p>
                            <p
                              className="truncate font-mono text-2xs text-subtle"
                              title={row.path}
                            >
                              {row.path}
                            </p>
                          </div>
                        </div>
                        <span
                          className="shrink-0 rounded-full border border-line-strong bg-surface-2 px-2 py-0.5 font-mono text-2xs font-medium num text-ink"
                          title="优先级指数：排序用，不是提分预测"
                        >
                          {formatIndex(row.roi)}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-10 text-xs text-muted">
                        <span>
                          缺口{" "}
                          <span className="font-semibold num text-negative">
                            {(row.gap * 100).toFixed(1)}pt
                          </span>
                        </span>
                        <span>
                          已答{" "}
                          <span className="font-semibold num text-ink">{row.n}</span>{" "}
                          题
                        </span>
                        <span>
                          正确率{" "}
                          <span className="font-semibold num text-ink">
                            {formatPercent(row.rawAccuracy, 1)}
                          </span>
                        </span>
                        <span>
                          目标{" "}
                          <span className="font-semibold num text-ink">
                            {formatPercent(row.target, 0)}
                          </span>
                        </span>
                      </div>
                    </Link>

                    {tutorial ? (
                      <Link
                        href={tutorial.href}
                        className="riso-pill tap-expand mt-0.5 inline-flex min-h-7 shrink-0 items-center bg-surface px-3 py-1 text-2xs font-bold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        title={`打开${tutorial.label}：${tutorial.pageId ?? tutorial.courseTitle}`}
                      >
                        学方法 →
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* ── 最近 5 场 ─────────────────────────────────────────────── */}
        <section className="min-w-0" aria-labelledby="recent-sessions-title">
          <SectionHeader
            id="recent-sessions-title"
            title="最近 5 场"
            description="按最后更新时间倒序；未完成场次不显示分数"
            actions={
              <Link
                href="/sessions"
                className="riso-pill inline-flex items-center gap-1 bg-surface px-3 py-1 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
              >
                全部套卷
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            }
          />
          {recentSessions.length === 0 ? (
            <SectionEmpty
              title="暂无练习记录"
              description="还没有同步到练习记录，先拉取一次历史记录。"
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
                  <li key={session.exerciseId} className="py-2.5">
                    <Link
                      href={`/sessions/${session.exerciseId}`}
                      className="group -mx-2.5 flex items-start justify-between gap-3 rounded-control px-2.5 py-2 transition-[background-color,color] duration-[160ms] hover:bg-surface-2/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent"
                          title={session.name}
                        >
                          {session.name}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-2xs text-subtle">
                          <span>{sheetTypeLabel(session.sheetType)}</span>
                          <span aria-hidden>·</span>
                          <span className="font-mono num">
                            {formatDateTime(session.updatedTime)}
                          </span>
                          {done && session.questionCount > 0 ? (
                            <>
                              <span aria-hidden>·</span>
                              <span className="font-mono num">
                                答 {session.answerCount}/{session.questionCount}
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold num",
                          done
                            ? "border-line-strong bg-riso-mint text-riso-ink"
                            : "border-line bg-surface-2 text-subtle",
                        )}
                        title={
                          done
                            ? session.score > 0
                              ? "卷面原始得分"
                              : "该练习类型无卷面分，显示答对题数/总题数"
                            : "尚未交卷"
                        }
                      >
                        {scoreText}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t-2 border-line pt-4 text-2xs text-subtle">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Target className="size-3.5" aria-hidden />
          活跃日 {habits.activeDays.any}（有记录）/ {habits.activeDays.answered}
          （有作答）
        </span>
        <span className="font-mono num">
          报告快照 {formatDateTime(data.reportSnapshotAt)}
          <span className="mx-1">·</span>
          汇总更新 {formatDateTime(data.rollupAt)}
        </span>
      </footer>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true">
      <Header />
      <Skeleton className="h-12 rounded-card" />
      <div className="grid gap-5 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="riso-card p-6"
          >
            <Skeleton variant="text" lines={1} className="w-24" />
            <Skeleton className="mt-7 h-12 w-36 rounded-control" />
            <Skeleton variant="text" lines={2} className="mt-5" />
          </div>
        ))}
      </div>
      <div className="grid gap-[2px] overflow-hidden rounded-card border-2 border-line-strong bg-line shadow-card sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="bg-surface p-5 sm:p-6">
            <Skeleton variant="text" lines={1} className="w-20" />
            <Skeleton className="mt-5 h-8 w-28 rounded-control" />
            <Skeleton variant="text" lines={2} className="mt-4" />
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
