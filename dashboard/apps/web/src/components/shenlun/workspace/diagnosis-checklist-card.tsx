"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BookOpen, CheckCheck, ChevronDown, ChevronRight, MapPin, Wand2 } from "lucide-react";
import type {
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
const ERROR_CAUSE_HREF: Readonly<Record<ShenlunUnifiedErrorCause, string>> = {
  "audit-drift": "/shenlun/learn/sl-01-audit-elements",
  "material-miss": "/shenlun/learn/sl-02-reading-signals",
  "process-as-result": "/shenlun/learn/sl-04-summary-single",
  "grouping-weak": "/shenlun/learn/sl-03-refine-compress",
  "word-overflow": "/shenlun/learn/sl-05-summary-compound",
  "format-defect": "/shenlun/learn/sl-12-gongwen-format",
};
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import type { SmallPointClue } from "@/lib/shenlun-small-checks";
import { cn } from "@/lib/cn";
import {
  CLUE_BADGE,
  ESSAY_STATUSES,
  POINT_STATUSES,
} from "@/components/shenlun/workspace/diagnosis-panel-meta";

function WeakCauseEditor({
  itemKind,
  itemId,
  causes,
  noteValue,
  placeholder,
  onToggleCause,
  onChangeNote,
  onSaveNote,
}: {
  itemKind: ShenlunReviewItemKind;
  itemId: string;
  causes: readonly ShenlunUnifiedErrorCause[];
  noteValue: string;
  placeholder: string;
  onToggleCause: (cause: ShenlunUnifiedErrorCause) => void;
  onChangeNote: (val: string) => void;
  onSaveNote: (val: string) => void;
}) {
  return (
    <div className="space-y-2 border-t border-line pt-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-2xs text-subtle">错因：</span>
        {SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => {
          const selected = causes.includes(cause);
          return (
            <button
              key={`${itemKind}:${itemId}:${cause}`}
              type="button"
              onClick={() => onToggleCause(cause)}
              className={cn(
                "rounded-control border px-2 py-0.5 text-2xs transition-colors motion-reduce:transition-none",
                selected
                  ? "border-negative/50 bg-negative/15 font-medium text-negative"
                  : "border-line bg-surface text-subtle hover:text-ink",
              )}
            >
              {SHENLUN_ERROR_CAUSE_META[cause].shortLabel}
            </button>
          );
        })}
        {causes[0] && (
          <Link
            href={ERROR_CAUSE_HREF[causes[0]]}
            prefetch={false}
            className="ml-auto inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
          >
            <BookOpen className="size-3" />
            回看对应题型课
          </Link>
        )}
      </div>
      <input
        type="text"
        value={noteValue}
        onChange={(e) => onChangeNote(e.target.value)}
        onBlur={(e) => onSaveNote(e.target.value)}
        placeholder={placeholder}
        aria-label="记录失分原因与改进笔记"
        className="w-full rounded-control border border-line bg-surface px-2.5 py-1 text-2xs text-ink placeholder:text-subtle focus:border-accent"
      />
    </div>
  );
}

