import type { Metadata } from "next";
import { Suspense } from "react";
import { CoverageRing } from "@/components/coverage-ring";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Heatmap, type HeatmapDay } from "@/components/heatmap";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";

export const metadata: Metadata = {
  title: "组件预览",
};

interface Token {
  name: string;
  variable: string;
  value: string;
  composite?: boolean;
}

const TOKENS: Token[] = [
  {
    name: "canvas",
    variable: "--canvas",
    value: "浅 #FAF9F5 / 深 #1B1A18",
  },
  {
    name: "surface",
    variable: "--surface",
    value: "浅 #FFFFFF / 深 #23221F",
  },
  {
    name: "surface-2",
    variable: "--surface-2",
    value: "浅 #F0EFEA / 深 #2B2A26",
  },
  {
    name: "surface-3",
    variable: "--surface-3",
    value: "浅 #E6E4DC / 深 #36342F",
  },
  {
    name: "shell",
    variable: "--shell",
    value: "浅 #F4F3EE / 深 #161513",
  },
  {
    name: "line",
    variable: "--line",
    value: "浅 #141413 9% / 深 #F2F0E8 10%",
  },
  {
    name: "line-strong",
    variable: "--line-strong",
    value: "浅 #141413 17% / 深 #F2F0E8 18%",
  },
  {
    name: "ink",
    variable: "--ink",
    value: "浅 #141413 / 深 #F2F0E8",
  },
  {
    name: "muted",
    variable: "--muted",
    value: "浅 #5E5D59 / 深 #B5B2A8",
  },
  {
    name: "subtle",
    variable: "--subtle",
    value: "浅 #73726C / 深 #8F8C82",
  },
  {
    name: "accent",
    variable: "--accent",
    value: "浅 #D97757 / 深 #DF8867",
  },
  {
    name: "mark",
    variable: "--mark",
    value: "浅 #C6613F / 深 #DF8867",
  },
  {
    name: "today-surface",
    variable: "--today-surface",
    value: "浅 #F4F3EE / 深 #262420",
  },
  {
    name: "today-ink",
    variable: "--today-ink",
    value: "浅 #141413 / 深 #F2F0E8",
  },
  {
    name: "today-muted",
    variable: "--today-muted",
    value: "浅 #5E5D59 / 深 #B5B2A8",
  },
  {
    name: "positive",
    variable: "--positive",
    value: "浅 #2D6A4F / 深 #74B996",
  },
  {
    name: "negative",
    variable: "--negative",
    value: "浅 #B54332 / 深 #E08272",
  },
  {
    name: "warning",
    variable: "--warning",
    value: "浅 #9A6324 / 深 #DFAD60",
  },
  {
    name: "line on surface",
    variable: "--line",
    value: "边框/分隔线在卡片上的效果",
    composite: true,
  },
];

const TYPE_SCALE = [
  { size: "text-2xs", label: "11px · 2xs" },
  { size: "text-xs", label: "12px · xs" },
  { size: "text-sm", label: "14px · sm" },
  { size: "text-base", label: "16px · base" },
  { size: "text-xl", label: "20px · xl" },
  { size: "text-display", label: "页面标题 · display" },
  { size: "text-hero", label: "记分牌数字 · hero" },
];

const KPI_SPARKLINE = [52, 55, 54, 58, 61, 60, 64, 66, 65, 68] as const;

const HEATMAP_DAYS: HeatmapDay[] = Array.from({ length: 35 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 8, 1) + index * 86_400_000);
  const value = [0, 12, 0, 25, 8, 0, 40][index % 7] ?? 0;
  const level: HeatmapDay["level"] =
    value === 0 ? 0 : value < 10 ? 1 : value < 25 ? 2 : value < 40 ? 3 : 4;

  return {
    date: date.toISOString().slice(0, 10),
    value,
    level,
  };
});

interface PreviewRow {
  id: string;
  name: string;
  n: number;
  accuracy: number;
}

const PREVIEW_ROWS: PreviewRow[] = [
  { id: "1", name: "逻辑填空", n: 284, accuracy: 0.6 },
  { id: "2", name: "资料分析-统计图", n: 51, accuracy: 0.82 },
  { id: "3", name: "增长率", n: 64, accuracy: 0.71 },
  { id: "4", name: "和差倍比问题", n: 38, accuracy: 0.64 },
  { id: "5", name: "经济建设", n: 37, accuracy: 0.58 },
  { id: "6", name: "重要会议讲话", n: 42, accuracy: 0.61 },
  { id: "7", name: "几何公式类-立体图形", n: 7, accuracy: 0.43 },
  { id: "8", name: "唯物史观", n: 1, accuracy: 1 },
];

