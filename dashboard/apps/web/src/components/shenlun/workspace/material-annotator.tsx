"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Eye, Plus, Star, Trash2, X } from "lucide-react";
import type { ShenlunMaterial } from "@kg/tutorial";
import type {
  ShenlunMethodCandidate,
  ShenlunMethodModelArtifact,
} from "@kg/tutorial/shenlun-method-model";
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

interface XRaySpan {
  start: number;
  end: number;
  candidate: ShenlunMethodCandidate;
}

/**
 * 把连续或忽略空白的 quote 精确映射回原文 [start, end] 区间，保证句级透视镜在真实材料上精准高亮。
 */
function findQuoteSpanInParagraph(
  paragraphText: string,
  quote: string,
): { start: number; end: number } | null {
  const direct = paragraphText.indexOf(quote);
  if (direct >= 0) {
    return { start: direct, end: direct + quote.length };
  }
  const cleanNeedle = quote.replace(/\s+/gu, "");
  if (cleanNeedle.length === 0) return null;

  let cleanHay = "";
  const indexMap: number[] = [];
  for (let i = 0; i < paragraphText.length; i += 1) {
    if (!/\s/u.test(paragraphText[i]!)) {
      cleanHay += paragraphText[i];
      indexMap.push(i);
    }
  }
  const idx = cleanHay.indexOf(cleanNeedle);
  if (idx < 0) return null;
  const start = indexMap[idx]!;
  const end = indexMap[idx + cleanNeedle.length - 1]! + 1;
  return { start, end };
}

