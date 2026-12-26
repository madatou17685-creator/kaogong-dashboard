import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import {
  BlueprintMissingState,
  DbErrorState,
  SectionEmpty,
} from "@/components/db-states";
import { HashReveal } from "@/components/hash-reveal";
import { KeypointDrawerProvider } from "@/components/keypoint-drawer";
import { buildKeypointColumns } from "@/components/keypoint-table-columns";
import { ModuleCard } from "@/components/module-card";
import { Panel } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDate, formatInt, formatPercent, pathTail } from "@/lib/format";
import { moduleHref, resolveModuleName } from "@/lib/module-routes";
import type { ModuleUnseenRow } from "@/lib/queries/module-detail";
import { loadModuleDetail } from "@/lib/queries/module-detail";
import { KEYPOINT_PAGE_SIZE } from "@kg/db";
import type { ModuleBranchRow } from "@kg/db";
import {
  resolveKeypointTutorialLink,
  resolveModuleTutorialLinks,
} from "@kg/tutorial";

// 动态模块名无法在构建期得知；允许该段阻塞在服务端渲染。
export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ module: string }>;
}): Promise<Metadata> {
  const moduleName = resolveModuleName((await params).module);
  // 在 metadata 阶段就 404：流式页面里的 notFound() 可能先发出 200 外壳。
  if (!moduleName) notFound();
  return { title: `${moduleName} · 模块考点` };
}

function Header({
  moduleName,
  capturedAt,
}: {
  moduleName: string;
  capturedAt: number | null;
}) {
  return (
    <PageHeader
      eyebrow={`数据 / 模块考点 / ${moduleName}`}
      title={moduleName}
      description="该模块的二级考点构成、叶子考点明细与未接触考点。报告口径与单场口径分开标注，二级分支和子考点会交叉，页面不做跨节点加总。"
      meta={
        <>
          <span className="num">
            报告快照 {formatDate(capturedAt)}
          </span>
          <span>正确率分母 = 已答</span>
          <span>覆盖分母 = 大纲题库量</span>
        </>
      }
      actions={
        <Link
          href="/modules"
          prefetch={false}
          className="tap-control inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs text-muted transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          返回模块总览
        </Link>
      }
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
        优先级指数只用于排序，不是提分预测。未接触考点 n=0，不显示正确率。
      </p>
    </div>
  );
}

