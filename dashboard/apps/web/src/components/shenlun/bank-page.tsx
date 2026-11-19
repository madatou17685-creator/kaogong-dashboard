"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import type { ShenlunBankManifest, ShenlunBankProvince } from "@kg/tutorial";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ButtonLink } from "@/components/ui/button";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { ShenlunQuestionList } from "@/components/shenlun/hub-question-list";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import { useShenlunQueue } from "@/components/shenlun/use-shenlun-queue";
import {
  SHENLUN_BANK_QUESTION_TYPES,
  buildShenlunBankStats,
} from "@/lib/shenlun-bank-stats";
import {
  SHENLUN_BANK_SORTS,
  SHENLUN_BANK_SORT_LABELS,
  SHENLUN_BANK_STATE_FILTERS,
  SHENLUN_BANK_STATE_LABELS,
  filterShenlunBankQuestions,
  orderShenlunQueue,
  pickShenlunBankNextQuestion,
  type ShenlunBankSort,
  type ShenlunBankStateFilter,
} from "@/lib/shenlun-bank-filter";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  buildProvinceHref,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

function questionPath(
  question: ShenlunBankManifest["questions"][number],
): string {
  return `/shenlun/q/${question.paperId}/${
    question.questionKey.split("/")[1] ?? ""
  }`;
}

function buildHref(
  province: ShenlunBankProvince,
  type: string | null,
  year: number | null,
  state: ShenlunBankStateFilter,
  sort: ShenlunBankSort,
  next: {
    type?: string | null;
    year?: number | null;
    state?: ShenlunBankStateFilter;
    sort?: ShenlunBankSort;
  },
): string {
  const nextType = next.type === undefined ? type : next.type;
  const nextYear = next.year === undefined ? year : next.year;
  const nextState = next.state === undefined ? state : next.state;
  const nextSort = next.sort === undefined ? sort : next.sort;
  return buildProvinceHref("/shenlun/bank", province, {
    type: nextType,
    year: nextYear,
    state: nextState === "all" ? null : nextState,
    sort: nextSort === "default" ? null : nextSort,
  });
}

function originSuffix(
  type: string | null,
  year: number | null,
  state: ShenlunBankStateFilter,
  sort: ShenlunBankSort,
): string {
  const params = new URLSearchParams();
  params.set("from", "bank");
  if (type) params.set("type", type);
  if (year !== null) params.set("year", String(year));
  if (state !== "all") params.set("state", state);
  if (sort !== "default") params.set("sort", sort);
  return `?${params.toString()}`;
}

