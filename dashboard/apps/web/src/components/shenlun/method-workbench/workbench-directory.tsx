"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  buildShenlunWorkbenchDirectory,
  buildShenlunWorkbenchHubSummary,
  formatShenlunWorkbenchQuestionLabel,
  shenlunWorkbenchHref,
  SHENLUN_METHOD_QUESTION_TYPE_ORDER,
  type ShenlunWorkbenchCatalogEntry,
  type ShenlunWorkbenchCoverageMap,
} from "@/lib/shenlun-workbench-catalog";
import { buildProvinceHref, shenlunProvinceLabel } from "@/lib/shenlun-province";
import { useShenlunWorkbenchCatalog } from "@/components/shenlun/use-shenlun-workbench-catalog";
import {
  WorkbenchBadge,
  WorkbenchCard,
  WorkbenchInner,
} from "@/components/shenlun/method-workbench/workbench-ui";

export type WorkbenchTypeFilter =
  | "all"
  | (typeof SHENLUN_METHOD_QUESTION_TYPE_ORDER)[number];
export type WorkbenchProvinceFilter = "all" | "jiangsu-a" | "zhejiang-a";

const TYPE_LABELS: Record<WorkbenchTypeFilter, string> = {
  all: "全部",
  归纳概括: "归纳概括",
  综合分析: "综合分析",
  提出对策: "提出对策",
  公文写作: "公文写作",
};