export function DiagnosisChecklistCard({
  question,
  attemptId,
  reviewMap,
  reviewProgress,
  anchorsByPoint,
  cluesByPointId,
  onUpsertReview,
  onBatchUpsertReviews,
  onLocateParagraph,
}: {
  question: ShenlunUnifiedQuestionProjection;
  attemptId: string;
  reviewMap: ReadonlyMap<string, ShenlunReviewRecord>;
  reviewProgress: {
    total: number;
    done: number;
    covered: number;
    partial: number;
    missed: number;
  };
  anchorsByPoint: ReadonlyMap<
    string,
    Array<{ referenceId: string; orgLabel: string; quote: string; note?: string }>
  >;
  cluesByPointId: ReadonlyMap<string, SmallPointClue>;
  onUpsertReview: (input: {
    attemptId: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: ShenlunUnifiedErrorCause[];
    note?: string | null;
  }) => Promise<void>;
  onBatchUpsertReviews: (
    attemptId: string,
    items: ReadonlyArray<{
      itemKind: ShenlunReviewItemKind;
      itemId: string;
      status: ShenlunReviewStatus;
      errorCauses?: readonly ShenlunUnifiedErrorCause[];
      note?: string | null;
    }>,
  ) => Promise<boolean>;
  onLocateParagraph: (paragraphId: string) => void;
}) {
  const [openAnchorPoints, setOpenAnchorPoints] = useState<
    Record<string, boolean>
  >({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const noteDraftsRef = useRef<Record<string, string>>({});

  const resolveNote = (draftKey: string, recNote: string | null | undefined): string | null => {
    const local = noteDraftsRef.current[draftKey];
    if (local !== undefined) {
      return local.trim() || null;
    }
    return recNote ?? null;
  };

  const setDraftNote = (draftKey: string, val: string) => {
    noteDraftsRef.current[draftKey] = val;
    setNoteDrafts((prev) => ({ ...prev, [draftKey]: val }));
  };

  const toggleCause = (
    draftKey: string,
    itemKind: ShenlunReviewItemKind,
    itemId: string,
    currentStatus: ShenlunReviewStatus,
    currentCauses: readonly ShenlunUnifiedErrorCause[],
    cause: ShenlunUnifiedErrorCause,
    recNote: string | null,
  ) => {
    const exists = currentCauses.includes(cause);
    const next = exists
      ? currentCauses.filter((c) => c !== cause)
      : [...currentCauses, cause];
    void onUpsertReview({
      attemptId,
      itemKind,
      itemId,
      status: currentStatus,
      errorCauses: next,
      note: resolveNote(draftKey, recNote),
    });
  };

  const savePointNote = (
    itemKind: ShenlunReviewItemKind,
    itemId: string,
    currentStatus: ShenlunReviewStatus,
    currentCauses: readonly ShenlunUnifiedErrorCause[],
    noteText: string,
  ) => {
    void onUpsertReview({
      attemptId,
      itemKind,
      itemId,
      status: currentStatus,
      errorCauses: [...currentCauses],
      note: noteText.trim() || null,
    });
  };

  const unreviewedSmallClueHits = !question.isEssay
    ? question.points.filter((p) => {
        if (reviewMap.has(`point:${p.pointId}`)) return false;
        const c = cluesByPointId.get(p.pointId);
        return c === "likely-covered" || c === "likely-partial";
      })
    : [];

  const remainingUnreviewedCount = question.isEssay
    ? question.essayCriteria.filter(
        (c) => !reviewMap.has(`essay_criterion:${c.criterionId}`),
      ).length
    : question.points.filter((p) => !reviewMap.has(`point:${p.pointId}`)).length;

  const [pendingBatchAction, setPendingBatchAction] = useState<
    null | "clues" | "remaining"
  >(null);

  const handlePrefillByClues = () => {
    const items = unreviewedSmallClueHits.map((p) => ({
      itemKind: "point" as const,
      itemId: p.pointId,
      status: (cluesByPointId.get(p.pointId) === "likely-covered"
        ? "covered"
        : "partial") as ShenlunReviewStatus,
    }));
    void onBatchUpsertReviews(attemptId, items);
    setPendingBatchAction(null);
  };

  const handleMarkRemainingCovered = () => {
    if (question.isEssay) {
      const items = question.essayCriteria
        .filter((c) => !reviewMap.has(`essay_criterion:${c.criterionId}`))
        .map((c) => ({
          itemKind: "essay_criterion" as const,
          itemId: c.criterionId,
          status: "adequate" as const,
        }));
      void onBatchUpsertReviews(attemptId, items);
      setPendingBatchAction(null);
      return;
    }
    const items = question.points
      .filter((p) => !reviewMap.has(`point:${p.pointId}`))
      .map((p) => ({
        itemKind: "point" as const,
        itemId: p.pointId,
        status: "covered" as const,
      }));
    void onBatchUpsertReviews(attemptId, items);
    setPendingBatchAction(null);
  };

  return (
    <section className="riso-card-sm space-y-2.5 border-2 border-line-strong bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-bold text-ink">
            {question.isEssay
              ? "大作文 5 维盲评与错因归档"
              : `逐点自评与错因归档（共 ${question.points.length} 条要点）`}
          </h3>
          <span
            data-shenlun-review-progress
            className={cn(
              "rounded-control border px-1.5 py-0.5 text-[11px] num",
              reviewProgress.done >= reviewProgress.total &&
                reviewProgress.total > 0
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-line-strong bg-riso-butter font-semibold text-riso-ink",
            )}
          >
            已自评 {reviewProgress.done}/{reviewProgress.total}
            {reviewProgress.done > 0
              ? question.isEssay
                ? `（优秀 ${reviewProgress.covered} · 达标 ${reviewProgress.partial} · 待改 ${reviewProgress.missed}）`
                : `（覆盖 ${reviewProgress.covered} · 部分 ${reviewProgress.partial} · 遗漏 ${reviewProgress.missed}）`
              : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {pendingBatchAction ? (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-control border border-line-strong bg-surface-2 px-2 py-0.5 text-[11px]">
              <span className="text-ink">
                {pendingBatchAction === "clues"
                  ? `关键词线索仅供参考，确认按线索预填 ${unreviewedSmallClueHits.length} 条？`
                  : `确认将未逐条核对的 ${remainingUnreviewedCount} 项标为${question.isEssay ? "达标" : "已命中"}？`}
              </span>
              <button
                type="button"
                onClick={
                  pendingBatchAction === "clues"
                    ? handlePrefillByClues
                    : handleMarkRemainingCovered
                }
                className="rounded-control bg-riso-butter px-2 py-0.5 font-bold text-riso-ink hover:bg-riso-coral"
              >
                确认写入
              </button>
              <button
                type="button"
                onClick={() => setPendingBatchAction(null)}
                className="px-1 text-muted hover:text-ink"
              >
                取消
              </button>
            </div>
          ) : (
            <>
              {unreviewedSmallClueHits.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingBatchAction("clues")}
                  className="tap-compact inline-flex h-7 items-center gap-1 rounded-control border border-line-strong bg-surface-2 px-2 text-[11px] font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
                >
                  <Wand2 className="size-3" />
                  按关键词预填 ({unreviewedSmallClueHits.length})
                </button>
              )}
              {remainingUnreviewedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setPendingBatchAction("remaining")}
                  className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-[11px] text-muted hover:text-ink"
                >
                  <CheckCheck className="size-3" />
                  其余标为{question.isEssay ? "达标" : "已命中"} ({remainingUnreviewedCount})
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {!question.isEssay
          ? question.points.map((point, idx) => {
              const rec = reviewMap.get(`point:${point.pointId}`);
              const status = rec?.status ?? null;
              const causes = rec?.errorCauses ?? [];
              const isWeak = status === "partial" || status === "missed";
              const pointAnchors = anchorsByPoint.get(point.pointId) ?? [];
              const anchorsOpen = Boolean(openAnchorPoints[point.pointId]);
              const clue = cluesByPointId.get(point.pointId) ?? "unknown";
              const draftKey = `${attemptId}:point:${point.pointId}`;
              const refSupportCount = point.referenceIds.length;
              const totalRefCount = Math.max(
                question.references.length,
                refSupportCount,
              );
              const isMultiSource = refSupportCount >= 2;

              return (
                <div
                  key={point.pointId}
                  data-shenlun-point-row={point.pointId}
                  className="space-y-2 rounded-control border border-line bg-surface-2 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium text-ink">
                          <span className="mr-1.5 font-mono text-2xs text-subtle">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          {point.label}
                        </p>
                        <span
                          title={
                            isMultiSource
                              ? `有 ${refSupportCount}/${totalRefCount} 份参考答案支持该要点，属高共识核心点`
                              : `仅源自 ${refSupportCount}/${totalRefCount} 份参考答案，属单源推断，同义表述即可`
                          }
                          className={cn(
                            "rounded-control border px-1.5 py-0.5 text-[11px]",
                            isMultiSource
                              ? "border-mark/35 bg-mark/10 text-mark"
                              : "border-line bg-surface text-subtle",
                          )}
                        >
                          {isMultiSource
                            ? `多源共识 ${refSupportCount}/${totalRefCount}`
                            : "单源参考"}
                        </span>
                        {!status && clue !== "unknown" && (
                          <span
                            title="基于二字词根的本地线索，仅作辅助判断，请结合语义自评"
                            className={cn(
                              "rounded-control border px-1.5 py-0.5 text-[11px]",
                              CLUE_BADGE[clue].cls,
                            )}
                          >
                            {CLUE_BADGE[clue].label}
                          </span>
                        )}
                      </div>

                      {point.materialEvidence.length > 0 && (
                        <div className="space-y-1 text-2xs text-subtle">
                          {point.materialEvidence.map((ev, evIdx) => (
                            <div
                              key={`${ev.paragraphId}-${evIdx}`}
                              className="flex flex-wrap items-baseline gap-2"
                            >
                              <span className="leading-5">
                                {evIdx === 0 ? "依据" : `补充${evIdx + 1}`}：「
                                {ev.quote}」
                              </span>
                              <button
                                type="button"
                                onClick={() => onLocateParagraph(ev.paragraphId)}
                                className="inline-flex shrink-0 items-center gap-0.5 text-accent hover:underline"
                              >
                                <MapPin className="size-3" />
                                定位原文
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {pointAnchors.length > 0 && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenAnchorPoints((prev) => ({
                                ...prev,
                                [point.pointId]: !anchorsOpen,
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                          >
                            {anchorsOpen ? (
                              <ChevronDown className="size-3" />
                            ) : (
                              <ChevronRight className="size-3" />
                            )}
                            参考答案落实句对照（{pointAnchors.length} 版）
                          </button>
                          {anchorsOpen && (
                            <div className="mt-1 space-y-1 rounded-control border border-line bg-surface p-2 text-[11px] leading-5">
                              {pointAnchors.map((anc, aIdx) => (
                                <p
                                  key={`${anc.referenceId}-${aIdx}`}
                                  className="text-muted"
                                >
                                  <strong className="text-ink">
                                    {anc.orgLabel}：
                                  </strong>
                                  {anc.quote}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {POINT_STATUSES.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          data-shenlun-point-status={opt.value}
                          onClick={() =>
                            void onUpsertReview({
                              attemptId,
                              itemKind: "point",
                              itemId: point.pointId,
                              status: opt.value,
                              errorCauses:
                                opt.value === "covered" ? [] : causes,
                              note: resolveNote(draftKey, rec?.note),
                            })
                          }
                          className={cn(
                            "rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
                            status === opt.value
                              ? opt.activeClass
                              : "border-line bg-surface text-muted hover:text-ink",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {isWeak && status && (
                    <WeakCauseEditor
                      itemKind="point"
                      itemId={point.pointId}
                      causes={causes}
                      noteValue={noteDrafts[draftKey] ?? rec?.note ?? ""}
                      placeholder="记录漏点/提炼失误原因（失焦自动保存至复盘档案）…"
                      onToggleCause={(cause) =>
                        toggleCause(
                          draftKey,
                          "point",
                          point.pointId,
                          status,
                          causes,
                          cause,
                          rec?.note ?? null,
                        )
                      }
                      onChangeNote={(val) => setDraftNote(draftKey, val)}
                      onSaveNote={(val) =>
                        savePointNote(
                          "point",
                          point.pointId,
                          status,
                          causes,
                          val,
                        )
                      }
                    />
                  )}
                </div>
              );
            })
          : question.essayCriteria.map((criterion, idx) => {
              const rec = reviewMap.get(
                `essay_criterion:${criterion.criterionId}`,
              );
              const status = rec?.status ?? null;
              const causes = rec?.errorCauses ?? [];
              const isWeak = status === "needs-work";
              const draftKey = `${attemptId}:essay:${criterion.criterionId}`;
              return (
                <div
                  key={criterion.criterionId}
                  className="space-y-2 rounded-control border border-line bg-surface-2 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-medium text-ink">
                        <span className="mr-1.5 font-mono text-2xs text-subtle">
                          0{idx + 1}
                        </span>
                        {criterion.label}
                      </p>
                      <ul className="space-y-0.5 text-2xs text-subtle">
                        {criterion.prompts.map((cp) => (
                          <li key={cp}>· {cp}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {ESSAY_STATUSES.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            void onUpsertReview({
                              attemptId,
                              itemKind: "essay_criterion",
                              itemId: criterion.criterionId,
                              status: opt.value,
                              errorCauses:
                                opt.value === "needs-work" ? causes : [],
                              note: resolveNote(draftKey, rec?.note),
                            })
                          }
                          className={cn(
                            "rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
                            status === opt.value
                              ? opt.activeClass
                              : "border-line bg-surface text-muted hover:text-ink",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {isWeak && status && (
                    <WeakCauseEditor
                      itemKind="essay_criterion"
                      itemId={criterion.criterionId}
                      causes={causes}
                      noteValue={noteDrafts[draftKey] ?? rec?.note ?? ""}
                      placeholder="记录该评分维度失分原因（失焦自动保存）…"
                      onToggleCause={(cause) =>
                        toggleCause(
                          draftKey,
                          "essay_criterion",
                          criterion.criterionId,
                          status,
                          causes,
                          cause,
                          rec?.note ?? null,
                        )
                      }
                      onChangeNote={(val) => setDraftNote(draftKey, val)}
                      onSaveNote={(val) =>
                        savePointNote(
                          "essay_criterion",
                          criterion.criterionId,
                          status,
                          causes,
                          val,
                        )
                      }
                    />
                  )}
                </div>
              );
            })}
      </div>
    </section>
  );
}
