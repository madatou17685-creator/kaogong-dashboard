import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { BookOpen, Database, RefreshCw } from "lucide-react";
import { BlueprintForm } from "@/components/blueprint-form";
import { BlueprintMissingState } from "@/components/db-states";
import { ExamDateForm } from "@/components/exam-date-form";
import { ExamPresetPicker } from "@/components/exam-preset-picker";
import { Panel } from "@/components/panel";
import { ScopeNotice as SharedScopeNotice } from "@/components/scope-notice";
import { LearningBackupPanel } from "@/components/settings/learning-backup-panel";
import { EmptyState, Skeleton } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { formatDateTime, formatInt } from "@/lib/format";
import { loadSettings } from "@/lib/queries/settings-loader";
import {
  readLocalOnlySettings,
  type SettingsPageData,
  type SyncRunView,
} from "@/lib/queries/settings";
import { hasFenbiDbFile } from "@/lib/queries/user-exam-prefs";

export const metadata: Metadata = {
  title: "设置",
};

function Header() {
  return (
    <PageHeader
      eyebrow="系统 / 设置"
      title="设置与考情"
      description="配置目标考情蓝图与考期、查看粉笔采集状态，并导出或恢复本机学习记录。"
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

function runStatusLabel(status: string): string {
  if (status === "ok") return "成功";
  if (status === "auth_error") return "登录态失效";
  if (status === "failed") return "失败";
  if (status === "running") return "同步中";
  return status;
}

function runModeLabel(mode: string): string {
  switch (mode) {
    case "incremental":
      return "增量同步";
    case "history":
      return "练习历史";
    case "session_report":
      return "套卷报告";
    case "session_detail":
      return "逐题明细";
    case "report_snapshot":
      return "能力报告快照";
    case "wrong_questions":
      return "错题本同步";
    case "rollup":
      return "每日汇总重算";
    default:
      return mode;
  }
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
            {runStatusLabel(run.status)}
          </span>
        ) : null}
      </div>
      {run ? (
        <>
          <p className="mt-1 text-sm text-ink">
            <span className="font-medium" title={run.mode}>
              {runModeLabel(run.mode)}
            </span>
            <span className="mx-1 text-subtle">·</span>
            <span className="num">
              {formatDateTime(run.finishedAt ?? run.startedAt)}
            </span>
          </p>
          <p className="mt-1 text-2xs num text-subtle">
            请求 {formatInt(run.requests)} 次 · 失败 {formatInt(run.failed)} 次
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
      ? "最近成功写入粉笔数据"
      : sync.dataAsOfSource === "report_snapshots"
        ? "能力报告快照时间"
        : "尚未完成首次同步";

  return (
    <div className="space-y-4">
      <div className="rounded-control border border-line bg-surface-2/40 p-4">
        <p className="text-xs text-muted">数据截至</p>
        <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
          {formatDateTime(sync.dataAsOf)}
        </p>
        <p className="mt-1 text-2xs text-subtle">
          {sourceLabel}（不含本地汇总重算）
        </p>
      </div>

      {sync.dataAsOf === null ? (
        <p className="rounded-control border border-warning/25 bg-warning-soft px-3 py-2 text-2xs leading-5 text-warning">
          还没有成功同步过数据。首次可先按总览页引导拉取全量练习历史，之后点右上角刷新按钮或运行{" "}
          <code className="font-mono">npm run sync -- --incremental</code> 即可增量更新。
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/40 p-4">
          <p className="text-xs text-muted">待同步报告</p>
          <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
            {formatInt(sync.pendingReport)}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-4">
          <p className="text-xs text-muted">待同步逐题明细</p>
          <p className="mt-1 text-2xl font-medium tracking-tight num text-ink">
            {formatInt(sync.pendingDetail)}
          </p>
        </div>
      </div>

      <RunLine label="最近一次采集" run={sync.lastRun} />
      <RunLine
        label="上次成功写入数据"
        run={sync.lastDataWrite}
        hint={`数据截至依据：${sourceLabel}`}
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
        <span>汇总更新 {formatDateTime(sync.rollupAt)}</span>
        <span>活跃错题 {formatInt(sync.activeWrong)} 道</span>
      </div>

      <p className="text-2xs leading-5 text-subtle">
        右上角刷新按钮触发增量同步；本地修改考情或考期不计入采集记录。
      </p>
    </div>
  );
}

function MetricNotes() {
  return (
    <details className="rounded-control border border-line bg-surface-2/40 px-4 py-3 text-xs">
      <summary className="cursor-pointer select-none font-medium text-ink">
        查看统计口径与数据隔离说明
      </summary>
      <ul className="mt-3 space-y-2 border-t border-line pt-3 text-2xs leading-5 text-muted">
        <li>
          <strong className="font-semibold text-ink">双口径分栏不混算：</strong>
          粉笔能力报告与练习记录为只读统计；本机行测教程、申论工坊、独立题库与速算记录独立保存，不篡改粉笔历史成绩。
        </li>
        <li>
          <strong className="font-semibold text-ink">预测分 vs 折算分：</strong>
          预测分直接取粉笔报告原值；折算分按当前所选目标考情蓝图题量与各模块正确率自算，支持「等权」与「估算加权」两种视角。
        </li>
        <li>
          <strong className="font-semibold text-ink">数据截至时间：</strong>
          仅在真正拉取并写入粉笔练习、报告或错题数据时更新，本地重算汇总或修改考情不会刷新该时间。
        </li>
      </ul>
    </details>
  );
}

function LocalOnlySyncStatus() {
  return (
    <div className="space-y-4">
      <div className="rounded-control border border-line bg-surface-2/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">未绑定粉笔（可选）</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line-sheet bg-surface px-2.5 py-0.5 text-2xs font-medium text-ink">
            <span className="size-2 rounded-full border border-line-strong bg-riso-mint" aria-hidden />
            本机模式
          </span>
        </div>
        <p className="mt-2 text-xs leading-5 text-muted">
          当前已直接运行在纯本机模式：目标考区、考期倒计时、全库 JSON 备份以及行测教程 / 独立题库 / 申论工坊 / 速算练习 4 大工坊 100% 开箱即用，无需绑定粉笔。
        </p>
      </div>

      <details
        id="cookie-guide"
        className="scroll-mt-20 rounded-control border border-line bg-surface-2/40 p-3.5 text-2xs leading-5 text-muted"
      >
        <summary className="cursor-pointer select-none text-xs font-semibold text-ink">
          想要解锁粉笔能力报告与历史套卷诊断？展开绑定指引（可选）
        </summary>
        <ol className="mt-2.5 list-decimal space-y-1.5 border-t border-line pt-2.5 pl-4">
          <li>
            浏览器登录粉笔网页版，打开开发者工具 Network，复制任意接口请求头中的完整{" "}
            <code className="font-mono text-ink">Cookie</code> 值；
          </li>
          <li>
            写入本机{" "}
            <code className="font-mono text-ink">dashboard/.secrets/cookie.txt</code>
            （仅本机保存，严禁提交 Git）并确认权限为{" "}
            <code className="font-mono text-ink">chmod 600</code>；
          </li>
          <li>
            在 <code className="font-mono text-ink">dashboard/</code> 目录依次执行{" "}
            <code className="font-mono text-ink">npm run db:migrate</code> 与{" "}
            <code className="font-mono text-ink">
              npm run sync -- --history &amp;&amp; npm run sync -- --report-snapshot &amp;&amp; npm run sync -- --rollup
            </code>{" "}
            即可自动解锁粉笔考情诊断。
          </li>
        </ol>
      </details>
    </div>
  );
}

async function SettingsContent() {
  await io();
  const fenbiExists = hasFenbiDbFile();
  const result = fenbiExists ? loadSettings() : null;

  let data: SettingsPageData;
  if (!fenbiExists) {
    data = readLocalOnlySettings();
  } else if (result && result.ok) {
    data = result.data;
  } else if (result && result.kind === "blueprint-missing") {
    return (
      <div className="space-y-6">
        <Header />
        <ScopeNotice />
        <BlueprintMissingState />
      </div>
    );
  } else {
    // fenbi.db 文件存在但读取异常时，仍允许配置本机考情与备份，不陷入死循环报错
    data = readLocalOnlySettings();
  }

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
          <div id="exam-preset" className="scroll-mt-20">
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
          </div>

          {data.hasFenbiDb ? (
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
          ) : null}

          <div id="exam-date" className="scroll-mt-20">
            <Panel
              title="考期"
              description="保存后侧栏、总览与复习排期倒计时立即更新；留空表示未设置"
              className="min-w-0"
            >
              <ExamDateForm examDate={data.blueprint.examDate} />
            </Panel>
          </div>

          <div id="backup" className="scroll-mt-20">
            <Panel
              title="本机学习数据备份与恢复"
              description="导出或合并恢复行测教程、申论工坊、独立题库、速算与考情偏好的全部本机记录"
              className="min-w-0"
            >
              <LearningBackupPanel />
            </Panel>
          </div>
        </div>

        <div className="space-y-6">
          <div id="fenbi-sync" className="scroll-mt-20">
            <Panel
              title="粉笔采集状态"
              description={
                data.hasFenbiDb
                  ? "最近采集、数据截至时间与待同步队列"
                  : "可选扩展：绑定粉笔解锁能力报告与预测分诊断"
              }
              className="min-w-0"
            >
              {data.hasFenbiDb ? (
                <SyncStatus data={data} />
              ) : (
                <LocalOnlySyncStatus />
              )}
            </Panel>
          </div>

          <Panel
            title="数据口径说明"
            description="折算分、双库隔离与统计口径摘要"
            className="min-w-0"
          >
            <MetricNotes />
          </Panel>

          <Panel
            title="功能边界"
            description="本机学习记录支持左侧 JSON 备份与恢复；粉笔历史库只读展示，不支持网页端清空或删库。"
            className="min-w-0"
          >
            <ul className="space-y-1.5 text-xs leading-5 text-muted">
              <li className="flex items-start gap-2">
                <RefreshCw className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                不提供删库 / 清空 / 重灌按钮，避免误删历史练习与采集记录。
              </li>
              <li className="flex items-start gap-2">
                <BookOpen className="mt-0.5 size-3.5 shrink-0 text-subtle" aria-hidden />
                如需整盘冷备份本地数据库文件，可在终端执行 <code className="font-mono text-2xs text-ink">npm run backup</code>。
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
