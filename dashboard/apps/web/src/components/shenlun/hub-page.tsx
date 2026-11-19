"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ClipboardList } from "lucide-react";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestQuestion,
  ShenlunBankProvince,
} from "@kg/tutorial";
import { shenlunEssayDrillsByProvince } from "@kg/tutorial/shenlun-essay-drills";
import { getShenlunProvinceGuide } from "@kg/tutorial/shenlun-province-guide";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { NextActionCard } from "@/components/ui/next-action-card";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { HubErrorBook } from "@/components/shenlun-hub/hub-error-book";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { HubPlanSummary } from "@/components/shenlun-hub/hub-plan-summary";
import { HubStorageError } from "@/components/shenlun-hub/storage-controls";
import { useShenlunHubErrors } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { ShenlunProvinceGuideCard } from "@/components/shenlun/province-guide-card";
import { ShenlunProvinceSwitch } from "@/components/shenlun/province-switch";
import { ShenlunBackupPanel } from "@/components/shenlun/shenlun-backup-panel";
import {
  ShenlunProvenancePanel,
  summarizeShenlunProvenance,
} from "@/components/shenlun/shenlun-provenance";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { useShenlunPaperSessions } from "@/components/shenlun/use-shenlun-paper-session";
import { useShenlunTargetPaper } from "@/components/shenlun/use-shenlun-target-paper";
import { useShenlunWorkbenchCatalog } from "@/components/shenlun/use-shenlun-workbench-catalog";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { buildShenlunBankStats } from "@/lib/shenlun-bank-stats";
import {
  buildShenlunBankNextAction,
  resolveShenlunBankPhase,
  type ShenlunBankMethodProgress,
  type ShenlunBankPaperProgress,
} from "@/lib/shenlun-bank-next-action";
import {
  getShenlunPaperSessionCoverage,
} from "@/lib/shenlun-paper-session";
import {
  buildProvinceHref,
  shenlunProvinceDefaultPaperId,
  shenlunProvinceLabel,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";
import { selectShenlunCurrentPaperId } from "@/lib/shenlun-target-paper";
import { buildShenlunMethodProgress } from "@/lib/shenlun-method-progress";
import { summarizeShenlunWorkbenchProgress } from "@/lib/shenlun-workbench-catalog";
import { buildHubMethodSummary } from "@/lib/shenlun-hub-view";
import { filterShenlunHubErrorsByPaper } from "@/lib/shenlun-hub-storage";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import { SHENLUN_ERROR_PAPER_ID } from "@kg/tutorial/shenlun-fangfa/checklists";
import { SHENLUN_GUIDES } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  buildShenlunGuidedCatalog,
  parseShenlunGuidedStore,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedCatalogView,
} from "@/lib/shenlun-guided-learning";
import type {
  ShenlunCatalogQuestionMeta,
  TutorialLearningCatalog,
} from "@/lib/tutorial-learning";
import type { ShenlunTrainingStage } from "@/lib/shenlun-learning";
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

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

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

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function dotClass(stage: ShenlunTrainingStage | undefined): string {
  if (!stage || stage === "not-started") return "border-line bg-surface-2";
  if (stage === "drafting") return "border-warning/50 bg-warning/20";
  if (stage === "reviewing") return "border-accent/50 bg-accent/20";
  if (stage === "ready-to-revise") return "border-negative/50 bg-negative/20";
  if (stage === "reviewed") return "border-positive/50 bg-positive/20";
  return "border-line bg-surface-2";
}

