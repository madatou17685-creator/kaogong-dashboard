"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Plus, Star, Trash2, X } from "lucide-react";
import type { ShenlunMaterial } from "@kg/tutorial";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";
import type {
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
} from "@kg/db";
import {
  SHENLUN_ANNOTATION_TAGS,
  SHENLUN_ANNOTATION_TAG_META,
} from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";
import { scrollIntoViewSafe } from "@/lib/motion";

const TAG_STYLE: Record<
  ShenlunAnnotationTag,
  { bg: string; border: string; text: string }
> = {
  problem: {
    bg: "bg-negative/15",
    border: "border-negative/40",
    text: "text-negative",
  },
  cause: {
    bg: "bg-warning/15",
    border: "border-warning/40",
    text: "text-warning",
  },
  measure: {
    bg: "bg-accent/15",
    border: "border-accent/40",
    text: "text-accent",
  },
  effect: {
    bg: "bg-positive/15",
    border: "border-positive/40",
    text: "text-positive",
  },
  quote: {
    bg: "bg-mark/20",
    border: "border-mark/50",
    text: "text-mark",
  },
};

interface PendingSelection {
  materialId: string;
  paragraphId: string;
  startOffset: number;
  endOffset: number;
  quote: string;
}

function renderHighlightedParagraph(
  text: string,
  annotations: readonly ShenlunAnnotationRecord[],
  onSelectAnnotation: (ann: ShenlunAnnotationRecord) => void,
) {
  if (annotations.length === 0) return text;
  const sorted = [...annotations].sort((a, b) => a.startOffset - b.startOffset);
  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (const ann of sorted) {
    const start = Math.max(cursor, Math.min(ann.startOffset, text.length));
    const end = Math.max(start, Math.min(ann.endOffset, text.length));
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    if (end > start) {
      const style = TAG_STYLE[ann.tag];
      nodes.push(
        <mark
          key={ann.id}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAnnotation(ann);
          }}
          title={`${SHENLUN_ANNOTATION_TAG_META[ann.tag].label}${ann.refinedPhrase ? `：${ann.refinedPhrase}` : ""}`}
          className={cn(
            "cursor-pointer rounded-[2px] border-b px-0.5 text-ink transition-colors hover:brightness-95",
            style.bg,
            style.border,
          )}
        >
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  }
  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }
  return nodes;
}

