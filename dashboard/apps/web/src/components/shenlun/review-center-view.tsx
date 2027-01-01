"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileDiff,
  PenLine,
  Plus,
  Sparkles,
  Star,
  StarOff,
} from "lucide-react";
import type { ShenlunBankManifest } from "@kg/tutorial";
import type {
  ShenlunAnnotationRecord,
  ShenlunErrorArchiveItem,
  ShenlunOverviewSnapshot,
  ShenlunRevisionGrowthSummary,
} from "@kg/db";
import { buildShenlunErrorCauseProfile } from "@/lib/shenlun-review-helpers";
import {
  computeSingleQuestionBudgetMin,
  formatPacingComparison,
} from "@/lib/shenlun-pacing";
import {
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  formatShenlunDuration,
  isShenlunShortReviewTitle,
  matchesShenlunTrackFilter,
  shenlunPaperProvinceDisplay,
  type ShenlunTrackFilter,
} from "@/lib/shenlun2-types";
import { ShenlunPage } from "@/components/shenlun/shenlun-page";
import {
  ShenlunProvinceFilter,
  persistShenlunProvinceFilter,
} from "@/components/shenlun/shenlun-province-filter";
import { EmptyState } from "@/components/states";
import { cn } from "@/lib/cn";

const DynamicReviewGoldSentencePicker = dynamic(
  () =>
    import("@/components/shenlun/review-gold-sentence-picker").then(
      (m) => m.ReviewGoldSentencePicker,
    ),
  { ssr: false },
);

type ReviewTab = "pending" | "revised" | "errors";

const PENDING_STAGE_PRIORITY: Record<string, number> = {
  reviewing: 0,
  "needs-revision": 1,
  drafting: 2,
};

function practiceTypeHref(type: string, province: ShenlunTrackFilter): string {
  const sp = new URLSearchParams({ view: "questions", type });
  if (province !== "all") sp.set("province", province);
  return `/shenlun/practice?${sp.toString()}`;
}

function qHref(
  paperId: string,
  questionKey: string,
  stage?: "write" | "review" | "revise",
  diff = false,
): string {
  const qid = questionKey.split("/")[1] ?? "q1";
  const sp = new URLSearchParams({ returnTo: "/shenlun/review" });
  if (stage && stage !== "write") sp.set("stage", stage);
  if (diff) sp.set("diff", "1");
  return `/shenlun/q/${paperId}/${qid}?${sp.toString()}`;
}