const PAGE_SIZE = 5;
const SORT_KEYS = ["name", "n", "accuracy"] as const;
type SortKey = (typeof SORT_KEYS)[number];

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePreviewParams(raw: {
  [key: string]: string | string[] | undefined;
}): { sort: SortKey; dir: "asc" | "desc"; page: number } {
  const rawSort = firstParam(raw.sort);
  const sort: SortKey = SORT_KEYS.some((key) => key === rawSort)
    ? (rawSort as SortKey)
    : "n";

  const rawDir = firstParam(raw.dir);
  const dir = rawDir === "asc" || rawDir === "desc" ? rawDir : "desc";

  const rawPage = firstParam(raw.page);
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const totalPages = Math.max(1, Math.ceil(PREVIEW_ROWS.length / PAGE_SIZE));

  return {
    sort,
    dir,
    page: Math.min(Math.max(1, parsedPage), totalPages),
  };
}

const TABLE_COLUMNS: DataTableColumn<PreviewRow>[] = [
  {
    key: "name",
    header: "考点",
    sortable: true,
    cell: (row) => row.name,
  },
  {
    key: "n",
    header: "样本量 n",
    align: "right",
    sortable: true,
    cell: (row) => <span className="num">{row.n}</span>,
  },
  {
    key: "accuracy",
    header: "卷面得分率",
    align: "right",
    sortable: true,
    cell: (row) => (
      <span className="num">{(row.accuracy * 100).toFixed(1)}%</span>
    ),
  },
  {
    key: "status",
    header: "样本",
    hideBelow: "md",
    cell: (row) =>
      row.n < 10 ? (
        <span className="text-subtle">样本不足</span>
      ) : (
        <span className="text-positive">可用</span>
      ),
  },
];

function Swatch({ token }: { token: Token }) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-3">
      <div
        className={cn(
          "mb-3 h-12 rounded-[2px] border border-line",
          token.composite && "flex items-center bg-surface p-2",
        )}
        style={
          token.composite ? undefined : { backgroundColor: `var(${token.variable})` }
        }
      >
        {token.composite ? (
          <div className="h-2 w-full rounded-[2px] bg-line" />
        ) : null}
      </div>
      <div className="break-words font-mono text-xs text-ink">{token.name}</div>
      <div className="mt-1 break-words text-xs leading-4 text-subtle">
        {token.value}
      </div>
    </div>
  );
}

