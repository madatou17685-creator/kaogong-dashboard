"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  ArrowRight,
  BookOpenText,
  ClipboardList,
  FileText,
  Target,
} from "lucide-react";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
} from "@kg/tutorial";
import { KpiCard } from "@/components/kpi-card";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { HubErrorBook } from "@/components/shenlun-hub/hub-error-book";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { HubPlanChecklist } from "@/components/shenlun-hub/hub-plan-checklist";
import { HubStorageError } from "@/components/shenlun-hub/storage-controls";
import { useShenlunHubErrors } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { ShenlunQuestionList } from "@/components/shenlun/hub-question-list";
import { ShenlunPaperList } from "@/components/shenlun/hub-paper-list";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import {
  buildShenlunBankNextAction,
  type ShenlunBankMethodProgress,
} from "@/lib/shenlun-bank-next-action";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { SHENLUN_ERROR_PAPER_ID } from "@kg/tutorial/shenlun-fangfa/checklists";
import type {
  ShenlunCatalogQuestionMeta,
  TutorialLearningCatalog,
} from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

const TYPE_CARDS = [
  "归纳概括",
  "综合分析",
  "公文写作",
  "综合写作",
] as const;

const PATH_STEPS = [
  { key: "method", label: "方法" },
  { key: "bank", label: "专项" },
  { key: "paper", label: "整卷" },
  { key: "review", label: "复盘" },
] as const;

function questionMeta(
  question: ShenlunBankManifestQuestion,
): ShenlunCatalogQuestionMeta {
  return {
    questionId: question.questionKey.split("/")[1] ?? "",
    ordinal: question.ordinal,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    pointIds: question.pointIds,
    criterionIds: question.criterionIds,
    referenceCount: question.referenceCount,
  };
}

