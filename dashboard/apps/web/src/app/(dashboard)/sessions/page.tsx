import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { DbErrorState, SectionEmpty } from "@/components/db-states";
import { Panel } from "@/components/panel";
import { Skeleton } from "@/components/states";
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
  title: "套卷 · 考公仪表盘",
};

const VIEW_OPTIONS: ReadonlyArray<{ value: SessionView; label: string }> = [
  { value: "all", label: "全部" },
  { value: "exams", label: "真题/模考" },
  { value: "incomplete", label: "未完成" },
];

function ViewTabs({ active }: { active: SessionView }) {
  return (
    <nav
      className="inline-flex items-center gap-1 rounded-card border border-line bg-surface p-1"
      aria-label="套卷视图"
    >
      {VIEW_OPTIONS.map((option) => {
        const isActive = option.value === active;
        return (
          <Link
            key={option.value}
            href={`/sessions?view=${option.value}&sort=updated&dir=desc&page=1`}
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

function OverviewStrip({ overview }: { overview: SessionOverview }) {
  const items = [
    { label: "全部场次", value: overview.total, note: "sessions 全表" },
    { label: "已完成", value: overview.completed, note: "status=1" },
    { label: "未完成", value: overview.uncompleted, note: "status=0" },
    { label: "真题/模考", value: overview.completedExams, note: "已完成" },
    {
      label: "有效套卷",
      value: overview.validExams,
      note: "完成度≥90%",
    },
  ];

  return (
    <section
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      aria-label="套卷统计"
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-card border border-line bg-surface px-3 py-3"
        >
          <p className="text-[11px] text-subtle">{item.label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
            {formatInt(item.value)}
          </p>
          <p className="mt-0.5 text-[10px] text-subtle">{item.note}</p>
        </div>
      ))}
    </section>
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

const BADGE_TONE = {
  positive: "border-positive/30 bg-positive/10 text-positive",
  warning: "border-warning/30 bg-warning/10 text-warning",
  muted: "border-line bg-surface-2 text-muted",
  subtle: "border-line bg-surface-2 text-subtle",
} as const;

function Badge({
  tone,
  title,
  children,
}: {
  tone: keyof typeof BADGE_TONE;
  title?: string;
  children: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex rounded-[4px] border px-1.5 py-0.5 text-[11px] leading-4",
        BADGE_TONE[tone],
      )}
    >
      {children}
    </span>
  );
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
    return <Badge tone="muted">完成</Badge>;
  }

  return row.isAbandoned ? (
    <Badge tone="warning" title="status=0 且最后更新超过 7 天">
      弃卷
    </Badge>
  ) : (
    <Badge tone="subtle" title="status=0">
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
          className="block max-w-[160px] truncate text-sm text-ink hover:text-accent hover:underline sm:max-w-[280px]"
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
            "whitespace-nowrap tabular-nums",
            row.status === 1 ? "text-ink" : "text-subtle",
          )}
          title={
            row.status !== 1
              ? "status≠1：未完成场次不显示分数"
              : row.fullMark > 0
                ? "report score / full_mark"
                : "无满分：显示正确/卷面题"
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
          className="whitespace-nowrap tabular-nums text-muted"
          title="report paper_rank_pct（0–100）"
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
        <span className="whitespace-nowrap tabular-nums text-ink">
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
        <span className="whitespace-nowrap tabular-nums text-muted">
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
      <div className="space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">套卷</h1>
            <p className="mt-1 text-sm text-muted">
              练习、真题/模考的分数与完成度。
            </p>
          </div>
          <ViewTabs active="all" />
        </header>
        <DbErrorState detail={result.detail} />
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
      ? "sessions 为空；先回填练习历史，再回来看分数、百分位与完成度。"
      : "当前视图没有记录；切换到「全部」或先回填练习历史。";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">套卷</h1>
          <p className="mt-1 text-sm text-muted">
            {formatInt(overview.total)} 场记录中的分数、全站百分位与完成度；
            真题/模考单独成组。
          </p>
        </div>
        <ViewTabs active={params.view} />
      </header>

      <div className="rounded-card border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
        <span className="font-medium text-ink">口径</span>
        <span className="mx-2 text-subtle">|</span>
        完成度 = 已答/卷面题；分数优先显示 score/full_mark，练习场没有满分时
        显示正确/卷面；全站百分位取 report 的 paper_rank_pct。
      </div>

      <OverviewStrip overview={overview} />

      {data.fallback ? (
        <div className="flex items-start gap-2 rounded-card border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            view / sort / dir / page 中有非法参数，已回退到合法默认值。
          </span>
        </div>
      ) : null}

      <Panel
        title="场次列表"
        description={
          <span className="tabular-nums">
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
          rowClassName="hover:bg-surface-2/60"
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

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-subtle">
        <span>
          弃卷：status=0 且最后更新超过 7 天
          <span className="mx-1">·</span>
          有效套卷：完成度≥90%
        </span>
        <Link
          href="/overview"
          className="text-accent hover:underline"
        >
          回到总览
        </Link>
      </footer>
    </div>
  );
}

function SessionsSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9" />
      <Skeleton className="h-10" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-[86px]" />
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
