import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink, Info } from "lucide-react";
import { ModuleTreemap } from "@/components/charts/module-treemap";
import { HashReveal } from "@/components/hash-reveal";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import {
  BlueprintMissingState,
  DbErrorState,
  SectionEmpty,
} from "@/components/db-states";
import {
  KeypointDrawerProvider,
  KeypointRowTrigger,
} from "@/components/keypoint-drawer";
import { ModuleCard } from "@/components/module-card";
import { Panel } from "@/components/panel";
import { Skeleton } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import {
  formatIndex,
  formatPercent,
  pathTail,
} from "@/lib/format";
import { KEYPOINT_PAGE_SIZE } from "@kg/db";
import type { KeypointPriorityRow } from "@kg/db";
import { loadModules } from "@/lib/queries/modules-loader";

export const metadata: Metadata = {
  title: "模块考点",
};

function Header() {
  return (
    <PageHeader
      eyebrow="数据 / 模块考点"
      title="模块与考点"
      description="报告口径的掌握度、缺口与优先级；单场卷面得分率只作行为参考。"
    />
  );
}

function ScopeBar() {
  return (
    <div className="flex items-start gap-2 border-l border-accent/40 pl-3 text-xs leading-5 text-muted">
      <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
      <p>
        <span className="font-medium text-ink">口径</span>
        <span className="mx-2 text-subtle">|</span>
        模块/考点掌握度用报告口径（已答为分母）；覆盖率分母是题库量；
        优先级指数只用于排序，不是提分预测。
      </p>
    </div>
  );
}

