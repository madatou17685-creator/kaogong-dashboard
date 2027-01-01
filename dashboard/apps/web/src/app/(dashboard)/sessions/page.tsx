import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { SessionScoreChart } from "@/components/charts/dynamic-charts";
import { SectionEmpty } from "@/components/db-states";
import { LoadErrorState } from "@/components/load-error-state";
import { Panel } from "@/components/panel";
import { PracticeSubnav } from "@/components/section-subnav";
import { Skeleton } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { TabLink, Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import {
  formatDateTime,
  formatInt,
  formatPercent,
  formatScore,
} from "@/lib/format";
import { sheetTypeLabel } from "@/lib/sheet-type";
import type { SessionOverview, SessionView } from "@kg/db";
import { SESSION_PAGE_SIZE } from "@kg/db";
import type { SessionListRow, SessionListParams } from "@kg/db";
import { loadSessions } from "@/lib/queries/sessions-loader";

export const metadata: Metadata = {
  title: "套卷",
};

const VIEW_OPTIONS: ReadonlyArray<{ value: SessionView; label: string }> = [
  { value: "all", label: "全部" },
  { value: "exams", label: "真题/模考" },
  { value: "incomplete", label: "未完成" },
];

function ViewTabs({ active }: { active: SessionView }) {
  return (
    <Tabs label="套卷视图">
      {VIEW_OPTIONS.map((option) => (
        <TabLink
          key={option.value}
          href={`/sessions?view=${option.value}&sort=updated&dir=desc&page=1`}
          active={option.value === active}
        >
          {option.label}
        </TabLink>
      ))}
    </Tabs>
  );
}

function OverviewStrip({ overview }: { overview: SessionOverview }) {
  const items = [
    { label: "全部场次", value: overview.total, note: "含真题与专项" },
    { label: "已完成", value: overview.completed, note: "已交卷计分" },
    { label: "未完成", value: overview.uncompleted, note: "中途暂存" },
    { label: "真题/模考", value: overview.completedExams, note: "已完成" },
    {
      label: "有效套卷",
      value: overview.validExams,
      note: "完成度≥90%",
    },
  ];

  return (
    <StatRibbon label="套卷统计" columns={5}>
      {items.map((item) => (
        <Stat
          key={item.label}
          label={item.label}
          value={formatInt(item.value)}
          note={item.note}
        />
      ))}
    </StatRibbon>
  );
}

function scoreText(row: SessionListRow): string {
  if (row.status !== 1) return "未完成";
  if (row.fullMark > 0) {
    return `${formatScore(row.score, 1)} / ${formatScore(row.fullMark, 0)}`;
  }
  return `${formatInt(row.correctCount)}/${formatInt(row.questionCount)}`;
}

function rankPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(1))}%`;
}

function StatusBadge({ row }: { row: SessionListRow }) {
  const isExam = row.sheetType === 1 || row.sheetType === 2;

  if (row.status === 1) {
    if (isExam) {
      return row.isValid ? (
        <Badge tone="positive" title="完成度≥90%，计入有效套卷">
          有效
        </Badge>
      ) : (
        <Badge tone="warning" title="完成度<90%，只作参考">
          部分
        </Badge>
      );
    }
    return <Badge tone="neutral">完成</Badge>;
  }

  return row.isAbandoned ? (
    <Badge tone="warning" title="未交卷且超过 7 天未继续作答">
      弃卷
    </Badge>
  ) : (
    <Badge tone="neutral" title="尚未交卷">
      未完成
    </Badge>
  );
}

function buildColumns(): DataTableColumn<SessionListRow>[] {
  return [
    {
      key: "name",
      header: "名称",
      cell: (row) => (
        <Link
          href={`/sessions/${row.exerciseId}`}
          title={row.name}
          className="tap-control block max-w-[160px] truncate text-sm text-ink transition-colors hover:text-accent hover:underline after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:max-w-[280px]"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: "type",
      header: "类型",
      hideBelow: "md",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {sheetTypeLabel(row.sheetType)}
        </span>
      ),
    },
    {
      key: "status",
      header: "状态",
      hideBelow: "sm",
      cell: (row) => <StatusBadge row={row} />,
    },
    {
      key: "score",
      header: "分数",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className={cn(
            "whitespace-nowrap num",
            row.status === 1 ? "text-ink" : "text-subtle",
          )}
          title={
            row.status !== 1
              ? "未交卷场次不计分数"
              : row.fullMark > 0
                ? "报告得分 / 卷面满分"
                : "专项练习无满分，显示答对题数/总题数"
          }
        >
          {scoreText(row)}
        </span>
      ),
    },
    {
      key: "percentile",
      header: "全站百分位",
      align: "right",
      hideBelow: "lg",
      cell: (row) => (
        <span
          className="whitespace-nowrap num text-muted"
          title="在全部作答考生中的击败率（0–100%）"
        >
          {rankPercent(row.paperRankPct)}
        </span>
      ),
    },
    {
      key: "completion",
      header: "完成度",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span className="whitespace-nowrap num text-ink">
          {formatPercent(row.completionRate, 1)}
        </span>
      ),
    },
    {
      key: "updated",
      header: "更新时间",
      align: "right",
      sortable: true,
      hideBelow: "md",
      cell: (row) => (
        <span className="whitespace-nowrap num text-muted">
          {formatDateTime(row.updatedTime)}
        </span>
      ),
    },
  ];
}

function hrefFor(
  params: SessionListParams,
  next: { sort?: string; dir?: "asc" | "desc"; page?: number },
): string {
  const query = new URLSearchParams({
    view: params.view,
    sort: next.sort ?? params.sort,
    dir: next.dir ?? params.dir,
    page: String(next.page ?? params.page),
  });
  return `/sessions?${query.toString()}`;
}

const VIEW_LABEL: Record<SessionView, string> = {
  all: "全部场次",
  exams: "真题/模考",
  incomplete: "未完成",
};

async function SessionsContent({
  searchParams,
}: Pick<PageProps<"/sessions">, "searchParams">) {
  await io();

  const raw = await searchParams;
  const result = loadSessions(raw);

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="数据 / 套卷"
          title="套卷"
          description="练习、真题/模考的分数与完成度。"
          actions={<ViewTabs active="all" />}
        />
        <LoadErrorState failure={result} />
      </div>
    );
  }

  const data = result.data;
  const { overview, params } = data;
  const emptyTitle =
    params.view === "exams"
      ? "暂无已完成的真题/模考"
      : params.view === "incomplete"
        ? "暂无未完成场次"
        : "还没有练习记录";
  const emptyDescription =
    params.view === "all"
      ? "练习历史为空；先回填练习历史，再回来看分数、百分位与完成度。"
      : "当前视图没有记录；切换到「全部」或先回填练习历史。";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="数据 / 套卷"
        title="套卷"
        description={`${formatInt(overview.total)} 场记录中的分数、全站百分位与完成度；真题/模考单独成组。`}
        actions={<ViewTabs active={params.view} />}
      />

      <PracticeSubnav />

      <div className="riso-sheet flex items-start gap-2 bg-surface-2/70 px-3.5 py-2.5 text-xs leading-5 text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
        <p>
          <span className="font-semibold text-ink">口径</span>
          <span className="mx-2 text-subtle">·</span>
          完成度 = 已答题数 / 卷面总题数；套卷优先显示卷面分/满分，无满分练习场显示答对/总题；全站击败率取报告百分位。
        </p>
      </div>

      <OverviewStrip overview={overview} />

      {data.validStats ? (
        <div className="space-y-4">
          <StatRibbon label="有效套卷成绩统计" columns={4}>
            <Stat
              label="有效套卷均分"
              value={formatScore(data.validStats.meanScore, 2)}
              unit="分"
              note={`完成度 ≥90% 共 ${formatInt(data.validStats.count)} 场`}
            />
            <Stat
              label="最高 / 最低分"
              value={`${formatScore(data.validStats.maxScore, 1)} / ${formatScore(data.validStats.minScore, 1)}`}
              note="有效套卷区间"
            />
            <Stat
              label="成绩波动幅度"
              value={
                data.validStats.stdDev === null
                  ? "—"
                  : data.validStats.stdDev.toFixed(2)
              }
              note="标准差，越小代表发挥越稳定"
            />
            <Stat
              label="平均全站击败率"
              value={
                data.validStats.avgPercentile === null
                  ? "—"
                  : `${data.validStats.avgPercentile.toFixed(1)}%`
              }
              note={`样本 ${formatInt(data.validStats.percentileN)} 场（全站百分位）`}
            />
          </StatRibbon>

          {data.validTrend.length >= 2 ? (
            <Panel
              title="有效套卷分数趋势"
              description={
                <span>
                  实线 = 我的得分 · 虚线 = 全站均分（按更新时间升序，共{" "}
                  <span className="num">{data.validTrend.length}</span> 场）
                </span>
              }
              className="min-w-0"
            >
              <SessionScoreChart data={data.validTrend} />
            </Panel>
          ) : null}
        </div>
      ) : null}

      {data.fallback ? (
        <div className="flex items-start gap-2 rounded-control border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-xs leading-5 text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            筛选或排序参数无效，已恢复默认视图。
          </span>
        </div>
      ) : null}

      <Panel
        title="场次列表"
        description={
          <span className="num">
            {VIEW_LABEL[params.view]} {formatInt(data.total)} 场
            <span className="mx-1 text-subtle">·</span>
            第 {params.page}/{data.totalPages} 页 · 每页 {SESSION_PAGE_SIZE} 行
          </span>
        }
        className="min-w-0"
        bodyClassName="p-0"
      >
        <DataTable
          columns={buildColumns()}
          rows={data.rows}
          rowKey={(row) => row.exerciseId}
          sort={{ key: params.sort, dir: params.dir }}
          page={params.page}
          pageSize={SESSION_PAGE_SIZE}
          total={data.total}
          hrefFor={(next) => hrefFor(params, next)}
          rowClassName="relative cursor-pointer"
          minWidthClass="min-w-[340px] sm:min-w-[560px]"
          caption="套卷列表：名称、类型、状态、分数、全站百分位、完成度与更新时间"
          empty={
            <SectionEmpty
              title={emptyTitle}
              description={emptyDescription}
              command="npm run sync -- --history"
            />
          }
        />
      </Panel>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-2xs text-subtle">
        <span>
          弃卷：未交卷且超过 7 天未继续作答
          <span className="mx-1">·</span>
          有效套卷：完成度≥90%
        </span>
        <Link
          href="/overview"
          className="tap-control inline-flex items-center text-accent transition-colors hover:text-accent-strong"
        >
          回到总览
        </Link>
      </footer>
    </div>
  );
}

function SessionsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12" />
      <Skeleton className="h-10" />
      <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line grid-cols-2 md:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="bg-surface p-5">
            <Skeleton lines={1} />
            <Skeleton className="mt-3 h-8" />
            <Skeleton lines={1} className="mt-2" />
          </div>
        ))}
      </div>
      <Skeleton className="h-[520px]" />
    </div>
  );
}

export default function SessionsPage({
  searchParams,
}: PageProps<"/sessions">) {
  return (
    <Suspense fallback={<SessionsSkeleton />}>
      <SessionsContent searchParams={searchParams} />
    </Suspense>
  );
}