export function ReviewCenterView({
  manifest,
  overview,
  errorItems,
  pointLabelMap = {},
  growthByQuestion = {},
  revisionTextsByQuestion = {},
  initialCollectedGoldTexts = [],
  starredAnnotations,
  initialPromotedAnnIds = [],
  initialProvince = "all",
  initialTab = "pending",
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  errorItems: readonly ShenlunErrorArchiveItem[];
  pointLabelMap?: Readonly<Record<string, string>>;
  growthByQuestion?: Readonly<Record<string, ShenlunRevisionGrowthSummary>>;
  revisionTextsByQuestion?: Readonly<
    Record<
      string,
      {
        attemptId: string;
        mode: string;
        answerText: string;
        submittedAt: number;
      }
    >
  >;
  initialCollectedGoldTexts?: readonly string[];
  starredAnnotations: readonly ShenlunAnnotationRecord[];
  initialPromotedAnnIds?: readonly string[];
  initialProvince?: ShenlunTrackFilter;
  initialTab?: ReviewTab;
}) {
  const [tab, setTab] = useState<ReviewTab>(initialTab);
  const [province, setProvince] = useState<ShenlunTrackFilter>(initialProvince);
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [starredList, setStarredList] = useState<ShenlunAnnotationRecord[]>(
    () => [...starredAnnotations],
  );
  const [promotedAnnIds, setPromotedAnnIds] = useState<string[]>(() => [
    ...initialPromotedAnnIds,
  ]);
  const [collectedGoldTexts, setCollectedGoldTexts] = useState<Set<string>>(
    () => new Set(initialCollectedGoldTexts),
  );
  const [goldPickerTarget, setGoldPickerTarget] = useState<{
    questionKey: string;
    questionTitle: string;
    answerText: string;
    sourceMode: string;
  } | null>(null);

  const handlePromoteToArsenal = async (ann: ShenlunAnnotationRecord) => {
    if (promotedAnnIds.includes(ann.id)) return;
    const text = ann.refinedPhrase
      ? `【规范提炼】${ann.refinedPhrase}\n【材料原句】${ann.quote}`
      : ann.quote;
    const res = await fetch("/api/shenlun", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsertEssayAsset",
        id: `ann-${ann.id}`,
        kind: "custom_material",
        title: (ann.refinedPhrase || ann.quote).slice(0, 20),
        theme: SHENLUN_ANNOTATION_TAG_META[ann.tag]?.label ?? "材料好句",
        payloadJson: JSON.stringify({ text }),
      }),
    });
    if (res.ok) {
      setPromotedAnnIds((prev) =>
        prev.includes(ann.id) ? prev : [...prev, ann.id],
      );
    }
  };

  // 跨题申论能力矩阵统计（含浙江短评专项）
  const typeMatrix = useMemo(() => {
    const types = [
      "归纳概括",
      "综合分析",
      "提出对策",
      "公文写作",
      "综合写作",
    ] as const;
    return types.map((t) => {
      const qs = manifest.questions.filter(
        (q) => q.questionType === t && matchesShenlunTrackFilter(q, province),
      );
      const practiced = qs.filter(
        (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
      ).length;
      const revised = qs.filter(
        (q) => (overview.questions[q.questionKey]?.revisionCount ?? 0) > 0,
      ).length;
      return { type: t, total: qs.length, practiced, revised };
    });
  }, [manifest.questions, overview.questions, province]);

  const shortReviewSummary = useMemo(() => {
    const qs = manifest.questions.filter(
      (q) =>
        isShenlunShortReviewTitle(q.title) &&
        matchesShenlunTrackFilter(q, province),
    );
    const practiced = qs.filter(
      (q) => (overview.questions[q.questionKey]?.submittedCount ?? 0) > 0,
    ).length;
    return { total: qs.length, practiced };
  }, [manifest.questions, overview.questions, province]);

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvince(next);
    persistShenlunProvinceFilter(next);
  };

  const questionByKey = useMemo(
    () => new Map(manifest.questions.map((q) => [q.questionKey, q])),
    [manifest.questions],
  );

  const pendingReviewQueue = useMemo(() => {
    return manifest.questions
      .filter((q) => matchesShenlunTrackFilter(q, province))
      .map((q) => ({ q, progress: overview.questions[q.questionKey] }))
      .filter(
        ({ progress }) =>
          progress &&
          (progress.stage === "reviewing" ||
            progress.stage === "needs-revision"),
      )
      .sort((a, b) => {
        const pa = PENDING_STAGE_PRIORITY[a.progress?.stage ?? "reviewing"] ?? 9;
        const pb = PENDING_STAGE_PRIORITY[b.progress?.stage ?? "reviewing"] ?? 9;
        if (pa !== pb) return pa - pb;
        return (
          (b.progress?.latestUpdatedAt ?? 0) -
          (a.progress?.latestUpdatedAt ?? 0)
        );
      });
  }, [manifest.questions, overview.questions, province]);

  const draftQueue = useMemo(() => {
    return manifest.questions
      .filter((q) => matchesShenlunTrackFilter(q, province))
      .map((q) => ({ q, progress: overview.questions[q.questionKey] }))
      .filter(({ progress }) => progress && progress.stage === "drafting")
      .sort(
        (a, b) =>
          (b.progress?.latestUpdatedAt ?? 0) -
          (a.progress?.latestUpdatedAt ?? 0),
      );
  }, [manifest.questions, overview.questions, province]);

  const pendingQueue = useMemo(
    () => [...pendingReviewQueue, ...draftQueue],
    [draftQueue, pendingReviewQueue],
  );

  const revisedArchive = useMemo(() => {
    return manifest.questions
      .filter((q) => matchesShenlunTrackFilter(q, province))
      .map((q) => ({ q, progress: overview.questions[q.questionKey] }))
      .filter(({ progress }) => progress && progress.revisionCount > 0)
      .sort(
        (a, b) =>
          (b.progress?.latestSubmittedAt ?? 0) -
          (a.progress?.latestSubmittedAt ?? 0),
      );
  }, [manifest.questions, overview.questions, province]);

  const filteredErrors = useMemo(() => {
    return errorItems.filter((item) => {
      const q = questionByKey.get(item.questionKey);
      return q ? matchesShenlunTrackFilter(q, province) : true;
    });
  }, [errorItems, province, questionByKey]);

  const filteredStarred = useMemo(() => {
    return starredList.filter((ann) => {
      const q = questionByKey.get(ann.questionKey);
      return q ? matchesShenlunTrackFilter(q, province) : true;
    });
  }, [province, questionByKey, starredList]);

  const errorCauseProfile = useMemo(
    () => buildShenlunErrorCauseProfile(filteredErrors),
    [filteredErrors],
  );

  const allProvinceSummary = useMemo(() => {
    let otherPendingCount = 0;
    let otherRevisedCount = 0;
    let otherWrittenCount = 0;
    let totalWrittenCount = 0;
    for (const q of manifest.questions) {
      const progress = overview.questions[q.questionKey];
      if (!progress) continue;
      const isPending =
        progress.stage === "reviewing" ||
        progress.stage === "needs-revision" ||
        progress.stage === "drafting";
      const isRevised = progress.revisionCount > 0;
      const hasActivity = isPending || isRevised || progress.submittedCount > 0;
      if (hasActivity) totalWrittenCount += 1;
      if (province !== "all" && !matchesShenlunTrackFilter(q, province)) {
        if (isPending) otherPendingCount += 1;
        if (isRevised) otherRevisedCount += 1;
        if (hasActivity) otherWrittenCount += 1;
      }
    }
    const otherErrorsCount =
      province === "all" ? 0 : Math.max(0, errorItems.length - filteredErrors.length);
    const otherStarredCount =
      province === "all" ? 0 : Math.max(0, starredList.length - filteredStarred.length);
    return {
      otherPendingCount,
      otherRevisedCount,
      otherWrittenCount,
      totalWrittenCount,
      otherErrorsAndStarredCount: otherErrorsCount + otherStarredCount,
    };
  }, [
    errorItems.length,
    filteredErrors.length,
    filteredStarred.length,
    manifest.questions,
    overview.questions,
    province,
    starredList.length,
  ]);

  const hiddenOtherCountForActiveTab =
    province === "all"
      ? 0
      : tab === "pending"
        ? pendingQueue.length === 0
          ? allProvinceSummary.otherPendingCount || allProvinceSummary.otherWrittenCount
          : 0
        : tab === "revised"
          ? revisedArchive.length === 0
            ? allProvinceSummary.otherRevisedCount || allProvinceSummary.otherWrittenCount
            : 0
          : filteredErrors.length + filteredStarred.length === 0
            ? allProvinceSummary.otherErrorsAndStarredCount || allProvinceSummary.otherWrittenCount
            : 0;

  const provinceCounts = useMemo(
    () => ({
      all: manifest.counts.questions,
      "jiangsu-a": manifest.counts.byProvince["jiangsu-a"]?.questions ?? 0,
      "zhejiang-a": manifest.counts.byProvince["zhejiang-a"]?.questions ?? 0,
      guangdong: manifest.counts.byProvince.guangdong?.questions ?? 0,
      "guangdong-shishi": manifest.questions.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-shishi"),
      ).length,
      "guangdong-xianzhen": manifest.questions.filter((q) =>
        matchesShenlunTrackFilter(q, "guangdong-xianzhen"),
      ).length,
    }),
    [manifest.counts, manifest.questions],
  );

  const handleUnstar = async (ann: ShenlunAnnotationRecord) => {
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
    if (res.ok) {
      setStarredList((prev) => prev.filter((x) => x.id !== ann.id));
    }
  };

  return (
    <ShenlunPage
      active="review"
      eyebrow="学习 / 申论工坊 / 精修复盘"
      title="精修复盘"
      description="写 10 道新题不如改透 1 道旧题。这里集中管理你的待快评题目、红笔二稿 Diff 成长档案与高频漏点。"
      actions={
        <Link
          href="/shenlun/arsenal?tab=mine"
          className="riso-tool tap-control inline-flex min-h-9 items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          <Sparkles className="size-3.5 text-mark" aria-hidden />
          管理我的素材武器库
        </Link>
      }
    >
      {/* 跨题申论能力矩阵 & 失分病历画像 */}
      <section className="riso-sheet space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-mark" aria-hidden />
            <h2 className="font-display text-sm font-bold text-ink">
              个人申论能力与失分病历画像
            </h2>
          </div>
          <Link
            href="/shenlun/arsenal?mode=flashcard"
            className="tap-control inline-flex items-center text-2xs font-semibold text-accent hover:underline"
          >
            针对短板去规范词与压字默写 →
          </Link>
        </div>

        <div className="grid gap-2 sm:grid-cols-5">
          {typeMatrix.map((row) => (
            <Link
              key={row.type}
              href={practiceTypeHref(row.type, province)}
              className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-2xs transition-colors hover:border-line-strong hover:bg-surface-2"
            >
              <p className="font-semibold text-ink">
                {row.type === "综合写作" ? "大作文" : row.type}
              </p>
              <p className="mt-1 num font-mono text-xs font-bold text-ink">
                已写 {row.practiced}/{row.total}
              </p>
              <p className="text-subtle num">二稿精修 {row.revised} 题</p>
            </Link>
          ))}
        </div>

        {shortReviewSummary.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
            <span className="text-subtle">
              专项子题型 · 新闻短评 / 微评论已练{" "}
              <strong className="num text-ink">
                {shortReviewSummary.practiced}/{shortReviewSummary.total}
              </strong>{" "}
              题
            </span>
            <Link
              href={practiceTypeHref("新闻短评", province)}
              className="tap-control inline-flex items-center font-semibold text-mark hover:underline"
            >
              直达新闻短评真题 →
            </Link>
          </div>
        )}

        {errorCauseProfile.length > 0 ? (
          <div className="grid gap-2 border-t border-line pt-2.5 sm:grid-cols-2">
            {errorCauseProfile.map((ec) => (
              <div
                key={ec.key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-2xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-2xs font-semibold text-muted">
                    {ec.scopeTag}
                  </span>
                  <span className="font-bold text-negative num">
                    {ec.count} 次
                  </span>
                  <span className="font-semibold text-ink">{ec.label}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={ec.prescription.href}
                    className="tap-control inline-flex shrink-0 items-center font-semibold text-mark hover:underline"
                  >
                    {ec.prescription.label} →
                  </Link>
                  <Link
                    href={ec.prescription.practiceHref}
                    className="tap-control inline-flex shrink-0 items-center rounded-control border border-line bg-surface-2 px-2 py-1 text-[11px] text-muted hover:text-ink"
                  >
                    {ec.prescription.practiceLabel}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="border-t border-line pt-2 text-2xs text-subtle">
            在交卷后的「同屏 10 秒快评」中标记漏点后，这里会自动生成你的高频失分病历与定制补漏处方。
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ShenlunProvinceFilter
          value={province}
          onChange={handleProvinceChange}
          counts={provinceCounts}
          showGuokaoHint={false}
        />

        <div className="riso-sheet inline-flex gap-1 p-1">
          {(
            [
              {
                id: "pending" as const,
                label:
                  draftQueue.length > 0
                    ? `待快评 / 精修 (${pendingReviewQueue.length}) · 草稿 (${draftQueue.length})`
                    : `待快评 / 精修 (${pendingReviewQueue.length})`,
              },
              {
                id: "revised" as const,
                label: `二稿成长档案 (${revisedArchive.length})`,
              },
              {
                id: "errors" as const,
                label: `漏点与星标 (${filteredErrors.length + filteredStarred.length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-control px-3 py-1.5 text-xs font-medium transition-colors",
                tab === item.id
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 当前筛选考区为空但其他考区有作答时，醒目提示一键查看全部 */}
      {hiddenOtherCountForActiveTab > 0 ? (
        <section
          data-shenlun-other-province-banner
          className="riso-card-sm flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-mark bg-riso-butter/35 px-4 py-3 text-xs"
        >
          <p className="font-medium text-ink">
            当前考区筛选下暂无记录，但你还有{" "}
            <strong className="num font-mono text-mark">
              {hiddenOtherCountForActiveTab}
            </strong>{" "}
            篇其他考区作答未显示。
          </p>
          <button
            type="button"
            data-shenlun-show-all-provinces-btn
            onClick={() => handleProvinceChange("all")}
            className="riso-pill tap-control inline-flex min-h-10 shrink-0 items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            一键查看全部考区
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </section>
      ) : null}

      {/* 精修三步闭环引导条（仅全考区真正零记录时展示） */}
      {allProvinceSummary.totalWrittenCount === 0 &&
      pendingQueue.length === 0 &&
      revisedArchive.length === 0 ? (
        <section className="riso-sheet grid gap-3 border-l-4 border-l-mark p-4 text-xs sm:grid-cols-3">
          <div className="space-y-0.5">
            <p className="font-bold text-mark">① 限时一稿出卷</p>
            <p className="text-2xs leading-5 text-muted">
              在「真题考场」不看答案独立完成一稿，暴露真实漏点与字数超格问题。
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="font-bold text-mark">② 10 秒快评标错因</p>
            <p className="text-2xs leading-5 text-muted">
              对照多源采分点勾选覆盖/漏点并打上错因标签，自动开出对应课节补漏处方。
            </p>
          </div>
          <div className="space-y-0.5">
            <p className="font-bold text-mark">③ 红笔二稿看 Diff</p>
            <p className="text-2xs leading-5 text-muted">
              写 10 道新题不如改透 1 道旧题：挤水分、补漏点、换规范词，留存逐字对比成长档案。
            </p>
          </div>
        </section>
      ) : null}

      {/* Tab 1: 待快评与二稿队列 */}
      {tab === "pending" ? (
        pendingQueue.length === 0 ? (
          <div className="riso-sheet p-6">
            <EmptyState
              title="当前没有积压的待复盘或草稿"
              description="做得漂亮！前往真题模考练一道新题，或回看你的红笔二稿成长档案。"
            />
          </div>
        ) : (
          <div className="space-y-5">
            {pendingReviewQueue.length > 0 ? (
              <div className="space-y-2.5">
                {draftQueue.length > 0 ? (
                  <p className="text-2xs font-bold text-ink">
                    已交卷 · 待快评与红笔二稿（{pendingReviewQueue.length} 题）
                  </p>
                ) : null}
                <div className="grid gap-3 md:grid-cols-2">
                  {pendingReviewQueue.map(({ q, progress }) => {
                    const needsRev = progress?.stage === "needs-revision";
                    return (
                      <article
                        key={q.questionKey}
                        className="riso-sheet flex flex-col justify-between gap-3 p-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                            <span className="num font-mono font-semibold text-ink">
                              {q.year}{" "}
                              {shenlunPaperProvinceDisplay(q.province, q.paperId)} ·{" "}
                              {q.questionType}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 font-semibold",
                                needsRev
                                  ? "bg-negative/15 text-negative"
                                  : "bg-riso-butter text-riso-ink",
                              )}
                            >
                              {needsRev
                                ? `待二稿补齐 ${progress?.weakItemCount ?? 0} 处`
                                : "待 10 秒快评"}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-ink">{q.title}</h3>
                          <p className="text-2xs text-subtle num">
                            已提交 {progress?.submittedCount ?? 0} 稿 · 最新字数{" "}
                            {progress?.latestCharCount ?? 0} 字
                            {(progress?.latestElapsedSec ?? 0) > 0
                              ? (() => {
                                  const budgetMin = computeSingleQuestionBudgetMin({
                                    isEssay: q.questionType === "综合写作",
                                    isShortReview: isShenlunShortReviewTitle(q.title),
                                    questionType: q.questionType,
                                    maxScore: q.maxScore ?? null,
                                  });
                                  const cmp = formatPacingComparison(
                                    progress!.latestElapsedSec,
                                    budgetMin,
                                  );
                                  return cmp
                                    ? ` · ${cmp.label}`
                                    : ` · 用时 ${formatShenlunDuration(progress!.latestElapsedSec)}`;
                                })()
                              : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-2.5">
                          <Link
                            href={qHref(q.paperId, q.questionKey, "review")}
                            className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-2xs font-medium text-ink hover:bg-surface-2"
                          >
                            <ClipboardCheck className="size-3.5" aria-hidden />
                            10 秒快评对照
                          </Link>
                          <Link
                            href={qHref(q.paperId, q.questionKey, "revise")}
                            className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                          >
                            <PenLine className="size-3.5" aria-hidden />
                            红笔二稿
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {draftQueue.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-2xs font-bold text-muted">
                  未完草稿（{draftQueue.length} 题 · 尚未交卷，不计入上方「已写」统计）
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {draftQueue.map(({ q, progress }) => (
                    <article
                      key={q.questionKey}
                      className="riso-sheet flex flex-col justify-between gap-3 border-dashed p-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                          <span className="num font-mono font-semibold text-ink">
                            {q.year}{" "}
                            {shenlunPaperProvinceDisplay(q.province, q.paperId)} ·{" "}
                            {q.questionType}
                          </span>
                          <span className="rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">
                            未完草稿
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-ink">{q.title}</h3>
                        <p className="text-2xs text-subtle num">
                          未交卷草稿 · 当前 {progress?.latestCharCount ?? 0} 字
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-line pt-2.5">
                        <Link
                          href={qHref(q.paperId, q.questionKey, "write")}
                          className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                        >
                          <PenLine className="size-3.5" aria-hidden />
                          继续完成草稿
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {/* Tab 2: 红笔二稿成长档案 */}
      {tab === "revised" ? (
        revisedArchive.length === 0 ? (
          <div className="riso-sheet p-6">
            <EmptyState
              title="还没有完成二稿精修的题目"
              description="交卷对照后点击「红笔二稿精修」，就能在这里随时回看一稿 vs 二稿逐字 Diff。"
            />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {revisedArchive.map(({ q, progress }) => {
              const g = growthByQuestion[q.questionKey];
              const charDeltaLabel =
                g && g.firstCharCount > 0
                  ? `${g.firstCharCount} → ${g.latestCharCount} 字（${g.charDelta >= 0 ? "+" : ""}${g.charDelta}）`
                  : `最新定稿 ${progress?.latestCharCount ?? 0} 字`;
              const covLift =
                g && g.firstReviewedCount > 0 && g.latestReviewedCount > 0
                  ? `命中 ${g.firstCoveredCount}/${g.firstReviewedCount} → ${g.latestCoveredCount}/${g.latestReviewedCount}`
                  : null;
              const aiDelta =
                g && (g.latestAiScore !== null || g.latestAiTier)
                  ? g.firstAiScore !== null &&
                    g.latestAiScore !== null &&
                    g.firstAiScore !== g.latestAiScore
                    ? `AI 估分 ${g.firstAiScore} → ${g.latestAiScore}${g.latestAiTier ? `（${g.latestAiTier}）` : ""}`
                    : `${g.latestAiScore !== null ? `AI 估分 ${g.latestAiScore}` : ""}${g.latestAiTier ? ` · ${g.latestAiTier}` : ""}`
                  : null;
              return (
                <article
                  key={q.questionKey}
                  className="riso-sheet flex flex-col justify-between gap-3 p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-2xs">
                      <span className="num font-mono font-semibold text-ink">
                        {q.year}{" "}
                        {shenlunPaperProvinceDisplay(q.province, q.paperId)} ·{" "}
                        {q.questionType}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 font-semibold text-positive">
                        <CheckCircle2 className="size-3" aria-hidden />
                        共 {progress?.submittedCount ?? 0} 稿 · 精修{" "}
                        {progress?.revisionCount ?? 0} 次
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-ink">{q.title}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] num">
                      <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink">
                        {charDeltaLabel}
                      </span>
                      {covLift && (
                        <span className="rounded-control border border-positive/35 bg-positive/10 px-2 py-0.5 font-medium text-positive">
                          {covLift}
                        </span>
                      )}
                      {aiDelta && (
                        <span className="rounded-control border border-line-strong bg-riso-butter/70 px-2 py-0.5 font-semibold text-riso-ink">
                          {aiDelta}
                        </span>
                      )}
                      {(progress?.latestElapsedSec ?? 0) > 0 &&
                        (() => {
                          const budgetMin = computeSingleQuestionBudgetMin({
                            isEssay: q.questionType === "综合写作",
                            isShortReview: isShenlunShortReviewTitle(q.title),
                            questionType: q.questionType,
                            maxScore: q.maxScore ?? null,
                          });
                          const cmp = formatPacingComparison(
                            progress!.latestElapsedSec,
                            budgetMin,
                          );
                          return (
                            <span
                              className={cn(
                                cmp?.tone === "warn"
                                  ? "font-medium text-warning"
                                  : "text-subtle",
                              )}
                            >
                              {cmp
                                ? cmp.label
                                : `用时 ${formatShenlunDuration(progress!.latestElapsedSec)}`}
                            </span>
                          );
                        })()}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-2.5">
                    {revisionTextsByQuestion[q.questionKey]?.answerText ? (
                      <button
                        type="button"
                        data-collect-gold-sentence-btn={q.questionKey}
                        onClick={() => {
                          const rev = revisionTextsByQuestion[q.questionKey];
                          if (!rev) return;
                          setGoldPickerTarget({
                            questionKey: q.questionKey,
                            questionTitle: `${q.year} ${shenlunPaperProvinceDisplay(q.province, q.paperId)} · ${q.title}`,
                            answerText: rev.answerText,
                            sourceMode: rev.mode,
                          });
                        }}
                        className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-2xs font-semibold text-mark hover:bg-surface-2"
                      >
                        <Sparkles className="size-3.5" aria-hidden />
                        收金句入卡
                      </button>
                    ) : null}
                    <Link
                      href={qHref(q.paperId, q.questionKey, "review", true)}
                      className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                    >
                      <FileDiff className="size-3.5" aria-hidden />
                      查看一稿 vs 二稿 Diff
                    </Link>
                    <Link
                      href={qHref(q.paperId, q.questionKey, "revise")}
                      className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-2xs text-muted hover:text-ink"
                    >
                      再磨一稿
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : null}

      {/* Tab 3: 高频漏点与材料星标摘录 */}
      {tab === "errors" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="riso-sheet space-y-3 p-4">
            <h2 className="font-display text-sm font-bold text-ink">
              标记过的漏点与薄弱项 ({filteredErrors.length})
            </h2>
            {filteredErrors.length === 0 ? (
              <p className="py-6 text-center text-xs text-subtle">
                在交卷后的「10 秒快评」里点击标记漏点，会自动沉淀在这里便于考前复盘。
              </p>
            ) : (
              <div className="space-y-2">
                {(showAllErrors ? filteredErrors : filteredErrors.slice(0, 20)).map((item) => {
                  const q = questionByKey.get(item.questionKey);
                  const label =
                    pointLabelMap[
                      `${item.questionKey}|${item.itemKind}|${item.itemId}`
                    ] ?? item.itemId;
                  return (
                    <div
                      key={`${item.attemptId}-${item.itemId}`}
                      className="rounded-control border border-line bg-surface-2/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 text-2xs text-subtle">
                        <span className="truncate font-medium text-ink">
                          {q ? `${q.year} ${q.title}` : item.questionKey}
                        </span>
                        {q ? (
                          <Link
                            href={qHref(q.paperId, q.questionKey, "revise")}
                            className="tap-control inline-flex shrink-0 items-center font-semibold text-accent hover:underline"
                          >
                            去补漏 →
                          </Link>
                        ) : null}
                      </div>
                      <p className="mt-1 font-medium text-ink">{label}</p>
                      {item.note ? (
                        <p className="mt-1 text-2xs text-muted">{item.note}</p>
                      ) : null}
                      {item.errorCauses.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {item.errorCauses.map((c) => (
                            <span
                              key={c}
                              className="rounded-full bg-negative/12 px-2 py-0.5 text-2xs text-negative"
                            >
                              {SHENLUN_ERROR_CAUSE_META[c]?.shortLabel ?? c}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {filteredErrors.length > 20 && (
                  <button
                    type="button"
                    onClick={() => setShowAllErrors((v) => !v)}
                    className="w-full rounded-control border border-line bg-surface px-3 py-1.5 text-2xs font-medium text-muted hover:text-ink"
                  >
                    {showAllErrors
                      ? "收起列表"
                      : `展开全部 ${filteredErrors.length} 条漏点`}
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="riso-sheet space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-ink">
                材料星标好句摘录 ({filteredStarred.length})
              </h2>
              <Star className="size-4 text-mark" aria-hidden />
            </div>
            {filteredStarred.length === 0 ? (
              <p className="py-6 text-center text-xs text-subtle">
                {starredList.length > 0
                  ? "当前筛选省份暂无材料星标好句，切换「全部省份」可查看。"
                  : "读给定资料划词时点击「星标」，高价值规范表达会自动收录在此。"}
              </p>
            ) : (
              <div className="space-y-2">
                {filteredStarred.map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-control border border-line bg-surface-2/60 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-2xs text-subtle">
                      <span className="font-semibold text-mark">
                        {SHENLUN_ANNOTATION_TAG_META[ann.tag]?.label ?? ann.tag}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handlePromoteToArsenal(ann)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold transition-colors",
                            promotedAnnIds.includes(ann.id)
                              ? "bg-positive/15 text-positive"
                              : "bg-riso-butter/70 text-riso-ink hover:bg-riso-butter",
                          )}
                        >
                          {promotedAnnIds.includes(ann.id) ? (
                            <>
                              <Check className="size-3" aria-hidden />
                              已存入素材武器库
                            </>
                          ) : (
                            <>
                              <Plus className="size-3" aria-hidden />
                              存入素材武器库
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUnstar(ann)}
                          className="inline-flex items-center gap-1 text-subtle hover:text-negative"
                        >
                          <StarOff className="size-3" aria-hidden />
                          取消星标
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-ink">「{ann.quote}」</p>
                    {ann.refinedPhrase ? (
                      <p className="mt-1 text-2xs font-semibold text-accent">
                        规范提炼：{ann.refinedPhrase}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {goldPickerTarget ? (
        <DynamicReviewGoldSentencePicker
          questionKey={goldPickerTarget.questionKey}
          questionTitle={goldPickerTarget.questionTitle}
          answerText={goldPickerTarget.answerText}
          sourceMode={goldPickerTarget.sourceMode}
          collectedTexts={collectedGoldTexts}
          onCollected={(sentence) =>
            setCollectedGoldTexts((prev) => {
              const next = new Set(prev);
              next.add(sentence);
              return next;
            })
          }
          onClose={() => setGoldPickerTarget(null)}
        />
      ) : null}
    </ShenlunPage>
  );
}
