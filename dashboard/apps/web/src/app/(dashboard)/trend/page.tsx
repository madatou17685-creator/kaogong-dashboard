import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, CalendarRange } from "lucide-react";
import { CumulativeChart } from "@/components/charts/cumulative-chart";
import { DailyAreaChart } from "@/components/charts/daily-area-chart";
import { MonthlyBarChart } from "@/components/charts/monthly-bar-chart";
import { DbErrorState, NoDataGuide, SectionEmpty } from "@/components/db-states";
import { Heatmap } from "@/components/heatmap";
import { Panel } from "@/components/panel";
import { Skeleton } from "@/components/states";
import { cn } from "@/lib/cn";
import { formatInt, formatPercent } from "@/lib/format";
import { parseTrendRange } from "@kg/db";
import type { TrendRange } from "@kg/db";
import { loadTrend } from "@/lib/queries/trend-loader";

export const metadata: Metadata = {
  title: "趋势 · 考公仪表盘",
};

const RANGE_OPTIONS: ReadonlyArray<{ value: TrendRange; label: string }> = [
  { value: 7, label: "7 天" },
  { value: 30, label: "30 天" },
  { value: 90, label: "90 天" },
  { value: "all", label: "全部" },
];

function RangeTabs({ active }: { active: TrendRange }) {
  return (
    <nav
      className="inline-flex items-center gap-1 rounded-card border border-line bg-surface p-1"
      aria-label="时间区间"
    >
      {RANGE_OPTIONS.map((option) => {
        const isActive = option.value === active;
        return (
          <Link
            key={String(option.value)}
            href={`/trend?range=${option.value}`}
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

function GapCard({
  label,
  gap,
  description,
}: {
  label: string;
  gap: { from: string; to: string; days: number } | null;
  description: string;
}) {
  if (!gap) {
    return (
      <div className="rounded-card border border-line bg-surface-2 p-3">
        <p className="text-xs font-medium text-ink">{label}</p>
        <p className="mt-1 text-sm text-muted">暂无断档记录</p>
      </div>
    );
  }

  return (
    <div className="rounded-card border border-line bg-surface-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-ink">{label}</p>
        <span className="shrink-0 rounded-[4px] bg-warning/15 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-warning">
          {gap.days} 天
        </span>
      </div>
      <p className="mt-2 font-mono text-[11px] tabular-nums text-muted">
        {gap.from} → {gap.to}
      </p>
      <p className="mt-1 text-[11px] leading-4 text-subtle">{description}</p>
    </div>
  );
}

async function TrendContent({
  searchParams,
}: Pick<PageProps<"/trend">, "searchParams">) {
  await io();

  const raw = await searchParams;
  const parsed = parseTrendRange(raw.range);

  const result = loadTrend(parsed.range, parsed.fallback);

  const header = (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">趋势</h1>
        <p className="mt-1 text-sm text-muted">
          日题量、正确率形状与学习热力图；口径为 daily_rollup（Asia/Shanghai 归日）。
        </p>
      </div>
      <RangeTabs active={parsed.range} />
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

  if (data.window === null) {
    return (
      <div className="space-y-4">
        {header}
        <NoDataGuide scope="日汇总 daily_rollup" />
      </div>
    );
  }

  const { window, habits } = data;
  const rangeLabel =
    data.range === "all" ? "全部" : `${data.range} 天`;

  return (
    <div className="space-y-4">
      {header}

      {data.fallback ? (
        <div className="flex items-start gap-2 rounded-card border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            区间参数无效，已回退到 30 天。可选值：7 / 30 / 90 / all。
          </span>
        </div>
      ) : null}

      <div className="rounded-card border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
        <span className="font-medium text-ink">窗口</span>
        <span className="mx-2 text-subtle">|</span>
        <span className="tabular-nums">
          窗口终点 {data.anchor}
          <span className="mx-1 text-subtle">·</span>
          今天 {data.today}，已 {data.daysSinceLastAnswered ?? "—"} 天未作答
          {data.lastRecordDate && data.lastRecordDate !== data.anchor ? (
            <>
              <span className="mx-1 text-subtle">·</span>
              最后一条记录 {data.lastRecordDate}（未作答）
            </>
          ) : null}
        </span>
        <span className="mx-2 text-subtle">|</span>
        <span className="tabular-nums">
          {rangeLabel}：{window.start} → {window.end}，{formatInt(window.summary.answered)} 题，
          正确率 {formatPercent(window.summary.accuracy, 1)}
        </span>
      </div>

      {/* 区间汇总 */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="区间汇总">
        {[
          {
            label: "区间题量",
            value: formatInt(window.summary.answered),
            unit: "题",
            note: `区间内 ${window.summary.activeDays} 天有作答`,
          },
          {
            label: "区间正确率",
            value: formatPercent(window.summary.accuracy, 1),
            unit: "",
            note: `correct/answered，${formatInt(window.summary.answered)} 题`,
          },
          {
            label: "活跃日",
            value: String(window.summary.activeDays),
            unit: "天",
            note: `有记录 ${window.summary.recordDays} 天（含未作答）`,
          },
          {
            label: "全期累计",
            value: formatInt(data.totalAnswered),
            unit: "题",
            note: "不随区间切换",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-card border border-line bg-surface p-4"
          >
            <p className="text-xs text-muted">{item.label}</p>
            <p className="mt-1 flex items-baseline gap-1 text-2xl font-semibold tabular-nums text-ink">
              <span>{item.value}</span>
              {item.unit ? (
                <span className="text-xs font-normal text-muted">{item.unit}</span>
              ) : null}
            </p>
            <p className="mt-1 text-[11px] text-subtle">{item.note}</p>
          </div>
        ))}
      </section>

      <Panel
        title="日题量与正确率"
        description={
          <span className="tabular-nums">
            {window.start} → {window.end}
            <span className="mx-1 text-subtle">·</span>
            左轴 = 当日作答数；右轴 = 当日正确率
          </span>
        }
      >
        {data.daily.length === 0 ? (
          <SectionEmpty
            title="区间内没有日数据"
            description="换一个区间，或先重算日汇总。"
            command="npm run sync -- --rollup"
          />
        ) : (
          <>
            <DailyAreaChart
              data={data.daily}
              height={260}
              xFormat={data.range === "all" ? "ym" : "md"}
              ariaLabel={`${rangeLabel}日题量与正确率面积图，${window.start} 至 ${window.end}`}
            />
            <p className="mt-2 text-xs leading-5 text-subtle">
              面积 = 当日作答数（左轴）；线 = 当日正确率{" "}
              <span className="tabular-nums">correct/answered</span>（右轴）；
              无作答日断线，不补 0。
            </p>
          </>
        )}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel
          title="月度题量"
          description="按 Asia/Shanghai 自然月聚合；区间内无记录的月份补 0"
          className="min-w-0"
        >
          {data.months.length === 0 ? (
            <SectionEmpty title="区间内没有月份数据" description="换一个区间再看。" />
          ) : (
            <>
              <MonthlyBarChart
                data={data.months}
                height={220}
                ariaLabel={`月度题量，共 ${data.months.length} 个月`}
              />
              <p className="mt-2 text-xs leading-5 text-subtle">
                柱 = 当月作答数；正确率见悬停。跨年月份按 YYYY-MM 连续排列，
                不跳过空月。
              </p>
            </>
          )}
        </Panel>

        <Panel
          title="断档"
          description="最长间隔；只做文字标注，不往图上画箭头"
          className="min-w-0"
        >
          <div className="space-y-3">
            <GapCard
              label="any-record 断档（有任意记录）"
              gap={habits.gaps.anyRecord}
              description="两次「有任何练习记录」之间最长的空窗；用于解释热力图上的大段空白。"
            />
            <GapCard
              label="answered-day 断档（有作答）"
              gap={habits.gaps.answeredDay}
              description="只算真正答了题的日子；比 any-record 更严格，也更能反映停摆。"
            />
          </div>
          <p className="mt-3 flex items-start gap-1 text-xs leading-5 text-subtle">
            <CalendarRange className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            两个口径不可互换：有记录但不作答（打开卷子又退出）只算 any-record。
          </p>
        </Panel>
      </div>

      <Panel
        title="学习热力图"
        description={
          data.heatmapRange ? (
            <span className="tabular-nums">
              全期 {data.heatmapRange.start} → {data.heatmapRange.end}
              <span className="mx-1 text-subtle">·</span>
              有记录 {habits.activeDays.any} 天 / 有作答{" "}
              {habits.activeDays.answered} 天
              <span className="mx-1 text-subtle">·</span>
              可横向滚动，默认停在最近
            </span>
          ) : (
            "全期"
          )
        }
        className="min-w-0"
      >
        {data.heatmap.length === 0 ? (
          <SectionEmpty
            title="暂无学习记录"
            description="有任意练习记录后这里会出现色块。"
            command="npm run sync -- --history"
          />
        ) : (
          <>
            <Heatmap
              days={data.heatmap}
              unit="题"
              legend="学习活跃度 · 全期"
              recordOnlyNote="未完成练习，0 题"
              showMonthLabels
            />
            <p className="mt-2 text-xs leading-5 text-subtle">
              色阶按当日作答数分档：仅记录（0 题）/ 1-20 / 21-50 / 51-100 /
              100+；全期 {habits.activeDays.any} 天有记录，其中{" "}
              {habits.activeDays.answered} 天有作答。
            </p>
          </>
        )}
      </Panel>

      <Panel
        title="累计作答曲线"
        description={
          <span className="tabular-nums">
            全期，不随区间重置
            <span className="mx-1 text-subtle">·</span>
            截至 {data.anchor} 共 {formatInt(data.totalAnswered)} 题
          </span>
        }
      >
        {data.cumulative.length === 0 ? (
          <SectionEmpty
            title="暂无累计数据"
            description="daily_rollup 为空，先跑一次重算。"
            command="npm run sync -- --rollup"
          />
        ) : (
          <>
            <CumulativeChart
              data={data.cumulative}
              height={200}
              ariaLabel={`累计作答曲线，截至 ${data.anchor} 共 ${data.totalAnswered} 题`}
            />
            <p className="mt-2 text-xs leading-5 text-subtle">
              阶梯线：只有出现记录的日期才抬升，水平段表示当天没有新增作答。
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}

function TrendSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9" />
      <Skeleton className="h-9" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-card border border-line bg-surface p-4"
          >
            <Skeleton lines={1} />
            <Skeleton className="mt-2 h-7" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[320px]" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-[260px]" />
        <Skeleton className="h-[260px]" />
      </div>
    </div>
  );
}

export default function TrendPage({
  searchParams,
}: PageProps<"/trend">) {
  return (
    <Suspense fallback={<TrendSkeleton />}>
      <TrendContent searchParams={searchParams} />
    </Suspense>
  );
}
