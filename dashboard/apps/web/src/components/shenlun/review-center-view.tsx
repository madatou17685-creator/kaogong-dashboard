"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookMarked,
  Check,
  ClipboardCheck,
  Copy,
  Search,
  Sparkles,
  StarOff,
  Trash2,
  Wrench,
} from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type {
  LearningNoteRecord,
  ShenlunAnnotationRecord,
  ShenlunErrorArchiveItem,
  ShenlunEssayAssetRecord,
  ShenlunOverviewSnapshot,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import {
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  isShenlunShortReviewTitle,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import {
  SHENLUN_EXPRESSION_THEMES,
  SHENLUN_PHRASE_CONVERSIONS,
  type ShenlunExpressionTheme,
} from "@kg/tutorial/shenlun-expressions";
import {
  PRIMARY_LESSON_FOR_ERROR_CAUSE,
  SHENLUN_METHOD_LESSONS,
} from "@kg/tutorial/shenlun-method";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { cn } from "@/lib/cn";

type ReviewTab = "pending" | "errors" | "notebook";
type ErrorTypeFilter =
  | "all"
  | "归纳概括"
  | "综合分析"
  | "提出对策"
  | "公文写作"
  | "浙江短评"
  | "综合写作";

export function ReviewCenterView({
  manifest,
  errorItems,
  pointLabelMap = {},
  starredAnnotations,
  pendingReviewQuestionKeys = [],
  microDrillsSummary,
  essayAssets = [],
  methodNotes = [],
  initialProvince = "all",
  initialTab,
  isGuokaoBlueprint = false,
}: {
  manifest: ShenlunBankManifest;
  errorItems: readonly ShenlunErrorArchiveItem[];
  pointLabelMap?: Readonly<Record<string, string>>;
  starredAnnotations: readonly ShenlunAnnotationRecord[];
  pendingReviewQuestionKeys?: readonly string[];
  microDrillsSummary?: ShenlunOverviewSnapshot["microDrillsSummary"];
  essayAssets?: readonly ShenlunEssayAssetRecord[];
  methodNotes?: readonly LearningNoteRecord[];
  initialProvince?: ShenlunTrackFilter;
  initialTab: ReviewTab;
  isGuokaoBlueprint?: boolean;
}) {
  const [tab, setTab] = useState<ReviewTab>(initialTab);
  const [provinceFilter, setProvinceFilter] =
    useState<ShenlunTrackFilter>(initialProvince);
  const [causeFilter, setCauseFilter] = useState<
    "all" | ShenlunUnifiedErrorCause
  >("all");
  const [typeFilter, setTypeFilter] = useState<ErrorTypeFilter>("all");
  const [exprTheme, setExprTheme] = useState<"全部" | ShenlunExpressionTheme>(
    "全部",
  );
  const [exprQuery, setExprQuery] = useState("");
  const [starredList, setStarredList] = useState<ShenlunAnnotationRecord[]>(() => [
    ...starredAnnotations,
  ]);
  const [assetsList, setAssetsList] = useState<ShenlunEssayAssetRecord[]>(() => [
    ...essayAssets,
  ]);
  const [copiedExprId, setCopiedExprId] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams();
    sp.set("tab", tab);
    if (provinceFilter !== "all") sp.set("province", provinceFilter);
    const qs = sp.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `/shenlun/review?${qs}` : "/shenlun/review",
    );
  }, [provinceFilter, tab]);

  const questionByKey = useMemo(
    () => new Map(manifest.questions.map((q) => [q.questionKey, q])),
    [manifest.questions],
  );

  const methodLessonBySlug = useMemo(
    () => new Map(SHENLUN_METHOD_LESSONS.map((ls) => [ls.slug, ls])),
    [],
  );

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvinceFilter(next);
    persistShenlunProvinceFilter(next);
  };

  const handleUnstarAnnotation = async (ann: ShenlunAnnotationRecord) => {
    setManageError(null);
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsertAnnotation",
          id: ann.id,
          questionKey: ann.questionKey,
          paperId: ann.paperId,
          materialId: ann.materialId,
          paragraphId: ann.paragraphId,
          startOffset: ann.startOffset,
          endOffset: ann.endOffset,
          quote: ann.quote,
          tag: ann.tag,
          refinedPhrase: ann.refinedPhrase,
          starred: false,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStarredList((prev) => prev.filter((item) => item.id !== ann.id));
    } catch (err) {
      setManageError(
        `取消星标失败：${err instanceof Error ? err.message : "网络错误"}`,
      );
    }
  };

  const handleDeleteAsset = async (id: string) => {
    setManageError(null);
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteEssayAsset", id }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAssetsList((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setManageError(
        `删除素材失败：${err instanceof Error ? err.message : "网络错误"}`,
      );
    }
  };

  const handleCopyExpr = (id: string, formal: string) => {
    if (!navigator.clipboard) return;
    void navigator.clipboard
      .writeText(formal)
      .then(() => {
        setCopiedExprId(id);
        window.setTimeout(
          () => setCopiedExprId((cur) => (cur === id ? null : cur)),
          1600,
        );
      })
      .catch(() => {});
  };

  const pendingQuestions = useMemo(
    () =>
      pendingReviewQuestionKeys
        .map((qk) => questionByKey.get(qk))
        .filter(
          (q): q is NonNullable<typeof q> =>
            q !== undefined && matchesShenlunTrackFilter(q, provinceFilter),
        ),
    [pendingReviewQuestionKeys, provinceFilter, questionByKey],
  );

  const provinceErrorItems = useMemo(
    () =>
      errorItems.filter((item) => {
        if (provinceFilter === "all") return true;
        const q = questionByKey.get(item.questionKey);
        return q ? matchesShenlunTrackFilter(q, provinceFilter) : false;
      }),
    [errorItems, provinceFilter, questionByKey],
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
    for (const item of provinceErrorItems) {
      for (const c of item.errorCauses) {
        counts[c] += 1;
      }
    }
    return counts;
  }, [provinceErrorItems]);

  const filteredErrors = useMemo(() => {
    return provinceErrorItems.filter((item) => {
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
  }, [causeFilter, provinceErrorItems, questionByKey, typeFilter]);

  const filteredStarredAnnotations = useMemo(
    () =>
      starredList.filter((ann) => {
        if (provinceFilter === "all") return true;
        const q = questionByKey.get(ann.questionKey);
        return q ? matchesShenlunTrackFilter(q, provinceFilter) : false;
      }),
    [provinceFilter, questionByKey, starredList],
  );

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
      description={`面向全 ${manifest.counts.questions} 道真题的待自批队列、统一 6 类错因诊断档案，与个人材料摘录 / 大作文资产 / 方法笔记沉淀。`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-1 text-2xs shadow-control">
            <button
              type="button"
              onClick={() => setTab("pending")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border-[1.5px] px-3 py-1 transition-colors",
                tab === "pending"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent font-medium text-muted hover:text-ink",
              )}
            >
              <ClipboardCheck className="size-3" />
              待自批 ({pendingQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("errors")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border-[1.5px] px-3 py-1 transition-colors",
                tab === "errors"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent font-medium text-muted hover:text-ink",
              )}
            >
              <Wrench className="size-3" />
              错因档案 ({provinceErrorItems.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("notebook")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border-[1.5px] px-3 py-1 transition-colors",
                tab === "notebook"
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-transparent font-medium text-muted hover:text-ink",
              )}
            >
              <BookMarked className="size-3" />
              积累与沉淀 ({filteredStarredAnnotations.length + assetsList.length + methodNotes.length})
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
      {/* 统一省份范围筛选条 */}
      <ShenlunProvinceFilter
        value={provinceFilter}
        onChange={handleProvinceChange}
        showGuokaoHint={isGuokaoBlueprint}
        className="sm:items-start"
      />
      {manageError && (
        <p className="rounded-control border border-negative/40 bg-negative/10 px-3 py-1.5 text-2xs text-negative">
          {manageError}
        </p>
      )}

      {tab === "pending" ? (
        <Panel
          eyebrow="待闭环作答"
          title={`待逐点自批与交卷复盘（${pendingQuestions.length} 题）`}
          description="已提交作答但尚未逐点完成自批与错因标记的真题；完成自批后会自动归入「错因档案」或「已复盘」。"
          bodyClassName="p-0"
        >
          {pendingQuestions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                title="当前筛选下暂无待自批真题"
                description="所有已提交作答均已完成逐点对照；去真题目录挑一题新练吧。"
              />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {pendingQuestions.map((q) => {
                const qid = q.questionKey.split("/")[1] ?? "q1";
                return (
                  <li
                    key={q.questionKey}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                        <span className="font-mono">
                          {q.year} {shenlunPaperProvinceDisplay(q.province, q.paperId)} Q{q.ordinal}
                        </span>
                        <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-muted">
                          {isShenlunShortReviewTitle(q.title)
                            ? "浙江短评"
                            : q.questionType === "综合写作"
                              ? "大作文"
                              : q.questionType}
                        </span>
                      </div>
                      <p className="truncate text-sm font-medium text-ink">
                        {q.title}
                      </p>
                    </div>
                    <Link
                      href={`/shenlun/q/${q.paperId}/${qid}?stage=review&returnTo=${encodeURIComponent("/shenlun/review?tab=pending")}`}
                      prefetch={false}
                      className="inline-flex min-h-9 items-center gap-1 rounded-control border border-mark/50 bg-mark/15 px-3 text-xs font-medium text-mark hover:bg-mark/20"
                    >
                      去对照自批
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      ) : tab === "errors" ? (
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
                    "riso-card-sm flex flex-col items-start gap-1 p-3 text-left transition-colors",
                    active
                      ? "bg-riso-coral/20"
                      : "bg-surface hover:bg-surface-2",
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
                ["提出对策", "提出对策"],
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
                            <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-muted">
                              {isShenlunShortReviewTitle(q.title)
                                ? "浙江短评"
                                : q.questionType === "综合写作"
                                  ? "大作文"
                                  : q.questionType}
                            </span>
                          )}
                          <span className="rounded-control border border-negative/40 bg-negative/10 px-1.5 py-0.5 text-negative">
                            {item.status === "missed"
                              ? "遗漏"
                              : item.status === "partial"
                                ? "部分覆盖"
                                : "待改进"}
                          </span>
                          {item.errorCauses.map((c) => (
                            <span
                              key={c}
                              className="rounded-control border border-line bg-surface-2 px-1.5 py-0.5 text-muted"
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
                          href={`/shenlun/q/${item.paperId}/${qid}?stage=revise&returnTo=${encodeURIComponent("/shenlun/review?tab=errors")}`}
                          prefetch={false}
                          className="riso-pill inline-flex min-h-9 items-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink hover:bg-riso-coral"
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
          {/* 3 分钟微练累计概览 */}
          {microDrillsSummary ? (
            <Panel
              eyebrow="小题子技能沉淀"
              title={`3 分钟子技能微练统计（累计 ${microDrillsSummary.totalRuns} 轮 · ${microDrillsSummary.totalCorrect}/${microDrillsSummary.totalItems} 题）`}
              actions={
                <Link
                  href="/shenlun/xiaoti?mode=micro-drill"
                  prefetch={false}
                  className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2.5 py-1 text-2xs font-medium text-accent hover:bg-accent/15"
                >
                  <Sparkles className="size-3" />
                  继续微练
                </Link>
              }
            >
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                {(
                  [
                    ["trap-hunt", "陷阱排雷"],
                    ["compress", "规范词压缩"],
                    ["grouping", "归并定类"],
                    ["gongwen-format", "公文版式"],
                  ] as const
                ).map(([skill, label]) => {
                  const stat = microDrillsSummary.bySkill[skill];
                  const pct =
                    stat.items > 0
                      ? Math.round((stat.correct / stat.items) * 100)
                      : 0;
                  return (
                    <div
                      key={skill}
                      className="rounded-card border border-line bg-surface-2/40 p-3"
                    >
                      <p className="font-medium text-ink">{label}</p>
                      <p className="mt-1 font-mono text-2xs num text-muted">
                        {stat.runs} 轮 · {stat.correct}/{stat.items}（{pct}%）
                      </p>
                    </div>
                  );
                })}
              </div>
            </Panel>
          ) : null}

          {/* 我的星标材料摘录 */}
          <Panel
            eyebrow="我的材料积累"
            title={`标星摘录（${filteredStarredAnnotations.length} 条）`}
            description="在双栏工作台左栏划词后点击「收入积累本」，原句与你提炼的规范短语会自动汇集于此。"
          >
            {filteredStarredAnnotations.length === 0 ? (
              <EmptyState
                compact
                title="当前筛选下还没有标星摘录"
                description="读真题材料时划出好句并点星标，打造属于你自己的江浙粤申论素材本。"
              />
            ) : (
              <ul className="space-y-2.5">
                {filteredStarredAnnotations.map((ann) => {
                  const qid = ann.questionKey.split("/")[1] ?? "q1";
                  const qMeta = questionByKey.get(ann.questionKey);
                  return (
                    <li
                      key={ann.id}
                      className="space-y-1.5 rounded-card border border-line bg-surface-2 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                        <span className="font-medium text-mark">
                          {SHENLUN_ANNOTATION_TAG_META[ann.tag].label}
                        </span>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/shenlun/q/${ann.paperId}/${qid}?returnTo=${encodeURIComponent("/shenlun/review?tab=notebook")}`}
                            className="font-mono text-accent hover:underline"
                          >
                            {qMeta
                              ? `${qMeta.year} ${shenlunPaperProvinceDisplay(qMeta.province, qMeta.paperId)} Q${qMeta.ordinal}`
                              : ann.questionKey}
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleUnstarAnnotation(ann)}
                            aria-label="取消星标"
                            className="inline-flex items-center gap-0.5 rounded-control border border-line bg-surface px-1.5 py-0.5 text-[11px] text-subtle hover:text-negative"
                          >
                            <StarOff className="size-3" />
                            移出
                          </button>
                        </div>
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

          {/* 大作文个人母版与自定义素材 */}
          <Panel
            eyebrow="大作文个人资产"
            title={`速背母版与自定义素材（${assetsList.length} 条）`}
            description="来自大作文专项工坊沉淀的个人兜底母版与自定义论据素材。"
            actions={
              <Link
                href="/shenlun/essay"
                prefetch={false}
                className="text-2xs text-accent hover:underline"
              >
                打开大作文工坊 →
              </Link>
            }
          >
            {assetsList.length === 0 ? (
              <EmptyState
                compact
                title="还没有保存个人母版或自定义素材"
                description="在大作文工坊「存为速背母版」或「新增素材」后会自动汇入这里。"
              />
            ) : (
              <ul className="grid gap-2.5 md:grid-cols-2 text-xs">
                {assetsList.map((asset) => {
                  let detail = "";
                  try {
                    const parsed = JSON.parse(asset.payloadJson) as {
                      text?: string;
                      slots?: { thesis?: string; title?: string };
                    };
                    detail =
                      parsed.text ??
                      parsed.slots?.thesis ??
                      parsed.slots?.title ??
                      "";
                  } catch {
                    detail = "";
                  }
                  return (
                    <li
                      key={asset.id}
                      className="space-y-1 rounded-card border border-line bg-surface-2 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-2xs">
                        <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-subtle">
                          {asset.kind === "saved_template"
                            ? "个人兜底母版"
                            : "自定义素材"}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-subtle">
                            {asset.theme ?? "通用"}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAsset(asset.id)}
                            aria-label={`删除 ${asset.title}`}
                            className="p-0.5 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="font-medium text-ink">{asset.title}</p>
                      {detail ? (
                        <p className="line-clamp-2 text-2xs leading-5 text-muted">
                          {detail}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {/* 申论方法手册实战笔记 */}
          <Panel
            eyebrow="方法手册笔记"
            title={`课程随堂笔记（${methodNotes.length} 条）`}
            description="你在方法手册各节记下的思考与实战要点。"
          >
            {methodNotes.length === 0 ? (
              <EmptyState
                compact
                title="还没有记录方法手册笔记"
                description="阅读方法手册任一小节并在底部保存笔记后会同步展示在这里。"
              />
            ) : (
              <ul className="space-y-2.5 text-xs">
                {methodNotes.map((note) => {
                  const slug =
                    note.lessonId ??
                    note.targetId.replace(/^lesson:/, "");
                  const ls = methodLessonBySlug.get(slug);
                  return (
                    <li
                      key={`${note.targetId}-${note.updatedAt}`}
                      className="space-y-1 rounded-card border border-line bg-surface-2/30 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-2xs">
                        <span className="font-medium text-ink">
                          {ls ? `${ls.code} · ${ls.title}` : slug}
                        </span>
                        <Link
                          href={ls ? `/shenlun/method/${ls.slug}` : "/shenlun/method"}
                          prefetch={false}
                          className="text-accent hover:underline"
                        >
                          回看该节 →
                        </Link>
                      </div>
                      <p className="whitespace-pre-wrap leading-5 text-muted">
                        {note.noteText}
                      </p>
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

            {filteredExpressions.length === 0 ? (
              <EmptyState
                compact
                title="没有匹配的规范词转化条目"
                description="试试更换搜索关键词或切换到「全部」主题。"
              />
            ) : (
              <div className="grid gap-2.5 md:grid-cols-2">
                {filteredExpressions.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-1.5 rounded-card border border-line bg-surface-2 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-2xs">
                      <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-subtle">
                        {item.theme}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyExpr(item.id, item.formal)}
                        className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-muted hover:text-ink"
                      >
                        {copiedExprId === item.id ? (
                          <>
                            <Check className="size-3 text-positive" />
                            已复制
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            复制
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-muted line-through decoration-line-strong">
                      {item.colloquial}
                    </p>
                    <p className="font-medium leading-5 text-ink">
                      → {item.formal}
                    </p>
                    <p className="text-[11px] text-subtle">{item.usage}</p>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </ShenlunPage>
  );
}
