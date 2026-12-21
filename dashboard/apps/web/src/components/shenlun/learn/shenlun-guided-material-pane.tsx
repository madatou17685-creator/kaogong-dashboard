"use client";

import { useMemo } from "react";
import {
  ArrowDown,
  Eye,
  EyeOff,
  FileText,
  Highlighter,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import type {
  ShenlunEssayMaterialAnchor,
  ShenlunEssayRoleKey,
} from "@kg/tutorial/shenlun-essay-drills";
import type {
  ShenlunAuditRole,
  ShenlunMethodCandidate,
} from "@kg/tutorial/shenlun-method-model";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import {
  findCandidateSpanInParagraph,
  type HighlightMatchResult,
  type UserMaterialHighlight,
} from "@/lib/shenlun-highlight-match";
import { cn } from "@/lib/cn";

export const AUDIT_ROLE_STYLE: Record<
  ShenlunAuditRole,
  { label: string; cls: string }
> = {
  scope: {
    label: "材料范围",
    cls: "bg-mark/15 text-ink border-b-2 border-mark",
  },
  verb: {
    label: "题型动词",
    cls: "bg-accent/15 text-ink border-b-2 border-accent font-semibold",
  },
  noun: {
    label: "作答对象",
    cls: "bg-riso-butter/85 text-riso-ink border-b-2 border-line-strong font-semibold",
  },
  requirement: {
    label: "形式要求",
    cls: "bg-riso-coral/35 text-riso-ink border-b-2 border-negative font-semibold",
  },
  "word-limit": {
    label: "字数限制",
    cls: "bg-warning/20 text-ink border-b-2 border-warning",
  },
  score: {
    label: "分值",
    cls: "bg-surface-3 text-ink border-b border-line-strong",
  },
};

export const ESSAY_ROLE_STYLE: Record<
  ShenlunEssayRoleKey,
  { label: string; cls: string }
> = {
  material: {
    label: "材料范围",
    cls: "bg-mark/15 text-ink border-b-2 border-mark",
  },
  topic: {
    label: "主题词",
    cls: "bg-riso-butter/85 text-riso-ink border-b-2 border-line-strong font-semibold",
  },
  limit: {
    label: "限定语",
    cls: "bg-warning/20 text-ink border-b-2 border-warning font-medium",
  },
  task: {
    label: "写作任务",
    cls: "bg-accent/15 text-ink border-b-2 border-accent font-semibold",
  },
};

const ROLE_ZH_SHORT: Record<string, string> = {
  measure: "做法举措",
  effect: "成效结果",
  problem: "核心问题",
  cause: "原因症结",
  countermeasure: "对策建议",
  meaning: "本质内涵",
  background: "背景铺垫",
};

const ESSAY_ANCHOR_ROLE_META: Record<
  ShenlunEssayMaterialAnchor["role"],
  { label: string; cls: string; borderCls: string }
> = {
  thesis: {
    label: "立意总纲锚点",
    cls: "bg-riso-butter text-riso-ink border-line-strong",
    borderCls:
      "border-l-4 border-line-strong bg-riso-butter/18 pl-3 py-1.5 rounded-r-control",
  },
  case: {
    label: "论证案例锚点",
    cls: "bg-positive/15 text-positive border-positive/40",
    borderCls:
      "border-l-4 border-positive bg-positive/8 pl-3 py-1.5 rounded-r-control",
  },
  problem: {
    label: "痛点反证锚点",
    cls: "bg-negative/12 text-negative border-negative/40",
    borderCls:
      "border-l-4 border-negative bg-negative/8 pl-3 py-1.5 rounded-r-control",
  },
};

interface SpanMatch {
  start: number;
  end: number;
  candidate: ShenlunMethodCandidate;
}

function findCandidateMatches(
  text: string,
  candidates: readonly ShenlunMethodCandidate[],
): SpanMatch[] {
  const matches: SpanMatch[] = [];
  for (const c of candidates) {
    const span = findCandidateSpanInParagraph(text, c.quote);
    if (span) {
      matches.push({ start: span.start, end: span.end, candidate: c });
    }
  }
  matches.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlap: SpanMatch[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue;
    nonOverlap.push(m);
    cursor = m.end;
  }
  return nonOverlap;
}

function getCharOffsetWithin(
  root: Node,
  targetNode: Node,
  targetOffset: number,
): number | null {
  if (!root.contains(targetNode)) return null;
  const range = document.createRange();
  range.setStart(root, 0);
  try {
    range.setEnd(targetNode, targetOffset);
  } catch {
    return null;
  }
  return range.toString().length;
}

interface GradedSegment {
  start: number;
  end: number;
  kind: "hit" | "missed" | "trap" | "neutral";
  labelPrefix: string;
  id?: string;
  title?: string;
}

function renderCollectingParagraph(
  text: string,
  highlights: readonly UserMaterialHighlight[],
  onRemove?: (id: string) => void,
): React.ReactNode {
  if (highlights.length === 0) return text;
  const sorted = [...highlights].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  );
  const nonOverlap: UserMaterialHighlight[] = [];
  let cursor = 0;
  for (const h of sorted) {
    const s = Math.max(0, Math.min(text.length, h.start));
    const e = Math.max(s, Math.min(text.length, h.end));
    if (s < cursor || e <= s) continue;
    nonOverlap.push({ ...h, start: s, end: e });
    cursor = e;
  }

  const nodes: React.ReactNode[] = [];
  let pos = 0;
  for (const h of nonOverlap) {
    if (h.start > pos) nodes.push(text.slice(pos, h.start));
    nodes.push(
      <mark
        key={h.id}
        onClick={(ev) => {
          ev.stopPropagation();
          onRemove?.(h.id);
        }}
        title="点击取消该处划线"
        className="cursor-pointer rounded-sm border-b-2 border-mark bg-riso-butter/85 px-0.5 text-riso-ink hover:bg-riso-coral/40"
      >
        {text.slice(h.start, h.end)}
      </mark>,
    );
    pos = h.end;
  }
  if (pos < text.length) nodes.push(text.slice(pos));
  return nodes;
}

