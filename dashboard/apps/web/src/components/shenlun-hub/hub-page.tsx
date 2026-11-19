"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ClipboardList,
  Target,
} from "lucide-react";
import { EmptyState } from "@/components/states";
import { HubErrorBook } from "@/components/shenlun-hub/hub-error-book";
import { HubMethodGrid } from "@/components/shenlun-hub/hub-method-grid";
import { HubNextAction } from "@/components/shenlun-hub/hub-next-action";
import { HubPaperOutline } from "@/components/shenlun-hub/hub-paper-outline";
import { HubPlanChecklist } from "@/components/shenlun-hub/hub-plan-checklist";
import { HubStats } from "@/components/shenlun-hub/hub-stats";
import { HubStorageError } from "@/components/shenlun-hub/storage-controls";
import { useShenlunHubErrors, useShenlunHubPlan } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { filterShenlunHubErrorsByPaper } from "@/lib/shenlun-hub-storage";
import { useShenlunProgressSnapshot } from "@/components/tutorial/use-shenlun-progress";
import { useTutorialLearning } from "@/components/tutorial/use-tutorial-learning";
import { buildShenlunHubSummary } from "@/lib/shenlun-hub-next-action";
import { SHENLUN_ERROR_PAPER_ID } from "@kg/tutorial/shenlun-fangfa/checklists";
import type { TutorialLearningCatalog } from "@/lib/tutorial-learning";

function SkeletonLine({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block animate-pulse rounded-md bg-surface-2 ${className}`}
    />
  );
}

function HubSkeleton() {
  return (
    <>
      <section className="rounded-card border border-line bg-surface p-5">
        <SkeletonLine className="h-3 w-24" />
        <SkeletonLine className="mt-3 h-5 w-56" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="rounded-lg border border-line bg-surface-2 px-3 py-2"
            >
              <SkeletonLine className="h-2.5 w-14" />
              <SkeletonLine className="mt-2 h-4 w-20" />
            </div>
          ))}
        </div>
      </section>
      {Array.from({ length: 4 }, (_, index) => (
        <section
          key={index}
          className="rounded-card border border-line bg-surface p-5"
        >
          <SkeletonLine className="h-3 w-20" />
          <SkeletonLine className="mt-3 h-4 w-48" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <SkeletonLine className="h-12 w-full" />
            <SkeletonLine className="h-12 w-full" />
          </div>
        </section>
      ))}
    </>
  );
}

/**
 * 申论学习中心（M19.6）
 *
 * 统计、下一步、方法网格、21 页大纲、4 周计划、错题本全部读同一套本机数据；
 * 不显示 mock、正确率、预测分或掌握度。
 */
export function ShenlunHubPage({
  catalog,
}: {
  catalog: TutorialLearningCatalog;
}) {
  const { ready, statsByKey, progressByKey } = useTutorialLearning(catalog);
  const snapshot = useShenlunProgressSnapshot();

  const shenlunTutorial =
    catalog.tutorials.find((tutorial) => tutorial.tutorialKey === "shenlun") ??
    null;
  const methodTutorial =
    catalog.tutorials.find(
      (tutorial) => tutorial.tutorialKey === "shenlun-fangfa",
    ) ?? null;
  const methodTutorialStats = methodTutorial
    ? (statsByKey[methodTutorial.tutorialKey] ?? null)
    : null;
  const paperId =
    shenlunTutorial?.shenlunCounts?.paperId ?? SHENLUN_ERROR_PAPER_ID;
  const errors = useShenlunHubErrors(paperId);
  const plan = useShenlunHubPlan();

  const summary = buildShenlunHubSummary({
    shenlunTutorial,
    methodTutorial,
    methodTutorialStats,
    shenlunProgress: snapshot.progress,
  });
  const hasAnyContent =
    shenlunTutorial?.available === true || methodTutorial?.available === true;
  const loading = !ready || !snapshot.ready || !errors.ready || !plan.ready;

  return (
    <div className="space-y-5" data-hub-page>
      <header className="space-y-2">
        <Link
          href="/tutorials"
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          教程列表
        </Link>
        <div>
          <p className="text-xs tracking-wide text-accent">学习中心</p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            申论学习中心
          </h1>
          <p className="mt-1 text-xs leading-5 text-muted">
            方法 · 真题 · 闭环。阅读、作答、复盘、错题与计划都只保存在本机浏览器；
            不计算正确率或预测分，也不把自测答对包装成申论能力。
          </p>
        </div>
      </header>

      {loading ? (
        <HubSkeleton />
      ) : !hasAnyContent ? (
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            icon={<BookOpen className="size-6" aria-hidden />}
            title="申论内容还没有导入"
            description={
              <span>
                先运行{" "}
                <code className="text-muted">
                  npm run tutorial:build:shenlun-fangfa
                </code>{" "}
                与{" "}
                <code className="text-muted">
                  npm run tutorial:build:shenlun
                </code>{" "}
                构建内容；库为空不显示假数字。
              </span>
            }
          />
        </section>
      ) : (
        <>
          <section className="rounded-card border border-line bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs tracking-wide text-subtle">
                  本机进度总览
                </p>
                <h2 className="mt-1 text-base font-semibold text-ink">
                  方法阅读 · 真题作答 · 复盘与待改进
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-2xs text-subtle">
                <Target className="size-3" aria-hidden />
                只统计当前版本
              </span>
            </div>
            {snapshot.error ? (
              <p
                role="alert"
                className="mt-4 rounded-md border border-negative/40 bg-negative/10 px-2 py-2 text-xs leading-5 text-negative"
              >
                {snapshot.error}
              </p>
            ) : null}
            {errors.storageError ? (
              <HubStorageError
                message={errors.storageError}
                onRetry={errors.retrySave}
                onDismiss={errors.dismissError}
              />
            ) : null}
            <HubStats summary={summary} />
            <HubNextAction action={summary.nextAction} />
          </section>

          <HubMethodGrid
            tutorial={methodTutorial}
            progress={
              methodTutorial
                ? (progressByKey[methodTutorial.tutorialKey] ?? null)
                : null
            }
          />

          <HubPaperOutline
            tutorial={shenlunTutorial}
            summary={summary}
            progress={
              shenlunTutorial
                ? (progressByKey[shenlunTutorial.tutorialKey] ?? null)
                : null
            }
          />

          <HubPlanChecklist
            methodAvailable={methodTutorial?.available === true}
            basePath={methodTutorial?.basePath ?? "/tutorials/shenlun-fangfa"}
          />

          <HubErrorBook
            errors={filterShenlunHubErrorsByPaper(errors.value, paperId)}
            questions={shenlunTutorial?.shenlunCounts?.questions ?? []}
            methodAvailable={methodTutorial?.available === true}
          />

          <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <ClipboardList
                className="mt-0.5 size-4 shrink-0 text-subtle"
                aria-hidden
              />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink">
                  两个原教程仍然独立可学
                </h2>
                <p className="mt-1 text-xs leading-5 text-subtle">
                  不要求必须从 hub 进入；直接打开方法论或真题卷也能继续，进度与这里共用。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {methodTutorial?.available ? (
                    <Link
                      href={methodTutorial.basePath}
                      prefetch={false}
                      className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink"
                    >
                      打开方法论
                      <ArrowUpRight className="size-3" aria-hidden />
                    </Link>
                  ) : null}
                  {shenlunTutorial?.available ? (
                    <Link
                      href={shenlunTutorial.basePath}
                      prefetch={false}
                      className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink"
                    >
                      打开真题卷
                      <ArrowUpRight className="size-3" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
