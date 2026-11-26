"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BookMarked, Search, Wrench } from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type {
  ShenlunAnnotationRecord,
  ShenlunErrorArchiveItem,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import {
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  isShenlunShortReviewTitle,
  shenlunPaperProvinceDisplay,
} from "@/lib/shenlun2-types";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import { PRIMARY_LESSON_FOR_ERROR_CAUSE } from "@kg/tutorial/shenlun-method";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import { cn } from "@/lib/cn";

type ReviewTab = "errors" | "notebook";
type ErrorTypeFilter =
  | "all"
  | "归纳概括"
  | "综合分析"
  | "公文写作"
  | "浙江短评"
  | "综合写作";

export function ReviewCenterView({
  manifest,
  errorItems,
  pointLabelMap = {},
  starredAnnotations,
  initialTab,
}: {
  manifest: ShenlunBankManifest;
  errorItems: readonly ShenlunErrorArchiveItem[];
  pointLabelMap?: Readonly<Record<string, string>>;
  starredAnnotations: readonly ShenlunAnnotationRecord[];
  initialTab: ReviewTab;
}) {
  const [tab, setTab] = useState<ReviewTab>(initialTab);
  const [causeFilter, setCauseFilter] = useState<
    "all" | ShenlunUnifiedErrorCause
  >("all");
  const [typeFilter, setTypeFilter] = useState<ErrorTypeFilter>("all");
  const [exprTheme, setExprTheme] = useState<"全部" | ShenlunExpressionTheme>(
    "全部",
  );
  const [exprQuery, setExprQuery] = useState("");

  const questionByKey = useMemo(
    () => new Map(manifest.questions.map((q) => [q.questionKey, q])),
    [manifest.questions],
  );

  const causeCounts = useMemo(() => {
    const counts: Record<ShenlunUnifiedErrorCause, number> = {
      "audit-drift": 0,
      "material-miss": 0,
      "process-as-result": 0,
      "grouping-weak": 0,
      "word-overflow": 0,
      "format-defect": 0,
    };
    for (const item of errorItems) {
      for (const c of item.errorCauses) {
        counts[c] += 1;
      }
    }
    return counts;
  }, [errorItems]);

  const filteredErrors = useMemo(() => {
    return errorItems.filter((item) => {
      if (causeFilter !== "all" && !item.errorCauses.includes(causeFilter)) {
        return false;
      }
      if (typeFilter !== "all") {
        const q = questionByKey.get(item.questionKey);
        if (!q) return false;
        if (typeFilter === "浙江短评") {
          if (!isShenlunShortReviewTitle(q.title)) return false;
        } else if (q.questionType !== typeFilter) {
          return false;
        }
      }
      return true;
    });
  }, [causeFilter, errorItems, questionByKey, typeFilter]);

  const filteredExpressions = useMemo(() => {
    return SHENLUN_PHRASE_CONVERSIONS.filter((item) => {
      if (exprTheme !== "全部" && item.theme !== exprTheme) return false;
      if (exprQuery.trim()) {
        const q = exprQuery.trim();
        return (
          item.colloquial.includes(q) ||
          item.formal.includes(q) ||
          item.usage.includes(q)
        );
      }
      return true;
    });
  }, [exprQuery, exprTheme]);

  return (
    <ShenlunPage
      active="review"
      eyebrow="学习 / 申论 / 复盘与积累"
      title="复盘与积累本"
      description="面向全 43 道真题的统一 6 类错因诊断档案，与个人材料摘录 / 规范词转化本。"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5 text-2xs">
            <button
              type="button"
              onClick={() => setTab("errors")}
              className={cn(
                "inline-flex items-center gap-1 rounded-[4px] px-2.5 py-1 font-medium",
                tab === "errors"
                  ? "bg-surface text-mark"
                  : "text-muted hover:text-ink",
              )}
            >
              <Wrench className="size-3" />
              错因档案 ({errorItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("notebook")}
              className={cn(
                "inline-flex items-center gap-1 rounded-[4px] px-2.5 py-1 font-medium",
                tab === "notebook"
                  ? "bg-surface text-mark"
                  : "text-muted hover:text-ink",
              )}
            >
              <BookMarked className="size-3" />
              摘录与规范词 ({starredAnnotations.length})
            </button>
          </div>
          <Link
            href="/errors"
            className="rounded-control border border-line bg-surface px-2.5 py-1 text-2xs text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            粉笔错题
          </Link>
          <Link
            href="/tutorials/notebook"
            className="rounded-control border border-line bg-surface px-2.5 py-1 text-2xs text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            行测讲义夹
          </Link>
        </div>
      }
    >
      {tab === "errors" ? (
        <div className="space-y-4">
          {/* 6 大错因统计过滤条 */}
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => {
              const meta = SHENLUN_ERROR_CAUSE_META[cause];
              const count = causeCounts[cause];
              const active = causeFilter === cause;
              return (
                <button
                  key={cause}
                  type="button"
                  onClick={() =>
                    setCauseFilter((prev) => (prev === cause ? "all" : cause))
                  }
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-card border p-3 text-left transition-colors",
                    active
                      ? "border-negative/50 bg-negative/10"
                      : "border-line bg-surface hover:bg-surface-2/50",
                  )}
                >
                  <div className="flex w-full items-baseline justify-between">
                    <span className="text-xs font-semibold text-ink">
                      {meta.shortLabel}
                    </span>
                    <span className="font-mono text-sm font-semibold text-negative num">
                      {count}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[11px] leading-4 text-subtle">
                    {meta.hint}
                  </p>
                </button>
              );
            })}
          </div>

          {/* 题型筛选胶囊 */}
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="text-subtle">题型</span>
            {(
              [
                ["all", "全部题型"],
                ["归纳概括", "归纳概括"],
                ["综合分析", "综合分析"],
                ["公文写作", "公文写作"],
                ["浙江短评", "浙江短评"],
                ["综合写作", "大作文"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={cn(
                  "rounded-control border px-2.5 py-1 font-medium transition-colors",
                  typeFilter === val
                    ? "border-mark/50 bg-mark/15 text-mark"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <Panel
            title={`待二稿精修的薄弱项（${filteredErrors.length} 条）`}
            description="仅统计每道题最新一稿中标为「遗漏 / 部分 / 待改进」的要点；二稿补齐后自动清零。"
            bodyClassName="p-0"
          >
            {filteredErrors.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  title="当前没有待精修的错因条目"
                  description="去题库写一道真题并完成逐点自评，未达标要点会自动汇总到这里。"
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {filteredErrors.map((item) => {
                  const q = questionByKey.get(item.questionKey);
                  const qid = item.questionKey.split("/")[1] ?? "q1";
                  const itemLabel =
                    pointLabelMap[`${item.questionKey}|${item.itemKind}|${item.itemId}`] ??
                    item.itemId;
                  return (
                    <li
                      key={`${item.attemptId}-${item.itemKind}-${item.itemId}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                          <span className="font-mono">
                            {q
                              ? `${q.year} ${shenlunPaperProvinceDisplay(q.province, q.paperId)} Q${q.ordinal}`
                              : item.questionKey}
                          </span>
                          {q && (
                            <span className="rounded-[2px] border border-line bg-surface px-1.5 py-0.5 text-muted">
                              {isShenlunShortReviewTitle(q.title)
                                ? "浙江短评"
                                : q.questionType === "综合写作"
                                  ? "大作文"
                                  : q.questionType}
                            </span>
                          )}
                          <span className="rounded-[2px] border border-negative/40 bg-negative/10 px-1.5 py-0.5 text-negative">
                            {item.status === "missed"
                              ? "遗漏"
                              : item.status === "partial"
                                ? "部分覆盖"
                                : "待改进"}
                          </span>
                          {item.errorCauses.map((c) => (
                            <span
                              key={c}
                              className="rounded-[2px] border border-line bg-surface-2 px-1.5 py-0.5 text-muted"
                            >
                              {SHENLUN_ERROR_CAUSE_META[c].shortLabel}
                            </span>
                          ))}
                        </div>
                        <p className="text-sm font-medium text-ink">
                          {itemLabel}
                        </p>
                        <p className="truncate text-2xs text-subtle">
                          {q?.title ?? item.questionKey}
                        </p>
                        {item.note && (
                          <p className="rounded-control border border-line bg-surface-2/50 px-2.5 py-1 text-xs text-muted">
                            复盘笔记：{item.note}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {item.errorCauses[0] && (
                          <Link
                            href={`/shenlun/method/${PRIMARY_LESSON_FOR_ERROR_CAUSE[item.errorCauses[0]]}`}
                            prefetch={false}
                            className="inline-flex min-h-9 items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 text-xs text-muted hover:border-accent/50 hover:text-accent"
                          >
                            回看方法
                          </Link>
                        )}
                        <Link
                          href={`/shenlun/q/${item.paperId}/${qid}?stage=revise`}
                          prefetch={false}
                          className="inline-flex min-h-9 items-center gap-1 rounded-control border border-mark/50 bg-mark/15 px-3 text-xs font-medium text-mark hover:bg-mark/20"
                        >
                          去二稿精修
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 我的星标材料摘录 */}
          <Panel
            eyebrow="我的材料积累"
            title={`标星摘录（${starredAnnotations.length} 条）`}
            description="在双栏工作台左栏划词后点击「收入积累本」，原句与你提炼的规范短语会自动汇集于此。"
          >
            {starredAnnotations.length === 0 ? (
              <EmptyState
                compact
                title="还没有标星摘录"
                description="读真题材料时划出好句并点星标，打造属于你自己的江浙粤申论素材本。"
              />
            ) : (
              <ul className="space-y-2.5">
                {starredAnnotations.map((ann) => {
                  const qid = ann.questionKey.split("/")[1] ?? "q1";
                  return (
                    <li
                      key={ann.id}
                      className="space-y-1.5 rounded-card border border-line bg-surface-2/40 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-2xs">
                        <span className="font-medium text-mark">
                          {SHENLUN_ANNOTATION_TAG_META[ann.tag].label}
                        </span>
                        <Link
                          href={`/shenlun/q/${ann.paperId}/${qid}`}
                          className="font-mono text-accent hover:underline"
                        >
                          {ann.questionKey}
                        </Link>
                      </div>
                      <p className="leading-6 text-muted">「{ann.quote}」</p>
                      {ann.refinedPhrase && (
                        <p className="font-medium text-ink">
                          提炼规范词：{ann.refinedPhrase}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {/* 大白话 → 申论规范词转化库 */}
          <Panel
            eyebrow="江浙粤高频规范词"
            title="材料大白话 → 申论规范词转化表"
            description="摒弃空洞八股套话，专注把材料口语压成精准采分规范词。"
          >
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-subtle" />
                <input
                  type="text"
                  value={exprQuery}
                  onChange={(e) => setExprQuery(e.target.value)}
                  placeholder="搜索大白话、规范词或场景…"
                  className="w-full rounded-control border border-line bg-surface py-1.5 pl-8 pr-3 text-xs text-ink focus:border-accent"
                />
              </div>
              <div className="flex flex-wrap gap-1 text-2xs">
                <button
                  type="button"
                  onClick={() => setExprTheme("全部")}
                  className={cn(
                    "rounded-control border px-2 py-1",
                    exprTheme === "全部"
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-line text-muted hover:text-ink",
                  )}
                >
                  全部
                </button>
                {SHENLUN_EXPRESSION_THEMES.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => setExprTheme(theme)}
                    className={cn(
                      "rounded-control border px-2 py-1",
                      exprTheme === theme
                        ? "border-accent/50 bg-accent/10 text-accent"
                        : "border-line text-muted hover:text-ink",
                    )}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2.5 md:grid-cols-2">
              {filteredExpressions.map((item) => (
                <div
                  key={item.id}
                  className="space-y-1.5 rounded-card border border-line bg-surface-2/30 p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-2xs">
                    <span className="rounded-[2px] border border-line bg-surface px-1.5 py-0.5 text-subtle">
                      {item.theme}
                    </span>
                    <span className="text-subtle">{item.usage}</span>
                  </div>
                  <p className="text-muted line-through decoration-line-strong">
                    {item.colloquial}
                  </p>
                  <p className="font-medium leading-5 text-ink">
                    → {item.formal}
                  </p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </ShenlunPage>
  );
}
