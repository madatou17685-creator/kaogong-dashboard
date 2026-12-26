"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  ListChecks,
  Plus,
  Radar,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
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
import {
  detectBailuSignalSpans,
  getBailuAnnotationTags,
  type BailuSignalSpan,
} from "@/lib/shenlun-bailu-engine";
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

function findSearchSpans(
  text: string,
  query: string,
): Array<{ start: number; end: number }> {
  const q = query.trim();
  if (!q) return [];
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const spans: Array<{ start: number; end: number }> = [];
  let from = 0;
  while (from < lower.length) {
    const idx = lower.indexOf(needle, from);
    if (idx < 0) break;
    spans.push({ start: idx, end: idx + needle.length });
    from = idx + Math.max(1, needle.length);
  }
  return spans;
}

function renderParagraphWithHighlights(input: {
  text: string;
  annotations: readonly ShenlunAnnotationRecord[];
  xraySpans: readonly XRaySpan[];
  searchSpans: readonly Array<{ start: number; end: number }>[number][];
  signalSpans: readonly BailuSignalSpan[];
  selectedCandidateId: string | null;
  onSelectAnnotation: (ann: ShenlunAnnotationRecord) => void;
  onSelectCandidate: (cand: ShenlunMethodCandidate) => void;
}): React.ReactNode {
  const {
    text,
    annotations,
    xraySpans,
    searchSpans,
    signalSpans,
    selectedCandidateId,
    onSelectAnnotation,
    onSelectCandidate,
  } = input;

  if (
    annotations.length === 0 &&
    xraySpans.length === 0 &&
    searchSpans.length === 0 &&
    signalSpans.length === 0
  ) {
    return text;
  }

  const boundaries = new Set<number>([0, text.length]);
  for (const ann of annotations) {
    boundaries.add(Math.max(0, Math.min(ann.startOffset, text.length)));
    boundaries.add(Math.max(0, Math.min(ann.endOffset, text.length)));
  }
  for (const sp of xraySpans) {
    boundaries.add(Math.max(0, Math.min(sp.start, text.length)));
    boundaries.add(Math.max(0, Math.min(sp.end, text.length)));
  }
  for (const ms of searchSpans) {
    boundaries.add(Math.max(0, Math.min(ms.start, text.length)));
    boundaries.add(Math.max(0, Math.min(ms.end, text.length)));
  }
  for (const sg of signalSpans) {
    boundaries.add(Math.max(0, Math.min(sg.start, text.length)));
    boundaries.add(Math.max(0, Math.min(sg.end, text.length)));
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
    const isSearchHit = searchSpans.some(
      (ms) => ms.start <= start && ms.end >= end,
    );
    const matchingSignal = signalSpans.find(
      (sg) => sg.start <= start && sg.end >= end,
    );

    if (matchingAnns.length === 0 && matchingXRay.length === 0) {
      if (isSearchHit) {
        nodes.push(
          <mark
            key={`search-${start}-${end}`}
            className="rounded-control bg-riso-butter px-0.5 font-semibold text-riso-ink"
          >
            {slice}
          </mark>,
        );
      } else if (matchingSignal) {
        nodes.push(
          <span
            key={`sig-${start}-${end}`}
            title={`白鹭信号词 · ${matchingSignal.label}`}
            className="rounded-sm border-b-2 border-dotted border-mark bg-mark/10 px-0.5 font-medium text-mark"
          >
            {slice}
          </span>,
        );
      } else {
        nodes.push(slice);
      }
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
          isSearchHit && "ring-2 ring-riso-ink/60",
          xraySelected && "ring-1 ring-mark",
        )}
      >
        {slice}
      </mark>,
    );
  }

  return nodes;
}

