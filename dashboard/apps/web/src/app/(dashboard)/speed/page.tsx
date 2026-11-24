import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { SpeedScatterChart } from "@/components/charts/speed-scatter-chart";
import { TimeOfDayChart } from "@/components/charts/time-of-day-chart";
import { WeekdayRadarChart } from "@/components/charts/weekday-radar-chart";
import { LoadErrorState } from "@/components/load-error-state";
import { Panel } from "@/components/panel";
import { PracticeSubnav } from "@/components/section-subnav";
import { EmptyState, Skeleton } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { TabLink, Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { formatInt, formatPercent } from "@/lib/format";
import { sheetTypeLabel } from "@/lib/sheet-type";
import {
  IDLE_ANSWER_SECONDS,
  SLOW_QUESTION_SECONDS,
  SPEED_TARGET_PCT,
  moduleSpeedQuadrant,
  type SpeedQuadrant,
} from "@/lib/speed";
import type { SpeedWindow } from "@kg/db";
import { loadSpeed } from "@/lib/queries/speed-loader";

export const metadata: Metadata = {
  title: "速度习惯",
};

const WINDOW_OPTIONS: ReadonlyArray<{ value: SpeedWindow; label: string }> = [
  { value: "last60", label: "最近 60 套" },
  { value: "all", label: "全部练习" },
];

const WEEKDAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"] as const;

const QUADRANT_CLASS: Record<SpeedQuadrant, string> = {
  慢且错: "text-negative",
  慢且准: "text-positive",
  快且错: "text-warning",
  快且准: "text-positive",
};

function WindowTabs({ active }: { active: SpeedWindow }) {
  return (
    <Tabs label="速度统计窗口">
      {WINDOW_OPTIONS.map((option) => (
        <TabLink
          key={option.value}
          href={`/speed?window=${option.value}`}
          active={option.value === active}
        >
          {option.label}
        </TabLink>
      ))}
    </Tabs>
  );
}

function secLabel(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`;
}

function peakHourOf(
  rows: readonly { hour: number; sessions: number }[],
): { hour: number; sessions: number } | null {
  let peak: { hour: number; sessions: number } | null = null;
  for (const row of rows) {
    if (
      !peak ||
      row.sessions > peak.sessions ||
      (row.sessions === peak.sessions && row.hour < peak.hour)
    ) {
      peak = row;
    }
  }
  return peak;
}

function slowestTime(seconds: number): string {
  return `${formatInt(seconds)}s`;
}

async function SpeedContent({
  searchParams,
}: Pick<PageProps<"/speed">, "searchParams">) {
  await io();

  const raw = await searchParams;
  const result = loadSpeed(raw.window);

  const header = (
    <PageHeader
      eyebrow="数据 / 速度习惯"
      title="速度与习惯"
      description="秒/卷面题、卷面得分率、学习时段与星期节奏；速度只看智能练习。"
      actions={<WindowTabs active={result.ok ? result.data.window : "last60"} />}
    />
  );

  if (!result.ok) {
    return (
      <div className="space-y-6">
        {header}
        <LoadErrorState failure={result} />
      </div>
    );
  }

  const data = result.data;
  const { summary } = data;
  const timedTotal = summary.overall.positiveTimeRecords;
  const slowRate = timedTotal > 0 ? data.slowCount / timedTotal : null;
  const scatterPoints = summary.modules.flatMap((module) => {
    const scoreRatePct =
      module.paperScoreRate === null ? null : module.paperScoreRate * 100;
    const evalResult = moduleSpeedQuadrant(
      module.module,
      module.secondsPerPaperQuestion,
      scoreRatePct,
      data.preset,
    );
    if (
      module.secondsPerPaperQuestion === null ||
      scoreRatePct === null ||
      evalResult === null
    ) {
      return [];
    }
    return [
      {
        name: module.module,
        secondsPerQuestion: module.secondsPerPaperQuestion,
        scoreRatePct,
        paperQuestions: module.paperQuestions,
        quadrant: evalResult.quadrant,
        budgetSec: evalResult.budgetSec,
        paceRatio: evalResult.paceRatio,
      },
    ];
  });
  const peakHour = peakHourOf(data.timeOfDay);
  const weekdayPoints = data.weekday.map((row) => ({
    label: WEEKDAY_LABELS[row.dow] ?? String(row.dow),
    sessions: row.sessions,
  }));
  const weekdayPeak = data.weekday.reduce(
    (best, row) =>
      row.sessions > best.sessions ||
      (row.sessions === best.sessions && row.dow < best.dow)
        ? row
        : best,
    { dow: 0, sessions: 0 },
  );

  return (
    <div className="space-y-8">
      {header}
      <PracticeSubnav />

      <div className="flex items-start gap-2 rounded-control border border-line bg-surface-2/50 px-3.5 py-2.5 text-xs leading-5 text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
        <p>
          <span className="font-medium text-ink">口径</span>
          <span className="mx-2 text-subtle">·</span>
          last60 = 最近 60 套练习；all = 全部练习。当前窗口{" "}
          <span className="num">{formatInt(summary.sessionCount)}</span> 套。
          真题/模考永不计入速度统计（仅智能练习有逐题耗时，客户端计时可能包含中途离开）。
        </p>
      </div>

      {data.fallback ? (
        <div className="flex items-start gap-2 rounded-control border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs leading-5 text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>window 参数无效，已回退到 last60。</span>
        </div>
      ) : null}

      <StatRibbon label="速度关键指标" columns={3}>
        <Stat
          label="有耗时题数"
          value={formatInt(timedTotal)}
          unit="题"
          note={`当前窗口 ${formatInt(summary.sessionCount)} 套练习 · time_sec > 0`}
        />
        <Stat
          label="单题耗时 中位数 / P90"
          value={`${secLabel(summary.overall.medianSec)} / ${secLabel(summary.overall.p90Sec)}`}
          note="中位数 / P90 · 正耗时题"
        />
        <Stat
          label="慢题占比"
          value={formatPercent(slowRate, 1)}
          note={`${formatInt(data.slowCount)} / ${formatInt(timedTotal)} 题 >${SLOW_QUESTION_SECONDS}s`}
        />
      </StatRibbon>

      <Panel
        title="模块速度 × 得分率"
        description={
          <span>
            x = 秒/卷面题（自适应轴，不截断），y = 卷面得分率（0–100%），气泡 = 卷面题量
            <span className="mx-1 text-subtle">·</span>
            整卷均线 x={data.avgBudgetSeconds}s（{data.preset.shortLabel} {data.preset.totalQuestions} 题 / {data.preset.examMinutes} 分钟）、y={SPEED_TARGET_PCT}%；
            各模块按考场配速预算独立判定象限
          </span>
        }
        className="min-w-0"
      >
        {scatterPoints.length === 0 ? (
          <EmptyState
            compact
            title="当前窗口没有模块速度数据"
            description="至少需要一场有卷面题量与耗时的智能练习。"
          />
        ) : (
          <>
            <div className="hidden md:block">
              <SpeedScatterChart
                points={scatterPoints}
                avgBudgetSeconds={data.avgBudgetSeconds}
              />
              <div className="mt-4 grid gap-2 border-t border-line pt-3 sm:grid-cols-3 lg:grid-cols-6">
                {scatterPoints.map((point) => (
                  <div
                    key={point.name}
                    className="rounded-control border border-line bg-surface-2/40 px-2.5 py-2 text-xs"
                  >
                    <p className="truncate font-medium text-ink">{point.name}</p>
                    <p className="mt-0.5 num text-muted">
                      实测 {point.secondsPerQuestion.toFixed(1)}s · 预算 {point.budgetSec}s
                    </p>
                    <p
                      className={cn(
                        "mt-0.5 text-2xs num",
                        QUADRANT_CLASS[point.quadrant],
                      )}
                    >
                      {point.quadrant}（{point.paceRatio.toFixed(2)}×）
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className="md:hidden">
              <div className="grid grid-cols-[minmax(0,1fr)_52px_52px_58px] gap-2 border-b border-line pb-2 text-2xs text-subtle">
                <span>模块</span>
                <span className="text-right">实/预</span>
                <span className="text-right">得分率</span>
                <span className="text-right">象限</span>
              </div>
              <ul className="divide-y divide-line">
                {scatterPoints.map((point) => (
                  <li
                    key={point.name}
                    className="grid grid-cols-[minmax(0,1fr)_52px_52px_58px] items-center gap-2 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate text-ink">
                      {point.name}
                    </span>
                    <span className="text-right num text-muted">
                      {point.secondsPerQuestion.toFixed(0)}/{point.budgetSec}s
                    </span>
                    <span className="text-right num text-muted">
                      {point.scoreRatePct.toFixed(1)}%
                    </span>
                    <span
                      className={cn(
                        "text-right",
                        QUADRANT_CLASS[point.quadrant],
                      )}
                    >
                      {point.quadrant}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-2xs leading-4 text-subtle">
                390 下用清单替代散点；按模块独立配速预算与蓝图目标判定「慢且错」。
              </p>
            </div>
          </>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="时段分布"
          description={
            <span>
              按 updated_time 的小时（Asia/Shanghai）聚合，仅统计已作答场次（answer_count &gt; 0）
              {peakHour ? (
                <>
                  <span className="mx-1 text-subtle">·</span>
                  <span className="text-ink">
                    峰值 {peakHour.hour} 点 · {peakHour.sessions} 次
                  </span>
                </>
              ) : null}
            </span>
          }
          className="min-w-0"
        >
          {data.timeOfDay.every((row) => row.sessions === 0) ? (
            <EmptyState compact title="暂无场次时间数据" />
          ) : (
            <>
              <TimeOfDayChart
                data={data.timeOfDay}
                peakHour={peakHour?.hour ?? null}
              />
              <p className="mt-3 text-2xs leading-5 text-subtle">
                时段分布：峰值 {peakHour?.hour ?? "—"} 点（
                {peakHour?.sessions ?? 0} 场）；共{" "}
                {data.timeOfDay.reduce((sum, row) => sum + row.sessions, 0)} 场，
                已排除仅开卷未作答记录。
              </p>
            </>
          )}
        </Panel>

        <Panel
          title="每周节奏"
          description={
            <span>
              按 updated_time 的星期聚合，仅统计已作答场次（answer_count &gt; 0）
              <span className="mx-1 text-subtle">·</span>
              0=周日
              <span className="mx-1 text-subtle">·</span>
              <span className="text-ink">
                最多 周{WEEKDAY_LABELS[weekdayPeak.dow]} ·{" "}
                {weekdayPeak.sessions} 场
              </span>
            </span>
          }
          className="min-w-0"
        >
          {data.weekday.every((row) => row.sessions === 0) ? (
            <EmptyState compact title="暂无星期分布数据" />
          ) : (
            <>
              <WeekdayRadarChart data={weekdayPoints} />
              <p className="mt-3 text-2xs leading-5 text-subtle">
                星期分布：周{WEEKDAY_LABELS[weekdayPeak.dow]}最多（
                {weekdayPeak.sessions} 场）；共{" "}
                {data.weekday.reduce((sum, row) => sum + row.sessions, 0)} 场。
                0=周日。
              </p>
            </>
          )}
        </Panel>
      </div>

      <Panel
        title="慢题 Top10"
        description={
          <span>
            answers.time_sec &gt; 0 降序 · 全期，不受窗口切换影响
            <span className="mx-1 text-subtle">·</span>
            真题 time 恒为 0，自然排除
          </span>
        }
        className="min-w-0"
        bodyClassName="p-0"
      >
        {data.slowest.length === 0 ? (
          <div className="p-4">
            <EmptyState
              compact
              title="暂无逐题耗时数据"
              description="仅智能练习有 time_sec > 0 的逐题记录。"
            />
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[360px] border-collapse text-sm sm:min-w-[520px]">
              <caption className="sr-only">
                单题耗时最长的 10 道题
              </caption>
              <thead className="bg-surface-2/60">
                <tr>
                  {[
                    { label: "耗时", align: "text-right" },
                    { label: "对错", align: "text-left" },
                    { label: "所属套卷", align: "text-left" },
                    { label: "题目 ID", align: "text-right" },
                  ].map((column) => (
                    <th
                      key={column.label}
                      scope="col"
                      className={cn(
                        "whitespace-nowrap border-b border-line px-4 py-2.5 text-xs font-medium tracking-wide text-muted",
                        column.align,
                      )}
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.slowest.map((row) => (
                  <tr
                    key={`${row.sessionId}-${row.questionId}`}
                    className="border-b border-line transition-colors last:border-0 hover:bg-surface-2/40"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono num text-ink">
                      <span>{slowestTime(row.timeSec)}</span>
                      {row.timeSec > IDLE_ANSWER_SECONDS ? (
                        <Badge tone="warning" className="ml-2">
                          疑似离开
                        </Badge>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge tone={row.correct === 1 ? "positive" : "negative"}>
                        {row.correct === 1 ? "正确" : "错误"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/sessions/${row.sessionId}`}
                        className="tap-control block max-w-[120px] truncate text-xs text-ink transition-colors hover:text-accent sm:max-w-[320px]"
                        title={row.sessionName}
                      >
                        {row.sessionName}
                      </Link>
                      <span className="text-2xs text-subtle">
                        {sheetTypeLabel(row.sheetType)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs num text-muted">
                      {row.questionId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <footer className="border-t border-line pt-4 text-2xs leading-5 text-subtle">
        慢题占比阈值 &gt;{SLOW_QUESTION_SECONDS}s；中位数/P90 用线性插值，分母为 time_sec &gt; 0
        的题。真题/模考不参与散点、分位数与 Top10。
      </footer>
    </div>
  );
}

function SpeedSkeleton() {
  return (
    <div className="space-y-6">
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
      <Skeleton className="h-[380px]" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-[300px]" />
        <Skeleton className="h-[300px]" />
      </div>
    </div>
  );
}

export default function SpeedPage({
  searchParams,
}: PageProps<"/speed">) {
  return (
    <Suspense fallback={<SpeedSkeleton />}>
      <SpeedContent searchParams={searchParams} />
    </Suspense>
  );
}
