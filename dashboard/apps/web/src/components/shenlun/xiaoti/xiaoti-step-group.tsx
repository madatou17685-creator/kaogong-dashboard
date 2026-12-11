"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Layers3,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ShenlunAnnotationRecord } from "@kg/db";
import type {
  ShenlunSmallGroupDraft,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  assembleSmallQuestionDraft,
  checkLeadingWordBasis,
  type SmallAssembleFormat,
} from "@/lib/shenlun-small-checks";
import { countNonSpaceChars } from "@/components/shenlun/workspace/writing-editor";
import { cn } from "@/lib/cn";

export interface XiaotiGroupState {
  groups: ShenlunSmallGroupDraft[];
  format: SmallAssembleFormat;
  analysisSummary?: string;
  docTitle?: string;
  docSalutation?: string;
  docEnding?: string;
}

export function defaultXiaotiGroupState(
  question: ShenlunUnifiedQuestionProjection,
): XiaotiGroupState {
  let format: SmallAssembleFormat = "bullets";
  if (question.isShortReview) {
    format = "short-review";
  } else if (question.questionType === "公文写作") {
    format = "official-doc";
  } else if (
    question.province === "jiangsu-a" &&
    question.questionType === "归纳概括"
  ) {
    format = "one-paragraph";
  }
  return {
    groups: [
      { id: "grp-1", label: "", noteIds: [], draft: "" },
      { id: "grp-2", label: "", noteIds: [], draft: "" },
      { id: "grp-3", label: "", noteIds: [], draft: "" },
    ],
    format,
    analysisSummary: "",
    docTitle: "",
    docSalutation: "",
    docEnding: "",
  };
}

const FORMAT_OPTIONS: ReadonlyArray<{
  id: SmallAssembleFormat;
  label: string;
  hint: string;
}> = [
  { id: "one-paragraph", label: "一段话并列（江苏）", hint: "分号串联，去空帽" },
  { id: "bullets", label: "分条编号式", hint: "1. 概括词：做法+成效" },
  { id: "official-doc", label: "标准公文格式", hint: "标题+称谓+正文+落款" },
  { id: "short-review", label: "浙江短评式", hint: "标题+破题+叙议分层" },
];