export const MaterialAnnotator = memo(function MaterialAnnotator({
  materials,
  questionMaterialIds,
  questionType = "",
  isEssay,
  allowSignalRadar = false,
  annotations,
  paperAnnotations = [],
  currentQuestionKey,
  allowXRay,
  focusedParagraphId,
  focusedParagraphSeq = 0,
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
  questionType?: string;
  isEssay: boolean;
  allowSignalRadar?: boolean;
  annotations: readonly ShenlunAnnotationRecord[];
  paperAnnotations?: readonly ShenlunAnnotationRecord[];
  currentQuestionKey?: string;
  /** 仅复盘或核对找点后为 true，严防写作期剧透 */
  allowXRay: boolean;
  focusedParagraphId: string | null;
  focusedParagraphSeq?: number;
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
    refinedPhrase?: string | null;
    starred?: boolean;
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
  const [signalRadarOn, setSignalRadarOn] = useState(false);
  const bailuTags = useMemo(
    () => getBailuAnnotationTags(questionType),
    [questionType],
  );
  const [pending, setPending] = useState<PendingSelection | null>(null);
  const [activeAnnId, setActiveAnnId] = useState<string | null>(null);
  const [editingPhrase, setEditingPhrase] = useState("");
  const [phraseSavedTick, setPhraseSavedTick] = useState(false);
  const [selectedCandidate, setSelectedCandidate] =
    useState<ShenlunMethodCandidate | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCursor, setSearchCursor] = useState(0);
  const [showMyNotesList, setShowMyNotesList] = useState(false);
  const [notesTagFilter, setNotesTagFilter] = useState<"all" | ShenlunAnnotationTag>("all");
  const [showPaperNotesList, setShowPaperNotesList] = useState(false);
  const [copiedPaperNoteId, setCopiedPaperNoteId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const otherPaperAnnotations = useMemo(() => {
    const ownIds = new Set(annotations.map((a) => a.id));
    return paperAnnotations.filter(
      (a) =>
        !ownIds.has(a.id) &&
        (!currentQuestionKey || a.questionKey !== currentQuestionKey),
    );
  }, [annotations, currentQuestionKey, paperAnnotations]);

  // 搜索命中的段落与跨度
  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    const byPara = new Map<string, Array<{ start: number; end: number }>>();
    const hitParagraphIds: string[] = [];
    if (!q) return { byPara, hitParagraphIds, totalHits: 0 };

    let totalHits = 0;
    for (const m of [...materials].sort((a, b) => a.ordinal - b.ordinal)) {
      for (const p of m.paragraphs) {
        const spans = findSearchSpans(p.text, q);
        if (spans.length > 0) {
          byPara.set(p.paragraphId, spans);
          hitParagraphIds.push(p.paragraphId);
          totalHits += spans.length;
        }
      }
    }
    return { byPara, hitParagraphIds, totalHits };
  }, [materials, searchQuery]);

  const focusKey = `${focusedParagraphId ?? ""}:${focusedParagraphSeq}`;
  const [prevFocusKey, setPrevFocusKey] = useState(focusKey);
  if (prevFocusKey !== focusKey) {
    setPrevFocusKey(focusKey);
    if (focusedParagraphId) {
      const meta = paragraphMetaById.get(focusedParagraphId);
      if (
        meta &&
        !showOtherMaterials &&
        secondaryMaterials.some((m) => m.materialId === meta.materialId)
      ) {
        setShowOtherMaterials(true);
      }
    }
  }

  const jumpToParagraph = useCallback((paragraphId: string) => {
    const el = document.getElementById(`sl2-para-${paragraphId}`);
    if (el) {
      scrollIntoViewSafe(el, { block: "center" });
    }
  }, []);

  const expandAndJumpToParagraph = useCallback(
    (paragraphId: string) => {
      const meta = paragraphMetaById.get(paragraphId);
      if (
        meta &&
        !showOtherMaterials &&
        secondaryMaterials.some((m) => m.materialId === meta.materialId)
      ) {
        setShowOtherMaterials(true);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => jumpToParagraph(paragraphId));
        });
        return;
      }
      jumpToParagraph(paragraphId);
    },
    [jumpToParagraph, paragraphMetaById, secondaryMaterials, showOtherMaterials],
  );

  useEffect(() => {
    if (!focusedParagraphId) return;
    const raf = window.requestAnimationFrame(() => {
      jumpToParagraph(focusedParagraphId);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [focusedParagraphId, focusedParagraphSeq, jumpToParagraph]);

  useEffect(() => {
    if (searchResults.hitParagraphIds.length === 0) return;
    const firstPid = searchResults.hitParagraphIds[0]!;
    const raf = window.requestAnimationFrame(() => {
      jumpToParagraph(firstPid);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [searchResults.hitParagraphIds, jumpToParagraph]);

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
      const tag = bailuTags[idx]?.tag ?? SHENLUN_ANNOTATION_TAGS[idx];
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
  }, [bailuTags, onCreateAnnotation, pending]);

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

  const filteredMyAnnotations = useMemo(
    () =>
      notesTagFilter === "all"
        ? annotations
        : annotations.filter((a) => a.tag === notesTagFilter),
    [annotations, notesTagFilter],
  );

  const cycleSearchHit = (delta: number) => {
    const list = searchResults.hitParagraphIds;
    if (list.length === 0) return;
    const nextIdx = (searchCursor + delta + list.length) % list.length;
    setSearchCursor(nextIdx);
    expandAndJumpToParagraph(list[nextIdx]!);
  };

  return (
    <div
      ref={containerRef}
      data-shenlun-material-pane
      className="flex h-full flex-col overflow-hidden bg-surface"
    >
      {/* 顶部材料索引条 */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-line bg-surface-2 px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {visibleMaterials.map((m) => (
            <button
              key={m.materialId}
              type="button"
              onClick={() => scrollToMaterial(m.materialId)}
              className="tap-compact inline-flex h-7 items-center rounded-control border border-line bg-surface px-2 text-2xs font-medium text-muted transition-colors hover:border-line-strong hover:text-ink motion-reduce:transition-none"
            >
              资料 {m.ordinal}
            </button>
          ))}
          {secondaryMaterials.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOtherMaterials((v) => !v)}
              className="tap-compact inline-flex h-7 items-center rounded-control border border-dashed border-line px-2 text-2xs text-subtle hover:text-ink"
            >
              {showOtherMaterials
                ? "仅看本题材料"
                : `+ 其余 ${secondaryMaterials.length} 份`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={searchOpen}
            onClick={() => {
              setSearchOpen((v) => {
                const next = !v;
                if (next) {
                  window.setTimeout(() => searchInputRef.current?.focus(), 20);
                } else {
                  setSearchQuery("");
                }
                return next;
              });
            }}
            className={cn(
              "tap-compact inline-flex h-7 items-center gap-1 rounded-control border px-2 text-2xs transition-colors motion-reduce:transition-none",
              searchOpen || searchQuery.trim().length > 0
                ? "border-line-strong bg-riso-butter font-semibold text-riso-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <Search className="size-3" />
            找词
          </button>

          <button
            type="button"
            aria-pressed={showMyNotesList}
            onClick={() => {
              setShowMyNotesList((v) => !v);
              setShowPaperNotesList(false);
            }}
            className={cn(
              "tap-compact inline-flex h-7 items-center gap-1 rounded-control border px-2 text-2xs transition-colors motion-reduce:transition-none",
              showMyNotesList
                ? "border-line-strong bg-riso-butter font-semibold text-riso-ink"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <ListChecks className="size-3" />
            我的批注 <span className="num">({annotations.length})</span>
          </button>

          {otherPaperAnnotations.length > 0 && (
            <button
              type="button"
              aria-pressed={showPaperNotesList}
              onClick={() => {
                setShowPaperNotesList((v) => !v);
                setShowMyNotesList(false);
              }}
              className={cn(
                "tap-compact inline-flex h-7 items-center gap-1 rounded-control border px-2 text-2xs transition-colors motion-reduce:transition-none",
                showPaperNotesList
                  ? "border-line-strong bg-riso-butter font-semibold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <BookMarked className="size-3" />
              本卷已标 <span className="num">({otherPaperAnnotations.length})</span>
            </button>
          )}

          {allowSignalRadar && (
            <button
              type="button"
              aria-pressed={signalRadarOn}
              onClick={() => setSignalRadarOn((v) => !v)}
              title="白鹭关键词阅读雷达：高亮转折、递进、结论、并列信号词（练习辅助，模考自动关闭）"
              className={cn(
                "tap-compact inline-flex h-7 items-center gap-1 rounded-control border px-2 text-2xs transition-colors motion-reduce:transition-none",
                signalRadarOn
                  ? "border-mark bg-mark/15 font-semibold text-mark"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Radar className="size-3" />
              信号词雷达
            </button>
          )}

          {allowXRay && methodModel && (
            <button
              type="button"
              data-shenlun-xray-toggle
              onClick={() => {
                setXrayOn((v) => !v);
                setSelectedCandidate(null);
              }}
              className={cn(
                "tap-compact inline-flex h-7 items-center gap-1 rounded-control border px-2 text-2xs transition-colors motion-reduce:transition-none",
                effectiveXRay
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <Eye className="size-3" />
              {effectiveXRay ? "关闭透视镜" : "采分/陷阱透视"}
            </button>
          )}
        </div>
      </div>

      {/* 紧凑划词快捷栏 */}
      <div
        data-shenlun-tag-bar
        className={cn(
          "flex min-h-[34px] flex-wrap items-center justify-between gap-2 border-b px-3 py-1 text-xs transition-colors motion-reduce:transition-none",
          pending
            ? "border-mark/45 bg-mark/12"
            : "border-line bg-surface-2/60",
        )}
      >
        {pending ? (
          <>
            <span className="min-w-0 truncate text-ink">
              已选：「{pending.quote.slice(0, 24)}
              {pending.quote.length > 24 ? "…" : ""}」
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {bailuTags.map((meta) => {
                const tag = meta.tag;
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
                      "rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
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
          </>
        ) : (
          <p className="text-[11px] text-subtle">
            在下方材料拖动划词，点标签或按键盘{" "}
            <kbd className="rounded-control border border-line bg-surface px-1 font-mono text-[11px]">
              1
            </kbd>
            –
            <kbd className="rounded-control border border-line bg-surface px-1 font-mono text-[11px]">
              5
            </kbd>{" "}
            快速标色；点击已标色句可改标签、星标或提炼规范词。
          </p>
        )}
      </div>

      {/* 材料搜索条 */}
      {searchOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-3 py-2 text-xs">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2 top-2 size-3.5 text-subtle" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                const nextQuery = e.target.value;
                setSearchQuery(nextQuery);
                setSearchCursor(0);
                const needle = nextQuery.trim();
                if (needle && !showOtherMaterials) {
                  const hitInSecondary = secondaryMaterials.some((m) =>
                    m.paragraphs.some(
                      (p) => findSearchSpans(p.text, needle).length > 0,
                    ),
                  );
                  if (hitInSecondary) setShowOtherMaterials(true);
                }
              }}
              placeholder="搜材料原文关键词（自动展开隐藏资料）…"
              aria-label="搜索材料原文"
              className="w-full rounded-control border border-line-strong bg-surface py-1 pl-7 pr-2 text-xs text-ink"
            />
          </div>
          {searchQuery.trim().length > 0 && (
            <div className="flex items-center gap-1 text-2xs text-muted">
              <span className="font-mono num">
                {searchResults.hitParagraphIds.length > 0
                  ? `${searchCursor + 1}/${searchResults.hitParagraphIds.length} 段（共 ${searchResults.totalHits} 处）`
                  : "0 处匹配"}
              </span>
              <button
                type="button"
                aria-label="上一处匹配"
                disabled={searchResults.hitParagraphIds.length === 0}
                onClick={() => cycleSearchHit(-1)}
                className="rounded-control border border-line bg-surface p-1 hover:text-ink disabled:opacity-40"
              >
                <ChevronUp className="size-3" />
              </button>
              <button
                type="button"
                aria-label="下一处匹配"
                disabled={searchResults.hitParagraphIds.length === 0}
                onClick={() => cycleSearchHit(1)}
                className="rounded-control border border-line bg-surface p-1 hover:text-ink disabled:opacity-40"
              >
                <ChevronDown className="size-3" />
              </button>
            </div>
          )}
          <button
            type="button"
            aria-label="关闭搜索"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery("");
            }}
            className="rounded-control p-1 text-subtle hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* 我的批注索引列表（含考场模式可用，零剧透） */}
      {showMyNotesList && (
        <div className="space-y-2 border-b border-line bg-surface-2 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setNotesTagFilter("all")}
                className={cn(
                  "rounded-control border px-2 py-0.5 text-[11px]",
                  notesTagFilter === "all"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted",
                )}
              >
                全部 ({annotations.length})
              </button>
              {SHENLUN_ANNOTATION_TAGS.map((tag) => {
                const count = annotations.filter((a) => a.tag === tag).length;
                if (count === 0) return null;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setNotesTagFilter(tag)}
                    className={cn(
                      "rounded-control border px-2 py-0.5 text-[11px]",
                      notesTagFilter === tag
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    {SHENLUN_ANNOTATION_TAG_META[tag].label} ({count})
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="收起批注列表"
              onClick={() => setShowMyNotesList(false)}
              className="p-0.5 text-subtle hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {filteredMyAnnotations.length === 0 ? (
            <p className="text-[11px] text-subtle">
              暂无该标签的批注，在正文划词即可添加。
            </p>
          ) : (
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {filteredMyAnnotations.map((ann) => (
                <li
                  key={ann.id}
                  className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      expandAndJumpToParagraph(ann.paragraphId);
                      setActiveAnnId(ann.id);
                      setEditingPhrase(ann.refinedPhrase ?? "");
                    }}
                    className="min-w-0 flex-1 text-left hover:text-accent"
                  >
                    <span className={cn("mr-1.5 font-semibold", TAG_STYLE[ann.tag].text)}>
                      [{SHENLUN_ANNOTATION_TAG_META[ann.tag].label}]
                    </span>
                    <span className="text-ink">
                      {ann.refinedPhrase?.trim() || ann.quote}
                    </span>
                  </button>
                  {onInsertPhrase && (
                    <button
                      type="button"
                      onClick={() =>
                        onInsertPhrase(ann.refinedPhrase?.trim() || ann.quote)
                      }
                      className="shrink-0 text-accent hover:underline"
                    >
                      插入
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 本卷他题已有批注复看与一键复制 */}
      {showPaperNotesList && otherPaperAnnotations.length > 0 && (
        <div className="space-y-2 border-b border-line bg-surface-2 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs font-semibold text-ink">
              同卷其余小题已有批注（{otherPaperAnnotations.length} 条 · 可定位或复制到本题）
            </span>
            <button
              type="button"
              aria-label="收起同卷批注"
              onClick={() => setShowPaperNotesList(false)}
              className="p-0.5 text-subtle hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
          <ul className="max-h-40 space-y-1.5 overflow-y-auto">
            {otherPaperAnnotations.map((ann) => {
              const fromQ = ann.questionKey.split("/")[1] ?? ann.questionKey;
              return (
                <li
                  key={ann.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                >
                  <button
                    type="button"
                    onClick={() => expandAndJumpToParagraph(ann.paragraphId)}
                    className="min-w-0 flex-1 text-left hover:text-accent"
                  >
                    <span className="mr-1.5 font-mono text-[11px] text-subtle">
                      {fromQ.toUpperCase()}
                    </span>
                    <span className={cn("mr-1.5 font-semibold", TAG_STYLE[ann.tag].text)}>
                      [{SHENLUN_ANNOTATION_TAG_META[ann.tag].label}]
                    </span>
                    <span className="text-ink">
                      {ann.refinedPhrase?.trim() || ann.quote}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onCreateAnnotation({
                        materialId: ann.materialId,
                        paragraphId: ann.paragraphId,
                        startOffset: ann.startOffset,
                        endOffset: ann.endOffset,
                        quote: ann.quote,
                        tag: ann.tag,
                        refinedPhrase: ann.refinedPhrase,
                        starred: ann.starred,
                      }).then((created) => {
                        if (created) {
                          setCopiedPaperNoteId(ann.id);
                          window.setTimeout(() => setCopiedPaperNoteId(null), 1500);
                        }
                      });
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink hover:border-line-strong"
                  >
                    {copiedPaperNoteId === ann.id ? (
                      <>
                        <Check className="size-3 text-positive" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        复制到本题
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 句级透视镜图例与点击批注浮条 */}
      {effectiveXRay && methodModel && (
        <div
          data-shenlun-xray-bar
          className="space-y-1.5 border-b border-line bg-surface-2 px-3 py-2 text-2xs"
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

      {/* 选中批注的标签切换、提炼与操作条 */}
      {activeAnn && (
        <div className="space-y-2 border-b border-line-strong bg-surface-2 px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="切换批注标签">
              {SHENLUN_ANNOTATION_TAGS.map((tag) => {
                const selected = activeAnn.tag === tag;
                const style = TAG_STYLE[tag];
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (!selected) {
                        void onUpdateAnnotation(activeAnn, { tag });
                      }
                    }}
                    className={cn(
                      "rounded-control border px-1.5 py-0.5 text-[11px] transition-colors motion-reduce:transition-none",
                      selected
                        ? cn(style.bg, style.border, style.text, "font-bold")
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {SHENLUN_ANNOTATION_TAG_META[tag].label}
                  </button>
                );
              })}
            </div>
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
                    ? "border-line-strong bg-riso-butter font-semibold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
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
                  className="tap-compact inline-flex h-7 items-center gap-1 rounded-control border border-line-strong bg-surface px-2 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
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
                aria-label="关闭批注编辑"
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
                <h3 className="font-display text-sm font-bold text-ink">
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
                const sSpans =
                  searchResults.byPara.get(paragraph.paragraphId) ?? [];
                const sigSpans =
                  allowSignalRadar && signalRadarOn
                    ? detectBailuSignalSpans(paragraph.text)
                    : [];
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
                      "rounded-control px-2.5 py-1.5 transition-colors",
                      isFocused
                        ? "bg-mark/12 ring-1 ring-mark/40"
                        : isEvidence
                          ? "bg-accent/8 ring-1 ring-accent/25"
                          : "",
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
                          searchSpans: sSpans,
                          signalSpans: sigSpans,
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
                              "rounded-control border px-1.5 py-0.5 text-[11px] transition-colors",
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
});