export function ShenlunHubPage({
  manifest,
  error,
  province,
  provinceOptions,
  methodCatalog,
  workbenchModels,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
  methodCatalog: TutorialLearningCatalog | null;
  workbenchModels: readonly {
    questionKey: string;
    paperId: string;
    methodVersion: string;
  }[];
}) {
  const provinceGuide = getShenlunProvinceGuide(province);
  const essayCount = shenlunEssayDrillsByProvince(province).length;
  const { ready, progress } = useShenlunBankProgress();
  const { ready: sessionReady, sessions } = useShenlunPaperSessions();
  const completePaperIds = useMemo(
    () =>
      manifest?.papers
        .filter((paper) => paper.complete)
        .map((paper) => paper.paperId) ?? [],
    [manifest],
  );
  const { ready: targetReady, targetPaperId } = useShenlunTargetPaper({
    province,
    completePaperIds,
  });
  const stats = useMemo(
    () =>
      manifest
        ? buildShenlunBankStats(manifest, progress, sessions)
        : null,
    [manifest, progress, sessions],
  );

  const workbenchProgressState = useShenlunWorkbenchCatalog();
  const provinceWorkbenchModels = useMemo(
    () =>
      workbenchModels.filter((model) =>
        model.paperId.startsWith(province),
      ),
    [province, workbenchModels],
  );
  const workbenchSummary = useMemo(
    () =>
      summarizeShenlunWorkbenchProgress(
        provinceWorkbenchModels,
        workbenchProgressState.store,
      ),
    [provinceWorkbenchModels, workbenchProgressState.store],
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
    review,
  } = useTutorialLearning(filteredMethodCatalog);
  const methodTutorial = filteredMethodCatalog.tutorials[0] ?? null;
  const methodStats = methodTutorial
    ? (statsByKey[methodTutorial.tutorialKey] ?? null)
    : null;
  const methodPageProgress = methodTutorial
    ? (progressByKey[methodTutorial.tutorialKey] ?? null)
    : null;

  const [guided, setGuided] = useState<ShenlunGuidedCatalogView | null>(null);
  const [guidedVersion, setGuidedVersion] = useState(0);

  useEffect(() => {
    const bump = (): void => setGuidedVersion((value) => value + 1);
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_GUIDED_STORAGE_KEY) {
        bump();
      }
    };
    window.addEventListener("focus", bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SHENLUN_GUIDED_STORAGE_KEY);
    } catch {
      raw = null;
    }
    setGuided(buildShenlunGuidedCatalog(parseShenlunGuidedStore(raw), SHENLUN_GUIDES));
  }, [guidedVersion]);

  const methodProgress = useMemo(() => {
    if (!methodReady || !methodTutorial || !methodStats) return null;
    return buildShenlunMethodProgress({
      tutorial: methodTutorial,
      stats: methodStats,
      guided,
      review,
      readPageIds: methodPageProgress
        ? Object.keys(methodPageProgress.pages)
        : undefined,
    });
  }, [
    guided,
    methodPageProgress,
    methodReady,
    methodStats,
    methodTutorial,
    review,
  ]);

  const methodSummary = useMemo(
    () =>
      buildHubMethodSummary({
        tutorial: methodTutorial,
        progress: methodPageProgress,
        method: methodProgress,
        guided,
      }),
    [guided, methodPageProgress, methodProgress, methodTutorial],
  );

  const selfTestPage =
    methodTutorial?.pages
      .map((page) => ({
        page,
        count: page.blocks.filter((block) => block.type === "example-reveal")
          .length,
      }))
      .filter((entry) => entry.count > 0)
      .sort((left, right) => right.count - left.count)[0]?.page ?? null;
  const method: ShenlunBankMethodProgress = {
    available: methodTutorial?.available === true,
    totalPages: methodTutorial?.totalPages ?? 17,
    readPages: methodReady ? (methodStats?.readPages ?? 0) : 0,
    basePath: methodTutorial?.basePath ?? "/shenlun/method",
    defaultPageId: methodTutorial?.defaultPageId ?? "slm-01",
    lastPageId: methodStats?.lastPageId ?? null,
    lastPageNumber: methodStats?.lastPageNumber ?? null,
    ...(methodProgress
      ? {
          selfTest: {
            answered: methodProgress.selfTest.answered,
            total: methodProgress.selfTest.total,
            pageId: selfTestPage?.pageId ?? null,
            pageNumber: selfTestPage?.pageNumber ?? null,
          },
          guided: {
            completed: methodProgress.guided.completed,
            total: methodProgress.guided.total,
            inProgress: methodProgress.guided.inProgress,
            nextPageId: guided?.next?.methodPageId ?? null,
          },
        }
      : {}),
  };

  const completePapers =
    manifest?.papers.filter((paper) => paper.complete) ?? [];
  const activePaperSession =
    Object.values(sessions.active)
      .filter((session) =>
        completePapers.some((paper) => paper.paperId === session.paperId),
      )
      .sort((left, right) => right.startedAt - left.startedAt)[0] ?? null;
  const completedPaperSession =
    Object.values(sessions.completed)
      .filter((session) =>
        completePapers.some((paper) => paper.paperId === session.paperId),
      )
      .sort((left, right) => right.completedAt - left.completedAt)[0] ?? null;
  const currentPaperId =
    sessionReady && targetReady
      ? selectShenlunCurrentPaperId({
          activePaperId: activePaperSession?.paperId ?? null,
          completedPaperId: completedPaperSession?.paperId ?? null,
          targetPaperId,
          context: { province, completePaperIds },
        })
      : null;
  const currentPaper =
    currentPaperId === null
      ? null
      : (completePapers.find((paper) => paper.paperId === currentPaperId) ??
        null);
  const currentQuestions = useMemo(
    () =>
      manifest && currentPaper
        ? manifest.questions
            .filter((question) => question.paperId === currentPaper.paperId)
            .sort((left, right) => left.ordinal - right.ordinal)
        : [],
    [currentPaper, manifest],
  );
  const currentActiveSession = currentPaper
    ? (sessions.active[currentPaper.paperId] ?? null)
    : null;
  const currentCompletedSession = currentPaper
    ? (sessions.completed[currentPaper.paperId] ?? null)
    : null;
  const currentCoverage = useMemo(
    () =>
      currentPaper
        ? getShenlunPaperSessionCoverage({
            sessions,
            paperId: currentPaper.paperId,
            questions: currentQuestions.map((question) => ({
              questionKey: question.questionKey,
              questionHash: question.questionHash,
              rubricVersion: question.rubricVersion,
            })),
            progress,
          })
        : null,
    [currentPaper, currentQuestions, progress, sessions],
  );
  const paperInput: ShenlunBankPaperProgress = {
    activePaperId:
      sessionReady && currentActiveSession ? (currentPaper?.paperId ?? null) : null,
    activeQuestionId:
      currentCoverage?.nextQuestionId ??
      currentActiveSession?.lastQuestionId ??
      null,
    activeCovered: currentCoverage?.covered ?? 0,
    activeTotal: currentCoverage?.total ?? currentQuestions.length,
  };
  const methodDone =
    !method.available || method.readPages >= method.totalPages;

  const errorPaperId =
    province === "jiangsu-a"
      ? SHENLUN_ERROR_PAPER_ID
      : shenlunProvinceDefaultPaperId(province);
  const errorPaper =
    manifest?.papers.find((paper) => paper.paperId === errorPaperId) ?? null;
  const errors = useShenlunHubErrors(errorPaperId);
  const provinceErrors = useMemo(
    () => filterShenlunHubErrorsByPaper(errors.value, errorPaperId),
    [errorPaperId, errors.value],
  );
  const errorQuestions = useMemo(
    () =>
      manifest?.questions
        .filter((question) => question.paperId === errorPaperId)
        .map(questionMeta) ?? [],
    [errorPaperId, manifest],
  );

  const next =
    manifest !== null &&
    stats !== null &&
    methodReady &&
    sessionReady &&
    targetReady
      ? buildShenlunBankNextAction({
          manifest,
          stats,
          method,
          paper: paperInput,
        })
      : null;
  const phase = next
    ? resolveShenlunBankPhase(next.kind)
    : methodDone
      ? "bank"
      : "method";

  const isZero =
    methodReady &&
    ready &&
    sessionReady &&
    stats !== null &&
    methodProgress !== null &&
    stats.answered === 0 &&
    stats.drafting === 0 &&
    stats.pendingReviewPoints === 0 &&
    stats.paperSessions.activeCount === 0 &&
    stats.paperSessions.completedCount === 0 &&
    methodProgress.read.done === 0 &&
    methodProgress.selfTest.answered === 0 &&
    methodProgress.guided.completed === 0 &&
    methodProgress.guided.inProgress === 0 &&
    workbenchSummary.touched === 0;

  const weakTop = useMemo(() => {
    if (!manifest || !stats) return [];
    return manifest.questions
      .map((question) => ({
        question,
        count: stats.questionStates[question.questionKey]?.weakPointIds.length ?? 0,
      }))
      .filter((entry) => entry.count > 0)
      .sort((left, right) => right.count - left.count)
      .slice(0, 3);
  }, [manifest, stats]);

  const header = (
    <PageHeader
      eyebrow="学习 / 申论"
      title="申论"
      description={`${shenlunProvinceLabel(province)} 类真题题库 + 方法论 · 一站式作答（材料同屏、自动保存、逐点自评）。`}
      meta={
        manifest ? (
          <>
            <Link
              href={buildProvinceHref("/shenlun/bank", province)}
              prefetch={false}
              className="tap-control inline-flex items-center text-muted transition-colors hover:text-ink"
            >
              题库 {manifest.counts.questions} 题
            </Link>
            <Link
              href={method.basePath}
              prefetch={false}
              className="tap-control inline-flex items-center text-muted transition-colors hover:text-ink"
            >
              方法 {methodTutorial?.totalPages ?? 17} 节
            </Link>
            {workbenchSummary.total > 0 ? (
              <Link
                href="/shenlun/workbench"
                prefetch={false}
                data-shenlun-workbench-link
                data-shenlun-workbench-ready={
                  workbenchProgressState.ready ? "true" : "false"
                }
                data-shenlun-workbench-touched={workbenchSummary.touched}
                title="小题方法工作台：按五阶段练习，只计完成，不计分"
                className="tap-control inline-flex items-center text-muted transition-colors hover:text-ink"
              >
                工作台 {workbenchSummary.completed}/{workbenchSummary.total}
              </Link>
            ) : null}
            <Link
              href={buildProvinceHref("/shenlun/papers", province)}
              prefetch={false}
              className="tap-control inline-flex items-center text-muted transition-colors hover:text-ink"
            >
              整卷 {manifest.papers.length} 年（{manifest.counts.completePapers} 套完整 +{" "}
              {manifest.counts.partialPapers} 份部分卷）
            </Link>
          </>
        ) : null
      }
    />
  );

  if (manifest === null || stats === null) {
    return (
      <div className="space-y-6">
        {header}
        <ShenlunProvinceSwitch province={province} options={provinceOptions} />
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error ?? "题库未构建。"}
                <br />
                在 dashboard/ 下运行{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 text-xs text-ink">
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

  const defaultPaperId = shenlunProvinceDefaultPaperId(province);
  const defaultPaper =
    manifest.papers.find((paper) => paper.paperId === defaultPaperId) ?? null;
  const provinceProvenance = manifest.provenance?.[province] ?? null;

  return (
    <div className={isZero ? "space-y-3" : "space-y-4"}>
      {header}
      <ShenlunProvinceSwitch province={province} options={provinceOptions} />

      {provinceProvenance ? (
        <div data-shenlun-provenance className="space-y-2">
          <p className="text-2xs leading-5 text-subtle">
            内容口径：{summarizeShenlunProvenance(provinceProvenance)}
          </p>
          <ShenlunProvenancePanel provenance={provinceProvenance} compact />
        </div>
      ) : null}

      {!(sessionReady && targetReady) ? (
        <section
          data-shenlun-session-loading
          className="rounded-card border border-line bg-surface px-4 py-3 text-2xs text-subtle"
        >
          正在读取整卷会话与目标卷…
        </section>
      ) : null}

      {next ? (
        <div
          data-shenlun-next
          data-shenlun-zero={isZero ? "true" : undefined}
        >
          <NextActionCard
            eyebrow={isZero ? undefined : "下一步"}
            title={next.label}
            detail={next.detail}
            meta={
              <>
                <span>{shenlunProvinceLabel(province)}</span>
                <span>题库 {manifest.counts.questions} 题</span>
                <span>方法 {methodTutorial?.totalPages ?? 17} 节</span>
              </>
            }
            href={next.href}
            cta="去下一步"
            secondary={
              isZero ? (
                <>
                  <ButtonLink
                    href={`/shenlun/q/${defaultPaperId}/q1`}
                    prefetch={false}
                    variant="secondary"
                    size="sm"
                  >
                    想直接练：{defaultPaper?.year ?? ""}{" "}
                    {shenlunProvinceLabel(province)} 第一题
                  </ButtonLink>
                  <ButtonLink
                    href={`/shenlun/papers/${defaultPaperId}`}
                    prefetch={false}
                    variant="ghost"
                    size="sm"
                  >
                    已有目标卷：开始整卷
                  </ButtonLink>
                </>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {sessionReady && targetReady && !isZero ? (
        <section
          data-shenlun-compact-progress
          className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-4"
        >
          <div className="bg-surface px-4 py-3">
            <p className="catalog-no">METHOD / 方法阅读</p>
            <p data-shenlun-kpi="method" className="mt-1 text-lg font-semibold num text-ink">
              {methodProgress?.read.done ?? method.readPages} /{" "}
              {methodProgress?.read.total ?? method.totalPages} 节
            </p>
          </div>
          <div className="bg-surface px-4 py-3">
            <p className="catalog-no">COVER / 题型覆盖</p>
            <p data-shenlun-kpi="answered" className="mt-1 text-lg font-semibold num text-ink">
              {stats.answered} / {stats.total} 题
            </p>
          </div>
          <div className="bg-surface px-4 py-3">
            <p className="catalog-no">PAPER / 整卷会话完成</p>
            <p
              data-shenlun-kpi="papers"
              className="mt-1 text-lg font-semibold num text-ink"
              title={`整卷会话完成（${completePapers.length} 套完整卷）`}
            >
              {stats.paperSessions.completedCount} / {completePapers.length} 套
            </p>
          </div>
          <div className="bg-surface px-4 py-3">
            <p className="catalog-no">WEAK / 待改进</p>
            <p data-shenlun-kpi="weak" className="mt-1 text-lg font-semibold num text-ink">
              {stats.pendingReviewPoints} 条
            </p>
          </div>
        </section>
      ) : null}

      <section
        data-shenlun-path={phase}
        className="rounded-card border border-line bg-surface px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="catalog-no">学习路径</span>
          {PATH_STEPS.map((step, index) => (
            <span key={step.key} className="inline-flex items-center gap-2">
              <span
                aria-current={step.key === phase ? "step" : undefined}
                className={cn(
                  "text-2xs",
                  step.key === phase
                    ? "font-medium text-mark"
                    : "text-muted",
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
          <span className="ml-auto text-2xs text-subtle">
            专项 / 整卷是并行轨道；整卷按会话计
          </span>
        </div>
      </section>

      {provinceGuide ? <ShenlunProvinceGuideCard guide={provinceGuide} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TYPE_CARDS.map((type, index) => {
          const typeStats = stats.byType[type];
          const percent =
            typeStats.total > 0
              ? Math.min(
                  100,
                  Math.round((typeStats.answered / typeStats.total) * 100),
                )
              : 0;
          return (
            <Link
              key={type}
              href={buildProvinceHref("/shenlun/bank", province, { type })}
              prefetch={false}
              data-shenlun-type={type}
              className="group flex flex-col rounded-card border border-line bg-surface p-4 transition-colors hover:border-mark/40"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="catalog-no">
                    题型 {String(index + 1).padStart(2, "0")}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-ink">
                    {type}
                  </h2>
                </div>
                <span className="num text-2xs text-muted">
                  {typeStats.total} 题
                </span>
              </div>
              <Progress
                value={percent}
                label={`${type} 覆盖率`}
                className="mt-3"
              />
              <p className="mt-2 text-2xs num text-muted">
                覆盖 {typeStats.answered}/{typeStats.total} · 待自评{" "}
                {typeStats.pending} · 待改进 {typeStats.weak}
              </p>
              <p className="mt-auto pt-1 text-2xs text-subtle">
                题型覆盖（整卷题也计入）
              </p>
            </Link>
          );
        })}
      </div>

      <section
        data-shenlun-essay-entry
        className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4"
      >
        <div className="min-w-0">
          <p className="catalog-no">ESSAY / 大作文专项</p>
          <p className="mt-1 text-xs leading-5 text-muted">
            {essayCount} 道{shenlunProvinceLabel(province)} 真题 · 先拆题、填模板，再上手写；
            {province === "jiangsu-a" ? "另附可搜索句库。" : "句库两省共用。"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink
            href={buildProvinceHref("/shenlun/essay/train", province)}
            prefetch={false}
            variant="secondary"
            size="sm"
          >
            方法训练
            <ArrowRight className="size-3" aria-hidden />
          </ButtonLink>
          <ButtonLink
            href={buildProvinceHref("/shenlun/essay", province)}
            prefetch={false}
            variant="ghost"
            size="sm"
          >
            练提纲
          </ButtonLink>
          <ButtonLink
            href={buildProvinceHref("/shenlun/template", province)}
            prefetch={false}
            variant="ghost"
            size="sm"
          >
            模板工坊
          </ButtonLink>
          <ButtonLink
            href="/shenlun/sentences"
            prefetch={false}
            variant="ghost"
            size="sm"
          >
            查句库
          </ButtonLink>
        </div>
      </section>

      {currentPaper ? (
        <section
          data-shenlun-current-paper
          data-shenlun-paper-id={currentPaper.paperId}
          className="rounded-card border border-line bg-surface p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
            <div className="min-w-0">
              <p className="catalog-no text-accent">当前整卷</p>
              <h2 className="mt-0.5 text-sm font-semibold text-ink">
                {currentPaper.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                本卷题目覆盖{" "}
                <span className="num text-ink">
                  {stats.byPaper[currentPaper.paperId]?.answered ?? 0}/
                  {currentQuestions.length}
                </span>
                {" · "}
                {currentActiveSession && currentCoverage
                  ? `本次会话覆盖 ${currentCoverage.covered}/${currentCoverage.total}`
                  : currentCompletedSession
                    ? "整卷会话已完成"
                    : "本次会话未开始"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentActiveSession ? (
                <Link
                  href={`/shenlun/papers/${currentPaper.paperId}`}
                  prefetch={false}
                  data-shenlun-paper-cta="continue"
                  className="tap-control inline-flex min-h-9 items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-3 text-2xs font-medium text-accent hover:bg-accent/15"
                >
                  继续整卷
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              ) : currentCompletedSession ? (
                <Link
                  href={`/shenlun/papers/${currentPaper.paperId}#shenlun-paper-review`}
                  prefetch={false}
                  data-shenlun-paper-cta="review"
                  className="tap-control inline-flex min-h-9 items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-3 text-2xs font-medium text-accent hover:bg-accent/15"
                >
                  看题目进度
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              ) : (
                <Link
                  href={`/shenlun/papers/${currentPaper.paperId}`}
                  prefetch={false}
                  data-shenlun-paper-cta="start"
                  className="tap-control inline-flex min-h-9 items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-3 text-2xs font-medium text-accent hover:bg-accent/15"
                >
                  开始整卷
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              )}
              <Link
                href={buildProvinceHref("/shenlun/papers", province)}
                prefetch={false}
                className="tap-control inline-flex items-center text-2xs text-muted underline decoration-line underline-offset-4 hover:text-ink"
              >
                全部整卷
              </Link>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {currentQuestions.map((question) => {
              const questionId = question.questionKey.split("/")[1] ?? "";
              const state = stats.questionStates[question.questionKey];
              return (
                <Link
                  key={question.questionKey}
                  href={`/shenlun/q/${question.paperId}/${questionId}${
                    currentActiveSession ? "?from=paper" : ""
                  }`}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-[2px] border border-line bg-surface-2 px-2.5 text-xs text-muted transition-colors hover:text-ink"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 rounded-full border",
                      dotClass(state?.stage),
                    )}
                  />
                  第{ordinalLabel(question.ordinal)}题
                  <span className="text-2xs text-subtle">
                    {question.questionType}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : !(sessionReady && targetReady) ? (
        <section
          data-shenlun-current-paper-loading
          className="rounded-card border border-line bg-surface p-4 text-2xs text-subtle"
        >
          正在读取当前整卷…
        </section>
      ) : null}

      {province !== "jiangsu-a" ? (
        <p
          data-shenlun-method-shared
          className="rounded-card border border-line bg-surface px-4 py-3 text-2xs leading-5 text-muted"
        >
          方法论两省共用，真题带做示例为江苏卷；阅读、自测、带做继续使用原有存储，不复制第二套教程。
        </p>
      ) : null}

      <HubMethodGrid
        tutorial={methodTutorial}
        progress={methodPageProgress}
        guidedByPageId={guided?.byPageId}
        mode="summary"
        summary={methodSummary}
      />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <section
          data-hub-weak-summary
          className="rounded-card border border-line bg-surface p-5"
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-sm font-semibold text-ink">待改进 Top 3</h2>
            <span className="text-2xs num text-muted">
              {stats.pendingReviewPoints} 条
            </span>
          </div>
          {weakTop.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {weakTop.map(({ question, count }) => {
                const questionId = question.questionKey.split("/")[1] ?? "";
                return (
                  <li key={question.questionKey}>
                    <Link
                      href={`/shenlun/q/${question.paperId}/${questionId}`}
                      prefetch={false}
                      className="flex min-h-10 items-center justify-between gap-2 rounded-[2px] border border-line bg-surface-2/50 px-2 py-1.5 text-xs text-muted hover:text-ink"
                    >
                      <span className="min-w-0 truncate">
                        {question.year} · 第{ordinalLabel(question.ordinal)}题 ·{" "}
                        {question.questionType}
                      </span>
                      <span className="shrink-0 num text-negative">
                        {count} 条
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-2xs leading-5 text-subtle">
              暂无待改进。完成一次逐项自评后，这里只显示最新一稿的
              partial / missed。
            </p>
          )}
          <Link
            href={buildProvinceHref("/shenlun/bank", province)}
            prefetch={false}
            className="tap-control mt-2 inline-flex text-2xs text-accent underline decoration-line underline-offset-4 hover:text-ink"
          >
            去题库逐题复盘
          </Link>
        </section>

        {province === "jiangsu-a" ? (
          <HubPlanSummary basePath={method.basePath} />
        ) : (
          <section
            data-hub-plan-pending
            className="rounded-card border border-line bg-surface p-4"
          >
            <h2 className="text-sm font-semibold text-ink">4 周计划</h2>
            <p className="mt-2 text-xs text-muted">浙江 4 周计划待补。</p>
            <p className="mt-1 text-2xs leading-5 text-subtle">
              当前不渲染江苏计划，也不会把江苏第 4 周链接映射到浙江卷；
              方法论阅读与带做进度仍与江苏共用。
            </p>
          </section>
        )}

        <div className="space-y-4">
          {errors.storageError ? (
            <HubStorageError
              message={errors.storageError}
              onRetry={errors.retrySave}
              onDismiss={errors.dismissError}
            />
          ) : null}
          <HubErrorBook
            errors={provinceErrors}
            questions={errorQuestions}
            methodAvailable={methodTutorial?.available === true}
            limit={3}
            compact
            paperYear={errorPaper?.year ?? 2025}
            paperLabel={shenlunProvinceLabel(province)}
            totalQuestions={errorPaper?.questionKeys.length ?? 0}
            errorCodeRange={province === "jiangsu-a" ? "A–H" : null}
            entryAvailable={province === "jiangsu-a"}
          />
        </div>
      </div>

      {isZero ? (
        <details
          data-shenlun-backup-panel
          className="rounded-card border border-line bg-surface px-3 py-2"
        >
          <summary className="cursor-pointer select-none text-2xs text-muted hover:text-ink">
            本机数据备份 / 导入导出
          </summary>
          <div className="mt-2">
            <ShenlunBackupPanel compact />
          </div>
        </details>
      ) : (
        <ShenlunBackupPanel compact />
      )}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-2xs text-subtle">
        <ClipboardList className="size-3.5" aria-hidden />
        <Link
          href={buildProvinceHref("/shenlun/bank", province)}
          prefetch={false}
          className="tap-control inline-flex items-center hover:text-ink"
        >
          题型题库 {manifest.counts.questions} 题
        </Link>
        <Link
          href={buildProvinceHref("/shenlun/papers", province)}
          prefetch={false}
          className="tap-control inline-flex items-center hover:text-ink"
        >
          整卷 {manifest.papers.length} 个年份 · {manifest.counts.completePapers} 套完整 +{" "}
          {manifest.counts.partialPapers} 份部分卷
        </Link>
        <Link
          href={method.basePath}
          prefetch={false}
          className="tap-control inline-flex items-center hover:text-ink"
        >
          方法论 {methodTutorial?.totalPages ?? 17} 节
        </Link>
        <span className="ml-auto">
          阅读只代表打开过，不包装成能力比例
        </span>
      </footer>

      {!ready ? (
        <p className="text-xs text-subtle">正在读取本机作答记录…</p>
      ) : null}
    </div>
  );
}
