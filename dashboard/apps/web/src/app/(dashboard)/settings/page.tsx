import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { BookOpen, Database, RefreshCw } from "lucide-react";
import { BlueprintForm } from "@/components/blueprint-form";
import {
  BlueprintMissingState,
  DbErrorState,
} from "@/components/db-states";
import { ExamDateForm } from "@/components/exam-date-form";
import { ExamPresetPicker } from "@/components/exam-preset-picker";
import { Panel } from "@/components/panel";
import { ScopeNotice as SharedScopeNotice } from "@/components/scope-notice";
import { EmptyState, Skeleton } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInt } from "@/lib/format";
import { loadSettings } from "@/lib/queries/settings-loader";
import type { SettingsPageData, SyncRunView } from "@/lib/queries/settings";

export const metadata: Metadata = {
  title: "设置",
};

function Header() {
  return (
    <PageHeader
      eyebrow="系统 / 设置"
      title="设置"
      description="蓝图、考期与同步状态；写库由 collector 执行，页面本身只读。"
      actions={
        <>
          <ButtonLink href="/plan" prefetch={false} variant="secondary" size="sm">
            计划
          </ButtonLink>
          <ButtonLink href="/overview" prefetch={false} variant="secondary" size="sm">
            总览
          </ButtonLink>
        </>
      }
    />
  );
}

function ScopeNotice() {
  return (
    <SharedScopeNotice label="配置说明">
      支持一键切换江苏 A / 浙江 A / 广东 / 云南省考及国考蓝图预设；修改模块题量、目标正确率或考期后，经校验单事务写入本机库，并实时联动今日作战台与复习建议。
    </SharedScopeNotice>
  );
}

function runStatusClass(status: string): string {
  if (status === "ok") return "text-positive";
  if (status === "failed" || status === "auth_error") return "text-negative";
  return "text-warning";
}