export function ShenlunBankPage({
  manifest,
  error,
  province,
  provinceOptions,
  activeType,
  activeYear,
  activeState,
  activeSort,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
  activeType: string | null;
  activeYear: number | null;
  activeState: ShenlunBankStateFilter;
  activeSort: ShenlunBankSort;
}) {
  const { ready, progress } = useShenlunBankProgress();
  const queue = useShenlunQueue();
  const stats = useMemo(
    () => (manifest ? buildShenlunBankStats(manifest, progress) : null),
    [manifest, progress],
  );

  if (manifest === null || stats === null) {
    return (
      <ShenlunPage
        active="bank"
        province={province}
        provinceOptions={provinceOptions}
        eyebrow="学习 / 申论 / 题库"
        title="题库"
        description="按题型逐题练；题型覆盖（整卷题也计入）。"
      >
        <Panel title="题库未就绪">
          <EmptyState
            title="还没有可练习的申论题"
            description={
              <span>
                {error ?? "题库未构建。"}
                <br />
                运行{" "}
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

  const years = [...new Set(manifest.papers.map((paper) => paper.year))].sort(
    (a, b) => b - a,
  );
  const questions = filterShenlunBankQuestions({
    questions: manifest.questions,
    stats,
    type: activeType,
    year: activeYear,
    state: activeState,
    sort: activeSort,
  });
  const nextQuestion = pickShenlunBankNextQuestion(questions, stats);
  const queueCandidates = orderShenlunQueue(questions, stats, 10);
  const queueFirst = queueCandidates[0] ?? null;
  const activeQueue =
    queue.queue && queue.queue.province === province ? queue.queue : null;
  const activeQueueQuestions = activeQueue
    ? activeQueue.items
        .map((key) => manifest.questions.find((q) => q.questionKey === key))
        .filter(
          (q): q is ShenlunBankManifest["questions"][number] => q !== undefined,
        )
    : [];
  const queueContinue =
    activeQueueQuestions.find(
      (q) => stats.questionStates[q.questionKey]?.stage !== "reviewed",
    ) ??
    activeQueueQuestions[0] ??
    null;
  const linkSuffix = originSuffix(
    activeType,
    activeYear,
    activeState,
    activeSort,
  );
  const filteredStates = questions.map(
    (question) => stats.questionStates[question.questionKey],
  );
  const answered = filteredStates.filter(
    (state) => state?.isCurrentVersion && state.latest !== null,
  ).length;
  const reviewed = filteredStates.filter(
    (state) =>
      state?.stage === "reviewed" || state?.stage === "ready-to-revise",
  ).length;
  const unreviewedPoints = filteredStates.reduce(
    (sum, state) => sum + (state?.unreviewedPointIds.length ?? 0),
    0,
  );
  const weakPoints = filteredStates.reduce(
    (sum, state) => sum + (state?.weakPointIds.length ?? 0),
    0,
  );

  const chipClass = (active: boolean): string =>
    cn(
      "inline-flex min-h-10 items-center rounded-md border px-2 text-xs transition-colors",
      active
        ? "border-accent/40 bg-accent/10 text-accent"
        : "border-line text-muted hover:bg-surface-2 hover:text-ink",
    );

  return (
    <ShenlunPage
      active="bank"
      province={province}
      provinceOptions={provinceOptions}
      eyebrow="学习 / 申论 / 题库"
      title="题库"
      description="按题型逐题练；题型覆盖（整卷题也计入）。整卷会话在整卷页单独计。"
    >
      <Panel bodyClassName="space-y-2 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">题型</span>
          <Link href={buildHref(province, activeType, activeYear, activeState, activeSort, { type: null })} aria-current={activeType === null ? "page" : undefined} data-shenlun-type-chip="all" className={chipClass(activeType === null)}>
            全部
          </Link>
          {SHENLUN_BANK_QUESTION_TYPES.map((type) => {
            const typeCount = manifest.questions.filter(
              (q) => q.questionType === type,
            ).length;
            if (typeCount === 0) return null;
            return (
              <Link
                key={type}
                href={buildHref(province, activeType, activeYear, activeState, activeSort, { type })}
                aria-current={activeType === type ? "page" : undefined}
                data-shenlun-type-chip={type}
                className={chipClass(activeType === type)}
              >
                {type}
                <span className="ml-1 num opacity-60">
                  {typeCount}
                </span>
              </Link>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">年份</span>
          <Link href={buildHref(province, activeType, activeYear, activeState, activeSort, { year: null })} aria-current={activeYear === null ? "page" : undefined} data-shenlun-year-chip="all" className={chipClass(activeYear === null)}>
            全部
          </Link>
          {years.map((year) => (
            <Link
              key={year}
              href={buildHref(province, activeType, activeYear, activeState, activeSort, { year })}
              aria-current={activeYear === year ? "page" : undefined}
              data-shenlun-year-chip={year}
              className={chipClass(activeYear === year)}
            >
              {year}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">状态</span>
          {SHENLUN_BANK_STATE_FILTERS.map((state) => (
            <Link
              key={state}
              href={buildHref(province, activeType, activeYear, activeState, activeSort, { state })}
              aria-current={activeState === state ? "page" : undefined}
              data-shenlun-state-chip={state}
              className={chipClass(activeState === state)}
            >
              {SHENLUN_BANK_STATE_LABELS[state]}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">排序</span>
          {SHENLUN_BANK_SORTS.map((sort) => (
            <Link
              key={sort}
              href={buildHref(province, activeType, activeYear, activeState, activeSort, { sort })}
              aria-current={activeSort === sort ? "page" : undefined}
              data-shenlun-sort-chip={sort}
              className={chipClass(activeSort === sort)}
            >
              {SHENLUN_BANK_SORT_LABELS[sort]}
            </Link>
          ))}
        </div>
      </Panel>

      {nextQuestion ? (
        <section
          data-shenlun-bank-next
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3"
        >
          <div className="min-w-0">
            <p className="catalog-no text-accent">下一题</p>
            <p className="mt-0.5 truncate text-sm font-medium text-ink">
              {nextQuestion.title}
            </p>
            <p className="mt-0.5 text-2xs text-subtle">
              {nextQuestion.year} · 第 {nextQuestion.ordinal} 题 ·{" "}
              {nextQuestion.questionType}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink
              href={`${questionPath(nextQuestion)}${linkSuffix}`}
              prefetch={false}
              variant="secondary"
              size="sm"
            >
              去作答
              <ArrowRight className="size-3" aria-hidden />
            </ButtonLink>
            {activeQueue ? (
              queueContinue ? (
                <>
                  <ButtonLink
                    href={`${questionPath(queueContinue)}?from=queue`}
                    prefetch={false}
                    variant="ghost"
                    size="sm"
                    data-shenlun-queue-continue
                  >
                    继续队列（{activeQueue.items.length} 题）
                  </ButtonLink>
                  <button
                    type="button"
                    onClick={queue.clear}
                    data-shenlun-queue-end
                    className="text-2xs text-subtle underline decoration-line underline-offset-4 hover:text-ink"
                  >
                    结束
                  </button>
                </>
              ) : (
                <>
                  <span className="text-2xs text-positive">队列已完成</span>
                  <button
                    type="button"
                    onClick={queue.clear}
                    data-shenlun-queue-end
                    className="text-2xs text-subtle underline decoration-line underline-offset-4 hover:text-ink"
                  >
                    结束
                  </button>
                </>
              )
            ) : queueFirst ? (
              <ButtonLink
                href={`${questionPath(queueFirst)}?from=queue`}
                prefetch={false}
                variant="ghost"
                size="sm"
                data-shenlun-queue-start
                onClick={() => {
                  queue.start(
                    queueCandidates.map((q) => q.questionKey),
                    province,
                    "题库筛选",
                  );
                }}
              >
                连续训练 {queueCandidates.length} 题
              </ButtonLink>
            ) : null}
            {queue.queue && queue.queue.province !== province ? (
              <button
                type="button"
                onClick={queue.clear}
                className="text-2xs text-subtle underline decoration-line underline-offset-4 hover:text-ink"
              >
                清空另一省队列
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <StatRibbon label="题型专项指标" columns={4}>
        <Stat
          className="h-full"
          label="筛选题量"
          value={`${questions.length}`}
          unit="题"
          note="当前题型 / 年份 / 状态筛选"
        />
        <Stat
          className="h-full"
          label="覆盖题目"
          value={ready ? `${answered}` : "—"}
          unit={`/ ${questions.length} 题`}
          note="当前版本有 attempt"
        />
        <Stat
          className="h-full"
          label="已复盘"
          value={ready ? `${reviewed}` : "—"}
          unit={`/ ${questions.length} 题`}
          note="逐点评完的题"
        />
        <Stat
          className="h-full"
          label="待改进"
          value={ready ? `${weakPoints}` : "—"}
          unit="条"
          note={`另有待自评 ${unreviewedPoints} 条`}
        />
      </StatRibbon>

      {!ready ? (
        <section
          data-shenlun-bank-loading
          className="rounded-card border border-line bg-surface p-4 text-2xs text-subtle"
        >
          正在读取本机作答记录…
        </section>
      ) : (
        <Panel
          title="题目"
          description={`${questions.length} 题 · 题型覆盖（整卷题也计入）`}
          bodyClassName="px-4 py-1"
        >
          <ShenlunQuestionList
            questions={questions}
            states={stats.questionStates}
            emptyText="这个筛选下没有题。"
            linkSuffix={linkSuffix}
          />
        </Panel>
      )}
    </ShenlunPage>
  );
}
