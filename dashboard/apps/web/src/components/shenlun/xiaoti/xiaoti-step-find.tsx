"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import type {
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import {
  SHENLUN_ANNOTATION_TAG_META,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { useShenlunWorkspace } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { MaterialAnnotator } from "@/components/shenlun/workspace/material-annotator";
import { cn } from "@/lib/cn";

export interface XiaotiFindState {
  checked?: boolean;
  lastFocusedParagraphId?: string | null;
}

function normalizeMatch(text: string): string {
  return text.normalize("NFKC").replace(/\s+/gu, "");
}

function isQuoteMatched(a: string, b: string): boolean {
  const na = normalizeMatch(a);
  const nb = normalizeMatch(b);
  if (na.length < 3 || nb.length < 3) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  // 滑动 4 字片段交叉，容忍划线多带/少带几个连词
  if (nb.length >= 6) {
    let hits = 0;
    const chunks = Math.floor(nb.length / 4);
    for (let i = 0; i < chunks; i += 1) {
      const seg = nb.slice(i * 4, i * 4 + 4);
      if (na.includes(seg)) hits += 1;
    }
    return hits >= Math.max(1, Math.ceil(chunks * 0.5));
  }
  return false;
}

const TRAP_TYPE_LABELS: Record<string, string> = {
  process: "筹备流程 / 具体活动过程（常见丢分坑）",
  background: "大背景 / 铺垫叙述",
  "out-of-scope": "超范围 / 非本题对象",
  duplicate: "同义重复细节",
};

export function XiaotiStepFind({
  question,
  initialWorkspace,
  state,
  onChangeState,
  onAnnotationsChange,
  onGoGroup,
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialWorkspace: ShenlunQuestionWorkspaceData;
  state: XiaotiFindState;
  onChangeState: (next: XiaotiFindState) => void;
  onAnnotationsChange?: (annotations: ShenlunAnnotationRecord[]) => void;
  onGoGroup: () => void;
}) {
  const ws = useShenlunWorkspace({
    questionKey: question.questionKey,
    paperId: question.paperId,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    initial: initialWorkspace,
  });

  const onAnnotationsChangeRef = useRef(onAnnotationsChange);
  useEffect(() => {
    onAnnotationsChangeRef.current = onAnnotationsChange;
  }, [onAnnotationsChange]);
  const prevAnnotationsRef = useRef(ws.annotations);
  useEffect(() => {
    if (prevAnnotationsRef.current !== ws.annotations) {
      prevAnnotationsRef.current = ws.annotations;
      onAnnotationsChangeRef.current?.(ws.annotations);
    }
  }, [ws.annotations]);

  const [focusedPara, setFocusedPara] = useState<{
    id: string;
    seq: number;
  } | null>(
    state.lastFocusedParagraphId
      ? { id: state.lastFocusedParagraphId, seq: 1 }
      : null,
  );
  const [phraseDrafts, setPhraseDrafts] = useState<Record<string, string>>({});
  const phraseDraftsRef = useRef<Record<string, string>>({});

  const model = question.methodModel?.model ?? null;
  const checked = state.checked === true;

  const pointCandidates = useMemo(
    () => (model ? model.candidates.filter((c) => c.trap === null) : []),
    [model],
  );
  const trapCandidates = useMemo(
    () => (model ? model.candidates.filter((c) => c.trap !== null) : []),
    [model],
  );

  const matchSummary = useMemo(() => {
    const userQuotes = ws.annotations.map((a) => a.quote);
    const hitPoints = pointCandidates.filter((c) =>
      userQuotes.some((q) => isQuoteMatched(q, c.quote)),
    );
    const missedPoints = pointCandidates.filter(
      (c) => !hitPoints.some((h) => h.candidateId === c.candidateId),
    );
    const steppedTraps = trapCandidates.filter((c) =>
      userQuotes.some((q) => isQuoteMatched(q, c.quote)),
    );
    return { hitPoints, missedPoints, steppedTraps };
  }, [pointCandidates, trapCandidates, ws.annotations]);

  const evidenceParagraphIds = useMemo(() => {
    if (!checked || !model) return [];
    const set = new Set<string>();
    for (const c of model.candidates) {
      if (c.trap === null) set.add(c.paragraphId);
    }
    return [...set];
  }, [checked, model]);

  const handleUpdateAnnotation = async (
    ann: ShenlunAnnotationRecord,
    patch: {
      tag?: ShenlunAnnotationTag;
      refinedPhrase?: string | null;
      starred?: boolean;
    },
  ) => {
    await ws.upsertAnnotation({
      id: ann.id,
      materialId: ann.materialId,
      paragraphId: ann.paragraphId,
      startOffset: ann.startOffset,
      endOffset: ann.endOffset,
      quote: ann.quote,
      tag: patch.tag ?? ann.tag,
      refinedPhrase:
        patch.refinedPhrase !== undefined
          ? patch.refinedPhrase
          : ann.refinedPhrase,
      starred: patch.starred !== undefined ? patch.starred : ann.starred,
    });
  };

  return (
    <div data-shenlun-xiaoti-step="find" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        {/* 左栏：材料标注器 + 句级透视镜（核对找点后自动开启） */}
        <section className="rounded-card border border-line bg-surface p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium text-ink">
                第二步 · 原文找点 & 陷阱排雷
              </h3>
              <p className="text-2xs text-subtle">
                在左侧给定材料划选句子并打标（{model ? `参考含 ${pointCandidates.length} 处采分依据 / ${trapCandidates.length} 处陷阱` : "按要素标签摘录原句"}）。
              </p>
            </div>
            {model && (
              <button
                type="button"
                onClick={() =>
                  onChangeState({ ...state, checked: !checked })
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-xs font-medium transition-colors",
                  checked
                    ? "border-positive/50 bg-positive/15 text-positive"
                    : "border-accent/50 bg-accent/15 text-accent hover:bg-accent/20",
                )}
              >
                {checked ? (
                  <EyeOff className="size-3.5" />
                ) : (
                  <Eye className="size-3.5" />
                )}
                {checked ? "隐藏透视对照" : "核对找点（开句级透视镜）"}
              </button>
            )}
          </div>

          <div className="h-[620px] overflow-hidden rounded-control border border-line">
            <MaterialAnnotator
              materials={question.paperMaterials}
              questionMaterialIds={question.questionMaterialIds}
              isEssay={false}
              annotations={ws.annotations}
              paperAnnotations={initialWorkspace.paperAnnotations}
              currentQuestionKey={question.questionKey}
              allowXRay={checked && Boolean(model)}
              forceXRay={checked && Boolean(model)}
              focusedParagraphId={focusedPara?.id ?? null}
              focusedParagraphSeq={focusedPara?.seq ?? 0}
              evidenceParagraphIds={evidenceParagraphIds}
              methodModel={question.methodModel}
              onCreateAnnotation={async (input) => ws.upsertAnnotation(input)}
              onUpdateAnnotation={handleUpdateAnnotation}
              onDeleteAnnotation={async (id) => ws.removeAnnotation(id)}
            />
          </div>
        </section>

        {/* 右栏：我的标点清单 + 采分句/陷阱对照面板 */}
        <div className="space-y-4">
          {/* 我的标点清单 */}
          <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink">
                我划出的材料原句（{ws.annotations.length} 条）
              </span>
              <span className="text-2xs text-subtle">
                划词选中即可入栏，自动同步至题库复盘与下一步归并
              </span>
            </div>

            {ws.annotations.length === 0 ? (
              <div className="rounded-control border border-dashed border-line bg-surface-2/40 p-4 text-center text-xs text-subtle">
                还没有划选材料句。直接在左栏给定材料中拖选一段文字，选择要素标签即可加入这里。
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {ws.annotations.map((ann) => {
                  const tagMeta = SHENLUN_ANNOTATION_TAG_META[ann.tag];
                  return (
                    <div
                      key={ann.id}
                      className="space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-surface px-1.5 py-0.5 text-2xs font-medium text-accent">
                            {tagMeta.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedPara((prev) => ({
                                id: ann.paragraphId,
                                seq: (prev?.seq ?? 0) + 1,
                              }));
                              onChangeState({
                                ...state,
                                lastFocusedParagraphId: ann.paragraphId,
                              });
                            }}
                            className="text-2xs text-subtle hover:text-ink hover:underline"
                          >
                            定位 {ann.paragraphId}
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateAnnotation(ann, {
                                starred: !ann.starred,
                              })
                            }
                            aria-label={ann.starred ? "取消星标" : "星标金句"}
                            className={cn(
                              "rounded p-1 hover:bg-surface",
                              ann.starred ? "text-mark" : "text-subtle",
                            )}
                          >
                            <Star
                              className="size-3.5"
                              fill={ann.starred ? "currentColor" : "none"}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => void ws.removeAnnotation(ann.id)}
                            aria-label="删除摘录"
                            className="rounded p-1 text-subtle hover:bg-surface hover:text-negative"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="leading-5 text-ink">“{ann.quote}”</p>
                      <input
                        type="text"
                        value={phraseDrafts[ann.id] ?? ann.refinedPhrase ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          phraseDraftsRef.current[ann.id] = val;
                          setPhraseDrafts((prev) => ({ ...prev, [ann.id]: val }));
                        }}
                        onBlur={(e) => {
                          const nextVal = e.target.value.trim();
                          if ((ann.refinedPhrase ?? "") !== nextVal) {
                            void handleUpdateAnnotation(ann, {
                              refinedPhrase: nextVal || null,
                            });
                          }
                        }}
                        placeholder="顺手写下提炼词（失焦保存，例如：两业深度融合）"
                        className="w-full rounded-control border border-line bg-surface px-2 py-1 text-2xs text-ink focus:border-accent"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 核对找点对照卡（严格不作评分，仅做参考依据与陷阱比对） */}
          {model ? (
            <section className="space-y-3 rounded-card border border-line bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-ink">
                  <Sparkles className="size-3.5 text-accent" />
                  找点对照清单
                </div>
                <span className="text-2xs text-subtle">
                  文本线索对照，不作评分
                </span>
              </div>

              {!checked ? (
                <p className="rounded-control border border-line bg-surface-2/40 p-3 text-xs leading-5 text-muted">
                  先自己从左栏划出关键句再点击上方「核对找点（开句级透视镜）」，左栏将同步用绿线标出{" "}
                  <strong className="text-ink">{pointCandidates.length}</strong>{" "}
                  条参考采分依据、用红线划出{" "}
                  <strong className="text-ink">{trapCandidates.length}</strong>{" "}
                  条常见流程/背景陷阱。
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-control border border-positive/40 bg-positive/10 p-2">
                      <div className="text-2xs text-subtle">命中依据</div>
                      <div className="mt-0.5 text-sm font-medium tabular-nums text-positive">
                        {matchSummary.hitPoints.length} /{" "}
                        {pointCandidates.length}
                      </div>
                    </div>
                    <div className="rounded-control border border-warning/40 bg-warning/10 p-2">
                      <div className="text-2xs text-subtle">暂未划到</div>
                      <div className="mt-0.5 text-sm font-medium tabular-nums text-warning">
                        {matchSummary.missedPoints.length}
                      </div>
                    </div>
                    <div className="rounded-control border border-negative/40 bg-negative/10 p-2">
                      <div className="text-2xs text-subtle">误划陷阱</div>
                      <div className="mt-0.5 text-sm font-medium tabular-nums text-negative">
                        {matchSummary.steppedTraps.length} /{" "}
                        {trapCandidates.length}
                      </div>
                    </div>
                  </div>

                  {matchSummary.missedPoints.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-2xs font-medium text-warning">
                        暂未划到的参考采分句（点击定位段落）
                      </div>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                        {matchSummary.missedPoints.map((c) => (
                          <button
                            key={c.candidateId}
                            type="button"
                            onClick={() =>
                              setFocusedPara((prev) => ({
                                id: c.paragraphId,
                                seq: (prev?.seq ?? 0) + 1,
                              }))
                            }
                            className="block w-full rounded-control border border-line bg-surface-2/40 p-2 text-left hover:border-accent/50"
                          >
                            <div className="flex items-center justify-between gap-2 text-2xs text-subtle">
                              <span>
                                对应要点 {c.pointId ?? "--"} · {c.paragraphId}
                              </span>
                              <span className="text-accent">跳转原文 →</span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 leading-5 text-ink">
                              {c.quote}
                            </p>
                            <p className="mt-0.5 text-2xs text-muted">
                              {c.note}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {trapCandidates.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 text-2xs font-medium text-negative">
                        <ShieldAlert className="size-3.5" />
                        本题干扰/陷阱句解析（左栏已用删除线标红）
                      </div>
                      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                        {trapCandidates.map((t) => {
                          const stepped = matchSummary.steppedTraps.some(
                            (s) => s.candidateId === t.candidateId,
                          );
                          return (
                            <button
                              key={t.candidateId}
                              type="button"
                              onClick={() =>
                                setFocusedPara((prev) => ({
                                  id: t.paragraphId,
                                  seq: (prev?.seq ?? 0) + 1,
                                }))
                              }
                              className={cn(
                                "block w-full rounded-control border p-2 text-left",
                                stepped
                                  ? "border-negative/50 bg-negative/10"
                                  : "border-line bg-surface-2/30 hover:border-line-strong",
                              )}
                            >
                              <div className="flex items-center justify-between gap-2 text-2xs">
                                <span className="font-medium text-negative">
                                  {TRAP_TYPE_LABELS[t.trap ?? ""] ??
                                    "干扰信息"}
                                </span>
                                {stepped && (
                                  <span className="rounded bg-negative/20 px-1.5 py-0.5 text-2xs text-negative">
                                    刚才误划了这句
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-muted">
                                “{t.quote}”
                              </p>
                              <p className="mt-0.5 text-2xs text-subtle">
                                排雷理由：{t.note}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-card border border-line bg-surface p-4 text-xs text-muted">
              <div className="font-medium text-ink">
                旧题通用找点提示
              </div>
              <p className="mt-1 leading-5 text-subtle">
                本题暂无拆题干扰标注，重点沿用「段首总起 / 转折后半句 / 并列分号 / 冒号破折号」划选原文，划下的每句都会在下一步直接拖入归并分组框。
              </p>
            </section>
          )}

          {/* 下一步按钮 */}
          <div className="flex items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-3">
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <CheckCircle2
                className={cn(
                  "size-4",
                  ws.annotations.length > 0 ? "text-positive" : "text-subtle",
                )}
              />
              <span>
                已收拢 {ws.annotations.length} 句原文到摘录篮
              </span>
            </div>
            {ws.saveError && (
              <span className="text-2xs text-negative">{ws.saveError}</span>
            )}
            <button
              type="button"
              onClick={() => {
                for (const ann of ws.annotations) {
                  const localVal = phraseDraftsRef.current[ann.id];
                  if (
                    localVal !== undefined &&
                    localVal.trim() !== (ann.refinedPhrase ?? "")
                  ) {
                    void handleUpdateAnnotation(ann, {
                      refinedPhrase: localVal.trim() || null,
                    });
                  }
                }
                onGoGroup();
              }}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
            >
              进入归并分组与拼装
              <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
