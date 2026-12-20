"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Layers,
  Maximize2,
  PanelLeftOpen,
  PenLine,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";
import {
  AUDIT_ROLE_STYLE,
  ESSAY_ROLE_STYLE,
  GuidedMaterialPane,
} from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  EssayGuidedExampleData,
  GuidedExampleData,
  SmallGuidedExampleData,
} from "@/components/shenlun/learn/shenlun-guided-types";
import {
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "@/lib/shenlun-small-checks";
import { layoutShenlunText } from "@/components/shenlun/workspace/writing-editor";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type Step2Filter = "all" | "points" | "traps";
type NarrowViewMode = "stacked" | "steps" | "material";

const ROLE_ZH: Record<string, string> = {
  measure: "做法举措",
  effect: "成效结果",
  problem: "核心问题",
  cause: "原因症结",
  countermeasure: "对策建议",
  meaning: "本质内涵",
  background: "背景铺垫",
};

const FORM_ZH: Record<string, string> = {
  "one-paragraph": "一段话（不分条、不加序号）",
  bullets: "分条列点（前置提炼词）",
  "official-doc": "公文/应用文规范排版",
  free: "自然段落成文",
};

const ESSAY_FOCUS_LABEL: Record<string, string> = {
  thesis: "立意与总论点",
  opening: "高分开头段",
  subpoints: "3 条分论点骨架",
  argument: "主力主体论证段",
  ending: "四步收束结尾",
  revision: "病段升格示范",
};

function decodeGuidedDraftPayload(raw: string): {
  text: string;
  checkedPoints: string[];
} {
  if (!raw) return { text: "", checkedPoints: [] };
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as {
        v?: number;
        text?: unknown;
        checkedPoints?: unknown;
      };
      if (parsed && parsed.v === 2 && typeof parsed.text === "string") {
        const pts = Array.isArray(parsed.checkedPoints)
          ? parsed.checkedPoints.filter((x): x is string => typeof x === "string")
          : [];
        return { text: parsed.text, checkedPoints: pts };
      }
    } catch {
      // fall back to raw plain string
    }
  }
  return { text: raw, checkedPoints: [] };
}

function encodeGuidedDraftPayload(
  text: string,
  checkedPoints: readonly string[],
): string {
  if (checkedPoints.length === 0) return text;
  return JSON.stringify({ v: 2, text, checkedPoints });
}

function scrollToEssayAnchor(paragraphId: string): void {
  const el = document.getElementById(`guided-essay-anchor-${paragraphId}`);
  if (el) {
    scrollIntoViewSafe(el, { block: "center" });
  }
}

function scrollToCandidate(candidateId: string): void {
  const el = document.getElementById(`guided-cand-${candidateId}`);
  if (el) {
    scrollIntoViewSafe(el, { block: "center" });
  }
}

function scrollToCandidateCard(candidateId: string): void {
  const el = document.getElementById(`guided-card-${candidateId}`);
  const scroller = document.getElementById("guided-step2-list");
  if (el && scroller) {
    const elRect = el.getBoundingClientRect();
    const boxRect = scroller.getBoundingClientRect();
    const nextTop =
      scroller.scrollTop +
      (elRect.top - boxRect.top) -
      Math.max(0, (boxRect.height - elRect.height) / 2);
    scroller.scrollTop = Math.max(0, nextTop);
  } else if (el) {
    scrollIntoViewSafe(el, { block: "nearest" });
  }
}

