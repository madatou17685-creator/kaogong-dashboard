"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type {
  ShenlunBankManifest,
  ShenlunBankProvince,
} from "@kg/tutorial";
import { shenlunEssayDrillsByProvince } from "@kg/tutorial/shenlun-essay-drills";
import { getShenlunProvinceGuide } from "@kg/tutorial/shenlun-province-guide";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { NextActionCard } from "@/components/ui/next-action-card";
import { Progress } from "@/components/ui/progress";
import { SectionHeader } from "@/components/ui/section";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import {
  useShenlunHubErrors,
  useShenlunHubPlan,
} from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { ShenlunProvinceGuideCard } from "@/components/shenlun/province-guide-card";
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
import { buildShenlunBankStats, SHENLUN_BANK_QUESTION_TYPES } from "@/lib/shenlun-bank-stats";
import { buildShenlunDailyPlan } from "@/lib/shenlun-daily-plan";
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
import { buildHubMethodSummary, buildHubPlanView } from "@/lib/shenlun-hub-view";
import { summarizeShenlunWorkbenchProgress } from "@/lib/shenlun-workbench-catalog";
import { filterShenlunHubErrorsByPaper } from "@/lib/shenlun-hub-storage";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  SHENLUN_ERROR_PAPER_ID,
  SHENLUN_PLAN_WEEKS,
} from "@kg/tutorial/shenlun-fangfa/checklists";
import { SHENLUN_GUIDES } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  buildShenlunGuidedCatalog,
  parseShenlunGuidedStore,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedCatalogView,
} from "@/lib/shenlun-guided-learning";
import type { TutorialLearningCatalog } from "@/lib/tutorial-learning";
import type { ShenlunTrainingStage } from "@/lib/shenlun-learning";
import { cn } from "@/lib/cn";