async function PreviewContent({
  searchParams,
}: Pick<PageProps<"/settings/preview">, "searchParams">) {
  const params = parsePreviewParams(await searchParams);

  const sortedRows = [...PREVIEW_ROWS].sort((a, b) => {
    const av = a[params.sort];
    const bv = b[params.sort];
    const compare =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "zh-CN");
    return params.dir === "asc" ? compare : -compare;
  });

  const pageRows = sortedRows.slice(
    (params.page - 1) * PAGE_SIZE,
    params.page * PAGE_SIZE,
  );

  const hrefFor = (next: {
    sort?: string;
    dir?: "asc" | "desc";
    page?: number;
  }): string => {
    const query = new URLSearchParams({
      sort: next.sort ?? params.sort,
      dir: next.dir ?? params.dir,
      page: String(next.page ?? params.page),
    });
    return `/settings/preview?${query.toString()}#preview-table`;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <PageHeader
        eyebrow="系统 / 组件预览"
        title="基础组件预览"
        description="设计令牌 + 基础组件；静态 fixture，不读库。"
      />

      <div className="border-l border-warning/50 pl-3 text-xs leading-5 text-warning">
        示例数据 · 仅组件预览，不是你的学习数据
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold">颜色</h2>
          <p className="hidden font-mono text-xs text-subtle sm:block">
            @theme → bg-surface / text-ink / border-line
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {TOKENS.map((token) => (
            <Swatch key={`${token.name}-${token.variable}`} token={token} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">字号阶梯</h2>
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="space-y-3">
            {TYPE_SCALE.map((item) => (
              <div
                key={item.label}
                className="flex items-baseline justify-between gap-4 border-b border-line pb-3 last:border-0 last:pb-0"
              >
                <span className={cn(item.size, "font-medium")}>
                  行测学习数据 · {item.label}
                </span>
                <span className="font-mono text-xs text-subtle">
                  {item.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">卡片 · 数字 · 按钮</h2>
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="rounded-card border border-line bg-surface p-5">
            <p className="text-xs text-muted">预测分 · 报告口径</p>
            <p className="mt-2 text-4xl font-semibold num tracking-tight">
              68.29
            </p>
            <p className="mt-2 text-xs text-subtle">n=371 · 江苏省考（A类）</p>
            <div className="mt-4 h-px bg-line" />
            <p className="mt-3 text-sm text-positive">+1.55 pt 较上次</p>
          </div>

          <div className="space-y-4 rounded-card border border-line bg-surface p-5">
            <div>
              <p className="text-sm font-medium">按钮</p>
              <p className="mt-1 text-xs text-subtle">
                主按钮用 accent；今日/选中用 mark；次按钮用边框 + surface。
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="rounded-control bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                开始练习
              </button>
              <button
                type="button"
                className="rounded-control border border-line bg-surface-2 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                查看详情
              </button>
            </div>
            <div className="rounded-card border border-line bg-surface-2 p-3">
              <p className="text-xs text-muted">错题负债</p>
              <p className="mt-1 text-2xl font-semibold num text-negative">
                26.28%
              </p>
            </div>
          </div>
        </div>
      </section>

      <Panel
        title="KpiCard"
        description="标题 + 大数字 + 内联 SVG sparkline + 同比徽标"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <KpiCard
            title="预测分"
            value="68.29"
            unit="分"
            caption="报告口径 · n=371"
            delta={{
              value: 1.55,
              suffix: "pt",
              tone: "positive",
              label: "较上次",
            }}
            sparkline={KPI_SPARKLINE}
            sparklineLabel="预测分趋势示例"
          />
          <KpiCard
            title="大纲覆盖率"
            value="5.94"
            unit="%"
            caption="已答 1811 / 题库 30510"
            sparkline={[2.2, 2.4, 2.8, 3.1, 3.6, 4.2, 4.8, 5.2, 5.7, 5.94]}
            sparklineLabel="覆盖率趋势示例"
          />
          <KpiCard
            title="错题负债"
            value="26.28"
            unit="%"
            caption="活跃 849 / 报告答题 3230"
            delta={{
              value: 2.1,
              suffix: "pt",
              tone: "negative",
              label: "较上周",
            }}
            sparkline={[22, 23, 22.5, 24, 25, 24.6, 25.8, 26.28]}
            sparklineLabel="错题负债趋势示例"
          />
        </div>
      </Panel>

      <Panel
        title="CoverageRing"
        description="SVG 圆环；value=null 显示 —，不显示 0%"
      >
        <div className="flex flex-wrap items-center gap-8">
          <CoverageRing
            value={0.0594}
            covered={1811}
            total={30510}
            label="大纲覆盖 · 示例"
          />
          <CoverageRing value={null} covered={0} total={0} label="无数据示例" />
        </div>
      </Panel>

      <Panel
        title="Heatmap"
        description="CSS grid，7 行 × N 列；容器内横向滚动"
      >
        <Heatmap
          days={HEATMAP_DAYS}
          unit="题"
          legend="示例活跃度 · 35 天"
        />
      </Panel>

      <div id="preview-table" className="space-y-4">
        <Panel
          title="DataTable"
          description="Server Component；URL 排序/分页；非法参数回退"
          bodyClassName="p-0"
        >
          <DataTable
            columns={TABLE_COLUMNS}
            rows={pageRows}
            rowKey={(row) => row.id}
            sort={{ key: params.sort, dir: params.dir }}
            page={params.page}
            pageSize={PAGE_SIZE}
            total={PREVIEW_ROWS.length}
            hrefFor={hrefFor}
            caption="示例考点表"
          />
        </Panel>

        <Panel
          title="DataTable · 空态"
          description="rows=[] + EmptyState"
          bodyClassName="p-0"
        >
          <DataTable
            columns={TABLE_COLUMNS}
            rows={[]}
            rowKey={(row) => row.id}
            sort={null}
            page={1}
            pageSize={PAGE_SIZE}
            total={0}
            hrefFor={hrefFor}
            empty={
              <EmptyState
                compact
                title="暂无数据"
                description="完成一次练习后这里会出现记录。"
              />
            }
          />
        </Panel>
      </div>

      <Panel
        title="EmptyState / Skeleton / ErrorState"
        description="空态、加载态、错误态"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-card border border-line bg-surface-2 p-4">
            <EmptyState
              compact
              title="暂无数据"
              description="完成一次练习后这里会出现记录。"
              action={<span className="text-xs text-accent">去练习</span>}
            />
          </div>

          <div className="rounded-card border border-line bg-surface-2 p-4">
            <p className="mb-3 text-xs text-muted">Skeleton</p>
            <Skeleton lines={3} />
            <Skeleton variant="circle" className="mt-3" />
          </div>

          <ErrorState
            title="顶栏数据不可用"
            message="无法读取 daily_rollup.recomputed_at。"
            detail="示例错误；真实页面会显示在顶栏，不影响侧栏。"
            retry={<span className="text-xs text-accent">重试（占位）</span>}
          />
        </div>
      </Panel>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
        <p className="text-xs text-subtle">仅本机 · 127.0.0.1</p>
        <p className="font-mono text-xs text-subtle">
          radius-card 0.125rem · radius-control 0.375rem · num
        </p>
      </footer>
    </div>
  );
}

export default function PreviewPage({
  searchParams,
}: PageProps<"/settings/preview">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl">
          <Skeleton lines={8} />
        </div>
      }
    >
      <PreviewContent searchParams={searchParams} />
    </Suspense>
  );
}
