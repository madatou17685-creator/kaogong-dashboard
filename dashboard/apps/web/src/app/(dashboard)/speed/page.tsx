import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import { SpeedScatterChart } from "@/components/charts/speed-scatter-chart";
import { TimeOfDayChart } from "@/components/charts/time-of-day-chart";
import { WeekdayRadarChart } from "@/components/charts/weekday-radar-chart";
import { DbErrorState } from "@/components/db-states";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { EmptyState, Skeleton } from "@/components/states";
import { cn } from "@/lib/cn";
import { formatInt, formatPercent } from "@/lib/format";
import { sheetTypeLabel } from "@/lib/sheet-type";
import {
  SLOW_QUESTION_SECONDS,
  SPEED_SLOW_SECONDS,
  SPEED_TARGET_PCT,
  speedQuadrant,
  type SpeedQuadrant,
} from "@/lib/speed";
import type { SpeedWindow } from "@kg/db";
import { loadSpeed } from "@/lib/queries/speed-loader";

export const metadata: Metadata = {
  title: "速度习惯 · 考公仪表盘",
};

const WINDOW_OPTIONS: ReadonlyArray<{ value: SpeedWindow; label: string }> = [
  { value: "last60", label: "最近 60 套" },
  { value: "all", label: "全部 125 套" },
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
    <nav
      className="inline-flex items-center gap-1 rounded-card border border-line bg-surface p-1"
      aria-label="速度统计窗口"
    >
      {WINDOW_OPTIONS.map((option) => {
        const isActive = option.value === active;
        return (
          <Link
            key={option.value}
            href={`/speed?window=${option.value}`}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "rounded-[6px] px-3 py-1.5 text-xs transition-colors",
              isActive
                ? "bg-surface-2 text-ink"
                : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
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
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">速度与习惯</h1>
        <p className="mt-1 text-sm text-muted">
          秒/卷面题、卷面得分率、学习时段与星期节奏；速度只看智能练习。
        </p>
      </div>
      <WindowTabs active={result.ok ? result.data.window : "last60"} />
    </header>
  );

  if (!result.ok) {
    return (
      <div className="space-y-4">
        {header}
        <DbErrorState detail={result.detail} />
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
    const quadrant = speedQuadrant(
      module.secondsPerPaperQuestion,
      scoreRatePct,
    );
    if (
      module.secondsPerPaperQuestion === null ||
      scoreRatePct === null ||
      quadrant === null
    ) {
      return [];
    }
    return [
      {
        name: module.module,
        secondsPerQuestion: module.secondsPerPaperQuestion,
        scoreRatePct,
        paperQuestions: module.paperQuestions,
        quadrant,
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
    <div className="space-y-4">
      {header}

      <div className="rounded-card border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
        <span className="font-medium text-ink">口径</span>
        <span className="mx-2 text-subtle">|</span>
        last60 = 最近 60 套练习；all = 全部 125 套。真题/模考永不计入速度统计。
        <span className="mx-2 text-subtle">|</span>
        仅智能练习有逐题耗时；26 场真题/模考 time 恒为 0，已排除；耗时是客户端计时，可能包含中途离开。
      </div>

      {data.fallback ? (
        <div className="flex items-start gap-2 rounded-card border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>window 参数无效，已回退到 last60。</span>
        </div>
      ) : null}

      <section
        className="grid gap-3 sm:grid-cols-3"
        aria-label="速度关键指标"
      >
        <KpiCard
          title="有耗时题数"
          value={formatInt(timedTotal)}
          unit="题"
          valueTitle={`${data.window}：time_sec > 0 的题数`}
          caption={`${data.window === "last60" ? "最近 60 套" : "全部 125 套"}练习 · time_sec > 0`}
        />
        <KpiCard
          title="单题耗时 中位数 / P90"
          value={`${secLabel(summary.overall.medianSec)} / ${secLabel(summary.overall.p90Sec)}`}
          valueTitle="线性插值 P90；分母为正耗时题"
          caption="中位数 / P90 · 正耗时题"
        />
        <KpiCard
          title="慢题占比"
          value={formatPercent(slowRate, 1)}
          valueTitle={`>${SLOW_QUESTION_SECONDS}s 的单题耗时`}
          caption={`${formatInt(data.slowCount)} / ${formatInt(timedTotal)} 题 >${SLOW_QUESTION_SECONDS}s`}
        />
      </section>

      <Panel
        title="模块速度 × 得分率"
        description={
          <span>
            x = 秒/卷面题（0–130），y = 卷面得分率（0–100%），气泡 = 卷面题量
            <span className="mx-1 text-subtle">·</span>
            阈值 x={SPEED_SLOW_SECONDS}s（江苏A 135 题 / 120 分钟）、y={SPEED_TARGET_PCT}%（目标加权取整）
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
              <SpeedScatterChart points={scatterPoints} />
            </div>
            <div className="md:hidden">
              <div className="grid grid-cols-[minmax(0,1fr)_52px_52px_58px] gap-2 border-b border-line pb-2 text-[10px] text-subtle">
                <span>模块</span>
                <span className="text-right">秒/题</span>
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
                    <span className="text-right tabular-nums text-muted">
                      {point.secondsPerQuestion.toFixed(1)}
                    </span>
                    <span className="text-right tabular-nums text-muted">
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
              <p className="mt-2 text-[11px] leading-4 text-subtle">
                390 下用清单替代散点；阈值 x&gt;{SPEED_SLOW_SECONDS}s、y&lt;{SPEED_TARGET_PCT}% 为「慢且错」。
              </p>
            </div>
          </>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="时段分布"
          description={
            <span>
              按 updated_time 的小时（Asia/Shanghai）聚合，含未完成场次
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
              <p className="mt-2 text-xs leading-5 text-subtle">
                时段分布：峰值 {peakHour?.hour ?? "—"} 点（
                {peakHour?.sessions ?? 0} 场）；共{" "}
                {data.timeOfDay.reduce((sum, row) => sum + row.sessions, 0)} 场，
                含未完成场次。
              </p>
            </>
          )}
        </Panel>

        <Panel
          title="每周节奏"
          description={
            <span>
              按 updated_time 的星期聚合，含未完成场次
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
              <p className="mt-2 text-xs leading-5 text-subtle">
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
              <thead className="bg-surface-2">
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
                        "whitespace-nowrap px-2 py-2 text-xs font-medium text-muted sm:px-3",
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
                    className="border-b border-line last:border-0"
                  >
                    <td className="whitespace-nowrap px-2 py-2 text-right font-mono tabular-nums text-ink sm:px-3">
                      {slowestTime(row.timeSec)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 sm:px-3">
                      <span
                        className={cn(
                          "inline-flex rounded-[4px] border px-1.5 py-0.5 text-[11px]",
                          row.correct === 1
                            ? "border-positive/30 bg-positive/10 text-positive"
                            : "border-negative/30 bg-negative/10 text-negative",
                        )}
                      >
                        {row.correct === 1 ? "正确" : "错误"}
                      </span>
                    </td>
                    <td className="px-2 py-2 sm:px-3">
                      <Link
                        href={`/sessions/${row.sessionId}`}
                        className="block max-w-[120px] truncate text-xs text-ink hover:text-accent hover:underline sm:max-w-[320px]"
                        title={row.sessionName}
                      >
                        {row.sessionName}
                      </Link>
                      <span className="text-[10px] text-subtle">
                        {sheetTypeLabel(row.sheetType)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right font-mono text-xs tabular-nums text-muted sm:px-3">
                      {row.questionId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <footer className="border-t border-line pt-3 text-xs leading-5 text-subtle">
        慢题占比阈值 &gt;{SLOW_QUESTION_SECONDS}s；中位数/P90 用线性插值，分母为 time_sec &gt; 0
        的题。真题/模考不参与散点、分位数与 Top10。
      </footer>
    </div>
  );
}

function SpeedSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9" />
      <Skeleton className="h-10" />
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-[116px]" />
        ))}
      </div>
      <Skeleton className="h-[380px]" />
      <div className="grid gap-4 lg:grid-cols-2">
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