async function ModuleDetailContent({
  params,
  searchParams,
}: Pick<PageProps<"/modules/[module]">, "params" | "searchParams">) {
  await io();

  const moduleName = resolveModuleName((await params).module);
  if (!moduleName) notFound();

  const result = loadModuleDetail(moduleName, await searchParams);

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header moduleName={moduleName} capturedAt={null} />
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
  const present =
    !data.module.priority.missing && data.module.node !== null;

  const branchHref = (keypointId: number): string => {
    const query = new URLSearchParams({
      sort: data.params.sort,
      dir: data.params.dir,
      page: "1",
      branch: String(keypointId),
    });
    return `${moduleHref(moduleName)}?${query.toString()}#keypoints`;
  };

  const clearBranchHref = (() => {
    const query = new URLSearchParams({
      sort: data.params.sort,
      dir: data.params.dir,
      page: "1",
    });
    return `${moduleHref(moduleName)}?${query.toString()}#keypoints`;
  })();

  const leafHrefFor = (next: {
    sort?: string;
    dir?: "asc" | "desc";
    page?: number;
  }): string => {
    const query = new URLSearchParams({
      sort: next.sort ?? data.params.sort,
      dir: next.dir ?? data.params.dir,
      page: String(next.page ?? data.params.page),
    });
    if (data.activeBranch) {
      query.set("branch", String(data.activeBranch.keypointId));
    }
    return `${moduleHref(moduleName)}?${query.toString()}#keypoints`;
  };

  return (
    <div className="space-y-8">
      <Header
        moduleName={moduleName}
        capturedAt={data.snapshotCapturedAt}
      />
      <ScopeBar />

      {/* ── 模块卡 + 二级考点构成 ─────────────────────────────────── */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
        {(() => {
          const links = resolveModuleTutorialLinks(
            moduleName,
            data.activePresetId,
          );
          const primary = links[0];
          const subs = links.slice(1);
          return (
            <ModuleCard
              data={data.card}
              tutorialHref={primary?.href ?? undefined}
              subTutorialLinks={subs.length > 0 ? subs : undefined}
            />
          );
        })()}

        <Panel
          title="二级考点构成"
          description="每个分支只展示自己的报告口径；子考点会交叉，题量与正确率不可相加。点击分支名筛选下方考点表。"
          className="h-full min-w-0"
          bodyClassName="p-0"
        >
          {data.branches.length === 0 ? (
            <SectionEmpty
              title={present ? "暂无二级考点" : "报告树无此模块"}
              description={
                present
                  ? "当前快照里该模块下没有二级节点。"
                  : "先同步一份报告快照，再刷新本页。"
              }
              command={
                present ? undefined : "npm run sync -- --report-snapshot"
              }
            />
          ) : (
            <DataTable
              columns={branchColumns(branchHref)}
              rows={data.branches}
              rowKey={(row) => row.keypointId}
              sort={null}
              page={1}
              pageSize={Math.max(1, data.branches.length)}
              total={data.branches.length}
              hrefFor={() => clearBranchHref}
              hideFooter
              minWidthClass="min-w-[420px]"
              caption="二级考点构成：各分支独立口径，不可相加"
            />
          )}
        </Panel>
      </section>

      {/* ── 考点明细 ─────────────────────────────────────────────── */}
      <div id="keypoints">
        <HashReveal
          key={`${moduleName}-${data.params.page}-${data.params.sort}-${
            data.params.dir
          }-${data.params.branchId ?? "all"}-${
            data.pathFilter?.path ?? "no-path"
          }`}
          id="keypoints"
        />
        <Panel
          title="考点明细"
          description={
            <span className="num">
              叶子考点 {data.visibleLeaves.length} 个
              <span className="mx-1 text-subtle">·</span>
              n&lt;10 共 {data.lowSampleCount} 个（灰标，不剔除）
              <span className="mx-1 text-subtle">·</span>
              第 {data.params.page}/{data.totalPages} 页 · 每页{" "}
              {KEYPOINT_PAGE_SIZE} 行
              {data.pathFilter ? (
                <>
                  <span className="mx-1 text-subtle">·</span>
                  path 筛选 {data.pathFilter.matched} 个叶子
                </>
              ) : null}
            </span>
          }
          actions={
            data.activeBranch || data.pathFilter ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {data.activeBranch ? (
                  <Badge tone="accent">当前：{data.activeBranch.name}</Badge>
                ) : null}
                {data.pathFilter ? (
                  <Badge
                    tone={
                      data.pathFilter.mode === "fallback"
                        ? "warning"
                        : "accent"
                    }
                    className="max-w-full"
                    title={data.pathFilter.path}
                  >
                    <span className="truncate">
                      来自教程：{data.pathFilter.path}
                    </span>
                  </Badge>
                ) : null}
                <Link
                  href={clearBranchHref}
                  prefetch={false}
                  className="tap-control rounded-control px-1.5 py-0.5 text-muted transition-colors hover:text-ink"
                >
                  清除筛选
                </Link>
              </div>
            ) : undefined
          }
          className="min-w-0"
          bodyClassName="p-0"
        >
          {data.pathFilter?.mode === "fallback" ? (
            <p
              data-path-fallback
              className="border-b border-line bg-warning-soft px-5 py-2 text-2xs leading-5 text-warning"
            >
              教程路径未在报告树中找到（{data.pathFilter.path}
              ），已回退显示全部考点；可清除筛选继续浏览。报告口径与加总规则未改变。
            </p>
          ) : null}
          <KeypointDrawerProvider items={data.drawerItems}>
            <DataTable
              columns={buildKeypointColumns()}
              rows={data.pageRows}
              rowKey={(row) => row.keypointId}
              sort={{ key: data.params.sort, dir: data.params.dir }}
              page={data.params.page}
              pageSize={KEYPOINT_PAGE_SIZE}
              total={data.visibleLeaves.length}
              hrefFor={leafHrefFor}
              rowClassName="relative"
              minWidthClass="min-w-[480px]"
              caption="模块考点明细：按报告口径的作答正确率与缺口排序"
              empty={
                data.activeBranch ? (
                  <SectionEmpty
                    title="该二级考点暂无已作答叶子"
                    description="未接触考点在下方单独列出。"
                  />
                ) : (
                  <SectionEmpty
                    title="暂无已作答考点"
                    description="当前快照里该模块没有 answer_count>0 的叶子考点。"
                    command="npm run sync -- --report-snapshot"
                  />
                )
              }
            />
          </KeypointDrawerProvider>
        </Panel>
      </div>

      {/* ── 未接触考点 ───────────────────────────────────────────── */}
      <Panel
        title="未接触考点"
        description={
          <span className="num">
            n=0 的叶子 {data.unseen.length} 个
            <span className="mx-1 text-subtle">·</span>
            不计算正确率、不参与 ROI
            <span className="mx-1 text-subtle">·</span>
            按题库量降序
          </span>
        }
        className="min-w-0"
        bodyClassName="p-0"
      >
        {data.unseen.length === 0 ? (
          <SectionEmpty
            title="没有未接触考点"
            description="该模块的叶子考点都已有作答记录。"
          />
        ) : (
          <>
            <DataTable
              columns={unseenColumns()}
              rows={data.unseen}
              rowKey={(row) => row.keypointId}
              sort={null}
              page={1}
              pageSize={Math.max(1, data.unseen.length)}
              total={data.unseen.length}
              hrefFor={() => clearBranchHref}
              hideFooter
              minWidthClass="min-w-[480px]"
              caption="未接触考点：n=0，不显示正确率"
            />
            <p className="border-t border-line px-5 py-3 text-2xs leading-5 text-subtle">
              n=0 没有可用的作答正确率，所以这里不显示 0%；目标值继承最近
              有目标口径的祖先。
            </p>
          </>
        )}
      </Panel>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-2xs text-subtle">
        <span>
          排序：优先级指数（ROI）降序 · 收缩 k=20 · 先验为最近 n≥30 祖先 ·
          二级分支/子考点会交叉，页面不做跨节点加总
        </span>
        <Link
          href="/modules"
          prefetch={false}
          className="tap-control inline-flex items-center gap-1 text-accent transition-colors hover:text-accent-strong"
        >
          <ArrowLeft className="size-3" aria-hidden />
          返回模块总览
        </Link>
      </footer>
    </div>
  );
}