export function MaterialAnnotator({
  materials,
  questionMaterialIds,
  isEssay,
  annotations,
  allowXRay,
  focusedParagraphId,
  evidenceParagraphIds,
  methodModel,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onInsertPhrase,
}: {
  materials: readonly ShenlunMaterial[];
  questionMaterialIds: readonly string[];
  isEssay: boolean;
  annotations: readonly ShenlunAnnotationRecord[];
  /** 仅复盘阶段为 true，严防写作期剧透 */
  allowXRay: boolean;
  focusedParagraphId: string | null;
  evidenceParagraphIds: readonly string[];
  methodModel: ShenlunMethodModelArtifact | null;
  onCreateAnnotation: (input: {
    materialId: string;
    paragraphId: string;
    startOffset: number;
    endOffset: number;
    quote: string;
    tag: ShenlunAnnotationTag;
  }) => Promise<ShenlunAnnotationRecord | null>;
  onUpdateAnnotation: (
    ann: ShenlunAnnotationRecord,
    patch: {
      tag?: ShenlunAnnotationTag;
      refinedPhrase?: string | null;
      starred?: boolean;
    },
  ) => Promise<void>;
  onDeleteAnnotation: (id: string) => Promise<void>;
  onInsertPhrase?: (phrase: string) => void;
}) {
  const [showOtherMaterials, setShowOtherMaterials] = useState(isEssay);
  const [xrayOn, setXrayOn] = useState(false);
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [activeAnnId, setActiveAnnId] = useState<string | null>(null);
  const [editingPhrase, setEditingPhrase] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const qMatSet = useMemo(
    () => new Set(questionMaterialIds),
    [questionMaterialIds],
  );
  const primaryMaterials = useMemo(() => {
    if (qMatSet.size === 0) return [...materials].sort((a, b) => a.ordinal - b.ordinal);
    return materials
      .filter((m) => qMatSet.has(m.materialId))
      .sort((a, b) => a.ordinal - b.ordinal);
  }, [materials, qMatSet]);
  const secondaryMaterials = useMemo(
    () =>
      materials
        .filter((m) => !qMatSet.has(m.materialId))
        .sort((a, b) => a.ordinal - b.ordinal),
    [materials, qMatSet],
  );

  const visibleMaterials = showOtherMaterials
    ? [...primaryMaterials, ...secondaryMaterials].sort(
        (a, b) => a.ordinal - b.ordinal,
      )
    : primaryMaterials;

  const evidenceSet = useMemo(
    () => new Set(allowXRay ? evidenceParagraphIds : []),
    [allowXRay, evidenceParagraphIds],
  );

  const trapByParagraph = useMemo(() => {
    const map = new Map<
      string,
      Array<{ quote: string; trap: string | null; note: string }>
    >();
    if (!allowXRay || !xrayOn || !methodModel) return map;
    for (const c of methodModel.model.candidates) {
      const list = map.get(c.paragraphId) ?? [];
      list.push({ quote: c.quote, trap: c.trap, note: c.note });
      map.set(c.paragraphId, list);
    }
    return map;
  }, [allowXRay, methodModel, xrayOn]);

  const annsByParagraph = useMemo(() => {
    const map = new Map<string, ShenlunAnnotationRecord[]>();
    for (const ann of annotations) {
      const list = map.get(ann.paragraphId) ?? [];
      list.push(ann);
      map.set(ann.paragraphId, list);
    }
    return map;
  }, [annotations]);

  const activeAnn = useMemo(
    () => annotations.find((a) => a.id === activeAnnId) ?? null,
    [activeAnnId, annotations],
  );

  useEffect(() => {
    if (!focusedParagraphId) return;
    const el = document.getElementById(`sl2-para-${focusedParagraphId}`);
    if (el) {
      scrollIntoViewSafe(el, { block: "center" });
    }
  }, [focusedParagraphId]);

  // 键盘快捷键 1-5 快速标色（排除正在输入文本框的场景）
  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, [contenteditable="true"], [contenteditable=""]',
        )
      ) {
        return;
      }
      if (event.key === "Escape") {
        setPending(null);
        return;
      }
      const idx = Number(event.key) - 1;
      const tag = SHENLUN_ANNOTATION_TAGS[idx];
      if (!tag) return;
      event.preventDefault();
      void onCreateAnnotation({ ...pending, tag }).then((created) => {
        setPending(null);
        window.getSelection()?.removeAllRanges();
        if (created) {
          setActiveAnnId(created.id);
          setEditingPhrase(created.refinedPhrase ?? "");
        }
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCreateAnnotation, pending]);

  const captureParagraphSelection = (
    containerEl: HTMLElement,
    materialId: string,
    paragraphId: string,
    paragraphText: string,
  ) => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      return;
    }
    const range = selection.getRangeAt(0);
    const bodyEl = containerEl.querySelector("[data-para-body]");
    const rawText = selection.toString();
    const selectedText = rawText.trim();
    if (selectedText.length < 2) return;

    let startOffset = -1;
    if (
      bodyEl &&
      bodyEl.contains(range.startContainer) &&
      bodyEl.contains(range.endContainer)
    ) {
      const preRange = range.cloneRange();
      preRange.selectNodeContents(bodyEl);
      preRange.setEnd(range.startContainer, range.startOffset);
      const leadingTrim = rawText.length - rawText.trimStart().length;
      const candidate = preRange.toString().length + leadingTrim;
      if (
        paragraphText.slice(candidate, candidate + selectedText.length) ===
        selectedText
      ) {
        startOffset = candidate;
      } else {
        startOffset = paragraphText.indexOf(
          selectedText,
          Math.max(0, candidate - 4),
        );
      }
    }

    if (startOffset < 0) {
      startOffset = paragraphText.indexOf(selectedText);
    }
    if (startOffset < 0) return;

    setActiveAnnId(null);
    setPending({
      materialId,
      paragraphId,
      startOffset,
      endOffset: startOffset + selectedText.length,
      quote: selectedText,
    });
  };

  const scrollToMaterial = (materialId: string) => {
    const el = document.getElementById(`sl2-mat-${materialId}`);
    if (el) scrollIntoViewSafe(el, { block: "start" });
  };

  return (
    <div
      ref={containerRef}
      data-shenlun-material-pane
      className="flex h-full flex-col overflow-hidden bg-surface"
    >
      {/* 顶部材料索引条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {visibleMaterials.map((m) => (
            <button
              key={m.materialId}
              type="button"
              onClick={() => scrollToMaterial(m.materialId)}
              className="rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
            >
              资料 {m.ordinal}
            </button>
          ))}
          {secondaryMaterials.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOtherMaterials((v) => !v)}
              className="rounded-control border border-dashed border-line px-2 py-1 text-2xs text-subtle hover:text-ink"
            >
              {showOtherMaterials
                ? "仅看本题材料"
                : `+ 其余 ${secondaryMaterials.length} 份`}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-2xs text-subtle">
            划词标要素 <span className="num">({annotations.length})</span>
          </span>
          {allowXRay && methodModel && (
            <button
              type="button"
              data-shenlun-xray-toggle
              onClick={() => setXrayOn((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2 py-1 text-2xs transition-colors",
                xrayOn
                  ? "border-mark/50 bg-mark/15 text-mark"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              <Eye className="size-3" />
              {xrayOn ? "关闭透视镜" : "采分/陷阱透视"}
            </button>
          )}
        </div>
      </div>

      {/* 划词快速标色浮条 */}
      {pending && (
        <div
          data-shenlun-tag-bar
          className="flex flex-wrap items-center justify-between gap-2 border-b border-mark/40 bg-mark/10 px-3 py-2 text-xs"
        >
          <span className="min-w-0 truncate text-ink">
            已选：「{pending.quote.slice(0, 28)}
            {pending.quote.length > 28 ? "…" : ""}」
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {SHENLUN_ANNOTATION_TAGS.map((tag) => {
              const meta = SHENLUN_ANNOTATION_TAG_META[tag];
              const style = TAG_STYLE[tag];
              return (
                <button
                  key={tag}
                  type="button"
                  data-shenlun-tag-btn={tag}
                  onClick={() => {
                    void onCreateAnnotation({ ...pending, tag }).then(
                      (created) => {
                        setPending(null);
                        window.getSelection()?.removeAllRanges();
                        if (created) {
                          setActiveAnnId(created.id);
                          setEditingPhrase(created.refinedPhrase ?? "");
                        }
                      },
                    );
                  }}
                  className={cn(
                    "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                    style.bg,
                    style.border,
                    style.text,
                  )}
                >
                  <span className="mr-1 opacity-60 num">{meta.shortcut}</span>
                  {meta.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPending(null)}
              aria-label="取消划词"
              className="rounded-control p-1 text-subtle hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 选中批注的提炼与操作条 */}
      {activeAnn && (
        <div className="space-y-2 border-b border-accent/30 bg-surface-2/80 px-3 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "rounded-[2px] border px-1.5 py-0.5 text-2xs font-medium",
                TAG_STYLE[activeAnn.tag].bg,
                TAG_STYLE[activeAnn.tag].border,
                TAG_STYLE[activeAnn.tag].text,
              )}
            >
              {SHENLUN_ANNOTATION_TAG_META[activeAnn.tag].label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void onUpdateAnnotation(activeAnn, {
                    starred: !activeAnn.starred,
                  })
                }
                className={cn(
                  "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-2xs",
                  activeAnn.starred
                    ? "border-mark/50 bg-mark/15 text-mark"
                    : "border-line text-muted hover:text-ink",
                )}
              >
                <Star className="size-3" />
                {activeAnn.starred ? "已收入积累本" : "收入积累本"}
              </button>
              {onInsertPhrase && (
                <button
                  type="button"
                  onClick={() =>
                    onInsertPhrase(editingPhrase.trim() || activeAnn.quote)
                  }
                  className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2 py-0.5 text-2xs text-accent hover:bg-accent/15"
                >
                  <Plus className="size-3" />
                  插入正文
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void onDeleteAnnotation(activeAnn.id);
                  setActiveAnnId(null);
                }}
                aria-label="删除批注"
                className="rounded-control p-1 text-subtle hover:text-negative"
              >
                <Trash2 className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveAnnId(null)}
                aria-label="关闭"
                className="rounded-control p-1 text-subtle hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
          <p className="text-2xs leading-5 text-muted">「{activeAnn.quote}」</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={editingPhrase}
              onChange={(e) => setEditingPhrase(e.target.value)}
              onBlur={() =>
                void onUpdateAnnotation(activeAnn, {
                  refinedPhrase: editingPhrase.trim() || null,
                })
              }
              placeholder="提炼成申论规范短语（自动同步右侧要点箱）…"
              className="flex-1 rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink focus:border-accent"
            />
          </div>
        </div>
      )}

      {/* 材料正文滚动区 */}
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
        {visibleMaterials.map((material) => (
          <article
            key={material.materialId}
            id={`sl2-mat-${material.materialId}`}
            className="space-y-3"
          >
            <header className="sticky top-0 z-10 -mx-5 border-y border-line bg-surface px-5 py-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-serif text-sm font-semibold text-ink">
                  {material.label}
                  {material.title ? ` · ${material.title}` : ""}
                </h3>
                <span className="text-2xs num text-subtle">
                  {material.paragraphs.length} 段
                </span>
              </div>
            </header>

            <div className="space-y-3">
              {material.paragraphs.map((paragraph, idx) => {
                const isFocused = focusedParagraphId === paragraph.paragraphId;
                const isEvidence = evidenceSet.has(paragraph.paragraphId);
                const pAnns = annsByParagraph.get(paragraph.paragraphId) ?? [];
                const xrayItems =
                  trapByParagraph.get(paragraph.paragraphId) ?? [];
                return (
                  <div
                    key={paragraph.paragraphId}
                    id={`sl2-para-${paragraph.paragraphId}`}
                    onMouseUp={(e) =>
                      captureParagraphSelection(
                        e.currentTarget,
                        material.materialId,
                        paragraph.paragraphId,
                        paragraph.text,
                      )
                    }
                    onTouchEnd={(e) =>
                      captureParagraphSelection(
                        e.currentTarget,
                        material.materialId,
                        paragraph.paragraphId,
                        paragraph.text,
                      )
                    }
                    className={cn(
                      "rounded-[2px] border-l-2 py-1 pl-3 pr-1 transition-colors",
                      isFocused
                        ? "border-l-mark bg-mark/10"
                        : isEvidence
                          ? "border-l-accent bg-accent/5"
                          : "border-l-transparent",
                    )}
                  >
                    <p className="text-[14.5px] leading-[1.85] text-ink/95">
                      <span className="mr-2 select-none font-mono text-2xs text-subtle">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span data-para-body={paragraph.paragraphId}>
                        {renderHighlightedParagraph(
                          paragraph.text,
                          pAnns,
                          (ann) => {
                            setPending(null);
                            setActiveAnnId(ann.id);
                            setEditingPhrase(ann.refinedPhrase ?? "");
                          },
                        )}
                      </span>
                    </p>
                    {xrayItems.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-dashed border-line pt-1.5 text-2xs">
                        {xrayItems.map((item, i) => (
                          <div
                            key={i}
                            className={cn(
                              "rounded-[2px] px-2 py-1",
                              item.trap
                                ? "bg-negative/10 text-negative"
                                : "bg-positive/10 text-positive",
                            )}
                          >
                            <span className="font-medium">
                              {item.trap ? "陷阱干扰" : "采分依据"}：
                            </span>
                            <span className="text-ink/85">{item.note}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
