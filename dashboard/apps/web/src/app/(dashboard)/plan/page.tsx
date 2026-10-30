import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CalendarDays } from "lucide-react";
import { DbErrorState, SectionEmpty } from "@/components/db-states";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { ScenarioSimulator } from "@/components/scenario-simulator";
import { EmptyState, Skeleton } from "@/components/states";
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

export const metadata: Metadata = {
  title: "计划 · 考公仪表盘",
};

function PageHeader() {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">计划</h1>
        <p className="mt-1 text-sm text-muted">
          6 周冲刺目标、今日建议与折算分情景模拟。
        </p>
      </div>
      <nav className="flex items-center gap-3 text-xs text-muted">
        <Link href="/errors" className="hover:text-ink">
          错题
        </Link>
        <Link href="/modules" className="hover:text-ink">
          模块考点
        </Link>
      </nav>
    </header>
  );
}

function ScopeNotice() {
  return (
    <div className="rounded-card border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
      <span className="font-medium text-ink">口径</span>
      <span className="mx-2 text-subtle">|</span>
      折算分按 active 蓝图题量自算；模块正确率用报告口径（已答为分母）；
      周实际作答来自 daily_rollup，套卷数另查 sessions；目标题量为「—」表示计划未给。
    </div>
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
          "inline-flex rounded-[3px] px-1.5 py-0.5 text-[11px]",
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
        <p className="text-[11px] tabular-nums text-subtle">
          已过 {week.elapsedDays}/{week.totalDays} 天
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
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th scope="col" className="py-2 pr-3 font-medium">周次</th>
              <th scope="col" className="py-2 pr-3 font-medium">日期</th>
              <th scope="col" className="py-2 pr-3 font-medium">主题</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">目标套卷</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">实际套卷</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">目标题量</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">实际作答</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">完成场次</th>
              <th scope="col" className="py-2 font-medium">状态</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr
                key={week.weekNo}
                className={cn(
                  "border-b border-line/70 last:border-b-0",
                  week.status === "current" && "bg-surface-2/60",
                )}
              >
                <td className="py-2.5 pr-3 font-medium tabular-nums text-ink">
                  W{week.weekNo}
                </td>
                <td className="py-2.5 pr-3 text-xs tabular-nums text-muted">
                  {week.startDate.slice(5)} → {week.endDate.slice(5)}
                </td>
                <td
                  className="max-w-[240px] py-2.5 pr-3 text-xs text-ink"
                  title={week.theme}
                >
                  <p className="truncate">{week.theme}</p>
                  {week.note ? (
                    <p className="truncate text-[11px] text-subtle">
                      {week.note}
                    </p>
                  ) : null}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-muted">
                  {week.targetSets}
                </td>
                <td
                  className={cn(
                    "py-2.5 pr-3 text-right font-medium tabular-nums",
                    week.actual.sets < week.targetSets
                      ? "text-negative"
                      : "text-positive",
                  )}
                >
                  {week.actual.sets}
                </td>
                <td
                  className="py-2.5 pr-3 text-right tabular-nums text-subtle"
                  title="计划未给周题量"
                >
                  {week.targetQuestions === null
                    ? EMPTY
                    : formatInt(week.targetQuestions)}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-muted">
                  {formatInt(week.actual.answered)}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums text-muted">
                  {formatInt(week.actual.completed)}
                </td>
                <td className="py-2.5">
                  <WeekStatus week={week} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {weeks.map((week) => (
          <li
            key={week.weekNo}
            className={cn(
              "rounded-card border border-line bg-surface-2 px-3 py-3",
              week.status === "current" && "border-accent/40",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  W{week.weekNo}
                  <span className="ml-2 font-normal tabular-nums text-subtle">
                    {week.startDate.slice(5)} → {week.endDate.slice(5)}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted">{week.theme}</p>
              </div>
              <WeekStatus week={week} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-muted">
              <span>
                目标 <span className="text-ink">{week.targetSets}</span> 套
              </span>
              <span>
                实际{" "}
                <span
                  className={
                    week.actual.sets < week.targetSets
                      ? "text-negative"
                      : "text-positive"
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
              <p className="mt-1 text-[11px] text-subtle">{week.note}</p>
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
    <section
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      aria-label="计划核心指标"
    >
      <KpiCard
        title="距考期"
        value={daysLeft === null ? EMPTY : String(daysLeft)}
        unit={daysLeft === null ? undefined : "天"}
        valueTitle={examText}
        caption={
          <span className="tabular-nums">
            {data.examDate ?? "—"}
            <span className="mx-1 text-subtle">·</span>
            今天 {data.today}
            <span className="mx-1 text-subtle">·</span>
            <Link href="/settings" className="text-accent hover:underline">
              设置考期
            </Link>
          </span>
        }
      />

      <KpiCard
        title="本周套卷"
        value={current ? `${current.actual.sets}/${current.targetSets}` : EMPTY}
        unit={current ? "套" : undefined}
        valueTitle={
          current
            ? `W${current.weekNo} ${current.startDate} → ${current.endDate}；${statusLabel(current)}`
            : "今天不在任何计划周内"
        }
        caption={
          current ? (
            <span className="tabular-nums">
              W{current.weekNo} · {statusLabel(current)}
              <span className="mx-1 text-subtle">·</span>
              已过 {current.elapsedDays}/{current.totalDays} 天
            </span>
          ) : (
            "今天不在任何计划周内"
          )
        }
      />

      <KpiCard
        title="待复习错题"
        value={formatInt(data.debt.active)}
        unit="道"
        valueTitle={`${data.debt.active} 道活跃错题；负债率 ${formatPercent(data.debt.debtRatio, 1)}`}
        caption={
          <span className="tabular-nums">
            活跃 {formatInt(data.debt.active)} 道
            <span className="mx-1 text-subtle">·</span>
            负债率 {formatPercent(data.debt.debtRatio, 1)}
            <span className="mx-1 text-subtle">·</span>
            <Link href="/errors" className="text-accent hover:underline">
              查看聚类
            </Link>
          </span>
        }
      />
    </section>
  );
}

function TodayAdvice({ data }: { data: PlanPageData }) {
  const current = data.weeks.find((week) => week.status === "current");
  const incomplete = data.latestIncomplete;
  const lastAnswered = data.habits.streak.lastAnsweredDate;
  const since = data.habits.streak.daysSinceLastAnswered;
  const resumeHint =
    incomplete?.name.includes("江苏") === true
      ? `先把「${incomplete.name}」做完，比继续开新卷更划算。`
      : current?.note
        ? `本周计划：${current.note}；按计划推进，比继续开新卷更划算。`
        : "按当前计划周推进，比继续开新卷更划算。";

  return (
    <Panel
      title="今日建议"
      description={
        <span className="tabular-nums">
          今天 {data.today}
          {current ? ` · W${current.weekNo} ${current.theme}` : ""}
        </span>
      }
      className="min-w-0"
    >
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink">
              Top3 ROI 考点
            </h3>
            <span className="text-[11px] text-subtle">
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
              {data.topRoi.map((row) => (
                <li key={row.keypointId} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] bg-surface-2 text-[11px] tabular-nums text-muted">
                        {row.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm text-ink">
                          {row.name}
                          {row.lowSample ? (
                            <span className="ml-2 rounded-[3px] bg-surface-2 px-1 py-0.5 text-[10px] text-subtle">
                              样本不足
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate text-[11px] text-subtle" title={row.path}>
                          {row.path}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-subtle">
                      {formatIndex(row.roi)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 pl-7 text-[11px] tabular-nums text-muted">
                    <span>n {row.n}</span>
                    <span>当前 {formatPercent(row.rawAccuracy, 1)}</span>
                    <span className="text-negative">
                      缺口 {(row.gap * 100).toFixed(1)}pt
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="space-y-3">
          <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
            <p className="text-xs text-muted">待复习错题</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
              {formatInt(data.debt.active)}
              <span className="ml-1 text-sm font-normal text-muted">道</span>
            </p>
            <p className="mt-1 text-[11px] leading-4 text-subtle">
              活跃错题；优先从 Top 聚类里选「前后呼应 82」这类可定点爆破的批次。
            </p>
            <Link
              href="/errors"
              className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"
            >
              打开错题页
              <ArrowUpRight className="size-3" aria-hidden />
            </Link>
          </div>

          {incomplete ? (
            <div className="rounded-card border border-warning/40 bg-warning/5 px-3 py-3">
              <p className="flex items-start gap-2 text-xs font-medium text-ink">
                <AlertTriangle
                  className="mt-0.5 size-3.5 shrink-0 text-warning"
                  aria-hidden
                />
                已开卷未作答
              </p>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted" title={incomplete.name}>
                {incomplete.name}
              </p>
              <p className="mt-1 text-[11px] tabular-nums text-subtle">
                最后更新 {formatDateTime(incomplete.updatedTime)}
                <span className="mx-1">·</span>
                0 / {incomplete.questionCount > 0 ? incomplete.questionCount : data.totalQuestions} 题
              </p>
              <Link
                href={`/sessions/${incomplete.exerciseId}`}
                className="mt-2 inline-flex items-center gap-1 text-xs text-accent hover:underline"
              >
                去完成这套
                <ArrowUpRight className="size-3" aria-hidden />
              </Link>
            </div>
          ) : (
            <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
              <p className="text-xs text-muted">最近记录</p>
              <p className="mt-1 text-sm text-ink">没有未完成场次</p>
            </div>
          )}

          <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
            <p className="text-xs text-muted">断档提示</p>
            <p className="mt-1 text-sm leading-6 text-ink">
              {lastAnswered === null
                ? "还没有任何作答记录"
                : `最近作答 ${lastAnswered}（${since ?? EMPTY} 天前）`}
            </p>
            <p className="mt-1 text-[11px] leading-4 text-subtle">
              历史最长断档 {data.habits.gaps.anyRecord?.days ?? EMPTY} 天
              {data.habits.gaps.anyRecord
                ? `（${data.habits.gaps.anyRecord.from} → ${data.habits.gaps.anyRecord.to}）`
                : ""}
              ；{resumeHint}
            </p>
          </div>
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
      <div className="space-y-4">
        <PageHeader />
        <ScopeNotice />
        <DbErrorState detail={result.detail} />
      </div>
    );
  }

  const data = result.data;

  if (data.weeks.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader />
        <ScopeNotice />
        <section className="rounded-card border border-line bg-surface px-4 py-8">
          <EmptyState
            icon={<CalendarDays className="size-5" aria-hidden />}
            title="计划未初始化"
            description="plan_weeks 为空；先跑一次迁移，6 周计划会随 0007 种子写入。"
            action={
              <code className="rounded-[6px] bg-surface-2 px-3 py-1.5 font-mono text-[11px] text-muted">
                npm run db:migrate
              </code>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader />
      <ScopeNotice />
      <CountdownCards data={data} />

      <Panel
        title="6 周冲刺计划"
        description={
          <span className="tabular-nums">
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
        <p className="mt-3 border-t border-line pt-3 text-xs leading-5 text-subtle">
          实际套卷只算 status=1 且 sheet_type IN (1,2) 的真题/模考；
          实际作答来自 daily_rollup（含专项练习），两者分母不同，分列展示。
          {data.weeks[0]?.note
            ? `W1 目标卷：${data.weeks[0].note}；开卷未作答不计完成。`
            : "开卷未作答不计完成。"}
        </p>
      </Panel>

      <TodayAdvice data={data} />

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
        <p className="mt-3 border-t border-line pt-3 text-xs leading-5 text-subtle">
          公式：Σ(题量 × 正确率) /{" "}
          {data.projection?.totalQuestions ?? data.totalQuestions} × 100。
          正确率来自报告口径；数字推理按报告子节点，数学运算是数量父行减去数字推理后的剩余。
        </p>
      </Panel>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div className="space-y-4">
      <PageHeader />
      <Skeleton className="h-10" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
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
