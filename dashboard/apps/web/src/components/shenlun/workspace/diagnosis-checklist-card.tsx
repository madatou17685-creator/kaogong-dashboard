"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, MapPin } from "lucide-react";
import type {
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import { PRIMARY_LESSON_FOR_ERROR_CAUSE } from "@kg/tutorial/shenlun-method";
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
  status,
  causes,
  noteValue,
  placeholder,
  showMethodLink,
  onToggleCause,
  onChangeNote,
  onSaveNote,
}: {
  itemKind: ShenlunReviewItemKind;
  itemId: string;
  status: ShenlunReviewStatus;
  causes: readonly ShenlunUnifiedErrorCause[];
  noteValue: string;
  placeholder: string;
  showMethodLink: boolean;
  onToggleCause: (cause: ShenlunUnifiedErrorCause) => void;
  onChangeNote: (val: string) => void;
  onSaveNote: (val: string) => void;
}) {
  return (
    <div className="space-y-2 border-t border-line/70 pt-2">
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
                "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                selected
                  ? "border-negative/50 bg-negative/15 text-negative"
                  : "border-line bg-surface text-subtle hover:text-ink",
              )}
            >
              {SHENLUN_ERROR_CAUSE_META[cause].shortLabel}
            </button>
          );
        })}
        {showMethodLink && causes[0] && (
          <Link
            href={`/shenlun/method/${PRIMARY_LESSON_FOR_ERROR_CAUSE[causes[0]]}`}
            prefetch={false}
            className="ml-auto inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
          >
            <BookOpen className="size-3" />
            回看对应方法课
          </Link>
        )}
      </div>
      <input
        type="text"
        value={noteValue}
        onChange={(e) => onChangeNote(e.target.value)}
        onBlur={(e) => onSaveNote(e.target.value)}
        placeholder={placeholder}
        aria-label={`${status} ${placeholder}`}
        className="w-full rounded-control border border-line bg-canvas/60 px-2.5 py-1 text-2xs text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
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
  onLocateParagraph: (paragraphId: string) => void;
}) {
  const [openAnchorPoints, setOpenAnchorPoints] = useState<
    Record<string, boolean>
  >({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const toggleCause = (
    itemKind: ShenlunReviewItemKind,
    itemId: string,
    currentStatus: ShenlunReviewStatus,
    currentCauses: readonly ShenlunUnifiedErrorCause[],
    cause: ShenlunUnifiedErrorCause,
    currentNote: string | null,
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
      note: currentNote,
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

  return (
    <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold text-ink">
            {question.isEssay
              ? "大作文 5 维盲评与错因归档"
              : `逐点自评与错因归档（共 ${question.points.length} 条要点）`}
          </h3>
          <span
            data-shenlun-review-progress
            className={cn(
              "rounded-[4px] border px-1.5 py-0.5 text-[11px] num",
              reviewProgress.done >= reviewProgress.total &&
                reviewProgress.total > 0
                ? "border-positive/40 bg-positive/10 text-positive"
                : "border-mark/40 bg-mark/10 text-mark",
            )}
          >
            已自评 {reviewProgress.done}/{reviewProgress.total}
            {reviewProgress.done > 0 && !question.isEssay
              ? `（覆盖 ${reviewProgress.covered} · 部分 ${reviewProgress.partial} · 遗漏 ${reviewProgress.missed}）`
              : ""}
          </span>
        </div>
        <span className="text-2xs text-subtle">
          标为未达标后勾选错因，自动同步全库复盘档案
        </span>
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

              return (
                <div
                  key={point.pointId}
                  data-shenlun-point-row={point.pointId}
                  className="space-y-2 rounded-control border border-line bg-surface-2/30 p-3"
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
                        {!status && clue !== "unknown" && (
                          <span
                            title="基于二字词根的本地线索，仅作辅助判断，请结合语义自评"
                            className={cn(
                              "rounded-[4px] border px-1.5 py-0.5 text-[11px]",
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
                            <div className="mt-1 space-y-1 rounded-[4px] border border-line/70 bg-surface p-2 text-[11px] leading-5">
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
                              note: rec?.note ?? null,
                            })
                          }
                          className={cn(
                            "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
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
                      status={status}
                      causes={causes}
                      noteValue={noteDrafts[draftKey] ?? rec?.note ?? ""}
                      placeholder="记录漏点/提炼失误原因（失焦自动保存至复盘档案）…"
                      showMethodLink={true}
                      onToggleCause={(cause) =>
                        toggleCause(
                          "point",
                          point.pointId,
                          status,
                          causes,
                          cause,
                          rec?.note ?? null,
                        )
                      }
                      onChangeNote={(val) =>
                        setNoteDrafts((prev) => ({ ...prev, [draftKey]: val }))
                      }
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
                  className="space-y-2 rounded-control border border-line bg-surface-2/30 p-3"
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
                              note: rec?.note ?? null,
                            })
                          }
                          className={cn(
                            "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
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
                      status={status}
                      causes={causes}
                      noteValue={noteDrafts[draftKey] ?? rec?.note ?? ""}
                      placeholder="记录该评分维度失分原因（失焦自动保存）…"
                      showMethodLink={false}
                      onToggleCause={(cause) =>
                        toggleCause(
                          "essay_criterion",
                          criterion.criterionId,
                          status,
                          causes,
                          cause,
                          rec?.note ?? null,
                        )
                      }
                      onChangeNote={(val) =>
                        setNoteDrafts((prev) => ({ ...prev, [draftKey]: val }))
                      }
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
