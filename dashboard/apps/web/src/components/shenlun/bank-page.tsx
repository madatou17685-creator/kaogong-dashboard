"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ShenlunBankManifest, ShenlunBankProvince } from "@kg/tutorial";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatRibbon } from "@/components/ui/stat";
import { ShenlunQuestionList } from "@/components/shenlun/hub-question-list";
import { ShenlunProvinceSwitch } from "@/components/shenlun/province-switch";
import { useShenlunBankProgress } from "@/components/shenlun/use-shenlun-bank-progress";
import {
  SHENLUN_BANK_QUESTION_TYPES,
  buildShenlunBankStats,
} from "@/lib/shenlun-bank-stats";
import { SHENLUN_BANK_BUILD_COMMAND } from "@/lib/shenlun-bank-command";
import {
  buildProvinceHref,
  type ShenlunProvinceSwitchOption,
} from "@/lib/shenlun-province";
import { cn } from "@/lib/cn";

function buildHref(
  province: ShenlunBankProvince,
  type: string | null,
  year: number | null,
  next: { type?: string | null; year?: number | null },
): string {
  const nextType = next.type === undefined ? type : next.type;
  const nextYear = next.year === undefined ? year : next.year;
  return buildProvinceHref("/shenlun/bank", province, {
    type: nextType,
    year: nextYear,
  });
}

export function ShenlunBankPage({
  manifest,
  error,
  province,
  provinceOptions,
  activeType,
  activeYear,
}: {
  manifest: ShenlunBankManifest | null;
  error: string | null;
  province: ShenlunBankProvince;
  provinceOptions: readonly ShenlunProvinceSwitchOption[];
  activeType: string | null;
  activeYear: number | null;
}) {
  const { ready, progress } = useShenlunBankProgress();
  const stats = useMemo(
    () => (manifest ? buildShenlunBankStats(manifest, progress) : null),
    [manifest, progress],
  );

  if (manifest === null || stats === null) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="学习 / 申论 / 题型专项"
          title="题型专项"
          description="按题型逐题练；题型覆盖（整卷题也计入）。"
        />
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
      </div>
    );
  }

  const years = [...new Set(manifest.papers.map((paper) => paper.year))].sort(
    (a, b) => b - a,
  );
  const questions = manifest.questions.filter((question) => {
    if (activeType !== null && question.questionType !== activeType) return false;
    if (activeYear !== null && question.year !== activeYear) return false;
    return true;
  });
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="学习 / 申论 / 题型专项"
        title="题型专项"
        description="按题型逐题练；题型覆盖（整卷题也计入）。整卷会话在整卷页单独计。"
      />

      <ShenlunProvinceSwitch province={province} options={provinceOptions} />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-2xs text-subtle">题型</span>
          <Link href={buildHref(province, activeType, activeYear, { type: null })} aria-current={activeType === null ? "page" : undefined} data-shenlun-type-chip="all" className={chipClass(activeType === null)}>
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
                href={buildHref(province, activeType, activeYear, { type })}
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
          <Link href={buildHref(province, activeType, activeYear, { year: null })} aria-current={activeYear === null ? "page" : undefined} data-shenlun-year-chip="all" className={chipClass(activeYear === null)}>
            全部
          </Link>
          {years.map((year) => (
            <Link
              key={year}
              href={buildHref(province, activeType, activeYear, { year })}
              aria-current={activeYear === year ? "page" : undefined}
              data-shenlun-year-chip={year}
              className={chipClass(activeYear === year)}
            >
              {year}
            </Link>
          ))}
        </div>
      </div>

      <StatRibbon label="题型专项指标" columns={4}>
        <Stat
          className="h-full"
          label="筛选题量"
          value={`${questions.length}`}
          unit="题"
          note="当前题型 / 年份筛选"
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
          />
        </Panel>
      )}
    </div>
  );
}
