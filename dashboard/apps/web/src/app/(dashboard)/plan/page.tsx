import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CalendarDays } from "lucide-react";
import {
  BlueprintMissingState,
  DbErrorState,
  SectionEmpty,
} from "@/components/db-states";
import { Panel } from "@/components/panel";
import { ScenarioSimulator } from "@/components/scenario-simulator";
import { ScopeNotice as SharedScopeNotice } from "@/components/scope-notice";
import { WeaknessSubnav } from "@/components/section-subnav";
import { EmptyState, Skeleton } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { cn } from "@/lib/cn";
import {
  EMPTY,
  formatDateTime,
  formatIndex,
  formatInt,
  formatPercent,
  formatScore,
} from "@/lib/format";
import { loadPlan } from "@/lib/queries/plan-loader";
import type { PlanPageData, PlanWeekRow } from "@/lib/queries/plan";
import {
  readOverviewLearningSummary,
  type OverviewLearningSummary,
} from "@/lib/queries/overview-learning";
import { pickTopCluster } from "@/lib/top-cluster";
import { resolveExamPresetByName } from "@kg/db";
import { resolveKeypointTutorialLink } from "@kg/tutorial";

export const metadata: Metadata = {
  title: "计划",
};

function Header() {
  return (
    <PageHeader
      eyebrow="数据 / 计划"
      title="计划"
      description="6 周冲刺目标、今日建议与折算分情景模拟。"
      actions={
        <>
          <ButtonLink href="/errors" variant="secondary" size="sm">
            错题
          </ButtonLink>
          <ButtonLink href="/modules" variant="secondary" size="sm">
            模块考点
          </ButtonLink>
        </>
      }
    />
  );
}

function ScopeNotice() {
  return (
    <SharedScopeNotice>
      折算分按 active 蓝图题量自算；模块正确率用报告口径（已答为分母）；
      周实际作答来自 daily_rollup，套卷数另查 sessions；目标题量为「—」表示计划未给。
    </SharedScopeNotice>
  );
}

function statusLabel(week: PlanWeekRow): string {
  if (week.status === "future") return "未开始";
  if (week.status === "past") {
    return week.actual.sets >= week.targetSets
      ? "已结束 · 达标"
      : "已结束 · 未达标";
  }
  return week.behind ? "进行中 · 落后" : "进行中";
}

function WeekStatus({ week }: { week: PlanWeekRow }) {
  const danger =
    (week.status === "current" && week.behind) ||
    (week.status === "past" && week.actual.sets < week.targetSets);
  return (
    <div className="space-y-0.5">
      <span
        className={cn(
          "inline-flex rounded-[3px] px-1.5 py-0.5 text-2xs",
          danger
            ? "bg-negative/10 text-negative"
            : week.status === "current"
              ? "bg-accent/10 text-accent"
              : "bg-surface-2 text-subtle",
        )}
      >
        {statusLabel(week)}
      </span>
      {week.status === "current" ? (
        <p className="text-2xs num text-subtle">
          已过 {week.elapsedDays}/{week.totalDays} 天
          {week.expectedSets !== null
            ? ` · 目标进度 ${week.expectedSets}/${week.targetSets} 套`
            : ""}
        </p>
      ) : null}
    </div>
  );
}