export function XiaotiStepGroup({
  question,
  annotations,
  state,
  onChangeState,
  onAssembleToWrite,
  onOpenPhraseLibrary,
}: {
  question: ShenlunUnifiedQuestionProjection;
  annotations: readonly ShenlunAnnotationRecord[];
  state: XiaotiGroupState;
  onChangeState: (next: XiaotiGroupState) => void;
  onAssembleToWrite: (assembledDraft: string) => void;
  onOpenPhraseLibrary: () => void;
}) {
  const [showModelRef, setShowModelRef] = useState(false);

  const model = question.methodModel?.model ?? null;

  const materialCorpus = useMemo(
    () =>
      question.paperMaterials
        .filter(
          (m) =>
            question.questionMaterialIds.length === 0 ||
            question.questionMaterialIds.includes(m.materialId),
        )
        .map((m) => m.paragraphs.map((p) => p.text).join(""))
        .join("\n"),
    [question.paperMaterials, question.questionMaterialIds],
  );

  const annotationById = useMemo(
    () => new Map(annotations.map((a) => [a.id, a])),
    [annotations],
  );

  const assignedNoteIds = useMemo(() => {
    const set = new Set<string>();
    for (const g of state.groups) {
      for (const id of g.noteIds) set.add(id);
    }
    return set;
  }, [state.groups]);

  const unassignedAnnotations = useMemo(
    () => annotations.filter((a) => !assignedNoteIds.has(a.id)),
    [annotations, assignedNoteIds],
  );

  const previewDraft = useMemo(
    () =>
      assembleSmallQuestionDraft({
        groups: state.groups.map((g) => ({
          label: g.label,
          content: g.draft,
        })),
        format: state.format,
        analysisSummary: state.analysisSummary,
        docTitle: state.docTitle,
        docSalutation: state.docSalutation,
        docEnding: state.docEnding,
      }),
    [state],
  );

  const previewChars = useMemo(
    () => countNonSpaceChars(previewDraft),
    [previewDraft],
  );
  const maxChars = question.wordLimit?.max ?? null;

  const addGroup = () => {
    onChangeState({
      ...state,
      groups: [
        ...state.groups,
        {
          id: `grp-${Date.now()}`,
          label: "",
          noteIds: [],
          draft: "",
        },
      ],
    });
  };

  const removeGroup = (id: string) => {
    onChangeState({
      ...state,
      groups: state.groups.filter((g) => g.id !== id),
    });
  };

  const updateGroup = (
    id: string,
    patch: Partial<ShenlunSmallGroupDraft>,
  ) => {
    onChangeState({
      ...state,
      groups: state.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    });
  };

  const assignNoteToGroup = (noteId: string, targetGroupId: string) => {
    const ann = annotationById.get(noteId);
    onChangeState({
      ...state,
      groups: state.groups.map((g) => {
        const filtered = g.noteIds.filter((x) => x !== noteId);
        if (g.id !== targetGroupId) {
          return { ...g, noteIds: filtered };
        }
        const appendedText =
          ann?.refinedPhrase?.trim() || ann?.quote.slice(0, 28) || "";
        const nextDraft =
          g.draft.trim().length > 0
            ? `${g.draft.trim()}；${appendedText}`
            : appendedText;
        return {
          ...g,
          noteIds: [...filtered, noteId],
          draft: appendedText ? nextDraft : g.draft,
        };
      }),
    });
  };

  const unassignNote = (noteId: string, groupId: string) => {
    onChangeState({
      ...state,
      groups: state.groups.map((g) =>
        g.id === groupId
          ? { ...g, noteIds: g.noteIds.filter((x) => x !== noteId) }
          : g,
      ),
    });
  };

  return (
    <div data-shenlun-xiaoti-step="group" className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        {/* 左栏：未归并的摘录池 + 参考骨架对照 */}
        <div className="space-y-4">
          <section className="space-y-2.5 rounded-card border border-line bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium text-ink">
                  未入组摘录句（{unassignedAnnotations.length} /{" "}
                  {annotations.length}）
                </h3>
                <p className="text-2xs text-subtle">
                  点右方编号直接把这句收进对应桶并带入提炼词。
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPhraseLibrary}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-accent hover:border-accent/50"
              >
                <Sparkles className="size-3" />
                规范词转写表
              </button>
            </div>

            {annotations.length === 0 ? (
              <div className="rounded-control border border-dashed border-line bg-surface-2/40 p-3 text-xs text-subtle">
                第二步还没有划选原句。你也可以直接在右侧手动创建分桶并提炼概括词。
              </div>
            ) : unassignedAnnotations.length === 0 ? (
              <div className="rounded-control border border-positive/30 bg-positive/10 p-3 text-xs text-positive">
                全部 {annotations.length} 条材料摘录已归并进右侧分桶。
              </div>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {unassignedAnnotations.map((ann) => (
                  <div
                    key={ann.id}
                    className="space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5 text-xs"
                  >
                    <p className="leading-5 text-ink">“{ann.quote}”</p>
                    {ann.refinedPhrase && (
                      <div className="text-2xs font-medium text-accent">
                        提炼词：{ann.refinedPhrase}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-2xs text-subtle">收入：</span>
                      {state.groups.map((g, idx) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => assignNoteToGroup(ann.id, g.id)}
                          className="rounded border border-line bg-surface px-1.5 py-0.5 text-2xs text-muted hover:border-accent hover:text-accent"
                        >
                          组{idx + 1}
                          {g.label ? `(${g.label.slice(0, 4)})` : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 可折叠：标准 buckets 与 shapes 双版本对比 */}
          {model && (model.buckets.length > 0 || model.shapes.length > 0) && (
            <section className="rounded-card border border-line bg-surface p-4">
              <button
                type="button"
                onClick={() => setShowModelRef((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-medium text-ink"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Layers3 className="size-3.5 text-accent" />
                  参考归并桶与结构写法（{model.buckets.length} 桶 ·{" "}
                  {model.shapes.length} 版结构）
                </span>
                {showModelRef ? (
                  <ChevronDown className="size-4 text-subtle" />
                ) : (
                  <ChevronRight className="size-4 text-subtle" />
                )}
              </button>

              {showModelRef && (
                <div className="mt-3 space-y-3 border-t border-line pt-3 text-xs">
                  {model.buckets
                    .slice()
                    .sort((a, b) => a.order - b.order)
                    .map((b) => (
                      <div
                        key={b.bucketId}
                        className="rounded-control border border-line bg-surface-2/40 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-ink">
                            {b.order}. {b.label}
                          </span>
                          <span className="text-2xs text-subtle">
                            {b.labelSource === "material"
                              ? "材料原词"
                              : "近义提炼"}{" "}
                            · 含 {b.candidateIds.length} 句依据
                          </span>
                        </div>
                        <p className="mt-1 text-2xs leading-5 text-muted">
                          {b.rationale}
                        </p>
                      </div>
                    ))}

                  {model.shapes.map((s) => (
                    <div
                      key={`${s.version}-${s.label}`}
                      className="rounded-control border border-accent/30 bg-accent/5 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-accent">
                          {s.label}
                        </span>
                        <span className="text-2xs tabular-nums text-subtle">
                          约 {s.wordCount} 字
                        </span>
                      </div>
                      <p className="mt-1 text-2xs leading-5 text-ink">
                        骨架：{s.structure}
                      </p>
                      <p className="mt-0.5 text-2xs text-muted">
                        句式：{s.sentencePattern}
                      </p>
                      <p className="mt-0.5 text-2xs text-subtle">
                        适用：{s.bestFor} ｜ 风险：{s.risk}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* 右栏：分组定类工作卡 + 一键拼装进入成文 */}
        <div className="space-y-4">
          <section className="space-y-3 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium text-ink">
                  第三步 · 归并成桶 & 定前置概括词（4–8 字）
                </h3>
                <p className="text-2xs text-subtle">
                  输入前置概括词时自动校验是否出自材料原词（防生造伪概念），并实时计算预计字数。
                </p>
              </div>
              <button
                type="button"
                onClick={addGroup}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs font-medium text-ink hover:border-line-strong"
              >
                <Plus className="size-3" />
                新增分桶
              </button>
            </div>

            <div className="space-y-2.5">
              {state.groups.map((group, idx) => {
                const basis = group.label.trim()
                  ? checkLeadingWordBasis(group.label, materialCorpus)
                  : null;
                const charLen = countNonSpaceChars(
                  `${group.label}${group.draft}`,
                );
                return (
                  <div
                    key={group.id}
                    className="space-y-2 rounded-control border border-line bg-surface-2/30 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-ink">
                        第 {idx + 1} 组
                      </span>
                      <div className="flex items-center gap-2">
                        {basis && (
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-2xs",
                              basis.grounded
                                ? "bg-positive/15 text-positive"
                                : "bg-warning/15 text-warning",
                            )}
                          >
                            {basis.reason}
                          </span>
                        )}
                        <span className="text-2xs tabular-nums text-subtle">
                          约 {charLen} 字
                        </span>
                        {state.groups.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeGroup(group.id)}
                            aria-label={`删除第 ${idx + 1} 组`}
                            className="rounded p-1 text-subtle hover:text-negative"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={group.label}
                      onChange={(e) =>
                        updateGroup(group.id, { label: e.target.value })
                      }
                      placeholder="前置概括词（4–8字动宾/偏正结构，尽量取材料原词）"
                      className="w-full rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:border-accent"
                    />

                    {group.noteIds.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {group.noteIds.map((nid) => {
                          const ann = annotationById.get(nid);
                          return (
                            <span
                              key={nid}
                              className="inline-flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-2xs text-muted"
                            >
                              “{(ann?.quote ?? nid).slice(0, 14)}…”
                              <button
                                type="button"
                                onClick={() => unassignNote(nid, group.id)}
                                className="text-subtle hover:text-negative"
                                aria-label="移出本组"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <textarea
                      rows={2}
                      value={group.draft}
                      onChange={(e) =>
                        updateGroup(group.id, { draft: e.target.value })
                      }
                      placeholder="把本组摘录压成「做法/原因/成效」硬核短句（去掉“随着/不断/大力”和活动流程）"
                      className="w-full resize-y rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs leading-5 text-ink focus:border-accent"
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* 拼装成文格式与额外格式栏 */}
          <section className="space-y-3 rounded-card border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink">
                目标成文体式与拼装预览
              </span>
              <span
                className={cn(
                  "text-2xs tabular-nums",
                  maxChars && previewChars > maxChars
                    ? "font-medium text-negative"
                    : "text-subtle",
                )}
              >
                预计字数：{previewChars}
                {maxChars ? ` / ${maxChars} 字` : " 字"}
              </span>
            </div>

            <div className="grid gap-1.5 sm:grid-cols-2">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeState({ ...state, format: opt.id })}
                  className={cn(
                    "rounded-control border px-2.5 py-1.5 text-left text-xs transition-colors",
                    state.format === opt.id
                      ? "border-accent/50 bg-accent/15 text-accent"
                      : "border-line bg-surface-2/40 text-muted hover:text-ink",
                  )}
                >
                  <div className="font-medium">{opt.label}</div>
                  <div className="text-2xs opacity-80">{opt.hint}</div>
                </button>
              ))}
            </div>

            {(state.format === "official-doc" ||
              state.format === "short-review") && (
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={state.docTitle ?? ""}
                  onChange={(e) =>
                    onChangeState({ ...state, docTitle: e.target.value })
                  }
                  placeholder="标题（如：关于……的倡议书）"
                  className="rounded-control border border-line bg-surface-2/40 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                />
                {state.format === "official-doc" && (
                  <input
                    type="text"
                    value={state.docSalutation ?? ""}
                    onChange={(e) =>
                      onChangeState({
                        ...state,
                        docSalutation: e.target.value,
                      })
                    }
                    placeholder="称谓（如：各位市民朋友：）"
                    className="rounded-control border border-line bg-surface-2/40 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                  />
                )}
                <input
                  type="text"
                  value={state.docEnding ?? ""}
                  onChange={(e) =>
                    onChangeState({ ...state, docEnding: e.target.value })
                  }
                  placeholder={
                    state.format === "official-doc"
                      ? "结束语/落款与日期"
                      : "末段升华收束句"
                  }
                  className="rounded-control border border-line bg-surface-2/40 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
                />
              </div>
            )}

            <input
              type="text"
              value={state.analysisSummary ?? ""}
              onChange={(e) =>
                onChangeState({ ...state, analysisSummary: e.target.value })
              }
              placeholder="可选开头/总括阐释（综合分析建议先亮总观点；江苏归纳概括通常留空防凑水）"
              className="w-full rounded-control border border-line bg-surface-2/40 px-2.5 py-1.5 text-xs text-ink focus:border-accent"
            />

            {previewDraft && (
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-control border border-line bg-surface-2/40 p-3 font-sans text-xs leading-6 text-ink">
                {previewDraft}
              </pre>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAssembleToWrite(previewDraft)}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                {previewDraft
                  ? "携带归并底稿去工坊成文"
                  : "前往申论工坊写完整答卷"}
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