export function WorkbenchDirectory({
  entries,
  missing,
  coverage,
  initialProvince = "all",
  initialType = "all",
}: {
  entries: readonly ShenlunWorkbenchCatalogEntry[];
  missing: readonly string[];
  coverage: ShenlunWorkbenchCoverageMap;
  initialProvince?: WorkbenchProvinceFilter;
  initialType?: WorkbenchTypeFilter;
}) {
  const progress = useShenlunWorkbenchCatalog();
  const [typeFilter, setTypeFilter] = useState<WorkbenchTypeFilter>(initialType);
  const [provinceFilter, setProvinceFilter] =
    useState<WorkbenchProvinceFilter>(initialProvince);

  const directory = useMemo(
    () => buildShenlunWorkbenchDirectory(entries, progress.store),
    [entries, progress.store],
  );
  const globalSummary = buildShenlunWorkbenchHubSummary(directory);
  const filtered = directory.filter(
    (entry) =>
      (typeFilter === "all" || entry.questionType === typeFilter) &&
      (provinceFilter === "all" || entry.province === provinceFilter),
  );
  const filteredSummary = buildShenlunWorkbenchHubSummary(filtered);
  const isFiltered = typeFilter !== "all" || provinceFilter !== "all";
  const summary = isFiltered ? filteredSummary : globalSummary;
  const provinceScoped = directory.filter(
    (entry) =>
      provinceFilter === "all" || entry.province === provinceFilter,
  );
  const typeScoped = directory.filter(
    (entry) => typeFilter === "all" || entry.questionType === typeFilter,
  );
  const typeCount = (type: WorkbenchTypeFilter): number =>
    type === "all"
      ? provinceScoped.length
      : provinceScoped.filter((entry) => entry.questionType === type).length;
  const provinceCount = (value: WorkbenchProvinceFilter): number =>
    value === "all"
      ? typeScoped.length
      : typeScoped.filter((entry) => entry.province === value).length;
  const modelKeySet = useMemo(
    () => new Set(entries.map((entry) => entry.questionKey)),
    [entries],
  );
  const showCountermeasurePlaceholder =
    typeFilter === "all" || typeFilter === "提出对策";
  const nextIsResume =
    globalSummary.next?.label.startsWith("继续") ?? false;
  const activeCoverage = coverage[provinceFilter];
  const coverageLabel =
    provinceFilter === "all" ? "全部" : shenlunProvinceLabel(provinceFilter);
  const coverageHref =
    provinceFilter === "all"
      ? "/shenlun/bank"
      : buildProvinceHref("/shenlun/bank", provinceFilter);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (typeFilter === "all") url.searchParams.delete("type");
    else url.searchParams.set("type", typeFilter);
    if (provinceFilter === "all") url.searchParams.delete("province");
    else url.searchParams.set("province", provinceFilter);
    window.history.replaceState(null, "", url);
  }, [typeFilter, provinceFilter]);

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-2xs tracking-wide text-accent">小题方法工作台</p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">
            按题型练「审题 → 找点 → 归并 → 成句 → 复盘」
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm leading-6 text-muted">
            每道题都是真实题库投影。先自己做，再看对照；不计分，不生成正式作答。
          </p>
        </div>
        <div className="text-right" data-workbench-directory-summary={`${summary.completed}/${summary.total}`}>
          <p className="text-sm font-semibold text-ink num">
            {summary.completed} / {summary.total} 已完成
          </p>
          <p className="mt-0.5 text-2xs text-subtle">
            进行中 {summary.inProgress} · 未开始 {summary.notStarted}
          </p>
          <p className="mt-1 text-2xs text-subtle">
            {isFiltered
              ? "当前筛选"
              : progress.ready
                ? "本机进度"
                : "读取本机进度…"}
          </p>
          <p className="mt-0.5 text-2xs text-subtle num">
            独立完成 {summary.independentCompleted} · 借助提示{" "}
            {summary.completed - summary.independentCompleted}
          </p>
        </div>
      </header>

      <p
        className="text-2xs leading-4 text-subtle"
        data-workbench-coverage={provinceFilter}
        data-workbench-coverage-total={activeCoverage.totalQuestions}
        data-workbench-coverage-small={activeCoverage.smallQuestions}
        data-workbench-coverage-modeled={activeCoverage.modeledSmallQuestions}
      >
        {coverageLabel}：题库{" "}
        <span className="num text-ink">{activeCoverage.totalQuestions}</span> 题 ·
        小题 <span className="num text-ink">{activeCoverage.smallQuestions}</span>
        （已建{" "}
        <span className="num text-ink">
          {activeCoverage.modeledSmallQuestions}
        </span>
        ） · 大作文{" "}
        <span className="num text-ink">{activeCoverage.essayQuestions}</span>{" "}
        不在工作台
        {activeCoverage.unmodeledSmallQuestions > 0 ? (
          <>
            {" · "}
            <Link
              href={coverageHref}
              prefetch={false}
              className="underline decoration-line underline-offset-2 hover:text-accent"
            >
              去题库看未建模型的 {activeCoverage.unmodeledSmallQuestions} 道小题
            </Link>
          </>
        ) : null}
      </p>

      {progress.error ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-5 text-warning">
          {progress.error}
        </p>
      ) : null}
      {missing.length > 0 ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-5 text-warning">
          有 {missing.length} 个模型引用了题库中不存在的题：
          {missing.join("、")}。先运行 npm run shenlun:bank:build 与
          npm run shenlun:method:build。
        </p>
      ) : null}

      {globalSummary.next ? (
        <WorkbenchInner className="flex flex-wrap items-center justify-between gap-2 border-accent/30 bg-accent/5">
          <div>
            <p className="text-2xs text-subtle">继续上次</p>
            <p className="text-xs font-medium text-ink">
              {globalSummary.next.label}
            </p>
          </div>
          <Link
            href={globalSummary.next.href}
            prefetch={false}
            className="inline-flex min-h-9 items-center rounded-md border border-accent/50 bg-accent px-3 text-xs text-mark-ink hover:bg-accent/90"
          >
            {nextIsResume ? "继续工作台" : "开始工作台"}
          </Link>
        </WorkbenchInner>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="按题型筛选"
          className="flex flex-wrap gap-1"
        >
          {(["all", ...SHENLUN_METHOD_QUESTION_TYPE_ORDER] as WorkbenchTypeFilter[]).map(
            (type) => {
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  aria-pressed={typeFilter === type}
                  data-workbench-directory-type={type}
                  className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2 text-2xs text-muted hover:text-ink aria-pressed:border-accent/40 aria-pressed:bg-accent/5 aria-pressed:text-accent"
                >
                  {TYPE_LABELS[type]}
                  <span className="num text-subtle">{typeCount(type)}</span>
                </button>
              );
            },
          )}
        </div>
        <div
          role="group"
          aria-label="按省份筛选"
          className="flex flex-wrap gap-1"
        >
          {(
            [
              ["all", "全部省份"],
              ["jiangsu-a", shenlunProvinceLabel("jiangsu-a")],
              ["zhejiang-a", shenlunProvinceLabel("zhejiang-a")],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setProvinceFilter(value)}
              aria-pressed={provinceFilter === value}
              data-workbench-directory-province={value}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line px-2 text-2xs text-muted hover:text-ink aria-pressed:border-accent/40 aria-pressed:bg-accent/5 aria-pressed:text-accent"
            >
              {label}
              <span className="num text-subtle">{provinceCount(value)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {filtered.map((entry) => (
          <WorkbenchCard
            key={entry.questionKey}
            data-workbench-card="directory-entry"
            className="p-3"
          >
            <div
              data-workbench-directory-card={entry.questionKey}
              data-workbench-directory-status={entry.status}
              data-workbench-directory-type={entry.questionType}
              data-workbench-directory-province={entry.province}
              data-workbench-directory-independent={entry.independent ? "1" : "0"}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <WorkbenchBadge tone="accent">
                  {entry.questionType}
                </WorkbenchBadge>
                <WorkbenchBadge>
                  {shenlunProvinceLabel(entry.province)}
                </WorkbenchBadge>
                <WorkbenchBadge
                  tone={
                    entry.status === "completed"
                      ? "positive"
                      : entry.status === "in-progress"
                        ? "warning"
                        : "line"
                  }
                >
                  {entry.status === "completed"
                    ? "已完成"
                    : entry.status === "in-progress"
                      ? `进行中 · ${entry.stageIndex + 1}/5`
                      : "未开始"}
                </WorkbenchBadge>
                {entry.status === "completed" ? (
                  <WorkbenchBadge
                    tone={entry.independent ? "positive" : "warning"}
                  >
                    {entry.independent ? "独立完成" : "用提示完成"}
                  </WorkbenchBadge>
                ) : null}
              </div>
              <h2 className="mt-1.5 text-sm font-semibold leading-5 text-ink">
                {entry.title}
              </h2>
              <p className="mt-1 text-2xs leading-4 text-subtle">
                {formatShenlunWorkbenchQuestionLabel(entry)} ·{" "}
                {entry.pointCount} 个采分点 · {entry.referenceCount} 份参考
                {entry.wordLimitLabel ? ` · ${entry.wordLimitLabel}` : ""}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {entry.status === "completed"
                  ? "五个阶段已完成。"
                  : entry.status === "in-progress"
                    ? `当前第 ${entry.stageIndex + 1}/5 阶段 · ${entry.stageLabel}；已完成 ${entry.completedStages}/5 个阶段。`
                    : "从审题开始，按五阶段走一遍。"}
              </p>
              {entry.status === "completed" && !entry.independent ? (
                <p className="mt-1 text-2xs leading-4 text-subtle num">
                  找点提示 {entry.hintLevels.find}/2 · 归并提示{" "}
                  {entry.hintLevels.group}/2
                </p>
              ) : null}
              {entry.stale ? (
                <p className="mt-1 text-2xs text-warning">
                  本机进度来自旧方法版本，已忽略；重新开始即可。
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Link
                  href={shenlunWorkbenchHref(entry.questionKey)}
                  prefetch={false}
                  data-workbench-directory-start={entry.questionKey}
                  className="inline-flex min-h-8 items-center rounded-md border border-accent/50 bg-accent px-2.5 text-2xs text-mark-ink hover:bg-accent/90"
                >
                  {entry.status === "not-started" ? "开始" : "继续"}
                </Link>
                <Link
                  href={`/shenlun/q/${entry.questionKey}`}
                  prefetch={false}
                  className="inline-flex min-h-8 items-center rounded-md border border-line px-2 text-2xs text-muted hover:text-ink"
                >
                  作答页
                </Link>
              </div>
              {entry.nextQuestions.length > 0 ? (
                <div className="mt-2 border-t border-line pt-1.5">
                  <p className="text-2xs text-subtle">同类题</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {entry.nextQuestions.slice(0, 3).map((next) => {
                      const nextHasModel = modelKeySet.has(next.questionKey);
                      return (
                        <Link
                          key={next.questionKey}
                          href={
                            nextHasModel
                              ? shenlunWorkbenchHref(next.questionKey)
                              : `/shenlun/q/${next.questionKey}`
                          }
                          prefetch={false}
                          data-workbench-next-question={next.questionKey}
                          data-workbench-next-kind={
                            nextHasModel ? "workbench" : "answer"
                          }
                          className="inline-flex min-h-7 items-center gap-1 rounded-[3px] border border-line px-1.5 text-2xs text-muted hover:border-accent/40 hover:text-ink"
                        >
                          {next.label}
                          <span className="text-subtle">
                            {nextHasModel ? "工作台" : "作答页"}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </WorkbenchCard>
        ))}

        {showCountermeasurePlaceholder ? (
          <section
            data-workbench-directory-no-real
            className="rounded-card border border-dashed border-line bg-surface-2 p-3"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <WorkbenchBadge>提出对策</WorkbenchBadge>
              <WorkbenchBadge tone="warning">暂无真题</WorkbenchBadge>
            </div>
            <h2 className="mt-1.5 text-sm font-semibold text-ink">
              提出对策 · 暂不建工作台
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              江苏 A / 浙江 A 目前都是 0 道提出对策题；先看方法页的三种来源与问题反推，等完整真题（题干、全部材料、参考答案、可拆证据）入库后再建模型。
            </p>
            <Link
              href="/shenlun/method/slm-08"
              prefetch={false}
              className="mt-2 inline-flex min-h-8 items-center rounded-md border border-line px-2 text-2xs text-muted hover:text-ink"
            >
              去 slm-08 方法页
            </Link>
          </section>
        ) : null}
      </div>

      {filtered.length === 0 && !showCountermeasurePlaceholder ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-3 text-sm text-subtle">
          这个筛选下还没有工作台模型。
        </p>
      ) : null}

      <p className="text-2xs leading-4 text-subtle">
        工作台只存本机 `kg:shenlun-method-workbench:v1`；不生成 attempt，不计分，不写错题本。错因可在复盘页显式同步。
      </p>
    </div>
  );
}