const PATH_STEPS = [
  { key: "method", label: "方法", path: "/shenlun/method" },
  { key: "bank", label: "专项", path: "/shenlun/bank" },
  { key: "paper", label: "整卷", path: "/shenlun/papers" },
  { key: "review", label: "复盘", path: "/shenlun/review" },
] as const;

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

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
  const errors = useShenlunHubErrors(errorPaperId);
  const provinceErrors = useMemo(
    () => filterShenlunHubErrorsByPaper(errors.value, errorPaperId),
    [errorPaperId, errors.value],
  );
  const errorCount = Object.keys(provinceErrors.entries).length;
  const plan = useShenlunHubPlan();
  const planView = plan.ready
    ? buildHubPlanView(SHENLUN_PLAN_WEEKS, plan.value)
    : null;
  const currentPlanWeek =
    planView?.weeks.find((week) => week.completed < week.total) ??
    planView?.weeks.at(-1) ??
    null;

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
          targetPaperId: targetReady ? targetPaperId : null,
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

  const homeDescription = `${shenlunProvinceLabel(province)} 类真题题库 + 方法论 · 材料同屏、自动保存；两省分开统计，不混算。`;
  const homeCatalog = manifest ? (
    <>
      <span>{shenlunProvinceLabel(province)}</span>
      <span>
        题库 <b className="text-ink">{manifest.counts.questions}</b> 题
      </span>
      <span>
        方法 <b className="text-ink">{methodTutorial?.totalPages ?? 17}</b> 节
      </span>
      <span>
        整卷 <b className="text-ink">{manifest.papers.length}</b> 年（
        <b className="text-ink">{manifest.counts.completePapers}</b> 套完整 +{" "}
        <b className="text-ink">{manifest.counts.partialPapers}</b> 份部分卷）
      </span>
    </>
  ) : null;

  if (manifest === null || stats === null) {
    return (
      <ShenlunPage
        active="home"
        province={province}
        provinceOptions={provinceOptions}
        eyebrow="学习 / 申论"
        title="申论"
        description={homeDescription}
      >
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
      </ShenlunPage>
    );
  }

  const defaultPaperId = shenlunProvinceDefaultPaperId(province);
  const defaultPaper =
    manifest.papers.find((paper) => paper.paperId === defaultPaperId) ?? null;
  const provinceProvenance = manifest.provenance?.[province] ?? null;
  const methodProvinceSuffix =
    province === "jiangsu-a" ? "" : `?province=${province}`;
  const typeEntries = SHENLUN_BANK_QUESTION_TYPES.map((type) => ({
    type,
    stats: stats.byType[type],
  }))
    .filter((entry) => entry.stats.total > 0)
    .map((entry, index) => ({ ...entry, ordinal: index + 1 }));
  const focusType =
    SHENLUN_BANK_QUESTION_TYPES.find((type) =>
      currentPlanWeek?.title.includes(type),
    ) ?? null;
  const methodNextPage = methodSummary?.nextUnread ?? null;
  const dailySecond =
    !isZero && next
      ? buildShenlunDailyPlan({
          nextKind: next.kind,
          manifest,
          stats,
          methodNext: methodNextPage,
          methodHref: methodNextPage
            ? `${method.basePath}/${methodNextPage.pageId}${methodProvinceSuffix}`
            : `${method.basePath}${methodProvinceSuffix}`,
          focusType,
        })
      : null;

  return (
    <ShenlunPage
      active="home"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论"
      title="申论"
      description={homeDescription}
      catalog={homeCatalog}
    >
      {!(ready && sessionReady && targetReady) ? (
        <p data-shenlun-session-loading className="text-2xs text-subtle">
          正在读取本机进度…
        </p>
      ) : null}

      {next ? (
        <div
          data-shenlun-next
          data-shenlun-zero={isZero ? "true" : undefined}
        >
          <NextActionCard
            index="01"
            eyebrow={isZero ? undefined : "下一步"}
            title={next.label}
            detail={next.detail}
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
              ) : dailySecond ? (
                <span data-shenlun-daily-second={dailySecond.kind}>
                  <ButtonLink
                    href={dailySecond.href}
                    prefetch={false}
                    variant="ghost"
                    size="sm"
                  >
                    {dailySecond.label}
                  </ButtonLink>
                </span>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {sessionReady && targetReady && !isZero ? (
        <div data-shenlun-compact-progress>
          <StatRibbon label="申论真实进度" columns={4}>
            <div className="flex">
              <Stat
                className="h-full w-full"
                label="方法阅读"
                value={
                  <span data-shenlun-kpi="method">
                    {methodProgress?.read.done ?? method.readPages} /{" "}
                    {methodProgress?.read.total ?? method.totalPages}
                    <span className="text-sm font-normal text-muted"> 节</span>
                  </span>
                }
                note="已读 = 打开至 85% 并短暂停留"
              />
            </div>
            <div className="flex">
              <Stat
                className="h-full w-full"
                label="题型覆盖"
                value={
                  <span data-shenlun-kpi="answered">
                    {stats.answered} / {stats.total}
                    <span className="text-sm font-normal text-muted"> 题</span>
                  </span>
                }
                note="专项 + 整卷题都计入"
              />
            </div>
            <div className="flex">
              <Stat
                className="h-full w-full"
                label="整卷会话完成"
                value={
                  <span data-shenlun-kpi="papers">
                    {stats.paperSessions.completedCount} /{" "}
                    {completePapers.length}
                    <span className="text-sm font-normal text-muted"> 套</span>
                  </span>
                }
                note="只计完整卷"
              />
            </div>
            <div className="flex">
              <Stat
                className="h-full w-full"
                label="待改进"
                value={
                  <span data-shenlun-kpi="weak">
                    {stats.pendingReviewPoints}
                    <span className="text-sm font-normal text-muted"> 条</span>
                  </span>
                }
                note="最新一稿的 partial / missed 要点"
              />
            </div>
          </StatRibbon>
        </div>
      ) : null}

      <div data-shenlun-path={phase}>
        <SectionHeader
          eyebrow="学习路径"
          title={
            <span className="flex flex-wrap items-center gap-2">
              {PATH_STEPS.map((step, index) => (
                <span
                  key={step.key}
                  className="inline-flex items-center gap-2"
                >
                  <Link
                    href={buildProvinceHref(step.path, province)}
                    prefetch={false}
                    aria-current={step.key === phase ? "step" : undefined}
                    data-shenlun-path-step={step.key}
                    className="tap-control inline-flex items-center"
                  >
                    <Badge tone={step.key === phase ? "mark" : "neutral"}>
                      {step.label}
                    </Badge>
                  </Link>
                  {index < PATH_STEPS.length - 1 ? (
                    <span className="text-subtle" aria-hidden>
                      →
                    </span>
                  ) : null}
                </span>
              ))}
            </span>
          }
          description="专项 / 整卷是并行轨道；整卷按会话计。"
        />
      </div>

      {provinceGuide ? <ShenlunProvinceGuideCard guide={provinceGuide} /> : null}

      <HubMethodGrid
        tutorial={methodTutorial}
        progress={methodPageProgress}
        guidedByPageId={guided?.byPageId}
        mode="summary"
        summary={methodSummary}
        provinceSuffix={methodProvinceSuffix}
      />

      {workbenchSummary.total > 0 ? (
        <section
          data-shenlun-workbench-entry
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">小题方法工作台</p>
            <p className="mt-0.5 text-2xs leading-5 text-subtle">
              审题 → 找点 → 归并 → 成句 → 复盘；只计完成，不计分。
            </p>
          </div>
          <Link
            href={buildProvinceHref("/shenlun/workbench", province)}
            prefetch={false}
            data-shenlun-workbench-link
            data-shenlun-workbench-ready={
              workbenchProgressState.ready ? "true" : "false"
            }
            data-shenlun-workbench-touched={workbenchSummary.touched}
            className="tap-control inline-flex min-h-10 items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15"
          >
            工作台 {workbenchSummary.completed}/{workbenchSummary.total}
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </section>
      ) : null}

      {province !== "jiangsu-a" ? (
        <p
          data-shenlun-method-shared
          className="text-2xs leading-5 text-subtle"
        >
          方法论两省共用；真题带做示例为江苏卷，阅读 / 自测 / 带做继续使用原有存储。
        </p>
      ) : null}

      <Panel
        eyebrow="题型专项"
        title="题型目录"
        description="覆盖只算当前版本有作答的题；题型覆盖（整卷题也计入），待改进只看最新一稿。"
        bodyClassName="p-0"
      >
        <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-4">
          {typeEntries.map(({ type, ordinal, stats: typeStats }) => {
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
                className="group flex min-w-0 flex-col gap-2 bg-surface p-4 transition-colors hover:bg-surface-2/40"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="catalog-no">
                    题型 {String(ordinal).padStart(2, "0")}
                  </span>
                  <span className="num text-2xs text-muted">
                    {typeStats.total} 题
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">{type}</h3>
                  <ArrowRight
                    className="size-3.5 text-subtle transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </div>
                <Progress value={percent} label={`${type} 覆盖率`} />
                <p className="text-2xs num text-muted">
                  覆盖 {typeStats.answered}/{typeStats.total} · 待自评{" "}
                  {typeStats.pending} · 待改进 {typeStats.weak}
                </p>
              </Link>
            );
          })}
        </div>
      </Panel>

      <div data-shenlun-essay-entry className="space-y-3">
        <SectionHeader
          eyebrow="大作文专项"
          title={`${essayCount} 道${shenlunProvinceLabel(province)} 真题`}
          description={
            province === "jiangsu-a"
              ? "先拆题、填模板，再上手写；另附可搜索句库。"
              : "先拆题、填模板，再上手写；句库两省共用。"
          }
        />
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
      </div>

      {currentPaper ? (
        <div
          data-shenlun-current-paper
          data-shenlun-paper-id={currentPaper.paperId}
        >
          <Panel
            eyebrow="当前整卷"
            title={currentPaper.title}
            headerClassName="px-5 py-3"
            bodyClassName="px-5 py-3"
            description={
              <>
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
              </>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {currentActiveSession ? (
                  <Link
                    href={`/shenlun/papers/${currentPaper.paperId}`}
                    prefetch={false}
                    data-shenlun-paper-cta="continue"
                    className={buttonStyles({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    继续整卷
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                ) : currentCompletedSession ? (
                  <Link
                    href={`/shenlun/papers/${currentPaper.paperId}#shenlun-paper-review`}
                    prefetch={false}
                    data-shenlun-paper-cta="review"
                    className={buttonStyles({
                      variant: "secondary",
                      size: "sm",
                    })}
                  >
                    看题目进度
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                ) : (
                  <Link
                    href={`/shenlun/papers/${currentPaper.paperId}`}
                    prefetch={false}
                    data-shenlun-paper-cta="start"
                    className={buttonStyles({
                      variant: "secondary",
                      size: "sm",
                    })}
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
            }
          >
            <div className="flex flex-wrap gap-2">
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
          </Panel>
        </div>
      ) : !(sessionReady && targetReady) ? (
        <p
          data-shenlun-current-paper-loading
          className="text-2xs text-subtle"
        >
          正在读取当前整卷…
        </p>
      ) : null}

      <Panel
        eyebrow="复盘"
        title="复盘与计划"
        description="待改进只看最新一稿；错题本是本机人工记录，不进入待改进统计。"
        actions={
          <ButtonLink
            href={buildProvinceHref("/shenlun/review", province)}
            prefetch={false}
            variant="secondary"
            size="sm"
          >
            去复盘
            <ArrowRight className="size-3" aria-hidden />
          </ButtonLink>
        }
      >
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
          <span>
            待改进{" "}
            <b className="num text-ink">{stats.pendingReviewPoints}</b> 条
          </span>
          <span>
            待自评{" "}
            <b className="num text-ink">{stats.unreviewedPointCount}</b> 条
          </span>
          <span>
            错题本 <b className="num text-ink">{errorCount}</b> 条
          </span>
          {province === "jiangsu-a" ? (
            <span>
              本周计划{" "}
              <b className="num text-ink">
                {currentPlanWeek
                  ? `${currentPlanWeek.completed}/${currentPlanWeek.total}`
                  : "—"}
              </b>
            </span>
          ) : (
            <span data-hub-plan-pending className="text-subtle">
              浙江 4 周计划待补
            </span>
          )}
        </div>
      </Panel>

      <details className="border-t border-line pt-4">
        <summary className="flex cursor-pointer select-none flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted hover:text-ink">
          <span className="catalog-no">工具</span>
          <span className="font-medium text-ink">本机数据与内容来源</span>
          <span className="text-2xs text-subtle">
            导出 / 导入备份 · 内容口径
          </span>
        </summary>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          <ShenlunBackupPanel compact />
          <div data-shenlun-provenance className="space-y-2">
            {provinceProvenance ? (
              <>
                <p className="text-2xs leading-5 text-subtle">
                  内容口径：{summarizeShenlunProvenance(provinceProvenance)}
                </p>
                <ShenlunProvenancePanel
                  provenance={provinceProvenance}
                  compact
                />
              </>
            ) : null}
          </div>
        </div>
      </details>

      <footer className="border-t border-line pt-4 text-2xs text-subtle">
        阅读只代表打开过，不包装成能力比例。
      </footer>
    </ShenlunPage>
  );
}