function RunLine({
  label,
  run,
  hint,
}: {
  label: string;
  run: SyncRunView | null;
  hint?: string;
}) {
  return (
    <div className="rounded-control border border-line bg-surface-2/40 px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs text-muted">{label}</p>
        {run ? (
          <span
            className={cn(
              "text-2xs font-medium num",
              runStatusClass(run.status),
            )}
          >
            {run.status}
          </span>
        ) : null}
      </div>
      {run ? (
        <>
          <p className="mt-1 text-sm text-ink">
            <code className="font-mono text-xs">{run.mode}</code>
            <span className="mx-1 text-subtle">·</span>
            <span className="num">
              {formatDateTime(run.finishedAt ?? run.startedAt)}
            </span>
          </p>
          <p className="mt-1 text-2xs num text-subtle">
            请求 {formatInt(run.requests)} · 失败 {formatInt(run.failed)}
          </p>
          {run.error ? (
            <p className="mt-1 line-clamp-2 text-2xs leading-4 text-negative" title={run.error}>
              {run.error}
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-1 text-sm text-subtle">—</p>
      )}
      {hint ? <p className="mt-1 text-2xs text-subtle">{hint}</p> : null}
    </div>
  );
}

function SyncStatus({ data }: { data: SettingsPageData }) {
  const { sync } = data;
  const sourceLabel =
    sync.dataAsOfSource === "sync_runs"
      ? "最后成功数据写入"
      : sync.dataAsOfSource === "report_snapshots"
        ? "回退到报告快照"
        : "还没有成功同步";

  return (
    <div className="space-y-4">
      <div className="rounded-control border border-line bg-surface-2/40 p-4">
        <p className="text-xs text-muted">数据截至</p>
        <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
          {formatDateTime(sync.dataAsOf)}
        </p>
        <p className="mt-1 text-2xs text-subtle">
          {sourceLabel} · 不是汇总重算时间
        </p>
      </div>

      {sync.dataAsOf === null ? (
        <p className="rounded-control border border-warning/25 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning">
          还没有成功同步过数据。首次请按总览页引导跑全量（history → reports →
          details）；之后可用右上角刷新或{" "}
          <code className="font-mono">npm run sync -- --incremental</code>。
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/40 p-4">
          <p className="text-xs text-muted">待处理 report</p>
          <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
            {formatInt(sync.pendingReport)}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-4">
          <p className="text-xs text-muted">待处理 detail</p>
          <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
            {formatInt(sync.pendingDetail)}
          </p>
        </div>
      </div>

      <RunLine label="最近 run" run={sync.lastRun} />
      <RunLine
        label="上次成功数据写入"
        run={sync.lastDataWrite}
        hint={`dataAsOf 来源：${sourceLabel}`}
      />

      <div
        id="cookie-guide"
        className={cn(
          "scroll-mt-20 rounded-control border p-3.5 text-2xs leading-5",
          sync.lastRun?.status === "auth_error"
            ? "border-negative/50 bg-riso-coral/15 text-ink"
            : "border-line bg-surface-2/40 text-muted",
        )}
      >
        <p className="text-xs font-semibold text-ink">
          {sync.lastRun?.status === "auth_error"
            ? "粉笔 Cookie 已失效 · 更新指引"
            : "粉笔 Cookie 更新指引"}
        </p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-4">
          <li>
            浏览器登录粉笔网页版，打开开发者工具 Network，复制任意接口请求头中的完整{" "}
            <code className="font-mono text-ink">Cookie</code> 值；
          </li>
          <li>
            覆盖写入本机{" "}
            <code className="font-mono text-ink">dashboard/.secrets/cookie.txt</code>
            （仅本机保存，严禁提交 Git）并确认权限为{" "}
            <code className="font-mono text-ink">chmod 600</code>；
          </li>
          <li>
            点击右上角同步按钮，或在终端执行{" "}
            <code className="font-mono text-ink">
              npm run sync -- --incremental
            </code>{" "}
            恢复采集。
          </li>
        </ol>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-2xs num text-subtle">
        <span>报告快照 {formatDateTime(sync.reportSnapshotAt)}</span>
        <span>汇总重算 {formatDateTime(sync.rollupAt)}</span>
        <span>活跃错题 {formatInt(sync.activeWrong)}</span>
      </div>

      <p className="text-2xs leading-5 text-subtle">
        右上角刷新按钮触发增量同步；本面板只读展示。dataAsOf 取最后一次成功的数据写入，
        <code className="font-mono">rollup</code> 被排除，见 ADR D27。
      </p>
    </div>
  );
}

function LocalDocs() {
  const docs = [
    {
      label: "指标口径决策",
      relPath: "docs/adr/0001-metrics.md",
      note: "D1/D2/D3/D21/D25/D26/D27/D28/D29/D30",
    },
    {
      label: "进展与偏差",
      relPath: "docs/progress.md",
      note: "每个任务的实际耗时与偏差",
    },
    {
      label: "任务书",
      relPath: "学习仪表盘-任务书.md",
      note: "验收标准与数据基线",
    },
  ];

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-control border border-line bg-surface">
      {docs.map((doc) => (
        <li
          key={doc.relPath}
          className="p-3.5"
        >
          <p className="text-xs font-medium text-ink">{doc.label}</p>
          <code className="mt-1 block break-all font-mono text-2xs leading-5 text-accent">
            {doc.relPath}
          </code>
          <p className="mt-0.5 text-2xs text-subtle">{doc.note}</p>
        </li>
      ))}
    </ul>
  );
}

async function SettingsContent() {
  await io();
  const result = loadSettings();

  if (!result.ok) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        {result.kind === "blueprint-missing" ? (
          <BlueprintMissingState />
        ) : (
          <DbErrorState detail={result.detail} />
        )}
      </div>
    );
  }

  const data = result.data;
  if (data.blueprint.modules.length === 0) {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <section className="rounded-card border border-line bg-surface px-5 py-10">
          <EmptyState
            icon={<Database className="size-5" aria-hidden />}
            title="蓝图未初始化"
            description="blueprints 没有 active 行；先运行迁移或在下方选择目标考情预设。"
            action={
              <code className="rounded-control bg-surface-2 px-3 py-1.5 font-mono text-2xs text-muted">
                npm run db:migrate
              </code>
            }
          />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Header />
      <ScopeNotice />

      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Panel
            title="考情蓝图预设"
            description="一键切换目标考区；同步更新总题量、模块题量目标、速度预算与申论默认考区"
            className="min-w-0"
          >
            <ExamPresetPicker
              currentBlueprintName={data.blueprint.name}
              currentTotalQuestions={data.blueprint.totalQuestions}
            />
          </Panel>

          <Panel
            title={`${data.blueprint.name} · 蓝图模块`}
            description={
              <span className="num">
                {data.blueprint.modules.length} 行
                <span className="mx-1 text-subtle">·</span>
                一级合计 {data.blueprint.totalQuestions} /{" "}
                {data.blueprint.totalQuestions}
                <span className="mx-1 text-subtle">·</span>
                只改题量/目标，不改模块名与父子关系
              </span>
            }
            className="min-w-0"
          >
            <BlueprintForm
              key={`${data.blueprint.name}-${data.blueprint.totalQuestions}-${data.blueprint.modules.length}`}
              rows={data.blueprint.modules}
              totalQuestions={data.blueprint.totalQuestions}
            />
          </Panel>

          <Panel
            title="考期"
            description="保存后计划页倒计时立即更新；留空表示未设置"
            className="min-w-0"
          >
            <ExamDateForm examDate={data.blueprint.examDate} />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel
            title="同步状态（只读）"
            description="最近 run / dataAsOf / 待处理队列"
            className="min-w-0"
          >
            <SyncStatus data={data} />
          </Panel>

          <Panel
            title="数据口径"
            description="仓库相对路径，不新增 /docs 路由"
            className="min-w-0"
          >
            <LocalDocs />
          </Panel>

          <Panel
            title="功能边界"
            description="备份与恢复用 CLI（npm run backup / npm run restore），不在设置页提供按钮；恢复前先停 web。"
            className="min-w-0"
          >
            <ul className="space-y-1 text-xs leading-5 text-muted">
              <li className="flex items-start gap-2">
                <RefreshCw className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                不提供删库 / 清空 / 重灌按钮。
              </li>
              <li className="flex items-start gap-2">
                <BookOpen className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                不提供导出 JSON；需要时从 SQLite 直接导出。
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-12" />
      <Skeleton className="h-10" />
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Skeleton className="h-[460px]" />
          <Skeleton className="h-40" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-56" />
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
