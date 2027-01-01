import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import Link from "next/link";
import { ExternalLink, Info } from "lucide-react";
import { ModuleTreemap } from "@/components/charts/module-treemap";
import { HashReveal } from "@/components/hash-reveal";
import { DataTable } from "@/components/data-table";
import {
  BlueprintMissingState,
  DbErrorState,
  SectionEmpty,
} from "@/components/db-states";
import { KeypointDrawerProvider } from "@/components/keypoint-drawer";
import { KeypointFilterBar } from "@/components/keypoint-filter-bar";
import { buildKeypointColumns } from "@/components/keypoint-table-columns";
import { ModuleCard } from "@/components/module-card";
import { Panel } from "@/components/panel";
import { WeaknessSubnav } from "@/components/section-subnav";
import { Skeleton } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { formatPercent } from "@/lib/format";
import { moduleHref } from "@/lib/module-routes";
import {
  hasActiveKeypointFilters,
  KEYPOINT_PAGE_SIZE,
  REPORT_MODULE_ORDER,
} from "@kg/db";
import { resolveModuleTutorialLinks } from "@kg/tutorial";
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
    <div className="flex items-start gap-2 rounded-control border border-line bg-surface-2/50 px-3.5 py-2.5 text-xs leading-5 text-muted">
      <Info className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
      <p>
        <span className="font-medium text-ink">口径</span>
        <span className="mx-2 text-subtle">·</span>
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
  const hasFilters = hasActiveKeypointFilters(data.filters);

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
    if (data.filters.module) query.set("module", data.filters.module);
    if (data.filters.sample !== "all") query.set("sample", data.filters.sample);
    if (data.filters.gap !== "all") query.set("gap", data.filters.gap);
    if (data.filters.q) query.set("q", data.filters.q);
    return `/modules?${query.toString()}#keypoints`;
  };

  const resetFiltersHref = `/modules?${new URLSearchParams({
    sort: data.params.sort,
    dir: data.params.dir,
    page: "1",
  }).toString()}#keypoints`;

  return (
    <div className="space-y-8">
      <Header />
      <WeaknessSubnav />
      <ScopeBar />

      {/* ── 6 张模块卡（报告顺序） ────────────────────────────────── */}
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="模块掌握度"
      >
        {data.cards.map((card) => {
          const tutorialLinks = resolveModuleTutorialLinks(
            card.module,
            data.activePresetId,
          );
          const primaryLink = tutorialLinks[0];
          const subLinks = tutorialLinks.slice(1);
          return (
            <ModuleCard
              key={card.module}
              data={card}
              href={card.present ? moduleHref(card.module) : undefined}
              tutorialHref={primaryLink?.href ?? undefined}
              subTutorialLinks={subLinks.length > 0 ? subLinks : undefined}
            />
          );
        })}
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
            仅按一级模块绘制，避免细分考点交叉重复计算面积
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
              {hasFilters
                ? `筛选命中 ${data.filteredLeaves.length} / ${data.leaves.length} 个叶子考点`
                : `叶子考点 ${data.leaves.length} 个`}
              <span className="mx-1 text-subtle">·</span>
              作答不足 10 题共 {data.lowSampleCount} 个（灰标提示，不剔除）
              <span className="mx-1 text-subtle">·</span>
              第 {data.params.page}/{data.totalPages} 页 · 每页{" "}
              {KEYPOINT_PAGE_SIZE} 行
            </span>
          }
          className="min-w-0"
          bodyClassName="p-0"
        >
          <KeypointFilterBar
            modules={REPORT_MODULE_ORDER}
            filters={data.filters}
            sort={data.params.sort}
            dir={data.params.dir}
            totalCount={data.leaves.length}
            filteredCount={data.filteredLeaves.length}
          />
          <KeypointDrawerProvider items={data.drawerItems}>
            <DataTable
              columns={buildKeypointColumns()}
              rows={data.pageRows}
              rowKey={(row) => row.keypointId}
              sort={{ key: data.params.sort, dir: data.params.dir }}
              page={data.params.page}
              pageSize={KEYPOINT_PAGE_SIZE}
              total={data.filteredLeaves.length}
              hrefFor={hrefFor}
              rowClassName="relative cursor-pointer"
              minWidthClass="min-w-[480px]"
              caption="考点优先级表：按报告口径的作答正确率与缺口排序"
              empty={
                hasFilters ? (
                  <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <p className="text-sm font-medium text-ink">
                      没有匹配的考点
                    </p>
                    <p className="text-xs text-muted">
                      当前筛选条件下没有叶子考点，可调整条件或清除筛选。
                    </p>
                    <ButtonLink
                      href={resetFiltersHref}
                      prefetch={false}
                      scroll={false}
                      variant="secondary"
                      size="sm"
                    >
                      清除筛选
                    </ButtonLink>
                  </div>
                ) : (
                  <SectionEmpty
                    title="暂无已作答考点"
                    description="当前报告快照中还没有已作答的细分考点。"
                    command="npm run sync -- --report-snapshot"
                  />
                )
              }
            />
          </KeypointDrawerProvider>
        </Panel>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-2xs text-subtle">
        <span>
          排序：按提分优先级降序 · 小样本考点自动参考上级模块均值做平滑纠偏，避免虚高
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

function ModulesSkeleton() {
  return (
    <div className="space-y-8">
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
