"use client";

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
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import {
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  formatShenlunDuration,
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

type ReviewTab = "pending" | "revised" | "errors";

export const SHENLUN_ERROR_CAUSE_PRESCRIPTIONS: Readonly<
  Record<ShenlunUnifiedErrorCause, { label: string; href: string }>
> = {
  "audit-drift": {
    label: "复训白鹭审题四要素与行数预判（第 01 节）",
    href: "/shenlun/course/c01-audit-and-line-predict",
  },
  "material-miss": {
    label: "回练白鹭信号词与逻辑阅读（第 02 节）",
    href: "/shenlun/course/c02-keyword-logic-reading",
  },
  "process-as-result": {
    label: "复训就近合并与前置提炼规范化（第 03 节）",
    href: "/shenlun/course/c03-grouping-and-frontload",
  },
  "grouping-weak": {
    label: "复训就近合并与前置提炼（第 03 节）",
    href: "/shenlun/course/c03-grouping-and-frontload",
  },
  "word-overflow": {
    label: "去做大白话转规范词极限压字微训",
    href: "/shenlun/drills?tab=compress",
  },
  "format-defect": {
    label: "复训应用文分段五把钥匙与格式红线（第 06 节）",
    href: "/shenlun/course/c06-gongwen-five-keys",
  },
};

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
  starredAnnotations,
  initialPromotedAnnIds = [],
  initialProvince = "all",
  initialTab = "pending",
  isGuokaoBlueprint = false,
}: {
  manifest: ShenlunBankManifest;
  overview: ShenlunOverviewSnapshot;
  errorItems: readonly ShenlunErrorArchiveItem[];
  pointLabelMap?: Readonly<Record<string, string>>;
  starredAnnotations: readonly ShenlunAnnotationRecord[];
  initialPromotedAnnIds?: readonly string[];
  initialProvince?: ShenlunTrackFilter;
  initialTab?: ReviewTab;
  isGuokaoBlueprint?: boolean;
}) {
  const [tab, setTab] = useState<ReviewTab>(initialTab);
  const [province, setProvince] = useState<ShenlunTrackFilter>(initialProvince);
  const [starredList, setStarredList] = useState<ShenlunAnnotationRecord[]>(
    () => [...starredAnnotations],
  );
  const [promotedAnnIds, setPromotedAnnIds] = useState<string[]>(() => [
    ...initialPromotedAnnIds,
  ]);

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

  // 跨题申论能力矩阵统计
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

  const handleProvinceChange = (next: ShenlunTrackFilter) => {
    setProvince(next);
    persistShenlunProvinceFilter(next);
  };

  const questionByKey = useMemo(
    () => new Map(manifest.questions.map((q) => [q.questionKey, q])),
    [manifest.questions],
  );

  const pendingQueue = useMemo(() => {
    return manifest.questions
      .filter((q) => matchesShenlunTrackFilter(q, province))
      .map((q) => ({ q, progress: overview.questions[q.questionKey] }))
      .filter(
        ({ progress }) =>
          progress &&
          (progress.stage === "reviewing" ||
            progress.stage === "needs-revision" ||
            progress.stage === "drafting"),
      )
      .sort(
        (a, b) =>
          (b.progress?.latestUpdatedAt ?? 0) -
          (a.progress?.latestUpdatedAt ?? 0),
      );
  }, [manifest.questions, overview.questions, province]);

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

  const errorCauseProfile = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of filteredErrors) {
      for (const c of item.errorCauses) {
        counts.set(c, (counts.get(c) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([cause, count]) => {
        const typedCause = cause as ShenlunUnifiedErrorCause;
        return {
          cause,
          count,
          label: SHENLUN_ERROR_CAUSE_META[typedCause]?.label ?? cause,
          prescription: SHENLUN_ERROR_CAUSE_PRESCRIPTIONS[typedCause] ?? {
            label: "去专项微训场强化",
            href: "/shenlun/drills",
          },
        };
      });
  }, [filteredErrors]);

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
          管理我的武器库母版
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
            href="/shenlun/drills"
            className="text-2xs font-semibold text-accent hover:underline"
          >
            针对短板去专项微训 →
          </Link>
        </div>

        <div className="grid gap-2 sm:grid-cols-5">
          {typeMatrix.map((row) => (
            <div
              key={row.type}
              className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-2xs"
            >
              <p className="font-semibold text-ink">
                {row.type === "综合写作" ? "大作文" : row.type}
              </p>
              <p className="mt-1 num font-mono text-xs font-bold text-ink">
                已写 {row.practiced}/{row.total}
              </p>
              <p className="text-subtle num">二稿精修 {row.revised} 题</p>
            </div>
          ))}
        </div>

        {errorCauseProfile.length > 0 ? (
          <div className="grid gap-2 border-t border-line pt-2.5 sm:grid-cols-2">
            {errorCauseProfile.map((ec) => (
              <div
                key={ec.cause}
                className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-2xs"
              >
                <div>
                  <span className="font-bold text-negative num">
                    {ec.count} 次
                  </span>{" "}
                  <span className="font-semibold text-ink">{ec.label}</span>
                </div>
                <Link
                  href={ec.prescription.href}
                  className="shrink-0 font-semibold text-mark hover:underline"
                >
                  {ec.prescription.label} →
                </Link>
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
          showGuokaoHint={isGuokaoBlueprint}
        />

        <div className="riso-sheet inline-flex gap-1 p-1">
          {(
            [
              {
                id: "pending" as const,
                label: `待快评 / 精修 (${pendingQueue.length})`,
              },
              {
                id: "revised" as const,
                label: `二稿成长档案 (${revisedArchive.length})`,
              },
              {
                id: "errors" as const,
                label: `漏点与星标 (${filteredErrors.length + starredList.length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "tap-compact rounded-control px-3 py-1.5 text-xs font-medium transition-colors",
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

      {/* Tab 1: 待快评与二稿队列 */}
      {tab === "pending" ? (
        pendingQueue.length === 0 ? (
          <div className="riso-sheet p-6">
            <EmptyState
              title="当前没有积压的待复盘或草稿"
              description="做得漂亮！前往真题工坊练一道新题，或回看你的红笔二稿成长档案。"
            />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {pendingQueue.map(({ q, progress }) => {
              const isDraft = progress?.stage === "drafting";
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
                            : isDraft
                              ? "bg-warning/15 text-warning"
                              : "bg-riso-butter text-riso-ink",
                        )}
                      >
                        {needsRev
                          ? `待二稿补齐 ${progress?.weakItemCount ?? 0} 处`
                          : isDraft
                            ? "未完草稿"
                            : "待 10 秒快评"}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-ink">{q.title}</h3>
                    <p className="text-2xs text-subtle num">
                      已提交 {progress?.submittedCount ?? 0} 稿 · 最新字数{" "}
                      {progress?.latestCharCount ?? 0} 字
                      {(progress?.latestElapsedSec ?? 0) > 0
                        ? ` · 用时 ${formatShenlunDuration(progress!.latestElapsedSec)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-2.5">
                    {isDraft ? (
                      <Link
                        href={qHref(q.paperId, q.questionKey, "write")}
                        className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-3 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        <PenLine className="size-3.5" aria-hidden />
                        继续完成草稿
                      </Link>
                    ) : (
                      <>
                        <Link
                          href={qHref(q.paperId, q.questionKey, "review")}
                          className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-2xs font-medium text-ink hover:bg-surface-2"
                        >
                          <ClipboardCheck className="size-3.5" aria-hidden />
                          10 秒快评对照
                        </Link>
                        <Link
                          href={qHref(q.paperId, q.questionKey, "revise")}
                          className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-3 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                        >
                          <PenLine className="size-3.5" aria-hidden />
                          红笔二稿
                        </Link>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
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
            {revisedArchive.map(({ q, progress }) => (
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
                  <p className="text-2xs text-subtle num">
                    最新定稿 {progress?.latestCharCount ?? 0} 字
                    {(progress?.latestElapsedSec ?? 0) > 0
                      ? ` · 用时 ${formatShenlunDuration(progress!.latestElapsedSec)}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-line pt-2.5">
                  <Link
                    href={qHref(q.paperId, q.questionKey, "review", true)}
                    className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                  >
                    <FileDiff className="size-3.5" aria-hidden />
                    查看一稿 vs 二稿 Diff
                  </Link>
                  <Link
                    href={qHref(q.paperId, q.questionKey, "revise")}
                    className="riso-tool tap-compact inline-flex items-center gap-1 px-3 py-1.5 text-2xs text-muted hover:text-ink"
                  >
                    再磨一稿
                    <ArrowRight className="size-3" aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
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
                {filteredErrors.slice(0, 30).map((item) => {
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
                            className="shrink-0 font-semibold text-accent hover:underline"
                          >
                            去补漏 →
                          </Link>
                        ) : null}
                      </div>
                      <p className="mt-1 font-medium text-ink">{label}</p>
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
              </div>
            )}
          </section>

          <section className="riso-sheet space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-ink">
                材料星标好句摘录 ({starredList.length})
              </h2>
              <Star className="size-4 text-mark" aria-hidden />
            </div>
            {starredList.length === 0 ? (
              <p className="py-6 text-center text-xs text-subtle">
                读给定资料划词时点击「星标」，高价值规范表达会自动收录在此。
              </p>
            ) : (
              <div className="space-y-2">
                {starredList.map((ann) => (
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
                              已存入武器库
                            </>
                          ) : (
                            <>
                              <Plus className="size-3" aria-hidden />
                              存入武器库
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
    </ShenlunPage>
  );
}