function renderParagraphWithHighlights(input: {
  text: string;
  annotations: readonly ShenlunAnnotationRecord[];
  xraySpans: readonly XRaySpan[];
  selectedCandidateId: string | null;
  onSelectAnnotation: (ann: ShenlunAnnotationRecord) => void;
  onSelectCandidate: (cand: ShenlunMethodCandidate) => void;
}): React.ReactNode {
  const {
    text,
    annotations,
    xraySpans,
    selectedCandidateId,
    onSelectAnnotation,
    onSelectCandidate,
  } = input;

  if (annotations.length === 0 && xraySpans.length === 0) return text;

  // 收集全部切分边界，不丢失重叠划词或透视跨度
  const boundaries = new Set<number>([0, text.length]);
  for (const ann of annotations) {
    boundaries.add(Math.max(0, Math.min(ann.startOffset, text.length)));
    boundaries.add(Math.max(0, Math.min(ann.endOffset, text.length)));
  }
  for (const sp of xraySpans) {
    boundaries.add(Math.max(0, Math.min(sp.start, text.length)));
    boundaries.add(Math.max(0, Math.min(sp.end, text.length)));
  }
  const pts = [...boundaries].sort((a, b) => a - b);

  const nodes: React.ReactNode[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const start = pts[i]!;
    const end = pts[i + 1]!;
    if (end <= start) continue;

    const slice = text.slice(start, end);
    const matchingAnns = annotations.filter(
      (a) => a.startOffset <= start && a.endOffset >= end,
    );
    const matchingXRay = xraySpans.filter(
      (x) => x.start <= start && x.end >= end,
    );

    if (matchingAnns.length === 0 && matchingXRay.length === 0) {
      nodes.push(slice);
      continue;
    }

    const topAnn = matchingAnns[matchingAnns.length - 1] ?? null;
    const topXRay = matchingXRay[0]?.candidate ?? null;
    const isTrap = topXRay ? topXRay.trap !== null : false;
    const xraySelected =
      topXRay !== null && selectedCandidateId === topXRay.candidateId;

    const annStyle = topAnn ? TAG_STYLE[topAnn.tag] : null;
    const xrayClass = topXRay
      ? isTrap
        ? "bg-negative/10 text-muted line-through decoration-negative/70"
        : "bg-positive/15 underline decoration-positive/75 decoration-2 underline-offset-4"
      : "";

    const titleParts: string[] = [];
    if (topAnn) {
      titleParts.push(
        `${SHENLUN_ANNOTATION_TAG_META[topAnn.tag].label}${topAnn.refinedPhrase ? `：${topAnn.refinedPhrase}` : ""}`,
      );
    }
    if (topXRay) {
      titleParts.push(`${isTrap ? "陷阱干扰" : "采分依据"}：${topXRay.note}`);
    }

    nodes.push(
      <mark
        key={`${start}-${end}`}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            if (topXRay && !topAnn) {
              onSelectCandidate(topXRay);
              return;
            }
            if (topAnn) {
              onSelectAnnotation(topAnn);
            }
            if (topXRay) {
              onSelectCandidate(topXRay);
            }
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (topXRay && !topAnn) {
            onSelectCandidate(topXRay);
            return;
          }
          if (topAnn) {
            onSelectAnnotation(topAnn);
          }
          if (topXRay) {
            onSelectCandidate(topXRay);
          }
        }}
        title={titleParts.join(" ｜ ")}
        className={cn(
          "cursor-pointer rounded-control px-0.5 text-ink transition-colors hover:brightness-95",
          annStyle ? cn(annStyle.bg, "border-b", annStyle.border) : "",
          topXRay ? xrayClass : "",
          xraySelected && "ring-1 ring-mark",
        )}
      >
        {slice}
      </mark>,
    );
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
  forceXRay,
  onCreateAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onInsertPhrase,
}: {
  materials: readonly ShenlunMaterial[];
  questionMaterialIds: readonly string[];
  isEssay: boolean;
  annotations: readonly ShenlunAnnotationRecord[];
  /** 仅复盘或核对找点后为 true，严防写作期剧透 */
  allowXRay: boolean;
  focusedParagraphId: string | null;
  evidenceParagraphIds: readonly string[];
  methodModel: ShenlunMethodModelArtifact | null;
  /** 可选外部受控开启句级透视镜（如小题专项第 2 步核对找点后） */
  forceXRay?: boolean;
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
  const [xrayOn, setXrayOn] = useState(Boolean(forceXRay));
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [activeAnnId, setActiveAnnId] = useState<string | null>(null);
  const [editingPhrase, setEditingPhrase] = useState("");
  const [phraseSavedTick, setPhraseSavedTick] = useState(false);
  const [selectedCandidate, setSelectedCandidate] =
    useState<ShenlunMethodCandidate | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  const paragraphMetaById = useMemo(() => {
    const map = new Map<string, { materialId: string; text: string }>();
    for (const m of materials) {
      for (const p of m.paragraphs) {
        map.set(p.paragraphId, { materialId: m.materialId, text: p.text });
      }
    }
    return map;
  }, [materials]);

  const [prevForceXRay, setPrevForceXRay] = useState(forceXRay);
  if (prevForceXRay !== forceXRay) {
    setPrevForceXRay(forceXRay);
    if (forceXRay !== undefined) {
      setXrayOn(forceXRay);
    }
  }

  const effectiveXRay = allowXRay && xrayOn;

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

  const xrayByParagraph = useMemo(() => {
    const map = new Map<string, XRaySpan[]>();
    if (!effectiveXRay || !methodModel) return map;

    const paraTextMap = new Map<string, string>();
    for (const m of materials) {
      for (const p of m.paragraphs) {
        paraTextMap.set(p.paragraphId, p.text);
      }
    }

    for (const c of methodModel.model.candidates) {
      const pText = paraTextMap.get(c.paragraphId);
      if (!pText) continue;
      const span = findQuoteSpanInParagraph(pText, c.quote);
      if (!span) continue;
      const list = map.get(c.paragraphId) ?? [];
      list.push({ start: span.start, end: span.end, candidate: c });
      map.set(c.paragraphId, list);
    }
    return map;
  }, [effectiveXRay, materials, methodModel]);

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

  const captureParagraphSelection = useCallback(
    (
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
    },
    [],
  );

  // iPad Safari 拖动原生蓝色选区手柄时不触发段落 touchend，监听 scoped selectionchange 兜底
  useEffect(() => {
    let timer: number | null = null;
    const resolveElement = (node: Node | null): HTMLElement | null => {
      if (!node) return null;
      return node instanceof HTMLElement ? node : node.parentElement;
    };
    const onSelectionChange = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        const area = scrollAreaRef.current;
        if (!area) return;
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
          return;
        }
        const range = selection.getRangeAt(0);
        const startEl = resolveElement(range.startContainer);
        const endEl = resolveElement(range.endContainer);
        if (!startEl || !endEl || !area.contains(startEl) || !area.contains(endEl)) {
          return;
        }
        const startPara = startEl.closest<HTMLElement>("[data-paragraph-id]");
        const endPara = endEl.closest<HTMLElement>("[data-paragraph-id]");
        if (!startPara || startPara !== endPara) return;
        const paragraphId = startPara.dataset.paragraphId;
        if (!paragraphId) return;
        const meta = paragraphMetaById.get(paragraphId);
        if (!meta) return;
        captureParagraphSelection(
          startPara,
          meta.materialId,
          paragraphId,
          meta.text,
        );
      }, 150);
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [captureParagraphSelection, paragraphMetaById]);

  const scrollToMaterial = (materialId: string) => {
    const el = document.getElementById(`sl2-mat-${materialId}`);
    if (el) scrollIntoViewSafe(el, { block: "start" });
  };

  const commitActivePhrase = async (ann: ShenlunAnnotationRecord) => {
    const trimmed = editingPhrase.trim() || null;
    if (trimmed === (ann.refinedPhrase ?? null)) return;
    await onUpdateAnnotation(ann, { refinedPhrase: trimmed });
    setPhraseSavedTick(true);
    window.setTimeout(() => setPhraseSavedTick(false), 1400);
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
              onClick={() => {
                setXrayOn((v) => !v);
                setSelectedCandidate(null);
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2 py-1 text-2xs transition-colors",
                effectiveXRay
                  ? "border-mark/50 bg-mark/15 text-mark"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              <Eye className="size-3" />
              {effectiveXRay ? "关闭透视镜" : "采分/陷阱透视"}
            </button>
          )}
        </div>
      </div>

      {/* 句级透视镜图例与点击批注浮条 */}
      {effectiveXRay && methodModel && (
        <div
          data-shenlun-xray-bar
          className="space-y-1.5 border-b border-line bg-surface-2/70 px-3 py-2 text-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-subtle">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block size-2 rounded-[1px] bg-positive/60" />
                绿底：有效采分句
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block size-2 rounded-[1px] bg-negative/60" />
                红删线：流程/背景陷阱句
              </span>
              <span>点击正文高亮句可看教研点评</span>
            </div>
            <span className="num">
              采分句 {methodModel.model.candidates.filter((c) => c.trap === null).length} · 陷阱 {methodModel.model.candidates.filter((c) => c.trap !== null).length}
            </span>
          </div>
          {selectedCandidate && (
            <div
              className={cn(
                "flex items-start justify-between gap-2 rounded-control border px-2.5 py-1.5 text-2xs leading-5",
                selectedCandidate.trap
                  ? "border-negative/40 bg-negative/10 text-negative"
                  : "border-positive/40 bg-positive/10 text-positive",
              )}
            >
              <div className="min-w-0">
                <span className="font-semibold">
                  {selectedCandidate.trap
                    ? `陷阱干扰（${selectedCandidate.trap === "process" ? "做法/流程" : selectedCandidate.trap === "background" ? "背景" : selectedCandidate.trap === "out-of-scope" ? "超范围" : "重复"}）`
                    : `采分依据（${selectedCandidate.pointId ?? "要点"}）`}
                  ：
                </span>
                <span className="text-ink">{selectedCandidate.note}</span>
              </div>
              <button
                type="button"
                aria-label="收起透视点评"
                onClick={() => setSelectedCandidate(null)}
                className="shrink-0 p-0.5 text-subtle hover:text-ink"
              >
                <X className="size-3" />
              </button>
            </div>
          )}
        </div>
      )}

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
                "rounded-[4px] border px-1.5 py-0.5 text-2xs font-medium",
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
                  onClick={async () => {
                    await commitActivePhrase(activeAnn);
                    onInsertPhrase(editingPhrase.trim() || activeAnn.quote);
                  }}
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
              onBlur={() => void commitActivePhrase(activeAnn)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void commitActivePhrase(activeAnn);
                }
              }}
              placeholder="提炼成申论规范短语（Enter 或失焦自动保存并同步右侧要点箱）…"
              className="flex-1 rounded-control border border-line bg-surface px-2 py-1 text-xs text-ink focus:border-accent"
            />
            {phraseSavedTick && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-2xs text-positive">
                <Check className="size-3" />
                已保存
              </span>
            )}
          </div>
        </div>
      )}

      {/* 材料正文滚动区 */}
      <div
        ref={scrollAreaRef}
        className="flex-1 space-y-6 overflow-y-auto px-5 py-4"
      >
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
                const xraySpans =
                  xrayByParagraph.get(paragraph.paragraphId) ?? [];
                return (
                  <div
                    key={paragraph.paragraphId}
                    id={`sl2-para-${paragraph.paragraphId}`}
                    data-material-id={material.materialId}
                    data-paragraph-id={paragraph.paragraphId}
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
                      "rounded-control border-l-2 py-1 pl-3 pr-1 transition-colors",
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
                        {renderParagraphWithHighlights({
                          text: paragraph.text,
                          annotations: pAnns,
                          xraySpans,
                          selectedCandidateId:
                            selectedCandidate?.candidateId ?? null,
                          onSelectAnnotation: (ann) => {
                            setPending(null);
                            setActiveAnnId(ann.id);
                            setEditingPhrase(ann.refinedPhrase ?? "");
                          },
                          onSelectCandidate: (cand) => {
                            setSelectedCandidate(cand);
                          },
                        })}
                      </span>
                    </p>
                    {effectiveXRay && xraySpans.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-subtle">
                        <span>
                          本段透视：
                          <strong className="text-positive num">
                            {xraySpans.filter((s) => s.candidate.trap === null).length}
                          </strong>{" "}
                          采分 ·{" "}
                          <strong className="text-negative num">
                            {xraySpans.filter((s) => s.candidate.trap !== null).length}
                          </strong>{" "}
                          陷阱
                        </span>
                        {xraySpans.map((sp) => (
                          <button
                            key={sp.candidate.candidateId}
                            type="button"
                            onClick={() => setSelectedCandidate(sp.candidate)}
                            className={cn(
                              "rounded-[4px] border px-1.5 py-0.5 text-[11px] transition-colors",
                              selectedCandidate?.candidateId ===
                                sp.candidate.candidateId
                                ? "border-mark bg-mark/15 text-mark"
                                : sp.candidate.trap
                                  ? "border-negative/30 bg-negative/5 text-negative hover:bg-negative/10"
                                  : "border-positive/30 bg-positive/5 text-positive hover:bg-positive/10",
                            )}
                          >
                            {sp.candidate.trap ? "陷阱" : sp.candidate.pointId}：
                            {sp.candidate.quote.slice(0, 12)}…
                          </button>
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