function branchColumns(
  branchHref: (keypointId: number) => string,
): DataTableColumn<ModuleBranchRow>[] {
  return [
    {
      key: "branch",
      header: "二级考点",
      cell: (row) => {
        const tutorialTarget =
          row.path === "判断推理 > 图形推理"
            ? { href: "/tutorials/tuxing", label: "图形推理教程" }
            : resolveKeypointTutorialLink(row.path);
        return (
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={branchHref(row.keypointId)}
                prefetch={false}
                className="tap-control inline-flex items-center gap-1 text-sm text-ink transition-colors hover:text-accent hover:underline"
              >
                <span className="truncate">{row.name}</span>
                <ArrowRight className="size-3 shrink-0" aria-hidden />
              </Link>
              {tutorialTarget ? (
                <Link
                  href={tutorialTarget.href}
                  prefetch={false}
                  className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent transition-colors hover:border-accent hover:bg-accent hover:text-accent-ink"
                >
                  去学{tutorialTarget.label} →
                </Link>
              ) : null}
            </div>
            <p className="mt-1 text-2xs leading-4 num text-subtle">
              题库 {formatInt(row.q)} · 占比 {formatPercent(row.share, 1)} ·
              覆盖 {formatPercent(row.coverage, 2)} · 叶子{" "}
              {row.answeredLeafCount} 已答 / {row.unseenLeafCount} 未接触
            </p>
          </div>
        );
      },
    },
    {
      key: "n",
      header: "n",
      align: "right",
      cell: (row) => <span className="num text-ink">{row.n}</span>,
    },
    {
      key: "accuracy",
      header: "正确率（已答）",
      align: "right",
      cell: (row) => (
        <span className="num text-ink">
          {formatPercent(row.rawAccuracy, 1)}
        </span>
      ),
    },
    {
      key: "gap",
      header: "缺口",
      align: "right",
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
  ];
}

function unseenColumns(): DataTableColumn<ModuleUnseenRow>[] {
  return [
    {
      key: "keypoint",
      header: "考点",
      cell: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm text-ink">{row.name}</p>
          <p className="mt-0.5 hidden truncate text-2xs text-subtle sm:block">
            {pathTail(row.path)}
          </p>
        </div>
      ),
    },
    {
      key: "branch",
      header: "所属二级",
      cell: (row) => <span className="text-xs text-muted">{row.branchName}</span>,
    },
    {
      key: "q",
      header: "题库量",
      align: "right",
      cell: (row) => <span className="num text-ink">{formatInt(row.q)}</span>,
    },
    {
      key: "target",
      header: "目标",
      align: "right",
      cell: (row) => (
        <span className="num text-muted">
          {formatPercent(row.target, 0)}
        </span>
      ),
    },
  ];
}

export default function ModuleDetailPage({
  params,
  searchParams,
}: PageProps<"/modules/[module]">) {
  return (
    <ModuleDetailContent params={params} searchParams={searchParams} />
  );
}