function WeekTable({ weeks }: { weeks: PlanWeekRow[] }) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <caption className="sr-only">
            {weeks.length} 周冲刺计划：每周日期、主题、目标与实际套卷、题量与完成场次
          </caption>
          <thead className="bg-surface-2/60">
            <tr className="border-b border-line text-left">
              <th scope="col" className="px-3 py-2.5 text-xs font-medium tracking-wide text-muted">周次</th>
              <th scope="col" className="px-3 py-2.5 text-xs font-medium tracking-wide text-muted">日期</th>
              <th scope="col" className="px-3 py-2.5 text-xs font-medium tracking-wide text-muted">主题</th>
              <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium tracking-wide text-muted">目标套卷</th>
              <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium tracking-wide text-muted">实际套卷</th>
              <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium tracking-wide text-muted">目标题量</th>
              <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium tracking-wide text-muted">实际作答</th>
              <th scope="col" className="px-3 py-2.5 text-right text-xs font-medium tracking-wide text-muted">完成场次</th>
              <th scope="col" className="px-3 py-2.5 text-xs font-medium tracking-wide text-muted">状态</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr
                key={week.weekNo}
                className={cn(
                  "border-b border-line last:border-b-0",
                  week.status === "current" && "bg-accent-soft/50",
                )}
              >
                <td className="px-3 py-3 font-medium num text-ink">
                  W{week.weekNo}
                </td>
                <td className="px-3 py-3 text-xs num text-muted">
                  {week.startDate.slice(5)} → {week.endDate.slice(5)}
                </td>
                <td
                  className="max-w-[240px] px-3 py-3 text-xs text-ink"
                  title={week.theme}
                >
                  <p className="truncate">{week.theme}</p>
                  {week.note ? (
                    <p className="truncate text-2xs text-subtle">
                      {week.note}
                    </p>
                  ) : null}
                </td>
                <td className="px-3 py-3 text-right num text-muted">
                  {week.targetSets}
                </td>
                <td
                  className={cn(
                    "px-3 py-3 text-right font-medium num",
                    week.status === "current"
                      ? week.behind
                        ? "text-negative"
                        : "text-ink"
                      : week.status === "past"
                        ? week.actual.sets < week.targetSets
                          ? "text-negative"
                          : "text-positive"
                        : "text-subtle",
                  )}
                >
                  {week.actual.sets}
                </td>
                <td
                  className="px-3 py-3 text-right num text-subtle"
                  title="计划未给周题量"
                >
                  {week.targetQuestions === null
                    ? EMPTY
                    : formatInt(week.targetQuestions)}
                </td>
                <td className="px-3 py-3 text-right num text-muted">
                  {formatInt(week.actual.answered)}
                </td>
                <td className="px-3 py-3 text-right num text-muted">
                  {formatInt(week.actual.completed)}
                </td>
                <td className="px-3 py-3">
                  <WeekStatus week={week} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line md:hidden">
        {weeks.map((week) => (
          <li
            key={week.weekNo}
            className={cn(
              "py-3",
              week.status === "current" && "border-l border-accent/50 pl-3",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  W{week.weekNo}
                  <span className="ml-2 font-normal num text-subtle">
                    {week.startDate.slice(5)} → {week.endDate.slice(5)}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted">{week.theme}</p>
              </div>
              <WeekStatus week={week} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs num text-muted">
              <span>
                目标 <span className="text-ink">{week.targetSets}</span> 套
              </span>
              <span>
                实际{" "}
                <span
                  className={
                    week.status === "current"
                      ? week.behind
                        ? "text-negative"
                        : "text-ink"
                      : week.status === "past"
                        ? week.actual.sets < week.targetSets
                          ? "text-negative"
                          : "text-positive"
                        : "text-subtle"
                  }
                >
                  {week.actual.sets}
                </span>{" "}
                套
              </span>
              <span>
                目标题量{" "}
                <span className="text-subtle">
                  {week.targetQuestions === null
                    ? EMPTY
                    : formatInt(week.targetQuestions)}
                </span>
              </span>
              <span>
                实际作答{" "}
                <span className="text-ink">{formatInt(week.actual.answered)}</span>{" "}
                题
              </span>
            </div>
            {week.note ? (
              <p className="mt-1 text-2xs text-subtle">{week.note}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

function CountdownCards({ data }: { data: PlanPageData }) {
  const current = data.weeks.find((week) => week.status === "current");
  const daysLeft = data.daysLeft;
  const examText =
    data.examDate === null
      ? "考期未设置"
      : daysLeft !== null && daysLeft >= 0
        ? `距 ${data.examDate} 还有 ${daysLeft} 天`
        : `考期 ${data.examDate} 已过 ${Math.abs(daysLeft ?? 0)} 天`;

  return (
    <StatRibbon label="计划核心指标" columns={3}>
      <Stat
        label="距考期"
        value={daysLeft === null ? EMPTY : String(daysLeft)}
        unit={daysLeft === null ? undefined : "天"}
        note={
          <span className="num">
            {examText}
            <span className="mx-1 text-subtle">·</span>
            今天 {data.today}
            <span className="mx-1 text-subtle">·</span>
            <Link
              href="/settings"
              className="tap-inline text-accent transition-colors hover:text-accent-strong"
            >
              设置考期
            </Link>
          </span>
        }
      />

      <Stat
        label="本周套卷"
        value={current ? `${current.actual.sets}/${current.targetSets}` : EMPTY}
        unit={current ? "套" : undefined}
        note={
          current ? (
            <span className="num">
              W{current.weekNo} · {statusLabel(current)}
              <span className="mx-1 text-subtle">·</span>
              已过 {current.elapsedDays}/{current.totalDays} 天
              {current.expectedSets !== null
                ? ` · 目标进度 ${current.expectedSets}/${current.targetSets} 套`
                : ""}
            </span>
          ) : (
            "今天不在任何计划周内"
          )
        }
      />

      <Stat
        label="待复习错题"
        value={formatInt(data.debt.active)}
        unit="道"
        note={
          <span className="num">
            活跃 {formatInt(data.debt.active)} 道
            <span className="mx-1 text-subtle">·</span>
            负债率 {formatPercent(data.debt.debtRatio, 1)}
            <span className="mx-1 text-subtle">·</span>
            <Link
              href="/errors"
              className="tap-inline text-accent transition-colors hover:text-accent-strong"
            >
              查看聚类
            </Link>
          </span>
        }
      />
    </StatRibbon>
  );
}

function TodayAdvice({
  data,
  learningSummary,
}: {
  data: PlanPageData;
  learningSummary: OverviewLearningSummary;
}) {
  const current = data.weeks.find((week) => week.status === "current");
  const incomplete = data.latestIncomplete;
  const topCluster = pickTopCluster(data.clusters);
  const lastAnswered = data.habits.streak.lastAnsweredDate;
  const since = data.habits.streak.daysSinceLastAnswered;
  const preset = resolveExamPresetByName(data.projection?.blueprintName);
  const matchesPreset =
    incomplete !== null &&
    preset.sessionMatchKeywords.some((kw) => incomplete.name.includes(kw));
  const resumeHint = matchesPreset
    ? `可在粉笔 App 继续完成「${incomplete.name}」，再点右上角同步拉取明细。`
    : current?.note
      ? `本周计划：${current.note}；按计划推进，比盲目开新卷更划算。`
      : "按当前计划周推进，比盲目开新卷更划算。";

  return (
    <Panel
      title="今日建议"
      description={
        <span className="num">
          今天 {data.today}
          {current ? ` · W${current.weekNo} ${current.theme}` : ""}
        </span>
      }
      className="min-w-0"
    >
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink">
              Top3 ROI 考点
            </h3>
            <span className="text-2xs text-subtle">
              排序指数，不是提分预测
            </span>
          </div>
          {data.topRoi.length === 0 ? (
            <SectionEmpty
              title="暂无可排序考点"
              description="需要一份报告快照，且考点树里至少有一个已作答的叶子节点。"
              command="npm run sync -- --report-snapshot"
            />
          ) : (
            <ol className="mt-2 divide-y divide-line">
              {data.topRoi.map((row) => {
                const tutorial = resolveKeypointTutorialLink(row.path);
                return (
                  <li key={row.keypointId} className="flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                    <Link
                      href={`/modules/${encodeURIComponent(row.module)}?kp=${row.keypointId}`}
                      className="group -mx-2 -my-1 min-w-0 flex-1 rounded-control px-2 py-1 transition-colors hover:bg-surface-2/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2">
                          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-control bg-surface-2 font-mono text-xs num text-muted">
                            {row.rank}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm text-ink transition-colors group-hover:text-accent">
                              {row.name}
                              {row.lowSample ? (
                                <Badge tone="warning" className="ml-2">
                                  样本不足
                                </Badge>
                              ) : null}
                            </p>
                            <p className="truncate text-2xs text-subtle" title={row.path}>
                              {row.path}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-2xs num text-subtle">
                          {formatIndex(row.roi)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-8 text-2xs num text-muted">
                        <span>n {row.n}</span>
                        <span>当前 {formatPercent(row.rawAccuracy, 1)}</span>
                        <span className="text-negative">
                          缺口 {(row.gap * 100).toFixed(1)}pt
                        </span>
                      </div>
                    </Link>
                    {tutorial ? (
                      <Link
                        href={tutorial.href}
                        className="mt-0.5 shrink-0 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-accent transition-colors hover:border-accent/50 hover:bg-surface-2"
                      >
                        学方法 →
                      </Link>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface-2/40">
          <div className="p-4">
            <p className="text-xs text-muted">待复习错题</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight num text-ink">
              {formatInt(data.debt.active)}
              <span className="ml-1 text-sm font-normal text-muted">道</span>
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              {topCluster
                ? `活跃错题；优先从 Top 聚类「${topCluster.leafName}（${formatInt(topCluster.n)} 题）」这类可定点爆破的批次里选。`
                : "活跃错题；先从错题页挑一个高杠杆聚类，再决定批次。"}
            </p>
            <Link
              href="/errors"
              className="tap-control mt-2 inline-flex items-center gap-1 text-xs text-accent transition-colors hover:text-accent-strong"
            >
              打开错题页
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          </div>

          {incomplete ? (
            <div className="border-l border-warning/50 p-4">
              <p className="flex items-start gap-2 text-xs font-medium text-ink">
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0 text-warning"
                  aria-hidden
                />
                未完成套卷
              </p>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted" title={incomplete.name}>
                {incomplete.name}
              </p>
              <p className="mt-1 text-2xs num text-subtle">
                最后更新 {formatDateTime(incomplete.updatedTime)}
                <span className="mx-1">·</span>
                已答 {formatInt(incomplete.answerCount)} /{" "}
                {incomplete.questionCount > 0 ? incomplete.questionCount : data.totalQuestions} 题
              </p>
              <p className="mt-1 text-2xs text-subtle">
                需在粉笔 App 内继续作答；点击可查看该场当前明细。
              </p>
              <Link
                href={`/sessions/${incomplete.exerciseId}`}
                className="tap-control mt-2 inline-flex items-center gap-1 text-xs text-accent transition-colors hover:text-accent-strong"
              >
                查看套卷明细
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            </div>
          ) : (
            <div className="p-4">
              <p className="text-xs text-muted">最近记录</p>
              <p className="mt-1 text-sm text-ink">没有未完成场次</p>
            </div>
          )}

          <div className="p-4">
            <p className="text-xs text-muted">断档提示</p>
            <p className="mt-1 text-sm leading-6 text-ink">
              {lastAnswered === null
                ? "还没有任何作答记录"
                : `最近作答 ${lastAnswered}（${since ?? EMPTY} 天前）`}
            </p>
            <p className="mt-1 text-2xs leading-4 text-subtle">
              历史最长断档 {data.habits.gaps.anyRecord?.days ?? EMPTY} 天
              {data.habits.gaps.anyRecord
                ? `（${data.habits.gaps.anyRecord.from} → ${data.habits.gaps.anyRecord.to}）`
                : ""}
              ；{resumeHint}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-medium text-ink">本机工坊待办</h3>
          <span className="font-mono text-2xs text-subtle">
            learning.db 独立口径，不与粉笔统计混算
          </span>
        </div>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
          <Link
            href={
              learningSummary.tutorial.dueReviews > 0
                ? "/tutorials/practice?mode=due"
                : "/tutorials"
            }
            className="rounded-control border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">行测到期复习</span>
              <span
                className={cn(
                  "font-mono text-xs font-medium num",
                  learningSummary.tutorial.dueReviews > 0
                    ? "text-warning"
                    : "text-positive",
                )}
              >
                {learningSummary.tutorial.dueReviews > 0
                  ? `${formatInt(learningSummary.tutorial.dueReviews)} 道待刷`
                  : "已清零"}
              </span>
            </div>
            <p className="mt-1 text-2xs text-subtle">
              {learningSummary.tutorial.dueReviews > 0
                ? "直达统一刷题到期队列 →"
                : "进入行测教程工作台 →"}
            </p>
          </Link>

          <Link
            href={
              learningSummary.shenlun.pendingDiagnosis > 0
                ? "/shenlun/review"
                : "/shenlun"
            }
            className="rounded-control border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">申论待自批诊断</span>
              <span
                className={cn(
                  "font-mono text-xs font-medium num",
                  learningSummary.shenlun.pendingDiagnosis > 0
                    ? "text-warning"
                    : "text-positive",
                )}
              >
                {learningSummary.shenlun.pendingDiagnosis > 0
                  ? `${formatInt(learningSummary.shenlun.pendingDiagnosis)} 题待自批`
                  : "闭环齐备"}
              </span>
            </div>
            <p className="mt-1 text-2xs text-subtle">
              {learningSummary.shenlun.pendingDiagnosis > 0
                ? "补齐采分点自批与错因 →"
                : "前往申论精练工坊 →"}
            </p>
          </Link>

          <Link
            href="/suansuan"
            className="rounded-control border border-line bg-surface-2/40 p-3 transition-colors hover:border-accent/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">速算近 7 天</span>
              <span className="font-mono text-xs font-medium num text-ink">
                {formatInt(learningSummary.suansuan.last7dRuns)} 轮 /{" "}
                {formatInt(learningSummary.suansuan.last7dQuestions)} 题
              </span>
            </div>
            <p className="mt-1 text-2xs text-subtle">进入速算限时练习 →</p>
          </Link>
        </div>
      </div>
    </Panel>
  );
}

async function PlanContent() {
  await io();
  const result = await loadPlan();

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        {result.kind === "blueprint-missing" ? (
          <BlueprintMissingState />
        ) : (
          <DbErrorState detail={result.detail} />
        )}
      </div>
    );
  }

  const data = result.data;
  const learningSummary = readOverviewLearningSummary();

  if (data.weeks.length === 0) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<CalendarDays className="size-5" aria-hidden />}
            title="计划未初始化"
            description="plan_weeks 为空；先跑一次迁移，6 周计划会随 0007 种子写入。"
            action={
              <code className="rounded-control bg-surface-2 px-3 py-1.5 font-mono text-2xs text-muted">
                npm run db:migrate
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
      <CountdownCards data={data} />

      <div data-plan-today>
        <TodayAdvice data={data} learningSummary={learningSummary} />
      </div>

      <Panel
        title="6 周冲刺计划"
        description={
          <span className="num">
            目标套卷合计 {data.totalTargetSets} 套
            <span className="mx-1 text-subtle">·</span>
            实际完成 {data.totalActualSets} 套
            <span className="mx-1 text-subtle">·</span>
            目标题量「—」= 计划未给周题量
          </span>
        }
        className="min-w-0"
      >
        <WeekTable weeks={data.weeks} />
        <p className="mt-4 border-t border-line pt-3 text-2xs leading-5 text-subtle">
          实际套卷只算 status=1 且 sheet_type IN (1,2) 的真题/模考；
          实际作答来自 daily_rollup（含专项练习），两者分母不同，分列展示。
          「落后」按已完成天数折算（不含今天），不以周末目标提前判定。
          {data.weeks[0]?.note
            ? `W1 目标卷：${data.weeks[0].note}；开卷未作答不计完成。`
            : "开卷未作答不计完成。"}
        </p>
      </Panel>

      <Panel
        title="情景模拟器"
        description={
          data.projection
            ? `${data.scenarioLines.length} 行滑杆 · 当前折算分 ${formatScore(data.projection.score, 2)} · 共 ${data.projection.totalQuestions} 题`
            : "蓝图未初始化，无法模拟"
        }
        className="min-w-0"
      >
        {data.projection && data.scenarioLines.length > 0 ? (
          <ScenarioSimulator
            lines={data.scenarioLines}
            currentScore={data.projection.score}
          />
        ) : (
          <SectionEmpty
            title="无法计算折算分"
            description="蓝图为空或 projection 读取失败；先跑迁移并确认 blueprints 有 active 行。"
            command="npm run db:migrate"
          />
        )}
        <p className="mt-4 border-t border-line pt-3 text-2xs leading-5 text-subtle">
          公式：Σ(题量 × 正确率) /{" "}
          {data.projection?.totalQuestions ?? data.totalQuestions} × 100。
          {data.projection?.lines.some(
            (line) =>
              line.module === "数字推理" && line.parentModule === "数量关系",
          )
            ? "正确率来自报告口径；数字推理按报告子节点，数学运算是数量父行减去数字推理后的剩余。"
            : "正确率来自报告口径（按一级模块直接加权）。"}
        </p>
      </Panel>
    </div>
  );
}

function PlanSkeleton() {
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
      <Skeleton className="h-80" />
      <Skeleton className="h-72" />
      <Skeleton className="h-96" />
    </div>
  );
}

export default function PlanPage() {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <PlanContent />
    </Suspense>
  );
}