function SmallRightStep1({
  data,
  activeChunkIdx,
  onSelectChunkIdx,
  onNext,
}: {
  data: SmallGuidedExampleData;
  activeChunkIdx: number | null;
  onSelectChunkIdx: (idx: number) => void;
  onNext: () => void;
}) {
  const { audit } = data.model;
  const activeChunk =
    activeChunkIdx !== null ? audit.chunks[activeChunkIdx] : audit.chunks[0];

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 1 步 · 审题拆指令
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          看清这 4 个硬边界，再进左栏读材料
        </h3>
      </div>

      {/* 审题四要素卡 */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs">
          <p className="text-2xs text-subtle">动词定题型</p>
          <p className="mt-0.5 font-bold text-ink">
            {data.isShortReview
              ? "公文写作 · 浙江短评"
              : audit.expected.questionType}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs">
          <p className="text-2xs text-subtle">作答形式与预判</p>
          <p className="mt-0.5 font-bold text-ink">
            {FORM_ZH[audit.expected.answerForm] ?? audit.expected.answerForm}
          </p>
          <p className="num mt-0.5 text-2xs text-mark">
            建议 {audit.expected.sentenceRange[0]}–
            {audit.expected.sentenceRange[1]} 句 ·{" "}
            {audit.expected.pointCountRange[0] ===
            audit.expected.pointCountRange[1]
              ? `${audit.expected.pointCountRange[0]} 个采分点`
              : `${audit.expected.pointCountRange[0]}–${audit.expected.pointCountRange[1]} 个采分点`}
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs sm:col-span-2">
          <p className="text-2xs text-subtle">精准作答对象</p>
          <p className="mt-0.5 font-bold text-ink">{audit.expected.object}</p>
        </div>
      </div>

      {/* 逐块审题拆解 */}
      <div className="space-y-2 rounded-control border border-line bg-surface p-3.5">
        <p className="text-2xs font-bold text-subtle">
          题干逐块拆解（点击切换，同步高亮材料区题干）
        </p>
        <div className="flex flex-wrap gap-1.5">
          {audit.chunks.map((chunk, idx) => {
            const style = AUDIT_ROLE_STYLE[chunk.role];
            const isCurrent = (activeChunkIdx ?? 0) === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectChunkIdx(idx)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-2xs transition-colors",
                  isCurrent
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {style.label}
              </button>
            );
          })}
        </div>
        {activeChunk ? (
          <div className="shenlun-scaled-sm rounded-control border border-line bg-surface-2/60 p-3">
            <p className="font-semibold text-mark">
              [{AUDIT_ROLE_STYLE[activeChunk.role].label}] 「{activeChunk.text}
              」
            </p>
            <p className="mt-1 text-ink">{activeChunk.note}</p>
          </div>
        ) : null}
      </div>

      {/* 本题审题陷阱 */}
      {audit.traps.length > 0 ? (
        <div className="space-y-1.5 rounded-control border border-negative/30 bg-negative/5 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-bold text-negative">
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
            本题高危失分陷阱（落笔前牢记）
          </p>
          <ul className="space-y-1 leading-5 text-ink">
            {audit.traps.map((t, idx) => (
              <li key={idx}>• {t}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onNext}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          审题懂了 · 第 2 步看名师读材料找点
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function SmallRightStep2({
  data,
  filter,
  onChangeFilter,
  activeCandidateId,
  onSelectCandidate,
  onPrev,
  onNext,
}: {
  data: SmallGuidedExampleData;
  filter: Step2Filter;
  onChangeFilter: (f: Step2Filter) => void;
  activeCandidateId: string | null;
  onSelectCandidate: (id: string) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const points = useMemo(
    () =>
      data.model.candidates.filter(
        (c) => c.pointId !== null && c.trap === null,
      ),
    [data.model.candidates],
  );
  const traps = useMemo(
    () =>
      data.model.candidates.filter(
        (c) => c.trap !== null || c.pointId === null,
      ),
    [data.model.candidates],
  );
  const list =
    filter === "points"
      ? points
      : filter === "traps"
        ? traps
        : data.model.candidates;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint/60 px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 2 步 · 读材料找采分点
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          材料已自动红绿透视：点任意一句双向同步定位
        </h3>
        <p className="text-xs text-muted">
          共标出 <strong className="num text-positive">{points.length}</strong>{" "}
          处有效采分线索，剔除{" "}
          <strong className="num text-negative">{traps.length}</strong>{" "}
          处背景/故事/过程陷阱。
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["all", `全部线索 (${data.model.candidates.length})`],
            ["points", `有效采分句 (${points.length})`],
            ["traps", `干扰陷阱 (${traps.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => onChangeFilter(id)}
            className={cn(
              "riso-pill tap-compact px-3 py-1 text-2xs",
              filter === id
                ? "bg-riso-butter font-bold text-riso-ink"
                : "bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        id="guided-step2-list"
        className="max-h-[min(56dvh,560px)] space-y-2 overflow-y-auto p-0.5 pr-1"
      >
        {list.map((c) => {
          const isPoint = c.pointId !== null && c.trap === null;
          const active = activeCandidateId === c.candidateId;
          return (
            <button
              key={c.candidateId}
              id={`guided-card-${c.candidateId}`}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectCandidate(c.candidateId)}
              className={cn(
                "w-full rounded-control border p-3 text-left text-xs transition-colors",
                active
                  ? "border-line-strong bg-riso-butter/40 ring-2 ring-line-strong/80"
                  : isPoint
                    ? "border-positive/35 bg-positive/5 hover:bg-positive/10"
                    : "border-negative/30 bg-negative/5 hover:bg-negative/10",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-2xs font-bold",
                    isPoint
                      ? "bg-positive/20 text-positive"
                      : "bg-negative/15 text-negative",
                  )}
                >
                  {isPoint
                    ? `✓ 留 · ${ROLE_ZH[c.role] ?? c.role}`
                    : `✗ 砍 · ${ROLE_ZH[c.role] ?? c.role}`}
                </span>
                <span className="font-mono text-2xs text-subtle">
                  {c.materialId.toUpperCase()} · 点击定位原文
                </span>
              </div>
              <p className="shenlun-scaled-sm mt-1.5 font-medium text-ink">
                「{c.quote}」
              </p>
              <p className="mt-1 text-2xs leading-5 text-muted">{c.note}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onPrev}
          className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          上一步
        </button>
        <button
          type="button"
          onClick={onNext}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          要点看清了 · 第 3 步看怎么归并搭骨架
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function SmallRightStep3({
  data,
  activeBucketId,
  candidateById,
  onSelectBucket,
  onLocateSourceCandidate,
  onPrev,
  onNext,
}: {
  data: SmallGuidedExampleData;
  activeBucketId: string;
  candidateById: ReadonlyMap<string, ShenlunMethodCandidate>;
  onSelectBucket: (bucketId: string, firstCandidateId?: string) => void;
  onLocateSourceCandidate: (candidateId: string) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const [shapeIdx, setShapeIdx] = useState(0);
  const shapes = data.model.shapes;
  const activeShape = shapes[shapeIdx % Math.max(1, shapes.length)];

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 3 步 · 归并提炼与骨架加工
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          点选下方任意「归并桶」，看材料散点如何并成 1 条得分点
        </h3>
      </div>

      {/* 归并桶列表（选中桶自动展开合并来源原句预览） */}
      <div className="space-y-2">
        {data.model.buckets.map((bucket) => {
          const active = bucket.bucketId === activeBucketId;
          const sources = bucket.candidateIds
            .map((cid) => candidateById.get(cid))
            .filter((c): c is ShenlunMethodCandidate => Boolean(c));
          return (
            <div
              key={bucket.bucketId}
              className={cn(
                "rounded-control border text-xs transition-colors",
                active
                  ? "border-line-strong bg-riso-butter/35"
                  : "border-line bg-surface hover:bg-surface-2",
              )}
            >
              <button
                type="button"
                aria-expanded={active}
                onClick={() =>
                  onSelectBucket(bucket.bucketId, bucket.candidateIds[0])
                }
                className="w-full p-3 text-left"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="num flex size-5 items-center justify-center rounded-full border border-line-strong bg-surface font-mono text-2xs font-bold text-ink">
                      {bucket.order}
                    </span>
                    <span className="font-bold text-ink">
                      前置概括词：{bucket.label}
                    </span>
                  </div>
                  <span className="num rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-subtle">
                    {bucket.labelSource === "material"
                      ? "材料原词"
                      : "凝练提炼"}{" "}
                    · {bucket.candidateIds.length} 句合成
                  </span>
                </div>
                <p className="mt-1.5 leading-5 text-muted">
                  {bucket.rationale}
                </p>
              </button>

              {active && sources.length > 0 ? (
                <div className="space-y-1 border-t border-line-strong/20 bg-surface/80 px-3 py-2.5">
                  <p className="text-2xs font-semibold text-mark">
                    本桶合并的原文线索（点击跳转左栏定位）：
                  </p>
                  <div className="space-y-1">
                    {sources.map((src) => (
                      <button
                        key={src.candidateId}
                        type="button"
                        onClick={() => onLocateSourceCandidate(src.candidateId)}
                        className="flex w-full items-start gap-2 rounded border border-line/70 bg-surface px-2 py-1.5 text-left text-2xs leading-5 text-ink hover:border-line-strong hover:bg-riso-butter/25"
                      >
                        <span className="shrink-0 font-mono font-bold text-mark">
                          {src.materialId.toUpperCase()}
                        </span>
                        <span className="line-clamp-2">「{src.quote}」</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* 成稿结构方案对比 */}
      {activeShape ? (
        <div className="space-y-2.5 rounded-control border border-mark/35 bg-surface-2/60 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-bold text-mark">
              <Layers className="size-3.5" aria-hidden />
              高分组织骨架思路
            </p>
            {shapes.length > 1 ? (
              <div className="flex gap-1">
                {shapes.map((s, i) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => setShapeIdx(i)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-2xs",
                      i === shapeIdx
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    思路 {i + 1}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <p className="shenlun-scaled-sm text-ink">{activeShape.structure}</p>
          <p className="text-2xs leading-5 text-muted">
            <strong className="text-mark">适用场景：</strong>
            {activeShape.bestFor}
          </p>
          <p className="text-2xs leading-5 text-negative">
            <strong>避坑提醒：</strong>
            {activeShape.risk}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onPrev}
          className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          上一步
        </button>
        <button
          type="button"
          onClick={onNext}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <PenLine className="size-3.5" aria-hidden />
          轮到你亲手写一遍（第 4 步）
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function EssayRightSteps1To3({
  data,
  config,
  step,
  activeChunkIdx,
  onSelectChunkIdx,
  onLocateEssayAnchor,
  onPrev,
  onNext,
}: {
  data: EssayGuidedExampleData;
  config: ShenlunGuidedExampleConfig;
  step: 1 | 2 | 3;
  activeChunkIdx: number | null;
  onSelectChunkIdx: (idx: number) => void;
  onLocateEssayAnchor: (materialId: string, paragraphId: string) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { drill } = data;
  const focusLabel =
    ESSAY_FOCUS_LABEL[config.essayFocusSection ?? "thesis"] ?? "核心段落";

  if (step === 1) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 1 步 · 审题判型与定立意
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看清主题类型、核心词与推荐文体，绝不跑题
          </h3>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs">
            <p className="text-2xs text-subtle">主题类型</p>
            <p className="mt-0.5 font-bold text-ink">{drill.themeType}</p>
          </div>
          <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs">
            <p className="text-2xs text-subtle">推荐文体</p>
            <p className="mt-0.5 font-bold text-ink">{drill.genre}</p>
            <p className="mt-0.5 text-2xs text-muted">{drill.genreReason}</p>
          </div>
          <div className="rounded-control border border-line bg-surface-2/60 p-3 text-xs sm:col-span-2">
            <p className="text-2xs text-subtle">必须锁死的核心关键词</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className="rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 font-bold text-riso-ink">
                A：{drill.keywords.a}
              </span>
              {drill.keywords.b ? (
                <span className="rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 font-bold text-riso-ink">
                  B：{drill.keywords.b}
                </span>
              ) : null}
              {drill.keywords.c ? (
                <span className="rounded-full border border-line-strong bg-surface px-2.5 py-0.5 font-bold text-ink">
                  C：{drill.keywords.c}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* 题干角色切块说明 */}
        <div className="space-y-2 rounded-control border border-line bg-surface p-3.5 text-xs">
          <p className="text-2xs font-bold text-subtle">
            题干切块角色（点击同步高亮材料区题干）
          </p>
          <div className="flex flex-wrap gap-1.5">
            {drill.chunks.map((ch, idx) => {
              if (!ch.role) return null;
              const meta = ESSAY_ROLE_STYLE[ch.role];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectChunkIdx(idx)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-2xs",
                    activeChunkIdx === idx
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {meta.label}：{ch.text.slice(0, 14)}
                  {ch.text.length > 14 ? "…" : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="shenlun-scaled-sm space-y-2 rounded-control border border-mark/40 bg-surface-2/70 p-3.5">
          <p className="font-bold text-mark">示范标题与总论点</p>
          <p className="font-display text-sm font-bold text-ink">
            《{drill.referenceTitle}》
          </p>
          <p className="text-ink">{drill.referenceThesis}</p>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onNext}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            立意清楚了 · 第 2 步看 3 条分论点骨架
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint/60 px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 2 步 · 拆 3 条分论点骨架
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看范文如何不交叉地撑起全篇三层结构
          </h3>
        </div>

        <ol className="space-y-2.5">
          {drill.referencePoints.map((pt, idx) => (
            <li
              key={idx}
              className="rounded-control border border-line bg-surface p-3.5 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <span className="num flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-riso-butter font-mono text-2xs font-bold text-riso-ink">
                  {idx + 1}
                </span>
                <div className="space-y-1">
                  <p className="shenlun-scaled-sm font-bold text-ink">
                    {pt.text}
                  </p>
                  <p className="text-2xs leading-5 text-muted">
                    范文锚点：「{pt.quote}」
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className="shenlun-scaled-sm rounded-control border-l-4 border-mark bg-surface-2/70 px-3.5 py-2.5 text-ink">
          <strong className="text-mark">审题与行文点拨：</strong>
          {drill.note}
        </div>

        {/* 左栏材料核心锚点速定位（让大作文也能和左栏真题材料双向联动） */}
        {drill.materialAnchors && drill.materialAnchors.length > 0 ? (
          <div className="space-y-2 rounded-control border border-line bg-surface p-3.5 text-xs">
            <p className="font-bold text-ink">
              左栏材料关键锚点（点击一键定位原文段落）
            </p>
            <div className="flex flex-wrap gap-1.5">
              {drill.materialAnchors.map((anc) => (
                <button
                  key={`${anc.materialId}:${anc.paragraphId}`}
                  type="button"
                  onClick={() =>
                    onLocateEssayAnchor(anc.materialId, anc.paragraphId)
                  }
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
                >
                  <span className="font-mono font-bold text-mark">
                    {anc.materialId.toUpperCase()}
                  </span>
                  <span>
                    {anc.role === "thesis"
                      ? "立意"
                      : anc.role === "problem"
                        ? "痛点"
                        : "案例"}
                  </span>
                  <span className="max-w-[180px] truncate text-muted">
                    · {anc.note}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* 多角度替代立意（破除单一模板固化） */}
        {drill.alternativeAngles && drill.alternativeAngles.length > 0 ? (
          <details className="rounded-control border border-line bg-surface-2/50 p-3.5 text-xs">
            <summary className="cursor-pointer font-bold text-mark">
              查看 {drill.alternativeAngles.length} 套其他高分替代立意与提纲（不唯单一模板）
            </summary>
            <div className="mt-2.5 space-y-2.5 border-t border-line pt-2.5">
              {drill.alternativeAngles.map((alt, idx) => (
                <div
                  key={idx}
                  className="space-y-1 rounded-control border border-line bg-surface p-2.5"
                >
                  <p className="font-bold text-ink">
                    角度 {idx + 1} · {alt.angleLabel}
                  </p>
                  <p className="text-2xs text-mark">总论点：{alt.thesis}</p>
                  <ol className="list-decimal space-y-0.5 pl-4 text-2xs text-muted">
                    {alt.subpoints.map((sp, spIdx) => (
                      <li key={spIdx}>{sp}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </details>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onPrev}
            className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            上一步
          </button>
          <button
            type="button"
            onClick={onNext}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            骨架清晰了 · 第 3 步看示范段落拆解
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // Step 3: 范文核心段落示范拆解
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
          第 3 步 · 示范拆解（聚焦：{focusLabel}）
        </span>
        <h3 className="font-display text-base font-bold text-ink">
          先看范文怎么写好首尾与核心段，下一步你来仿写
        </h3>
      </div>

      <div className="shenlun-scaled-sm space-y-3">
        {/* 第 19 讲聚焦主体段论证：置顶展示真实主体论证段分层解剖 */}
        {config.essayFocusSection === "argument" &&
        drill.bodyParagraphAnatomy ? (
          <div className="space-y-2.5 rounded-control border-2 border-line-strong bg-riso-butter/20 p-3.5">
            <p className="font-bold text-mark">
              主力主体段分层解剖 · {drill.bodyParagraphAnatomy.subpoint}
            </p>
            <p className="rounded-control border border-line bg-surface p-2.5 text-xs leading-6 text-ink">
              {drill.bodyParagraphAnatomy.quote}
            </p>
            <ol className="space-y-1.5 text-xs">
              {drill.bodyParagraphAnatomy.layers.map((layer, idx) => (
                <li
                  key={idx}
                  className="rounded-control border border-line bg-surface px-2.5 py-1.5"
                >
                  <span className="font-bold text-mark">{layer.role}：</span>
                  <span className="text-ink">{layer.text}</span>
                  <p className="mt-0.5 text-2xs text-muted">{layer.note}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {/* 第 21 讲聚焦病文诊改：置顶展示本题病段 vs 升格对照 */}
        {config.essayFocusSection === "revision" && drill.flawComparison ? (
          <div className="space-y-2.5 rounded-control border-2 border-line-strong bg-surface p-3.5 text-xs">
            <p className="font-bold text-negative">
              本题高频病根对照 · {drill.flawComparison.flawType}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-control border border-negative/35 bg-negative/8 p-2.5">
                <p className="font-bold text-negative">失分病段</p>
                <p className="mt-1 leading-6 text-ink">
                  {drill.flawComparison.badSnippet}
                </p>
                <p className="mt-1 text-2xs text-muted">
                  病因：{drill.flawComparison.diagnosis}
                </p>
              </div>
              <div className="rounded-control border border-positive/40 bg-positive/10 p-2.5">
                <p className="font-bold text-positive">一类升格示范</p>
                <p className="mt-1 leading-6 text-ink">
                  {drill.flawComparison.upgradedSnippet}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div
          className={cn(
            "rounded-control border p-3.5",
            config.essayFocusSection === "opening"
              ? "border-line-strong bg-riso-butter/25"
              : "border-line bg-surface",
          )}
        >
          <p className="font-bold text-mark">示范开头段</p>
          <p className="mt-1 text-ink">{drill.opening.quote}</p>
          <p className="mt-1 text-2xs text-muted">
            写法要点：{drill.opening.text}
          </p>
        </div>

        <div
          className={cn(
            "rounded-control border p-3.5",
            config.essayFocusSection === "ending"
              ? "border-line-strong bg-riso-butter/25"
              : "border-line bg-surface",
          )}
        >
          <p className="font-bold text-mark">示范结尾段</p>
          <p className="mt-1 text-ink">{drill.ending.quote}</p>
          <p className="mt-1 text-2xs text-muted">
            写法要点：{drill.ending.text}
          </p>
        </div>

        {/* 非第 19 讲也可折叠查看主体段五层解剖 */}
        {config.essayFocusSection !== "argument" &&
        drill.bodyParagraphAnatomy ? (
          <details className="rounded-control border border-line bg-surface-2/50 p-3 text-xs">
            <summary className="cursor-pointer font-bold text-mark">
              展开主体论证段分层解剖：{drill.bodyParagraphAnatomy.subpoint}
            </summary>
            <div className="mt-2 space-y-1.5 border-t border-line pt-2">
              {drill.bodyParagraphAnatomy.layers.map((layer, idx) => (
                <p key={idx} className="text-2xs leading-5 text-ink">
                  <strong className="text-mark">{layer.role}：</strong>
                  {layer.text}（{layer.note}）
                </p>
              ))}
            </div>
          </details>
        ) : null}

        <div className="rounded-control border border-line bg-surface-2/60 p-3.5 text-xs">
          <p className="font-bold text-ink">本题一类文自检红线</p>
          <ul className="mt-1.5 space-y-1 leading-5 text-muted">
            {drill.checks.map((ck, idx) => (
              <li key={idx}>• {ck}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onPrev}
          className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          上一步
        </button>
        <button
          type="button"
          onClick={onNext}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          <PenLine className="size-3.5" aria-hidden />
          轮到你聚焦亲手写一遍（第 4 步）
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function ShenlunGuidedWalkthrough({
  courseKey,
  lessonSlug,
  config,
  data,
  initialDraft,
  initialCompleted,
  onCompleted,
  onGoToBank,
}: {
  courseKey: string;
  lessonSlug: string;
  config: ShenlunGuidedExampleConfig;
  data: GuidedExampleData;
  initialDraft: string;
  initialCompleted: boolean;
  onCompleted: () => void;
  onGoToBank: () => void;
}) {
  const initialDecoded = useMemo(
    () => decodeGuidedDraftPayload(initialDraft),
    [initialDraft],
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepsPaneRef = useRef<HTMLElement | null>(null);
  const lastSavedRef = useRef<string>(
    encodeGuidedDraftPayload(initialDecoded.text, initialDecoded.checkedPoints),
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4>(initialCompleted ? 4 : 1);
  // 宽容器（≥800px）左右双栏可收起左栏；窄容器（<800px）三态可开关：上下对照 / 专注步骤 / 全屏读材
  const [wideMaterialOpen, setWideMaterialOpen] = useState(true);
  const [narrowView, setNarrowView] = useState<NarrowViewMode>("stacked");
  const [selectedMatId, setSelectedMatId] = useState<string>("all");
  const [step2Filter, setStep2Filter] = useState<Step2Filter>("all");
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(0);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(
    data.kind === "small"
      ? (data.model.candidates[0]?.candidateId ?? null)
      : null,
  );
  const [activeEssayAnchorParaId, setActiveEssayAnchorParaId] = useState<
    string | null
  >(
    data.kind === "essay"
      ? (data.drill.materialAnchors?.[0]?.paragraphId ?? null)
      : null,
  );
  const [activeBucketId, setActiveBucketId] = useState<string>(
    data.kind === "small" ? (data.model.buckets[0]?.bucketId ?? "") : "",
  );
  const [step4ShowHints, setStep4ShowHints] = useState(false);
  const [skeletonHintOpen, setSkeletonHintOpen] = useState(true);
  const [draftText, setDraftText] = useState(initialDecoded.text);
  const [compareOpen, setCompareOpen] = useState(initialCompleted);
  const [refIdx, setRefIdx] = useState(0);
  const [checkedPoints, setCheckedPoints] = useState<string[]>(
    initialDecoded.checkedPoints,
  );
  const [completed, setCompleted] = useState(initialCompleted);
  const [saveTip, setSaveTip] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archivedToBank, setArchivedToBank] = useState(false);

  // 课节切换时 render-phase 同步
  const [prevSlug, setPrevSlug] = useState(lessonSlug);
  if (prevSlug !== lessonSlug) {
    setPrevSlug(lessonSlug);
    setStep(initialCompleted ? 4 : 1);
    setSelectedMatId("all");
    setStep2Filter("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(
      data.kind === "small"
        ? (data.model.candidates[0]?.candidateId ?? null)
        : null,
    );
    setActiveEssayAnchorParaId(
      data.kind === "essay"
        ? (data.drill.materialAnchors?.[0]?.paragraphId ?? null)
        : null,
    );
    setActiveBucketId(
      data.kind === "small" ? (data.model.buckets[0]?.bucketId ?? "") : "",
    );
    setDraftText(initialDecoded.text);
    setCompareOpen(initialCompleted);
    setCompleted(initialCompleted);
    setCheckedPoints(initialDecoded.checkedPoints);
    setSaveTip(null);
    setConfirmClear(false);
    setArchivedToBank(false);
  }

  useEffect(() => {
    lastSavedRef.current = encodeGuidedDraftPayload(
      initialDecoded.text,
      initialDecoded.checkedPoints,
    );
  }, [initialDecoded.checkedPoints, initialDecoded.text, lessonSlug]);

  const candidateById = useMemo(() => {
    const map = new Map<string, ShenlunMethodCandidate>();
    if (data.kind !== "small") return map;
    for (const c of data.model.candidates) {
      map.set(c.candidateId, c);
    }
    return map;
  }, [data]);

  const activeBucketCandidateIds = useMemo(() => {
    if (data.kind !== "small") return new Set<string>();
    const bucket = data.model.buckets.find(
      (b) => b.bucketId === activeBucketId,
    );
    return new Set(bucket?.candidateIds ?? []);
  }, [activeBucketId, data]);

  const charCount = draftText.replace(/\s+/gu, "").length;
  const targetMax = config.writeTargetChars;
  const overLimit = charCount > targetMax;
  const minCompleteChars = Math.max(40, Math.round(targetMax * 0.45));
  const canComplete = charCount >= minCompleteChars;

  const liveChecks = useMemo(() => {
    if (charCount < 12) return [];
    if (data.kind === "small") {
      return runShenlunSmallChecks({
        answerText: draftText,
        gridCells: charCount,
        wordLimitMax: data.wordLimit?.max ?? targetMax,
        questionType: data.questionType,
        isShortReview: data.isShortReview,
        prompt: data.prompt,
        requirements: data.requirements,
        checks: data.model.checks,
      });
    }
    return runShenlunEssayChecks({
      answerText: draftText,
      gridCells: charCount,
      province: data.drill.province,
      paperId: data.paperId,
      wordLimitMin: Math.round(targetMax * 0.6),
      wordLimitMax: Math.round(targetMax * 1.15),
      wordLimitLabel: `${targetMax}字内`,
      keywords: data.drill.keywords,
    });
  }, [charCount, data, draftText, targetMax]);

  const persistDraft = useCallback(
    (
      textVal: string,
      checkedVal: readonly string[] = checkedPoints,
      tipText = "草稿与勾选记录已自动存至本机",
    ) => {
      const encoded = encodeGuidedDraftPayload(textVal, checkedVal);
      lastSavedRef.current = encoded;
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          courseKey,
          questionId: `guided:${lessonSlug}`,
          lessonId: lessonSlug,
          payload: encoded,
        }),
      })
        .then((res) => {
          if (res.ok) setSaveTip(tipText);
        })
        .catch(() => {});
    },
    [checkedPoints, courseKey, lessonSlug],
  );

  // 800ms 防抖自动保存（打字与勾选均持久落盘）
  useEffect(() => {
    const encoded = encodeGuidedDraftPayload(draftText, checkedPoints);
    if (encoded === lastSavedRef.current) return;
    if (draftText.replace(/\s+/gu, "").length === 0 && checkedPoints.length === 0) return;
    const timer = window.setTimeout(() => {
      persistDraft(draftText, checkedPoints);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [checkedPoints, draftText, persistDraft]);

  const handleArchiveToQuestionBank = async () => {
    if (!canComplete || archiving) return;
    setArchiving(true);
    try {
      const gridCells = layoutShenlunText(draftText, targetMax).physicalCellCount;
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submitAttempt",
          questionKey: data.questionKey,
          paperId: data.paperId,
          mode: "initial",
          inputMedium: "keyboard",
          answerText: draftText,
          charCount,
          gridCells,
          elapsedSec: 0,
        }),
      });
      if (res.ok) {
        setArchivedToBank(true);
        setSaveTip("已沉淀到真题实战档案，可在精修复盘中心查看或继续二稿精修");
      }
    } finally {
      setArchiving(false);
    }
  };

  const locateEssayAnchor = useCallback(
    (materialId: string, paragraphId: string) => {
      setActiveEssayAnchorParaId(paragraphId);
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
      let needsMountWait = false;
      if (isWide && !wideMaterialOpen) {
        setWideMaterialOpen(true);
        needsMountWait = true;
      } else if (!isWide && narrowView === "steps") {
        setNarrowView("stacked");
        needsMountWait = true;
      }
      if (selectedMatId !== "all" && selectedMatId !== materialId) {
        setSelectedMatId(materialId);
        needsMountWait = true;
      }
      if (needsMountWait) {
        window.requestAnimationFrame(() => scrollToEssayAnchor(paragraphId));
      } else {
        scrollToEssayAnchor(paragraphId);
      }
    },
    [narrowView, selectedMatId, wideMaterialOpen],
  );

  // 两步清空确认 4 秒自动复位
  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const handleCompleteGuided = () => {
    if (!canComplete) return;
    persistDraft(
      draftText,
      checkedPoints,
      "已完成本讲例题带练并自动标记「已过关」",
    );
    void fetch("/api/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "answer",
        courseKey,
        questionId: `guided:${lessonSlug}`,
        lessonId: lessonSlug,
        source: "lesson",
        choice: `guided-done:${charCount}chars`,
        correct: true,
      }),
    }).catch(() => {});
    setCompleted(true);
    setCompareOpen(true);
    setSaveTip("已完成本讲例题带练并自动标记「已过关」");
    onCompleted();
  };

  // 从右栏（第 2/3 步）点击线索时：若材料面板被收起或切到其它材料，先自动显露再定位
  const locateCandidateInMaterial = useCallback(
    (cid: string) => {
      setActiveCandidateId(cid);
      const cand = candidateById.get(cid);
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
      let needsMountWait = false;

      if (isWide && !wideMaterialOpen) {
        setWideMaterialOpen(true);
        needsMountWait = true;
      } else if (!isWide && narrowView === "steps") {
        setNarrowView("stacked");
        needsMountWait = true;
      }

      if (cand && selectedMatId !== "all" && selectedMatId !== cand.materialId) {
        setSelectedMatId("all");
        needsMountWait = true;
      }

      if (needsMountWait) {
        window.requestAnimationFrame(() => scrollToCandidate(cid));
      } else {
        scrollToCandidate(cid);
      }
    },
    [candidateById, narrowView, selectedMatId, wideMaterialOpen],
  );

  // 从左栏材料点击高亮句时：同步右侧选中态，并清除冲突筛选后滚动右侧卡片
  const handleSelectCandidateFromMaterial = useCallback(
    (cid: string) => {
      setActiveCandidateId(cid);
      if (step === 2 && data.kind === "small") {
        const cand = candidateById.get(cid);
        if (cand) {
          const isPoint = cand.pointId !== null && cand.trap === null;
          if (
            (step2Filter === "points" && !isPoint) ||
            (step2Filter === "traps" && isPoint)
          ) {
            setStep2Filter("all");
            window.requestAnimationFrame(() => scrollToCandidateCard(cid));
            return;
          }
        }
        scrollToCandidateCard(cid);
      }
    },
    [candidateById, data.kind, step, step2Filter],
  );

  // 点击步骤 1–4 时：若窄屏正处于全屏读材态，自动切回上下对照，避免卡死在材料页且不强劫整页滚动
  const handleStepSelect = useCallback(
    (next: 1 | 2 | 3 | 4) => {
      setStep(next);
      if (narrowView === "material") {
        setNarrowView("stacked");
      }
    },
    [narrowView],
  );

  const handleCloseMaterial = useCallback(() => {
    const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
    if (isWide) {
      setWideMaterialOpen(false);
    } else {
      setNarrowView("steps");
    }
  }, []);

  const handleJumpToStepsFromMaterial = useCallback(() => {
    setNarrowView("stacked");
    window.requestAnimationFrame(() => {
      if (stepsPaneRef.current) {
        scrollIntoViewSafe(stepsPaneRef.current, { block: "start" });
      }
    });
  }, []);

  const stepLabels =
    data.kind === "small"
      ? ([
          [1, "① 审题拆指令"],
          [2, "② 读材找采分点"],
          [3, "③ 归并搭骨架"],
          [4, "④ 亲手写稿 & 对照"],
        ] as const)
      : ([
          [1, "① 审题定立意"],
          [2, "② 拆 3 条分论点"],
          [3, "③ 示范段落拆解"],
          [4, "④ 分块写透 & 对照"],
        ] as const);

  const checklistItems = useMemo(() => {
    if (data.kind === "small") {
      return data.points.map((p) => ({ id: p.pointId, label: p.label }));
    }
    return data.drill.checks.map((ck, i) => ({ id: `ec-${i}`, label: ck }));
  }, [data]);

  const activeReference =
    data.references[refIdx % Math.max(1, data.references.length)];
  const activeReferenceChars = activeReference
    ? activeReference.answerText.replace(/\s+/gu, "").length
    : 0;

  return (
    <div ref={containerRef} className="@container/guided space-y-4">
      {/* 顶部例题导览与 4 步进度条 */}
      <section className="riso-sheet space-y-2.5 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <span className="rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
                完整真题 4 步手把手带练
              </span>
              <span className="num font-mono font-semibold text-ink">
                {data.year} {data.provinceDisplay}
              </span>
              {completed ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 font-bold text-positive">
                  <CheckCircle2 className="size-3" aria-hidden />
                  本讲带练已过关
                </span>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {/* 宽容器（≥800px）材料被收起时，提供一键恢复按钮 */}
              {!wideMaterialOpen ? (
                <button
                  type="button"
                  onClick={() => setWideMaterialOpen(true)}
                  className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
                >
                  <PanelLeftOpen className="size-3.5" aria-hidden />
                  展开题干与材料原文
                </button>
              ) : null}

              <Link
                href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}?tab=practice`)}`}
                className="riso-tool tap-compact inline-flex shrink-0 items-center gap-1 px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
              >
                <BookOpen className="size-3.5" aria-hidden />
                在考场双栏工作台打开本题
              </Link>
            </div>
          </div>

          <h2 className="font-display text-base font-bold text-ink">
            {data.title}
          </h2>
          <p className="text-xs leading-5 text-muted">{config.focusNote}</p>
        </div>

        {/* 4 步切换条（支持方向键左右切换） */}
        <div
          role="tablist"
          aria-label="例题 4 步带练进度"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
        >
          {stepLabels.map(([num, label]) => {
            const active = step === num;
            return (
              <button
                key={num}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleStepSelect(num)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    handleStepSelect((num === 4 ? 1 : num + 1) as 1 | 2 | 3 | 4);
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    handleStepSelect((num === 1 ? 4 : num - 1) as 1 | 2 | 3 | 4);
                  } else if (e.key === "Home") {
                    e.preventDefault();
                    handleStepSelect(1);
                  } else if (e.key === "End") {
                    e.preventDefault();
                    handleStepSelect(4);
                  }
                }}
                className={cn(
                  "tap-control rounded-control border px-2.5 py-2 text-xs transition-colors",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                    : "border-line bg-surface text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* 窄容器（< 800px）可随时开关的材料控制条：点同一按钮即可开/关，绝不卡死 */}
        <div className="flex flex-wrap gap-1.5 @[800px]/guided:hidden">
          <button
            type="button"
            aria-pressed={narrowView !== "steps"}
            onClick={() =>
              setNarrowView((cur) => (cur === "steps" ? "stacked" : "steps"))
            }
            className={cn(
              "riso-pill tap-control flex-1 px-3 py-1.5 text-xs",
              narrowView !== "steps"
                ? "bg-riso-mint font-bold text-riso-ink"
                : "bg-surface font-medium text-ink hover:bg-surface-2",
            )}
          >
            {narrowView !== "steps" ? (
              <>
                <X className="mr-1 inline size-3.5" aria-hidden />
                收起材料原文
              </>
            ) : (
              <>
                <FileText className="mr-1 inline size-3.5" aria-hidden />
                展开题干与材料原文
              </>
            )}
          </button>

          {narrowView === "material" ? (
            <button
              type="button"
              onClick={handleJumpToStepsFromMaterial}
              className="riso-pill tap-control flex-1 bg-riso-butter px-3 py-1.5 text-xs font-bold text-riso-ink"
            >
              <Sparkles className="mr-1 inline size-3.5" aria-hidden />
              切回第 {step} 步跟学
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setNarrowView("material")}
              className="riso-tool tap-control flex-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <Maximize2 className="mr-1 inline size-3.5" aria-hidden />
              全屏读材料
            </button>
          )}
        </div>
      </section>

      {/* 容器自适应主工作区：容器 ≥800px 自动左右双栏，窄容器支持上下对照/专注步骤/全屏读材 */}
      <div
        className={cn(
          "grid gap-4 @[800px]/guided:items-start",
          wideMaterialOpen
            ? "@[800px]/guided:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)]"
            : "@[800px]/guided:grid-cols-1",
        )}
      >
        {/* 左栏：完整真题题干 + 真实给定资料（带实时同步高亮与显式收起按钮） */}
        <div
          className={cn(
            narrowView === "steps" ? "hidden" : "block",
            wideMaterialOpen
              ? "@[800px]/guided:block"
              : "@[800px]/guided:hidden",
          )}
        >
          <GuidedMaterialPane
            data={data}
            step={step}
            selectedMatId={selectedMatId}
            onSelectMatId={setSelectedMatId}
            activeCandidateId={activeCandidateId}
            activeBucketCandidateIds={activeBucketCandidateIds}
            onSelectCandidate={handleSelectCandidateFromMaterial}
            activeChunkIdx={activeChunkIdx}
            onSelectChunkIdx={(idx) => setActiveChunkIdx(idx)}
            activeEssayAnchorParaId={activeEssayAnchorParaId}
            onSelectEssayAnchor={(pid) => setActiveEssayAnchorParaId(pid)}
            step4ShowHints={step4ShowHints}
            onToggleStep4Hints={() => setStep4ShowHints((v) => !v)}
            narrowMode={narrowView === "material" ? "material" : "stacked"}
            onToggleNarrowExpand={() =>
              setNarrowView((cur) =>
                cur === "material" ? "stacked" : "material",
              )
            }
            onCloseMaterial={handleCloseMaterial}
            onJumpToSteps={handleJumpToStepsFromMaterial}
          />
        </div>

        {/* 右栏：4 步轻演示跟学 + 第 4 步亲手写稿与逐点对照 */}
        <section
          id="guided-steps-pane"
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet p-4 sm:p-5",
            narrowView === "material"
              ? "hidden @[800px]/guided:block"
              : "block",
          )}
        >
          {step !== 4 && data.kind === "small" ? (
            step === 1 ? (
              <SmallRightStep1
                data={data}
                activeChunkIdx={activeChunkIdx}
                onSelectChunkIdx={(idx) => setActiveChunkIdx(idx)}
                onNext={() => handleStepSelect(2)}
              />
            ) : step === 2 ? (
              <SmallRightStep2
                data={data}
                filter={step2Filter}
                onChangeFilter={setStep2Filter}
                activeCandidateId={activeCandidateId}
                onSelectCandidate={locateCandidateInMaterial}
                onPrev={() => handleStepSelect(1)}
                onNext={() => handleStepSelect(3)}
              />
            ) : (
              <SmallRightStep3
                data={data}
                activeBucketId={activeBucketId}
                candidateById={candidateById}
                onSelectBucket={(bid, firstCid) => {
                  setActiveBucketId(bid);
                  if (firstCid) {
                    locateCandidateInMaterial(firstCid);
                  }
                }}
                onLocateSourceCandidate={locateCandidateInMaterial}
                onPrev={() => handleStepSelect(2)}
                onNext={() => handleStepSelect(4)}
              />
            )
          ) : step !== 4 && data.kind === "essay" ? (
            <EssayRightSteps1To3
              data={data}
              config={config}
              step={step}
              activeChunkIdx={activeChunkIdx}
              onSelectChunkIdx={(idx) => setActiveChunkIdx(idx)}
              onLocateEssayAnchor={locateEssayAnchor}
              onPrev={() =>
                handleStepSelect((step > 1 ? step - 1 : 1) as 1 | 2 | 3)
              }
              onNext={() => handleStepSelect((step + 1) as 2 | 3 | 4)}
            />
          ) : (
            /* 第 4 步：看着骨架亲手写出答案 + 实时体检 + 对照示范稿与逐点自检 */
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                    第 4 步 · 轮到你亲手写
                  </span>
                  <h3 className="font-display text-base font-bold text-ink">
                    {config.writeTaskTitle}
                  </h3>
                  <p className="text-xs leading-5 text-muted">
                    {config.writeTaskPrompt}
                  </p>
                </div>
                <span
                  className={cn(
                    "num shrink-0 rounded-full border px-2.5 py-1 font-mono text-xs font-bold",
                    overLimit
                      ? "border-negative bg-negative/12 text-negative"
                      : "border-line bg-surface-2 text-ink",
                  )}
                >
                  {charCount} / {targetMax} 字
                </span>
              </div>

              {/* 第 21 讲专用：待诊改病段展示 */}
              {config.flawedDraftForRevision ? (
                <div className="shenlun-scaled-sm rounded-control border border-negative/35 bg-negative/5 p-3">
                  <p className="font-bold text-negative">
                    待升格修改的问题初稿：
                  </p>
                  <p className="mt-1 text-ink">
                    {config.flawedDraftForRevision}
                  </p>
                </div>
              ) : null}

              {/* 可折叠骨架提示（降低动笔畏难） */}
              <div className="rounded-control border border-line bg-surface-2/60">
                <button
                  type="button"
                  aria-expanded={skeletonHintOpen}
                  onClick={() => setSkeletonHintOpen((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-xs font-bold text-mark"
                >
                  <span>
                    {data.kind === "small"
                      ? `参考归并骨架提示（${data.model.buckets.length} 个核心桶）`
                      : "参考立意与 3 条分论点骨架提示"}
                  </span>
                  {skeletonHintOpen ? (
                    <ChevronUp className="size-3.5" aria-hidden />
                  ) : (
                    <ChevronDown className="size-3.5" aria-hidden />
                  )}
                </button>
                {skeletonHintOpen ? (
                  <div className="border-t border-line px-3 py-2.5 text-xs leading-6 text-muted">
                    {data.kind === "small" ? (
                      <div className="flex flex-wrap gap-1.5">
                        {data.model.buckets.map((b) => (
                          <span
                            key={b.bucketId}
                            className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-2xs font-medium text-ink"
                          >
                            {b.order}. {b.label}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="font-semibold text-ink">
                          参考标题：《{data.drill.referenceTitle}》
                        </p>
                        {data.drill.referencePoints.map((pt, i) => (
                          <p key={i}>
                            {i + 1}. {pt.text}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* 限字写作区 */}
              <div className="space-y-2">
                <textarea
                  value={draftText}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    if (confirmClear) setConfirmClear(false);
                  }}
                  onBlur={() => {
                    const encoded = encodeGuidedDraftPayload(
                      draftText,
                      checkedPoints,
                    );
                    if (charCount > 0 && encoded !== lastSavedRef.current) {
                      persistDraft(draftText, checkedPoints);
                    }
                  }}
                  rows={data.kind === "small" && targetMax >= 350 ? 10 : 7}
                  placeholder={config.writePlaceholder}
                  className="shenlun-scaled-text w-full rounded-control border-2 border-line-strong bg-surface p-3.5 text-ink placeholder:text-subtle"
                />

                {/* 小题实时确定性体检（空帽/水词/一段话/超字） */}
                {liveChecks.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {liveChecks.map((ck) => (
                      <span
                        key={ck.id}
                        title={ck.detail}
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-2xs font-medium",
                          ck.level === "warn"
                            ? "border-negative/40 bg-negative/10 text-negative"
                            : ck.level === "ok"
                              ? "border-positive/40 bg-positive/10 text-positive"
                              : "border-line bg-surface-2 text-muted",
                        )}
                      >
                        {ck.label}：{ck.detail}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                  <span className="font-medium text-mark">
                    {saveTip ??
                      (charCount > 0
                        ? `输入停顿自动存草稿，刷新不丢（过关门槛 ${minCompleteChars} 字）`
                        : `写满 ${minCompleteChars} 字即可提交并自动过关`)}
                  </span>
                  {charCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (!confirmClear) {
                          setConfirmClear(true);
                          return;
                        }
                        setDraftText("");
                        setConfirmClear(false);
                        setCheckedPoints([]);
                        persistDraft("", [], "已清空当前草稿");
                      }}
                      className={cn(
                        "tap-compact inline-flex items-center gap-1 rounded px-2 py-0.5 transition-colors",
                        confirmClear
                          ? "bg-negative/15 font-bold text-negative"
                          : "text-subtle hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      <RotateCcw className="size-3" aria-hidden />
                      {confirmClear ? "再点一次确认清空" : "清空重写"}
                    </button>
                  ) : null}
                </div>
              </div>

              {/* 底部行动按钮 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => handleStepSelect(3)}
                  className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  回看第 3 步
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCompareOpen((v) => !v)}
                    className="riso-tool tap-control inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-2"
                  >
                    <Eye className="size-3.5" aria-hidden />
                    {compareOpen ? "收起参考示范" : "对照高分示范稿"}
                  </button>
                  <button
                    type="button"
                    disabled={!canComplete}
                    onClick={handleCompleteGuided}
                    title={
                      canComplete
                        ? "保存成稿并自动标记本讲已过关"
                        : `请至少写满 ${minCompleteChars} 字后再完成本讲过关`
                    }
                    className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-45"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    {completed
                      ? "更新成稿（本讲已过关 ✓）"
                      : "完成带练 · 标记已过关"}
                  </button>
                </div>
              </div>

              {/* 已过关但收起对照时的常驻下一步入口 */}
              {completed && !compareOpen ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line-strong bg-today-surface p-3 text-xs">
                  <span className="font-medium text-today-ink">
                    本讲带练已过关，可随时进入「3 · 真题实战」脱手检验！
                  </span>
                  <button
                    type="button"
                    onClick={onGoToBank}
                    className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                  >
                    进入 3 · 真题实战
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              ) : null}

              {/* 参考示范稿 + 逐点自检对照区 */}
              {compareOpen ? (
                <div className="space-y-4 border-t-2 border-line pt-4">
                  {/* 官方/高分参考答案 */}
                  {activeReference ? (
                    <div className="space-y-2 rounded-control border border-mark/40 bg-surface-2/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold text-mark">
                            高分参考示范稿（{activeReference.label}）
                          </p>
                          <span className="num rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-2xs text-subtle">
                            示范约 {activeReferenceChars} 字
                          </span>
                        </div>
                        {data.references.length > 1 ? (
                          <div className="flex flex-wrap gap-1">
                            {data.references.map((r, i) => (
                              <button
                                key={r.referenceId}
                                type="button"
                                onClick={() => setRefIdx(i)}
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-2xs",
                                  i === refIdx
                                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                                    : "border-line bg-surface text-muted",
                                )}
                              >
                                {r.label}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <p className="shenlun-scaled-sm max-h-[340px] overflow-y-auto whitespace-pre-line text-ink">
                        {activeReference.answerText}
                      </p>
                    </div>
                  ) : null}

                  {/* 逐采分点/红线自检勾选 */}
                  {checklistItems.length > 0 ? (
                    <div className="space-y-2 rounded-control border border-line bg-surface p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-ink">
                          对照上面示范稿，勾选你写到的得分要点：
                        </span>
                        <span className="num font-mono text-2xs font-bold text-mark">
                          已命中 {checkedPoints.length}/{checklistItems.length}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {checklistItems.map((pt) => {
                          const checked = checkedPoints.includes(pt.id);
                          return (
                            <label
                              key={pt.id}
                              className="flex min-h-9 cursor-pointer items-start gap-2 rounded-control border border-line bg-surface-2/40 px-2.5 py-2 text-xs leading-5 text-ink hover:bg-surface-2"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setCheckedPoints((cur) =>
                                    cur.includes(pt.id)
                                      ? cur.filter((x) => x !== pt.id)
                                      : [...cur, pt.id],
                                  )
                                }
                                className="mt-1 size-3.5 shrink-0 accent-mark"
                              />
                              <span className={cn(checked && "text-positive")}>
                                {pt.label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* 下一步引导：大作文写全篇 or 进入 3·真题实战 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line-strong bg-today-surface p-3.5 text-xs">
                    <span className="font-medium text-today-ink">
                      {completed
                        ? "本讲例题已经亲手写透，接下来可以脱手去做真题实战检验！"
                        : "对照完修改满意后，点击上方「完成带练 · 标记已过关」保存记录。"}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {archivedToBank ? (
                        <Link
                          href={`/shenlun/q/${data.paperId}/${data.questionId}?stage=review&returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}?tab=practice`)}`}
                          className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-mint px-3 py-1.5 text-xs font-bold text-riso-ink"
                        >
                          已沉淀至真题档案 · 去复盘 →
                        </Link>
                      ) : canComplete ? (
                        <button
                          type="button"
                          disabled={archiving}
                          onClick={() => void handleArchiveToQuestionBank()}
                          className="riso-tool tap-control inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink disabled:opacity-50"
                        >
                          {archiving
                            ? "写入档案中…"
                            : data.kind === "essay"
                              ? "沉淀本段至真题档案"
                              : "沉淀成稿至真题实战档案"}
                        </button>
                      ) : null}
                      {data.kind === "essay" ? (
                        <Link
                          href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}?tab=practice`)}`}
                          className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink"
                        >
                          去写本题 1000 字全篇 →
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        onClick={onGoToBank}
                        className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
                      >
                        进入 3 · 真题实战
                        <ArrowRight className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