function renderGradedParagraph(
  text: string,
  paraCands: readonly ShenlunMethodCandidate[],
  userHighlights: readonly UserMaterialHighlight[],
  gradedResult: HighlightMatchResult,
  activeCandidateId: string | null,
  onSelectCandidate: (cid: string) => void,
): React.ReactNode {
  const hitIds = new Set(
    gradedResult.hitPointCandidates.map((c) => c.candidateId),
  );
  const missedIds = new Set(
    gradedResult.missedPointCandidates.map((c) => c.candidateId),
  );
  const hitTrapIds = new Set(
    gradedResult.hitTrapCandidates.map((c) => c.candidateId),
  );

  const segments: GradedSegment[] = [];

  for (const c of paraCands) {
    const sp = findCandidateSpanInParagraph(text, c.quote);
    if (!sp) continue;
    if (hitIds.has(c.candidateId)) {
      segments.push({
        start: sp.start,
        end: sp.end,
        kind: "hit",
        labelPrefix: "✓",
        id: c.candidateId,
        title: `抓中采分点：${c.note}`,
      });
    } else if (missedIds.has(c.candidateId)) {
      segments.push({
        start: sp.start,
        end: sp.end,
        kind: "missed",
        labelPrefix: "⚠",
        id: c.candidateId,
        title: `漏掉采分点：${c.note}`,
      });
    } else if (hitTrapIds.has(c.candidateId)) {
      segments.push({
        start: sp.start,
        end: sp.end,
        kind: "trap",
        labelPrefix: "✗",
        id: c.candidateId,
        title: `误划陷阱：${c.note}`,
      });
    }
  }

  for (const gh of gradedResult.gradedHighlights) {
    if (gh.kind !== "neutral") continue;
    const match = userHighlights.find((u) => u.id === gh.highlight.id);
    if (!match) continue;
    segments.push({
      start: match.start,
      end: match.end,
      kind: "neutral",
      labelPrefix: "",
      title: "补充划线（未命中核心采分句，也非已知陷阱）",
    });
  }

  // 优先级：hit > trap > missed > neutral
  const prio: Record<GradedSegment["kind"], number> = {
    hit: 4,
    trap: 3,
    missed: 2,
    neutral: 1,
  };
  segments.sort(
    (a, b) => a.start - b.start || prio[b.kind] - prio[a.kind] || b.end - a.end,
  );

  const nonOverlap: GradedSegment[] = [];
  let cursor = 0;
  for (const seg of segments) {
    if (seg.start < cursor) continue;
    nonOverlap.push(seg);
    cursor = seg.end;
  }

  if (nonOverlap.length === 0) return text;

  const nodes: React.ReactNode[] = [];
  let pos = 0;
  for (let i = 0; i < nonOverlap.length; i += 1) {
    const seg = nonOverlap[i]!;
    if (seg.start > pos) nodes.push(text.slice(pos, seg.start));
    const slice = text.slice(seg.start, seg.end);
    const isActive = seg.id !== undefined && activeCandidateId === seg.id;
    const cls =
      seg.kind === "hit"
        ? "rounded-sm border-b-2 border-positive bg-positive/18 px-0.5 font-medium text-ink"
        : seg.kind === "missed"
          ? "rounded-sm border-b-2 border-dashed border-warning bg-riso-butter/75 px-0.5 font-medium text-riso-ink"
          : seg.kind === "trap"
            ? "rounded-sm border-b-2 border-negative bg-negative/14 px-0.5 text-muted line-through decoration-negative"
            : "rounded-sm border-b border-line-strong/50 bg-surface-2 px-0.5 text-muted";

    if (seg.id) {
      const cid = seg.id;
      nodes.push(
        <mark
          key={`${cid}-${i}`}
          id={`guided-cand-${cid}`}
          title={seg.title}
          onClick={() => onSelectCandidate(cid)}
          className={cn(
            "cursor-pointer box-decoration-clone transition-colors",
            cls,
            isActive &&
              "ring-2 ring-line-strong ring-offset-1 ring-offset-surface",
          )}
        >
          <span className="mr-0.5 font-mono text-[10px] font-bold">
            {seg.labelPrefix}
          </span>
          {slice}
        </mark>,
      );
    } else {
      nodes.push(
        <mark key={`neutral-${i}`} title={seg.title} className={cls}>
          {slice}
        </mark>,
      );
    }
    pos = seg.end;
  }
  if (pos < text.length) nodes.push(text.slice(pos));
  return nodes;
}