export function ShenlunHubPage({
  manifest,
  error,
  methodCatalog,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  methodCatalog: TutorialLearningCatalog | null;
}) {
  const { ready, progress } = useShenlunBankProgress();
  const stats = useMemo(
    () => (manifest ? buildShenlunBankStats(manifest, progress) : null),
    [manifest, progress],
  );

  const filteredMethodCatalog = useMemo(
    () => ({
      tutorials:
        methodCatalog?.tutorials.filter(
          (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
        ) ?? [],
    }),
    [methodCatalog],
  );
  const {
    ready: methodReady,
    progressByKey,
    statsByKey,
  } = useTutorialLearning(filteredMethodCatalog);
  const methodTutorial = filteredMethodCatalog.tutorials[0] ?? null;
  const methodStats = methodTutorial
    ? (statsByKey[methodTutorial.tutorialKey] ?? null)
    : null;
  const method: ShenlunBankMethodProgress = {
    available: methodTutorial?.available === true,
    totalPages: methodTutorial?.totalPages ?? 17,
    readPages: methodReady ? (methodStats?.readPages ?? 0) : 0,
    basePath: methodTutorial?.basePath ?? "/shenlun/method",
    defaultPageId: methodTutorial?.defaultPageId ?? "slm-01",
    lastPageId: methodStats?.lastPageId ?? null,
    lastPageNumber: methodStats?.lastPageNumber ?? null,
  };
  const completePapers =
    manifest?.papers.filter((paper) => paper.complete) ?? [];
  const completedPapers = stats
    ? completePapers.filter((paper) => {
        const paperStats = stats.byPaper[paper.paperId];
        return paperStats !== undefined && paperStats.answered >= paperStats.total;
      }).length
    : 0;
  const methodDone =
    !method.available || method.readPages >= method.totalPages;
  const phase: (typeof PATH_STEPS)[number]["key"] = !methodDone
    ? "method"
    : stats === null || stats.answered < stats.total
      ? "bank"
      : completedPapers < completePapers.length
        ? "paper"
        : "review";

  const errors = useShenlunHubErrors(SHENLUN_ERROR_PAPER_ID);
  const errorQuestions = useMemo(
    () =>
      manifest?.questions
        .filter((question) => question.paperId === SHENLUN_ERROR_PAPER_ID)
        .map(questionMeta) ?? [],
    [manifest],
  );

  const next =
    manifest !== null && stats !== null && methodReady
      ? buildShenlunBankNextAction({ manifest, stats, method })
      : null;

  const header = (
    <header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            申论
          </h1>
          <p className="mt-1 text-sm text-muted">
            江苏 A 类真题题库 + 方法论 · 一站式作答（材料同屏、自动保存、逐点自评）。
          </p>
        </div>
        {manifest ? (
          <div className="flex flex-wrap gap-2 text-[11px] text-muted">
            <span className="rounded-[4px] border border-line px-2 py-1">
              题库{" "}
              <span className="tabular-nums text-ink">
                {manifest.counts.questions}
              </span>{" "}
              题
            </span>
            <span className="rounded-[4px] border border-line px-2 py-1">
              方法{" "}
              <span className="tabular-nums text-ink">
                {methodTutorial?.totalPages ?? 17}
              </span>{" "}
              节
            </span>
            <span className="rounded-[4px] border border-line px-2 py-1">
              整卷{" "}
              <span className="tabular-nums text-ink">
                {manifest.counts.papers}
              </span>{" "}
              套（完整 {manifest.counts.completePapers}）
            </span>
          </div>
        ) : null}
      </div>
    </header>
  );

  if (manifest === null || stats === null) {
    return (
      <div className="space-y-6">
        {header}
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error ?? "题库未构建。"}
                <br />
                在 dashboard/ 下运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px] text-ink">
                  {SHENLUN_BANK_BUILD_COMMAND}
                </code>
                ，然后刷新本页。
              </span>
            }
          />
        </Panel>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {header}

      {next ? (
        <section
          data-shenlun-next
          className="rounded-card border border-accent/30 bg-accent/5 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-accent">下一步</p>
              <p className="mt-0.5 text-sm font-medium text-ink">
                {next.label}
              </p>
              <p className="mt-1 text-xs text-muted">{next.detail}</p>
            </div>
            {next.href ? (
              <Link
                href={next.href}
                prefetch={false}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[6px] bg-accent px-4 text-sm font-medium text-canvas hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                去下一步
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div data-shenlun-kpi="method">
          <KpiCard
            title="方法阅读"
            value={methodReady ? `${method.readPages}` : "—"}
            unit={`/ ${method.totalPages} 节`}
            caption="本机 kg:tutorial:v1:shenlun-fangfa"
          />
        </div>
        <div data-shenlun-kpi="answered">
          <KpiCard
            title="专项作答"
            value={`${stats.answered}`}
            unit={`/ ${stats.total} 题`}
            caption="本机 kg:shenlun:v1 · 当前版本有 attempt"
          />
        </div>
        <div data-shenlun-kpi="papers">
          <KpiCard
            title="整卷完成"
            value={`${completedPapers}`}
            unit={`/ ${completePapers.length} 套`}
            caption="只算 4 题齐全的完整卷"
          />
        </div>
        <div data-shenlun-kpi="weak">
          <KpiCard
            title="待改进"
            value={`${stats.pendingReviewPoints}`}
            unit="条"
            caption="最新一稿 partial + missed 的要点/维度"
          />
        </div>
      </div>

      <section
        data-shenlun-path={phase}
        className="rounded-card border border-line bg-surface px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] text-subtle">学习路径</span>
          {PATH_STEPS.map((step, index) => (
            <span key={step.key} className="inline-flex items-center gap-2">
              <span
                className={cn(
                  "rounded-[4px] border px-2 py-1 text-[11px]",
                  step.key === phase
                    ? "border-accent/40 bg-accent/10 text-accent"
                    : "border-line text-muted",
                )}
              >
                {step.label}
              </span>
              {index < PATH_STEPS.length - 1 ? (
                <span className="text-subtle" aria-hidden>
                  →
                </span>
              ) : null}
            </span>
          ))}
          <span className="ml-auto text-[10px] text-subtle">
            不显示能力评分；方法 → 专项 → 整卷 → 复盘
          </span>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {TYPE_CARDS.map((type) => {
          const typeStats = stats.byType[type];
          return (
            <Link
              key={type}
              href={`/shenlun/bank?type=${encodeURIComponent(type)}`}
              prefetch={false}
              data-shenlun-type={type}
              className="group rounded-card border border-line bg-surface p-4 transition-colors hover:border-accent/40"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-ink">{type}</h2>
                <span className="tabular-nums text-[11px] text-muted">
                  {typeStats.total} 题
                </span>
              </div>
              <p className="mt-2 text-[11px] tabular-nums text-muted">
                已做 {typeStats.answered} · 已复盘 {typeStats.reviewed} ·
                待自评 {typeStats.pending} · 待改进 {typeStats.weak}
              </p>
              <p className="mt-1 text-[10px] text-subtle">
                专项口径，不并入整卷
              </p>
            </Link>
          );
        })}
      </div>

      <section className="rounded-card border border-line bg-surface">
        <details>
          <summary className="cursor-pointer select-none px-4 py-3 text-[11px] text-muted hover:text-ink">
            全部 {stats.total} 题（展开按题作答）
          </summary>
          <div className="border-t border-line px-4 py-1">
            <ShenlunQuestionList
              questions={manifest.questions}
              states={stats.questionStates}
            />
          </div>
        </details>
      </section>

      <Panel
        title="整卷"
        description={`${manifest.papers.length} 个年份 · 完整 ${manifest.counts.completePapers} 套；部分卷如实标注缺题`}
        bodyClassName="px-4 py-1"
        actions={
          <Link
            href="/shenlun/papers"
            prefetch={false}
            className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
          >
            全部整卷
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        }
      >
        <ShenlunPaperList papers={manifest.papers} byPaper={stats.byPaper} />
      </Panel>

      <HubMethodGrid
        tutorial={methodTutorial}
        progress={
          methodTutorial && methodReady
            ? (progressByKey[methodTutorial.tutorialKey] ?? null)
            : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <HubPlanChecklist
          methodAvailable={methodTutorial?.available === true}
          basePath={method.basePath}
        />
        <div className="space-y-3">
          {errors.storageError ? (
            <HubStorageError
              message={errors.storageError}
              onRetry={errors.retrySave}
              onDismiss={errors.dismissError}
            />
          ) : null}
          <HubErrorBook
            errors={errors.value}
            questions={errorQuestions}
            methodAvailable={methodTutorial?.available === true}
          />
        </div>
      </div>

      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex items-start gap-3">
          <ClipboardList
            className="mt-0.5 size-4 shrink-0 text-subtle"
            aria-hidden
          />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">口径与入口</h2>
            <p className="mt-1 text-[11px] leading-5 text-subtle">
              专项与整卷分别聚合、分别上屏；方法阅读只代表打开过，
              不包装成能力比例。旧入口{" "}
              <code className="text-muted">/tutorials/shenlun*</code> 仍可访问。
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link
                href="/shenlun/bank"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[4px] border border-line px-2 py-1 text-[10px] text-muted hover:text-ink"
              >
                <BookOpenText className="size-3" aria-hidden />
                题型专项
              </Link>
              <Link
                href="/shenlun/papers"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[4px] border border-line px-2 py-1 text-[10px] text-muted hover:text-ink"
              >
                <FileText className="size-3" aria-hidden />
                整卷列表
              </Link>
              <Link
                href={method.basePath}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-[4px] border border-line px-2 py-1 text-[10px] text-muted hover:text-ink"
              >
                <Target className="size-3" aria-hidden />
                方法论目录
              </Link>
            </div>
          </div>
        </div>
      </section>

      {!ready ? (
        <p className="text-xs text-subtle">正在读取本机作答记录…</p>
      ) : null}
    </div>
  );
}