async function ModulesContent({
  searchParams,
}: Pick<PageProps<"/modules">, "searchParams">) {
  await io();

  const raw = await searchParams;
  const result = loadModules(raw);

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeBar />
        {result.kind === "blueprint-missing" ? (
          <BlueprintMissingState />
        ) : (
          <DbErrorState detail={result.detail} />
        )}
      </div>
    );
  }

  const data = result.data;

  const hrefFor = (next: {
    sort?: string;
    dir?: "asc" | "desc";
    page?: number;
  }): string => {
    const query = new URLSearchParams({
      sort: next.sort ?? data.params.sort,
      dir: next.dir ?? data.params.dir,
      page: String(next.page ?? data.params.page),
    });
    return `/modules?${query.toString()}#keypoints`;
  };

  return (
    <div className="space-y-6">
      <Header />
      <ScopeBar />

      {/* ── 6 张模块卡（报告顺序） ────────────────────────────────── */}
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="模块掌握度"
      >
        {data.cards.map((card) => (
          <ModuleCard
            key={card.module}
            data={card}
            tutorialHref={
              card.module === "资料分析" ? "/tutorials/ziliaofenxi" : undefined
            }
          />
        ))}
      </section>

      {/* ── Treemap（只 depth=0；390 隐藏） ────────────────────────── */}
      <Panel
        title="题库量分布"
        description={
          <span>
            面积 = 大纲题库量，合计 {data.treemap.reduce((s, d) => s + d.questionCount, 0).toLocaleString("zh-CN")} 题
            <span className="mx-1 text-subtle">·</span>
            颜色 = 缺口（越深越缺）
            <span className="mx-1 text-subtle">·</span>
            只画 depth=0，子节点有交叉不重复计面积
          </span>
        }
        className="min-w-0"
      >
        {data.treemap.length === 0 ? (
          <SectionEmpty
            title="暂无模块数据"
            description="报告树为空，先同步一份报告快照。"
            command="npm run sync -- --report-snapshot"
          />
        ) : (
          <>
            <div className="hidden md:block">
              <ModuleTreemap
                data={data.treemap}
                height={260}
                ariaLabel="六模块题库量与缺口 Treemap"
              />
              <p className="mt-3 text-2xs leading-5 text-subtle">
                题库量 Treemap：面积 = 六个模块题库量，合计{" "}
                {data.treemap
                  .reduce((sum, row) => sum + row.questionCount, 0)
                  .toLocaleString("zh-CN")}{" "}
                题；颜色越深表示缺口越大。
              </p>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {data.cards.map((card) => {
                const gap = card.gap;
                return (
                  <li
                    key={card.module}
                    className="flex items-center justify-between gap-3 py-3 text-xs"
                  >
                    <span className="min-w-0 truncate text-ink">
                      {card.module}
                    </span>
                    <span className="shrink-0 num text-muted">
                      覆盖 {formatPercent(card.coverage, 2)} ·{" "}
                      <span
                        className={
                          gap <= 0 ? "text-positive" : "text-negative"
                        }
                      >
                        {gap <= 0 ? "达标" : `缺口 ${(gap * 100).toFixed(1)}pt`}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-2xs leading-5 text-subtle md:hidden">
              窄屏下 Treemap 压缩后不可读，改为模块清单；桌面端显示图形本身。
            </p>
          </>
        )}
      </Panel>

      {/* ── 考点表 ────────────────────────────────────────────────── */}
      <div id="keypoints">
        <HashReveal
          key={`${data.params.page}-${data.params.sort}-${data.params.dir}`}
          id="keypoints"
        />
        <Panel
          title="考点优先级"
          description={
            <span className="num">
              叶子考点 {data.leaves.length} 个
              <span className="mx-1 text-subtle">·</span>
              n&lt;10 共 {data.lowSampleCount} 个（灰标，不剔除）
              <span className="mx-1 text-subtle">·</span>
              第 {data.params.page}/{data.totalPages} 页 · 每页{" "}
              {KEYPOINT_PAGE_SIZE} 行
            </span>
          }
          className="min-w-0"
          bodyClassName="p-0"
        >
          <KeypointDrawerProvider items={data.drawerItems}>
            <DataTable
              columns={buildColumns()}
              rows={data.pageRows}
              rowKey={(row) => row.keypointId}
              sort={{ key: data.params.sort, dir: data.params.dir }}
              page={data.params.page}
              pageSize={KEYPOINT_PAGE_SIZE}
              total={data.leaves.length}
              hrefFor={hrefFor}
              rowClassName="relative"
              minWidthClass="min-w-[480px]"
              caption="考点优先级表：按报告口径的作答正确率与缺口排序"
              empty={
                <SectionEmpty
                  title="暂无已作答考点"
                  description="当前快照里没有 answer_count>0 的叶子考点。"
                  command="npm run sync -- --report-snapshot"
                />
              }
            />
          </KeypointDrawerProvider>
        </Panel>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-2xs text-subtle">
        <span>
          排序：优先级指数（ROI）降序 · 收缩 k=20 · 先验为最近 n≥30 祖先
        </span>
        <Link
          href="/overview"
          className="tap-control inline-flex items-center gap-1 text-accent transition-colors hover:text-accent-strong"
        >
          回到总览
          <ExternalLink className="size-3" aria-hidden />
        </Link>
      </footer>
    </div>
  );
}

function buildColumns(): DataTableColumn<KeypointPriorityRow>[] {
  return [
    {
      key: "keypoint",
      header: "考点",
      cell: (row) => (
        <KeypointRowTrigger keypointId={row.keypointId} name={row.name}>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm text-ink">{row.name}</span>
            {row.lowSample ? (
              <Badge tone="neutral" className="shrink-0">
                样本不足
              </Badge>
            ) : null}
          </span>
          <span className="mt-0.5 hidden truncate text-2xs text-subtle sm:block">
            {pathTail(row.path)}
          </span>
        </KeypointRowTrigger>
      ),
    },
    {
      key: "n",
      header: "n",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className={cn(
            "num",
            row.lowSample ? "text-subtle" : "text-ink",
          )}
          title={row.lowSample ? "n<10：样本不足，结论仅供参考" : undefined}
        >
          {row.n}
        </span>
      ),
    },
    {
      key: "accuracy",
      header: "正确率（已答）",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span className="num text-ink">
          {formatPercent(row.rawAccuracy, 1)}
        </span>
      ),
    },
    {
      key: "shrunk",
      header: "收缩后",
      align: "right",
      hideBelow: "md",
      cell: (row) => (
        <span className="num text-muted">
          {formatPercent(row.shrunkAccuracy, 1)}
        </span>
      ),
    },
    {
      key: "gap",
      header: "缺口",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className={cn(
            "num",
            row.gap <= 0 ? "text-positive" : "text-negative",
          )}
        >
          {row.gap <= 0 ? "达标" : `${(row.gap * 100).toFixed(1)}pt`}
        </span>
      ),
    },
    {
      key: "coverage",
      header: "覆盖",
      align: "right",
      hideBelow: "lg",
      cell: (row) => (
        <span className="num text-muted">
          {formatPercent(row.coverage, 2)}
        </span>
      ),
    },
    {
      key: "roi",
      header: (
        <span title="优先级指数：只用于排序，不是提分预测">
          优先级指数
        </span>
      ),
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className="font-mono num text-muted"
          title="优先级指数：只用于排序，不是提分预测"
        >
          {formatIndex(row.roi)}
        </span>
      ),
    },
  ];
}

function ModulesSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12" />
      <Skeleton className="h-10" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-[260px]" />
        ))}
      </div>
      <Skeleton className="h-[300px]" />
    </div>
  );
}

export default function ModulesPage({
  searchParams,
}: PageProps<"/modules">) {
  return (
    <Suspense fallback={<ModulesSkeleton />}>
      <ModulesContent searchParams={searchParams} />
    </Suspense>
  );
}