export function GuidedMaterialPane({
  data,
  step,
  selectedMatId,
  onSelectMatId,
  activeCandidateId,
  activeBucketCandidateIds,
  onSelectCandidate,
  activeChunkIdx,
  onSelectChunkIdx,
  activeEssayAnchorParaId = null,
  onSelectEssayAnchor,
  step4ShowHints,
  onToggleStep4Hints,
  narrowMode,
  onToggleNarrowExpand,
  onCloseMaterial,
  onJumpToSteps,
  suppressPromptChunks = false,
  freeHighlightMode = "off",
  userHighlights = [],
  onAddUserHighlight,
  onRemoveUserHighlight,
  gradedResult = null,
}: {
  data: GuidedExampleData;
  step: 1 | 2 | 3 | 4;
  selectedMatId: string;
  onSelectMatId: (id: string) => void;
  activeCandidateId: string | null;
  activeBucketCandidateIds: ReadonlySet<string>;
  onSelectCandidate: (candidateId: string) => void;
  activeChunkIdx: number | null;
  onSelectChunkIdx: (idx: number) => void;
  activeEssayAnchorParaId?: string | null;
  onSelectEssayAnchor?: (paragraphId: string) => void;
  step4ShowHints: boolean;
  onToggleStep4Hints: () => void;
  narrowMode: "stacked" | "material";
  onToggleNarrowExpand: () => void;
  onCloseMaterial: () => void;
  onJumpToSteps: () => void;
  /** Tab 2 第 1 步未核对前隐藏彩色题干剧透 */
  suppressPromptChunks?: boolean;
  /** Tab 2 第 2 步纯白原文自由划线找点模式 */
  freeHighlightMode?: "off" | "collecting" | "graded";
  userHighlights?: readonly UserMaterialHighlight[];
  onAddUserHighlight?: (h: Omit<UserMaterialHighlight, "id">) => void;
  onRemoveUserHighlight?: (id: string) => void;
  gradedResult?: HighlightMatchResult | null;
}) {
  const candidatesByParagraph = useMemo(() => {
    const map = new Map<string, ShenlunMethodCandidate[]>();
    if (data.kind !== "small") return map;
    for (const c of data.model.candidates) {
      const k = `${c.materialId}:${c.paragraphId}`;
      const list = map.get(k) ?? [];
      list.push(c);
      map.set(k, list);
    }
    return map;
  }, [data]);

  const userHighlightsByParagraph = useMemo(() => {
    const map = new Map<string, UserMaterialHighlight[]>();
    for (const h of userHighlights) {
      const k = `${h.materialId}:${h.paragraphId}`;
      const list = map.get(k) ?? [];
      list.push(h);
      map.set(k, list);
    }
    return map;
  }, [userHighlights]);

  const essayAnchorByParagraph = useMemo(() => {
    const map = new Map<string, ShenlunEssayMaterialAnchor>();
    if (data.kind !== "essay") return map;
    for (const anc of data.drill.materialAnchors ?? []) {
      map.set(`${anc.materialId}:${anc.paragraphId}`, anc);
    }
    return map;
  }, [data]);

  const showEssayAnchors =
    freeHighlightMode === "off" &&
    data.kind === "essay" &&
    essayAnchorByParagraph.size > 0 &&
    (step === 2 || step === 3 || (step === 4 && step4ShowHints));

  const visibleMaterials = useMemo(() => {
    if (selectedMatId === "all") return data.materials;
    return data.materials.filter((m) => m.materialId === selectedMatId);
  }, [data.materials, selectedMatId]);

  const highlightMode: "none" | "xray" | "bucket" =
    freeHighlightMode !== "off" || data.kind !== "small"
      ? "none"
      : step === 2
        ? "xray"
        : step === 3
          ? "bucket"
          : step === 4 && step4ShowHints
            ? "xray"
            : "none";

  const handleParagraphSelection = (
    materialId: string,
    paragraphId: string,
    paraText: string,
    bodyEl: HTMLElement | null,
  ) => {
    if (freeHighlightMode !== "collecting" || !onAddUserHighlight || !bodyEl) {
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (
      !bodyEl.contains(range.startContainer) ||
      !bodyEl.contains(range.endContainer)
    ) {
      return;
    }
    const start = getCharOffsetWithin(
      bodyEl,
      range.startContainer,
      range.startOffset,
    );
    const end = getCharOffsetWithin(bodyEl, range.endContainer, range.endOffset);
    if (start === null || end === null) return;
    const s = Math.max(0, Math.min(start, end));
    const e = Math.min(paraText.length, Math.max(start, end));
    const quote = paraText.slice(s, e).trim();
    if (quote.length < 2) return;

    onAddUserHighlight({
      materialId,
      paragraphId,
      start: s,
      end: e,
      quote,
    });
    sel.removeAllRanges();
  };

  // 窄屏下点击题干切块或材料高亮句时，提供行内即时解析条
  const narrowInlineInsight = useMemo(() => {
    if (step === 1 && !suppressPromptChunks && activeChunkIdx !== null) {
      if (data.kind === "small") {
        const ch = data.model.audit.chunks[activeChunkIdx];
        if (ch) {
          return {
            tone: "mark" as const,
            badge: AUDIT_ROLE_STYLE[ch.role].label,
            title: `「${ch.text}」`,
            detail: ch.note,
          };
        }
      } else {
        const ch = data.drill.chunks[activeChunkIdx];
        if (ch?.role) {
          return {
            tone: "mark" as const,
            badge: ESSAY_ROLE_STYLE[ch.role].label,
            title: `「${ch.text}」`,
            detail: data.drill.note,
          };
        }
      }
    }
    if (
      data.kind === "small" &&
      (highlightMode !== "none" || freeHighlightMode === "graded") &&
      activeCandidateId
    ) {
      const cand = data.model.candidates.find(
        (c) => c.candidateId === activeCandidateId,
      );
      if (cand) {
        const isPoint = cand.pointId !== null && cand.trap === null;
        return {
          tone: isPoint ? ("positive" as const) : ("negative" as const),
          badge: `${isPoint ? "✓ 留" : "✗ 砍"} · ${ROLE_ZH_SHORT[cand.role] ?? cand.role}`,
          title: `「${cand.quote}」`,
          detail: cand.note,
        };
      }
    }
    return null;
  }, [
    activeCandidateId,
    activeChunkIdx,
    data,
    freeHighlightMode,
    highlightMode,
    step,
    suppressPromptChunks,
  ]);

  return (
    <section
      className={cn(
        "riso-sheet flex flex-col overflow-hidden @[800px]/guided:sticky @[800px]/guided:top-[66px] @[800px]/guided:max-h-[calc(100dvh-82px)]",
        narrowMode === "stacked" ? "max-h-[48dvh]" : "max-h-none",
      )}
    >
      {/* 左栏顶部：真题题干区 */}
      <div className="shrink-0 space-y-2.5 border-b border-line bg-surface-2/65 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-2xs font-bold text-mark">
            <FileText className="size-3.5 shrink-0" aria-hidden />
            {data.year} {data.provinceDisplay} · 真题题干与给定资料
          </span>

          <div className="flex items-center gap-1.5">
            {data.wordLimit ? (
              <span className="num rounded-full border border-line-strong/30 bg-surface px-2 py-0.5 font-mono text-2xs font-semibold text-ink">
                {data.wordLimit.label}
              </span>
            ) : null}

            <button
              type="button"
              onClick={onToggleNarrowExpand}
              aria-label={
                narrowMode === "material"
                  ? "切换为上下对照视图"
                  : "全屏展开阅读材料"
              }
              className="riso-tool tap-compact inline-flex h-7 items-center gap-1 px-2 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink @[800px]/guided:hidden"
            >
              {narrowMode === "material" ? (
                <>
                  <Minimize2 className="size-3" aria-hidden />
                  <span>上下对照</span>
                </>
              ) : (
                <>
                  <Maximize2 className="size-3" aria-hidden />
                  <span>全屏读材</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onCloseMaterial}
              aria-label="收起题干与材料原文"
              className="riso-tool tap-compact inline-flex h-7 items-center gap-1 px-2 text-2xs font-semibold text-muted hover:bg-riso-coral/30 hover:text-ink"
            >
              <X className="size-3" aria-hidden />
              <span>收起</span>
            </button>
          </div>
        </div>

        {/* 题干正文 */}
        <div className="shenlun-scaled-sm rounded-control border border-line bg-surface p-3 text-ink">
          {!suppressPromptChunks && step === 1 && data.kind === "small" ? (
            <p className="leading-8">
              {data.model.audit.chunks.map((chunk, idx) => {
                const style = AUDIT_ROLE_STYLE[chunk.role];
                const active = activeChunkIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    data-inline-trigger="1"
                    onClick={() => onSelectChunkIdx(idx)}
                    className={cn(
                      "mx-[1.5px] inline box-decoration-clone rounded px-1 py-0.5 text-left transition-colors",
                      style.cls,
                      active &&
                        "ring-2 ring-line-strong ring-offset-1 ring-offset-surface",
                    )}
                  >
                    {chunk.text}
                  </button>
                );
              })}
            </p>
          ) : !suppressPromptChunks && step === 1 && data.kind === "essay" ? (
            <p className="leading-8">
              {data.drill.chunks.map((chunk, idx) => {
                if (!chunk.role) return <span key={idx}>{chunk.text}</span>;
                const style = ESSAY_ROLE_STYLE[chunk.role];
                const active = activeChunkIdx === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    data-inline-trigger="1"
                    onClick={() => onSelectChunkIdx(idx)}
                    className={cn(
                      "mx-[1.5px] inline box-decoration-clone rounded px-1 py-0.5 text-left transition-colors",
                      style.cls,
                      active &&
                        "ring-2 ring-line-strong ring-offset-1 ring-offset-surface",
                    )}
                  >
                    {chunk.text}
                  </button>
                );
              })}
            </p>
          ) : (
            <p className="font-medium">{data.prompt}</p>
          )}
        </div>

        {data.requirements.length > 0 ? (
          <p className="text-2xs leading-5 text-muted">
            <strong className="text-ink">作答要求：</strong>
            {data.requirements
              .map((r) => r.trim().replace(/[；;]+$/, ""))
              .filter(Boolean)
              .join("；")}
          </p>
        ) : null}

        {/* 材料切换胶囊 + 透视开关 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          {data.materials.length > 1 ? (
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={selectedMatId === "all"}
                onClick={() => onSelectMatId("all")}
                className={cn(
                  "tap-compact rounded-full border px-2.5 py-0.5 text-2xs transition-colors",
                  selectedMatId === "all"
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                全部材料 ({data.materials.length})
              </button>
              {data.materials.map((m) => (
                <button
                  key={m.materialId}
                  type="button"
                  aria-pressed={selectedMatId === m.materialId}
                  onClick={() => onSelectMatId(m.materialId)}
                  className={cn(
                    "tap-compact rounded-full border px-2.5 py-0.5 text-2xs transition-colors",
                    selectedMatId === m.materialId
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-2xs text-subtle">
              {data.materials[0]?.label ?? "给定资料"}
            </span>
          )}

          {freeHighlightMode === "off" &&
          (data.kind === "small" || essayAnchorByParagraph.size > 0) &&
          step === 4 ? (
            <button
              type="button"
              onClick={onToggleStep4Hints}
              className={cn(
                "riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium",
                step4ShowHints
                  ? "border-mark bg-mark/10 text-mark"
                  : "text-muted hover:text-ink",
              )}
            >
              {step4ShowHints ? (
                <Eye className="size-3" aria-hidden />
              ) : (
                <EyeOff className="size-3" aria-hidden />
              )}
              {step4ShowHints
                ? data.kind === "essay"
                  ? "立意与案例锚点透视中"
                  : "溯源采分句高亮中"
                : "纯原文裸读（可开透视）"}
            </button>
          ) : null}
        </div>

        {/* 图例提示条 */}
        {freeHighlightMode === "collecting" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-control border border-mark/35 bg-riso-butter/25 px-2.5 py-1.5 text-2xs text-ink">
            <Highlighter className="size-3.5 shrink-0 text-mark" aria-hidden />
            <span>
              <strong>纯白原文自由划线：</strong>
              用鼠标拖选你认为的采分句（再次点击黄色高亮可取消），划完去右栏点「核对找点战报」。
            </span>
          </div>
        ) : freeHighlightMode === "graded" ? (
          <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
            <span className="inline-flex items-center gap-1 font-medium text-positive">
              ✓ 抓中采分点
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-warning">
              ⚠ 漏掉采分点（虚线）
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-negative line-through">
              ✗ 误划陷阱
            </span>
          </div>
        ) : highlightMode === "xray" ? (
          <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-positive" />
              绿标 = 有效采分句
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-negative" />
              红划线 = 背景/过程陷阱（砍）
            </span>
            <span className="ml-auto">点击带色原句看名师解析</span>
          </div>
        ) : highlightMode === "bucket" ? (
          <div className="flex flex-wrap items-center gap-2 text-2xs text-mark">
            <span className="size-2.5 rounded-full border border-line-strong bg-riso-butter" />
            <span>黄油高亮 = 当前选中「归并桶」对应的全部原文来源句</span>
          </div>
        ) : showEssayAnchors ? (
          <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full border border-line-strong bg-riso-butter" />
              立意总纲锚点
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-positive" />
              论证案例锚点
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-negative" />
              痛点反证锚点
            </span>
          </div>
        ) : null}
      </div>

      {/* 左栏主体：给定资料正文滚动区 */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-surface p-4 sm:p-5">
        {visibleMaterials.map((mat) => (
          <div key={mat.materialId} className="space-y-2.5">
            <div className="flex flex-wrap items-baseline gap-2 border-b border-line pb-1.5">
              <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-2xs font-bold text-mark">
                {mat.label}
              </span>
              {mat.title ? (
                <h4 className="text-xs font-bold text-ink">{mat.title}</h4>
              ) : null}
            </div>

            <div className="shenlun-scaled-text space-y-3 text-ink">
              {mat.paragraphs.map((para, pIdx) => {
                const paraKey = `${mat.materialId}:${para.paragraphId}`;
                const paraUserHighlights =
                  userHighlightsByParagraph.get(paraKey) ?? [];
                const paraCands = candidatesByParagraph.get(paraKey) ?? [];

                // 模式 A：纯白原文自由划线收集模式
                if (freeHighlightMode === "collecting") {
                  return (
                    <p
                      key={para.paragraphId}
                      id={`guided-essay-anchor-${para.paragraphId}`}
                      data-para-key={paraKey}
                      className="indent-[2em] selection:bg-riso-butter/80"
                    >
                      <span className="mr-1.5 select-none font-mono text-2xs text-subtle">
                        ¶{pIdx + 1}
                      </span>
                      <span
                        data-para-body={paraKey}
                        onMouseUp={(e) =>
                          handleParagraphSelection(
                            mat.materialId,
                            para.paragraphId,
                            para.text,
                            e.currentTarget,
                          )
                        }
                        onTouchEnd={(e) =>
                          handleParagraphSelection(
                            mat.materialId,
                            para.paragraphId,
                            para.text,
                            e.currentTarget,
                          )
                        }
                      >
                        {renderCollectingParagraph(
                          para.text,
                          paraUserHighlights,
                          onRemoveUserHighlight,
                        )}
                      </span>
                    </p>
                  );
                }

                // 模式 B：自由划线比对后的战报模式
                if (freeHighlightMode === "graded" && gradedResult) {
                  return (
                    <p
                      key={para.paragraphId}
                      id={`guided-essay-anchor-${para.paragraphId}`}
                      className="indent-[2em]"
                    >
                      <span className="mr-1.5 select-none font-mono text-2xs text-subtle">
                        ¶{pIdx + 1}
                      </span>
                      {renderGradedParagraph(
                        para.text,
                        paraCands,
                        paraUserHighlights,
                        gradedResult,
                        activeCandidateId,
                        onSelectCandidate,
                      )}
                    </p>
                  );
                }

                // 模式 C：大作文材料锚点透视
                const essayAnchor = showEssayAnchors
                  ? essayAnchorByParagraph.get(paraKey)
                  : undefined;
                if (essayAnchor) {
                  const meta = ESSAY_ANCHOR_ROLE_META[essayAnchor.role];
                  const isActiveAnchor =
                    activeEssayAnchorParaId === para.paragraphId;
                  return (
                    <div
                      key={para.paragraphId}
                      id={`guided-essay-anchor-${para.paragraphId}`}
                      onClick={() => onSelectEssayAnchor?.(para.paragraphId)}
                      className={cn(
                        "cursor-pointer space-y-1 transition-all",
                        meta.borderCls,
                        isActiveAnchor && "ring-2 ring-line-strong/80",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-bold",
                            meta.cls,
                          )}
                        >
                          {meta.label}
                        </span>
                        <span className="text-muted">{essayAnchor.note}</span>
                      </div>
                      <p className="indent-[2em]">
                        <span className="mr-1.5 select-none font-mono text-2xs text-subtle">
                          ¶{pIdx + 1}
                        </span>
                        {para.text}
                      </p>
                    </div>
                  );
                }

                // 模式 D：小题 X-ray / Bucket 透视
                const spans =
                  highlightMode === "none" || paraCands.length === 0
                    ? []
                    : findCandidateMatches(para.text, paraCands);

                if (spans.length === 0) {
                  return (
                    <p
                      key={para.paragraphId}
                      id={`guided-essay-anchor-${para.paragraphId}`}
                      className="indent-[2em]"
                    >
                      <span className="mr-1.5 select-none font-mono text-2xs text-subtle">
                        ¶{pIdx + 1}
                      </span>
                      {para.text}
                    </p>
                  );
                }

                const nodes: React.ReactNode[] = [];
                let cursor = 0;
                for (const m of spans) {
                  if (m.start > cursor) {
                    nodes.push(para.text.slice(cursor, m.start));
                  }
                  const c = m.candidate;
                  const isPoint = c.pointId !== null && c.trap === null;
                  const isActive = activeCandidateId === c.candidateId;
                  const inBucket = activeBucketCandidateIds.has(c.candidateId);

                  let spanCls = "";
                  if (highlightMode === "bucket") {
                    spanCls = inBucket
                      ? "rounded-sm bg-riso-butter/90 px-0.5 text-riso-ink font-medium ring-1 ring-line-strong"
                      : isPoint
                        ? "rounded-sm bg-positive/8 px-0.5 text-ink"
                        : "";
                  } else {
                    spanCls = isPoint
                      ? "rounded-sm bg-positive/16 px-0.5 text-ink border-b-2 border-positive font-medium"
                      : "rounded-sm bg-negative/12 px-0.5 text-muted line-through decoration-negative/70";
                  }

                  if (!spanCls) {
                    nodes.push(para.text.slice(m.start, m.end));
                  } else {
                    nodes.push(
                      <button
                        key={c.candidateId}
                        id={`guided-cand-${c.candidateId}`}
                        type="button"
                        data-inline-trigger="1"
                        onClick={() => onSelectCandidate(c.candidateId)}
                        className={cn(
                          "inline box-decoration-clone text-left transition-colors",
                          spanCls,
                          isActive &&
                            "ring-2 ring-line-strong ring-offset-1 ring-offset-surface",
                        )}
                      >
                        {para.text.slice(m.start, m.end)}
                      </button>,
                    );
                  }
                  cursor = m.end;
                }
                if (cursor < para.text.length) {
                  nodes.push(para.text.slice(cursor));
                }

                return (
                  <p
                    key={para.paragraphId}
                    id={`guided-essay-anchor-${para.paragraphId}`}
                    className="indent-[2em]"
                  >
                    <span className="mr-1.5 select-none font-mono text-2xs text-subtle">
                      ¶{pIdx + 1}
                    </span>
                    {nodes}
                  </p>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* 窄容器（< 800px）底部即时批注条 + 一键回步骤栏 */}
      {narrowInlineInsight || narrowMode === "material" ? (
        <div className="sticky bottom-0 z-10 shrink-0 space-y-1.5 border-t border-line-sheet bg-surface-2 px-3.5 py-2.5 text-xs @[800px]/guided:hidden">
          {narrowInlineInsight ? (
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-2xs font-bold",
                    narrowInlineInsight.tone === "positive"
                      ? "bg-positive/20 text-positive"
                      : narrowInlineInsight.tone === "negative"
                        ? "bg-negative/15 text-negative"
                        : "bg-riso-butter text-riso-ink",
                  )}
                >
                  {narrowInlineInsight.badge}
                </span>
                <span className="truncate font-semibold text-ink">
                  {narrowInlineInsight.title}
                </span>
              </div>
              <p className="line-clamp-2 text-2xs leading-5 text-muted">
                {narrowInlineInsight.detail}
              </p>
            </div>
          ) : null}

          {narrowMode === "material" ? (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-2xs text-subtle">当前为全屏读材视图</span>
              <button
                type="button"
                onClick={onJumpToSteps}
                className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                <ArrowDown className="size-3" aria-hidden />
                返回右栏跟练与写稿
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
