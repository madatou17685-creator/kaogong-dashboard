"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Grid3X3,
  Layers,
  MapPin,
  Maximize2,
  PanelLeftOpen,
  Scissors,
  X,
} from "lucide-react";
import { getGongwenFormatSpecimen } from "@kg/tutorial/shenlun-gongwen-specimens";
import type { MethodDraftDiffBlock } from "@kg/tutorial/shenlun-method";
import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";
import {
  AUDIT_ROLE_STYLE,
  ESSAY_ROLE_STYLE,
  GuidedMaterialPane,
} from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  EssayGuidedExampleData,
  SmallGuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { layoutShenlunText } from "@/components/shenlun/workspace/writing-editor";
import { scrollIntoViewSafe } from "@/lib/motion";
import { cn } from "@/lib/cn";

type Step2Filter = "all" | "points" | "traps";
type NarrowViewMode = "stacked" | "steps" | "material";

const GRID_COLUMNS = 25;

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

function scrollToDomId(id: string): void {
  const el = document.getElementById(id);
  if (el) scrollIntoViewSafe(el, { block: "center" });
}

function EmbeddedDiffCard({ block }: { block: MethodDraftDiffBlock }) {
  const beforeLen = block.beforeText.replace(/\s+/gu, "").length;
  const afterLen = block.afterText.replace(/\s+/gu, "").length;
  const delta = beforeLen - afterLen;

  return (
    <div
      data-embedded-diff
      className="space-y-3 rounded-control border-2 border-line-strong/80 bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-strong/40 bg-riso-coral/35 px-2 py-0.5 font-bold text-riso-ink">
              <Scissors className="size-3" aria-hidden />
              红笔升格对照
            </span>
            <span className="text-subtle">{block.wordLimitNote}</span>
          </div>
          <h4 className="font-display text-sm font-bold text-ink">
            {block.title}
          </h4>
        </div>
        {delta > 0 ? (
          <span className="num rounded-full border border-positive/40 bg-positive/12 px-2 py-0.5 font-mono text-2xs font-bold text-positive">
            净挤水分 -{delta} 字
          </span>
        ) : null}
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2">
        <div className="space-y-1.5 rounded-control border border-negative/30 bg-negative/5 p-3">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-negative">{block.beforeLabel}</span>
            <span className="num font-mono text-subtle">{beforeLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-muted">
            {block.beforeText}
          </p>
        </div>

        <div className="space-y-1.5 rounded-control border border-positive/40 bg-positive/6 p-3">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-bold text-positive">{block.afterLabel}</span>
            <span className="num font-mono text-ink">{afterLen} 字</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-6 text-ink">
            {block.afterText}
          </p>
        </div>
      </div>

      {block.cuts.length > 0 ? (
        <ul className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-2xs leading-5 text-muted">
          {block.cuts.map((cut, idx) => (
            <li key={idx}>
              <strong className="text-mark">{cut.step}：</strong>
              {cut.detail}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function formatScopeMaterialIds(ids: readonly string[]): string {
  if (ids.length === 0) return "全部给定资料";
  return ids
    .map((id) => {
      const m = /^m(\d+)$/i.exec(id);
      return m ? `材料 ${m[1]}` : id;
    })
    .join("、");
}

function chunkPreview(text: string): string {
  const clean = text.trim().replace(/[，。、；：！？（）()“”"《》]/gu, "");
  return clean.length > 8 ? `${clean.slice(0, 8)}…` : clean;
}

function ReferenceAnswer25Grid({
  text,
  wordLimitMax,
}: {
  text: string;
  wordLimitMax: number;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const capacity = Math.max(wordLimitMax, 200);
  const layout = useMemo(
    () => layoutShenlunText(text, capacity),
    [capacity, text],
  );
  const visibleRows = useMemo(() => {
    const lastNonEmpty = layout.rows.reduce(
      (last, row, idx) => (row.cells.some((c) => !c.empty) ? idx : last),
      -1,
    );
    const count = Math.max(5, Math.min(layout.rows.length, lastNonEmpty + 2));
    return layout.rows.slice(0, count);
  }, [layout.rows]);

  // Safari 等暂未支持 closedby 属性的浏览器回退：点击 backdrop 时关闭
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const onBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", onBackdropClick);
    return () => dialog.removeEventListener("click", onBackdropClick);
  }, []);

  const renderGridRows = (large: boolean) => (
    <div className="w-full space-y-0.5">
      {visibleRows.map((row) => {
        const endCell = (row.index + 1) * GRID_COLUMNS;
        const isRuler = endCell % 100 === 0;
        const isLimitRow =
          wordLimitMax > 0 &&
          row.index * GRID_COLUMNS < wordLimitMax &&
          endCell >= wordLimitMax;
        return (
          <div key={row.index} className="space-y-0.5">
            <div
              className="grid w-full gap-px"
              style={{
                gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
              }}
            >
              {row.cells.map((cell) => (
                <span
                  key={`${row.index}-${cell.column}`}
                  className={cn(
                    "flex aspect-square items-center justify-center border leading-none",
                    large
                      ? "text-xs sm:text-sm"
                      : "text-[clamp(9px,1.05vw,12px)]",
                    cell.empty
                      ? "border-line/65 bg-surface/40 text-transparent"
                      : row.kind === "title"
                        ? "border-mark/30 bg-mark/10 font-bold text-ink"
                        : row.align === "right"
                          ? "border-accent/30 bg-accent/10 font-medium text-ink"
                          : "border-line bg-surface text-ink",
                  )}
                >
                  {cell.empty ? "·" : cell.display}
                </span>
              ))}
            </div>
            {isRuler || isLimitRow ? (
              <div className="flex justify-end pr-0.5 font-mono text-2xs num text-subtle">
                {isLimitRow
                  ? `▲ 第 ${endCell} 格（上限约 ${wordLimitMax} 格）`
                  : `${endCell} 格`}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-2">
      <div
        data-worked-25-grid
        className="rounded-control border border-line-sheet bg-surface-2/80 p-2"
      >
        {renderGridRows(false)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span className="num font-mono">
          净字 <strong className="text-ink">{layout.logicalCharCount}</strong> ·
          占格 <strong className="text-ink">{layout.physicalCellCount}</strong>{" "}
          格
        </span>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
        >
          <Maximize2 className="size-3" aria-hidden />
          全宽放大查看
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-label="25 格答题纸全宽预览"
        {...({ closedby: "any" } as Record<string, string>)}
        className="shenlun-grid-dialog riso-card m-auto max-h-[90dvh] w-[min(96vw,960px)] overflow-hidden p-0 text-ink"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
          <div>
            <h4 className="font-display text-sm font-bold text-ink">
              25 格标准答题纸预览
            </h4>
            <p className="num font-mono text-2xs text-muted">
              净字 {layout.logicalCharCount} · 纸面占 {layout.physicalCellCount}{" "}
              格（Esc 或点击空白关闭）
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="关闭全宽预览"
            className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-ink hover:bg-riso-coral/40"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="shenlun-pane-scroll max-h-[calc(90dvh-64px)] bg-surface-2/65 p-4">
          {renderGridRows(true)}
        </div>
      </dialog>
    </div>
  );
}

function SmallTheaterRight({
  item,
  data,
  step,
  activeChunkIdx,
  onSelectChunkIdx,
  step2Filter,
  onChangeFilter,
  activeCandidateId,
  onSelectCandidate,
  activeBucketId,
  candidateById,
  onSelectBucket,
  onLocateSourceCandidate,
  onLocatePointSource,
  activeTracePointId,
  onPrev,
  onNext,
  onGoToPractice,
}: {
  item: WorkedExampleLoadedItem;
  data: SmallGuidedExampleData;
  step: 1 | 2 | 3 | 4;
  activeChunkIdx: number | null;
  onSelectChunkIdx: (idx: number) => void;
  step2Filter: Step2Filter;
  onChangeFilter: (f: Step2Filter) => void;
  activeCandidateId: string | null;
  onSelectCandidate: (id: string) => void;
  activeBucketId: string;
  candidateById: ReadonlyMap<string, ShenlunMethodCandidate>;
  onSelectBucket: (bucketId: string, firstCandidateId?: string) => void;
  onLocateSourceCandidate: (cid: string) => void;
  onLocatePointSource: (pointId: string, paragraphId?: string) => void;
  activeTracePointId: string | null;
  onPrev: () => void;
  onNext: () => void;
  onGoToPractice: () => void;
}) {
  const [shapeIdx, setShapeIdx] = useState(0);
  const [refIdx, setRefIdx] = useState(0);
  const [refView, setRefView] = useState<"grid" | "text">("text");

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

  if (step === 1) {
    const { audit } = data.model;
    const activeChunk =
      activeChunkIdx !== null ? audit.chunks[activeChunkIdx] : audit.chunks[0];
    const pointLabel =
      audit.expected.pointCountRange[0] === audit.expected.pointCountRange[1]
        ? `${audit.expected.pointCountRange[0]} 个采分点`
        : `${audit.expected.pointCountRange[0]}–${audit.expected.pointCountRange[1]} 个采分点`;

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-5 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              先看清这 4 项作答边界，再读左侧材料
            </h3>
            <p className="text-xs text-muted">
              点击下方任意题干成分，左侧题干会同步高亮定位。
            </p>
          </div>

          {/* 4 项作答边界：开放式 2×2 细线栅格（去掉多余框套框） */}
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-y border-line py-3.5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted">题型</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {data.isShortReview
                  ? "公文写作 · 浙江短评"
                  : audit.expected.questionType}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">材料范围</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {formatScopeMaterialIds(audit.expected.scopeMaterialIds)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">字数与形式</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {data.wordLimit?.label ? `${data.wordLimit.label} · ` : ""}
                {FORM_ZH[audit.expected.answerForm] ?? audit.expected.answerForm}
              </dd>
              <dd className="num mt-0.5 text-xs text-mark">
                建议{" "}
                {audit.expected.sentenceRange[0] ===
                audit.expected.sentenceRange[1]
                  ? `${audit.expected.sentenceRange[0]}`
                  : `${audit.expected.sentenceRange[0]}–${audit.expected.sentenceRange[1]}`}{" "}
                句 · {pointLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">核心作答对象</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {audit.expected.object}
              </dd>
            </div>
          </dl>

          {/* 题干逐块拆解：展示类型 + 原文片段，彻底消除重复裸标签 */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-ink">题干成分拆解</p>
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
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors",
                      isCurrent
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface-2/70 text-muted hover:border-line-sheet hover:text-ink",
                    )}
                  >
                    <span>{style.label}</span>
                    <span className="max-w-[96px] truncate opacity-80">
                      {chunkPreview(chunk.text)}
                    </span>
                  </button>
                );
              })}
            </div>
            {activeChunk ? (
              <div className="shenlun-scaled-sm border-l-2 border-mark bg-surface-2/60 px-3.5 py-2.5 rounded-r-control">
                <p className="font-semibold text-mark">
                  {AUDIT_ROLE_STYLE[activeChunk.role].label} · 「
                  {activeChunk.text}」
                </p>
                <p className="mt-1 text-ink">{activeChunk.note}</p>
              </div>
            ) : null}
          </div>

          {audit.traps.length > 0 ? (
            <div className="space-y-1.5 border-l-2 border-negative bg-negative/5 px-3.5 py-3 rounded-r-control">
              <p className="flex items-center gap-1.5 text-xs font-bold text-negative">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                易错雷区
              </p>
              <ul className="shenlun-scaled-xs space-y-1.5 text-ink">
                {audit.traps.map((t, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-[0.55em] size-1 shrink-0 rounded-full bg-negative/70" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-line bg-surface px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onNext}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            下一步：读材留点与砍噪
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    const list =
      step2Filter === "points"
        ? points
        : step2Filter === "traps"
          ? traps
          : data.model.candidates;
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              左侧已标注留点与干扰句，点任意一条双向定位
            </h3>
            <p className="text-xs text-muted">
              保留{" "}
              <strong className="num text-positive">{points.length}</strong>{" "}
              处采分句，剔除{" "}
              <strong className="num text-negative">{traps.length}</strong>{" "}
              处背景或过程干扰。
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `全部 (${data.model.candidates.length})`],
                ["points", `✓ 留点 (${points.length})`],
                ["traps", `✗ 砍噪 (${traps.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={step2Filter === id}
                onClick={() => onChangeFilter(id)}
                className={cn(
                  "riso-pill tap-compact px-3 py-1 text-xs",
                  step2Filter === id
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "bg-surface text-ink hover:bg-surface-2",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            id="worked-step2-list"
            className="divide-y divide-line border-t border-line"
          >
            {list.map((c) => {
              const isPoint = c.pointId !== null && c.trap === null;
              const active = activeCandidateId === c.candidateId;
              return (
                <button
                  key={c.candidateId}
                  id={`worked-card-${c.candidateId}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectCandidate(c.candidateId)}
                  className={cn(
                    "w-full border-l-2 py-3 pl-3 pr-2 text-left text-xs transition-colors",
                    active
                      ? "border-l-line-strong bg-riso-butter/35"
                      : isPoint
                        ? "border-l-positive/70 hover:bg-positive/5"
                        : "border-l-negative/60 hover:bg-negative/5",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className={cn(
                        "font-bold",
                        isPoint ? "text-positive" : "text-negative",
                      )}
                    >
                      {isPoint
                        ? `✓ 留 · ${ROLE_ZH[c.role] ?? c.role}`
                        : `✗ 砍 · ${ROLE_ZH[c.role] ?? c.role}`}
                    </span>
                    <span className="font-mono text-2xs text-muted">
                      {c.materialId.toUpperCase()} · 定位左侧
                    </span>
                  </div>
                  <p className="shenlun-scaled-sm mt-1 font-medium text-ink">
                    「{c.quote}」
                  </p>
                  <p className="shenlun-scaled-xs mt-1 text-muted">{c.note}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
            下一步：归并提炼与升格
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 3) {
    const shapes = data.model.shapes;
    const activeShape = shapes[shapeIdx % Math.max(1, shapes.length)];
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-5 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              点选归并桶看“散点 → 得分条”，并对照压字升格
            </h3>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {data.model.buckets.map((bucket) => {
              const active = bucket.bucketId === activeBucketId;
              const sources = bucket.candidateIds
                .map((cid) => candidateById.get(cid))
                .filter((c): c is ShenlunMethodCandidate => Boolean(c));
              return (
                <div
                  key={bucket.bucketId}
                  className={cn(
                    "transition-colors",
                    active ? "bg-riso-butter/25" : "hover:bg-surface-2/45",
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={active}
                    onClick={() =>
                      onSelectBucket(bucket.bucketId, bucket.candidateIds[0])
                    }
                    className="w-full px-3 py-3 text-left text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="num flex size-5 items-center justify-center rounded-full border border-line-strong bg-surface font-mono text-2xs font-bold text-ink">
                          {bucket.order}
                        </span>
                        <span className="shenlun-scaled-sm font-bold text-ink">
                          前置词：{bucket.label}
                        </span>
                      </div>
                      <span className="num text-2xs text-muted">
                        {bucket.labelSource === "material"
                          ? "材料原词"
                          : "凝练提炼"}{" "}
                        · {bucket.candidateIds.length} 句合成
                      </span>
                    </div>
                    <p className="shenlun-scaled-xs mt-1 pl-7 text-muted">
                      {bucket.rationale}
                    </p>
                  </button>
                  {active && sources.length > 0 ? (
                    <div className="space-y-1.5 pb-3 pl-10 pr-3">
                      {sources.map((src) => (
                        <button
                          key={src.candidateId}
                          type="button"
                          onClick={() => onLocateSourceCandidate(src.candidateId)}
                          className="flex w-full items-start gap-2 rounded-control bg-surface px-2.5 py-1.5 text-left text-xs leading-5 text-ink hover:bg-riso-butter/30"
                        >
                          <span className="shrink-0 font-mono text-2xs font-bold text-mark">
                            {src.materialId.toUpperCase()}
                          </span>
                          <span className="line-clamp-2">「{src.quote}」</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* 直嵌红笔升格改写对照 */}
          {item.config.embeddedDiff ? (
            <EmbeddedDiffCard block={item.config.embeddedDiff} />
          ) : null}

          {activeShape ? (
            <div className="space-y-1.5 border-l-2 border-mark bg-surface-2/50 px-3.5 py-3 rounded-r-control text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold text-mark">
                  <Layers className="size-3.5" aria-hidden />
                  成稿组织骨架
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
              <p className="shenlun-scaled-sm text-ink">
                {activeShape.structure}
              </p>
              <p className="shenlun-scaled-xs text-negative">
                <strong>避坑：</strong>
                {activeShape.risk}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
            <Grid3X3 className="size-3.5" aria-hidden />
            下一步：参考成品与溯源
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // Step 4: 参考成品（默认纯文本阅读，支持切换弹性 25 格方格纸 + 全宽弹层）
  const activeRef =
    data.references[refIdx % Math.max(1, data.references.length)];
  const gongwenTier = item.config.gongwenTierId
    ? getGongwenFormatSpecimen(item.config.gongwenTierId)
    : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-ink">
              参考成品与原文溯源
            </h3>
            <p className="text-xs text-muted">
              点击下方任意采分点，左侧材料自动定位原始出处。
            </p>
          </div>

          <div className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={refView === "text"}
              onClick={() => setRefView("text")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "text"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              纯文本
            </button>
            <button
              type="button"
              aria-pressed={refView === "grid"}
              onClick={() => setRefView("grid")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "grid"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              25 格纸
            </button>
          </div>
        </div>

        {/* 公文题专属：叠加格式档位标尺 */}
        {gongwenTier ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-mark/8 px-3 py-2 text-xs">
            <span className="font-bold text-mark">
              套用版式：{gongwenTier.tierLabel}
            </span>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["标题", gongwenTier.elements.title],
                  ["称谓", gongwenTier.elements.salutation],
                  ["落款", gongwenTier.elements.signature],
                  ["日期", gongwenTier.elements.date],
                ] as const
              ).map(([label, ok]) => (
                <span
                  key={label}
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-2xs",
                    ok
                      ? "border-positive/40 bg-positive/12 font-bold text-positive"
                      : "border-line bg-surface text-subtle line-through",
                  )}
                >
                  {ok ? <Check className="size-2.5" /> : <X className="size-2.5" />}
                  {label}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* 多机构参考答案版本切换 */}
        {data.references.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">参考版本：</span>
            {data.references.map((r, i) => (
              <button
                key={r.referenceId}
                type="button"
                aria-pressed={i === refIdx % data.references.length}
                onClick={() => setRefIdx(i)}
                className={cn(
                  "tap-compact rounded-full border px-2.5 py-0.5 text-xs",
                  i === refIdx % data.references.length
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        ) : null}

        {/* 纯文本（默认更舒适） / 弹性 25 格方格纸 */}
        {activeRef ? (
          refView === "grid" ? (
            <ReferenceAnswer25Grid
              text={activeRef.answerText}
              wordLimitMax={data.wordLimit?.max ?? 400}
            />
          ) : (
            <div className="shenlun-scaled-text whitespace-pre-line border-l-2 border-mark bg-surface-2/50 px-4 py-3.5 text-ink rounded-r-control">
              {activeRef.answerText}
            </div>
          )
        ) : null}

        {/* 成品采分点反向点击溯源原文 */}
        {data.points.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-bold text-ink">采分点反向溯源</p>
            <div className="divide-y divide-line border-y border-line">
              {data.points.map((pt, idx) => {
                const active = activeTracePointId === pt.pointId;
                const ev = pt.materialEvidence[0];
                return (
                  <button
                    key={pt.pointId}
                    type="button"
                    onClick={() =>
                      onLocatePointSource(pt.pointId, ev?.paragraphId)
                    }
                    className={cn(
                      "flex w-full items-start justify-between gap-2 px-2.5 py-2.5 text-left text-xs transition-colors",
                      active ? "bg-riso-butter/35 text-ink" : "hover:bg-surface-2/60",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="shenlun-scaled-xs font-medium text-ink">
                        <span className="num mr-1.5 font-mono text-2xs font-bold text-mark">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {pt.label}
                      </p>
                      {ev ? (
                        <p className="line-clamp-1 text-2xs text-muted">
                          出处：「{ev.quote}」
                        </p>
                      ) : null}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-0.5 pt-0.5 text-xs font-semibold text-accent">
                      <MapPin className="size-3" aria-hidden />
                      定位
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
          onClick={onGoToPractice}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          进入 2 · 新真题例题带练
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function EssayTheaterRight({
  item,
  data,
  step,
  activeChunkIdx,
  onSelectChunkIdx,
  onLocateEssayAnchor,
  onPrev,
  onNext,
  onGoToPractice,
}: {
  item: WorkedExampleLoadedItem;
  data: EssayGuidedExampleData;
  step: 1 | 2 | 3 | 4;
  activeChunkIdx: number | null;
  onSelectChunkIdx: (idx: number) => void;
  onLocateEssayAnchor: (materialId: string, paragraphId: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onGoToPractice: () => void;
}) {
  const { drill } = data;
  const [refIdx, setRefIdx] = useState(0);
  const [refView, setRefView] = useState<"grid" | "text">("text");

  if (step === 1) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-5 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              拆透题干角色与关键词关系，确保立意不偏
            </h3>
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-y border-line py-3.5 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted">主题类型</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {drill.themeType}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted">推荐文体</dt>
              <dd className="shenlun-scaled-sm mt-0.5 font-bold text-ink">
                {drill.genre}
              </dd>
              <dd className="mt-0.5 text-xs text-muted">{drill.genreReason}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-muted">核心关键词</dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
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
              </dd>
            </div>
          </dl>

          <div className="space-y-2 text-xs">
            <p className="font-bold text-ink">
              题干切块（点击同步高亮左侧）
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
                      "tap-compact rounded-full border px-2.5 py-1 text-xs",
                      activeChunkIdx === idx
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                        : "border-line bg-surface-2/70 text-muted hover:text-ink",
                    )}
                  >
                    {meta.label}：{ch.text.slice(0, 14)}
                    {ch.text.length > 14 ? "…" : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="shenlun-scaled-sm space-y-1 border-l-2 border-mark bg-surface-2/55 px-3.5 py-3 rounded-r-control">
            <p className="text-xs font-bold text-mark">示范标题与总论点</p>
            <p className="font-display text-sm font-bold text-ink">
              《{drill.referenceTitle}》
            </p>
            <p className="text-ink">{drill.referenceThesis}</p>
          </div>
        </div>

        <div className="flex shrink-0 justify-end border-t border-line bg-surface px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onNext}
            className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            下一步：3 条分论点与锚点
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-5 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              看范文如何从材料提取 3 条不交叉的分论点
            </h3>
          </div>

          <ol className="divide-y divide-line border-y border-line">
            {drill.referencePoints.map((pt, idx) => (
              <li key={idx} className="flex items-start gap-2.5 py-3 text-xs">
                <span className="num flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-riso-butter font-mono text-2xs font-bold text-riso-ink">
                  {idx + 1}
                </span>
                <div className="space-y-1">
                  <p className="shenlun-scaled-sm font-bold text-ink">
                    {pt.text}
                  </p>
                  <p className="shenlun-scaled-xs text-muted">
                    范文落脚：「{pt.quote}」
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {drill.materialAnchors && drill.materialAnchors.length > 0 ? (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-ink">
                左侧材料关键锚点（点击定位）
              </p>
              <div className="flex flex-wrap gap-1.5">
                {drill.materialAnchors.map((anc) => (
                  <button
                    key={`${anc.materialId}:${anc.paragraphId}`}
                    type="button"
                    onClick={() =>
                      onLocateEssayAnchor(anc.materialId, anc.paragraphId)
                    }
                    className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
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
                    <span className="max-w-[170px] truncate text-muted">
                      · {anc.note}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {drill.alternativeAngles && drill.alternativeAngles.length > 0 ? (
            <details className="rounded-control border border-line bg-surface-2/50 p-3 text-xs">
              <summary className="cursor-pointer font-bold text-mark">
                查看 {drill.alternativeAngles.length} 套替代立意角度
              </summary>
              <div className="mt-2 space-y-2 border-t border-line pt-2">
                {drill.alternativeAngles.map((alt, idx) => (
                  <div
                    key={idx}
                    className="space-y-1 border-b border-line pb-2 last:border-b-0 last:pb-0"
                  >
                    <p className="font-bold text-ink">
                      角度 {idx + 1} · {alt.angleLabel}
                    </p>
                    <p className="text-xs text-mark">总论点：{alt.thesis}</p>
                    <ol className="list-decimal space-y-0.5 pl-4 text-xs text-muted">
                      {alt.subpoints.map((s, si) => (
                        <li key={si}>{s}</li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
            下一步：段落解剖与升格
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-5 p-4 sm:p-5">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-ink">
              首尾与主体段结构解剖，对照避开套话病段
            </h3>
          </div>

          {/* 主体论证段解剖 */}
          {drill.bodyParagraphAnatomy ? (
            <div
              className={cn(
                "space-y-2 border-l-2 pl-3.5 py-1 text-xs",
                item.config.essayFocusSection === "argument"
                  ? "border-l-mark bg-riso-butter/15 pr-3 py-2.5 rounded-r-control"
                  : "border-l-line-strong",
              )}
            >
              <p className="font-bold text-mark">
                主力主体段分层解剖 · {drill.bodyParagraphAnatomy.subpoint}
              </p>
              <ol className="divide-y divide-line">
                {drill.bodyParagraphAnatomy.layers.map((layer, idx) => (
                  <li key={idx} className="py-2">
                    <span className="font-bold text-mark">{layer.role}：</span>
                    <span className="shenlun-scaled-xs text-ink">
                      {layer.text}
                    </span>
                    <p className="mt-0.5 text-2xs text-muted">{layer.note}</p>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {/* 病段 vs 升格对照 */}
          {drill.flawComparison ? (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-negative">
                高频病根对照 · {drill.flawComparison.flawType}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="border-l-2 border-negative bg-negative/5 px-3 py-2.5 rounded-r-control">
                  <p className="font-bold text-negative">失分病段</p>
                  <p className="shenlun-scaled-xs mt-1 text-muted">
                    {drill.flawComparison.badSnippet}
                  </p>
                  <p className="mt-1 text-2xs text-negative">
                    病因：{drill.flawComparison.diagnosis}
                  </p>
                </div>
                <div className="border-l-2 border-positive bg-positive/6 px-3 py-2.5 rounded-r-control">
                  <p className="font-bold text-positive">升格示范</p>
                  <p className="shenlun-scaled-xs mt-1 text-ink">
                    {drill.flawComparison.upgradedSnippet}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* 直嵌红笔升格 Diff */}
          {item.config.embeddedDiff ? (
            <EmbeddedDiffCard block={item.config.embeddedDiff} />
          ) : null}

          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div
              className={cn(
                "space-y-1 text-xs",
                item.config.essayFocusSection === "opening" &&
                  "border-l-2 border-mark bg-riso-butter/15 px-3 py-2 rounded-r-control",
              )}
            >
              <p className="font-bold text-mark">示范开头段</p>
              <p className="shenlun-scaled-xs text-ink">{drill.opening.quote}</p>
              <p className="text-2xs text-muted">{drill.opening.text}</p>
            </div>
            <div
              className={cn(
                "space-y-1 text-xs",
                (item.config.essayFocusSection === "ending" ||
                  item.config.essayFocusSection === "revision") &&
                  "border-l-2 border-mark bg-riso-butter/15 px-3 py-2 rounded-r-control",
              )}
            >
              <p className="font-bold text-mark">示范结尾段</p>
              <p className="shenlun-scaled-xs text-ink">{drill.ending.quote}</p>
              <p className="text-2xs text-muted">{drill.ending.text}</p>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
            <Grid3X3 className="size-3.5" aria-hidden />
            下一步：整篇范文成品
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // Step 4: 大作文参考范文成品（默认纯文本，支持切弹性 25 格 + 全宽弹层）
  const activeRef =
    data.references[refIdx % Math.max(1, data.references.length)];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shenlun-pane-scroll min-h-0 flex-1 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold text-ink">
              整篇范文与材料回溯
            </h3>
            <p className="text-xs text-muted">
              点击锚点可回溯左侧材料出处。
            </p>
          </div>
          <div className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              aria-pressed={refView === "text"}
              onClick={() => setRefView("text")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "text"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              纯文本
            </button>
            <button
              type="button"
              aria-pressed={refView === "grid"}
              onClick={() => setRefView("grid")}
              className={cn(
                "tap-compact rounded-full px-3 py-0.5",
                refView === "grid"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              25 格纸
            </button>
          </div>
        </div>

        {data.references.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted">范文版本：</span>
            {data.references.map((r, i) => (
              <button
                key={r.referenceId}
                type="button"
                aria-pressed={i === refIdx % data.references.length}
                onClick={() => setRefIdx(i)}
                className={cn(
                  "tap-compact rounded-full border px-2.5 py-0.5 text-xs",
                  i === refIdx % data.references.length
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        ) : null}

        {activeRef ? (
          refView === "grid" ? (
            <ReferenceAnswer25Grid
              text={activeRef.answerText}
              wordLimitMax={data.wordLimit?.max ?? 1100}
            />
          ) : (
            <div className="shenlun-scaled-text whitespace-pre-line border-l-2 border-mark bg-surface-2/50 px-4 py-3.5 text-ink rounded-r-control">
              {activeRef.answerText}
            </div>
          )
        ) : null}

        {drill.materialAnchors && drill.materialAnchors.length > 0 ? (
          <div className="space-y-1.5 pt-1 text-xs">
            <p className="font-bold text-ink">范文论据与立意回溯</p>
            <div className="flex flex-wrap gap-1.5">
              {drill.materialAnchors.map((anc) => (
                <button
                  key={`${anc.materialId}:${anc.paragraphId}`}
                  type="button"
                  onClick={() =>
                    onLocateEssayAnchor(anc.materialId, anc.paragraphId)
                  }
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink"
                >
                  <MapPin className="size-3 text-accent" aria-hidden />
                  <span className="font-mono font-bold text-mark">
                    {anc.materialId.toUpperCase()}
                  </span>
                  <span>{anc.note}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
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
          onClick={onGoToPractice}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          进入 2 · 新真题例题带练
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function ShenlunWorkedTheater({
  lessonSlug,
  workedExamples,
  defaultExampleIndex = 0,
  onGoToPractice,
}: {
  lessonSlug: string;
  workedExamples: readonly WorkedExampleLoadedItem[];
  defaultExampleIndex?: number;
  onGoToPractice: () => void;
}) {
  const safeDefaultIdx = Math.min(
    Math.max(0, defaultExampleIndex),
    Math.max(0, workedExamples.length - 1),
  );
  const [exampleIdx, setExampleIdx] = useState(safeDefaultIdx);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [wideMaterialOpen, setWideMaterialOpen] = useState(true);
  const [narrowView, setNarrowView] = useState<NarrowViewMode>("stacked");
  const [selectedMatId, setSelectedMatId] = useState("all");
  const [step2Filter, setStep2Filter] = useState<Step2Filter>("all");
  const [activeChunkIdx, setActiveChunkIdx] = useState<number | null>(0);
  const [activeCandidateId, setActiveCandidateId] = useState<string | null>(
    null,
  );
  const [activeBucketId, setActiveBucketId] = useState("");
  const [activeEssayAnchorParaId, setActiveEssayAnchorParaId] = useState<
    string | null
  >(null);
  const [step4ShowHints, setStep4ShowHints] = useState(true);
  const [activeTracePointId, setActiveTracePointId] = useState<string | null>(
    null,
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stepsPaneRef = useRef<HTMLElement | null>(null);

  const [prevSlug, setPrevSlug] = useState(lessonSlug);
  if (prevSlug !== lessonSlug) {
    setPrevSlug(lessonSlug);
    setExampleIdx(safeDefaultIdx);
    setStep(1);
    setSelectedMatId("all");
    setStep2Filter("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveBucketId("");
    setActiveEssayAnchorParaId(null);
    setActiveTracePointId(null);
    setStep4ShowHints(true);
  }

  const activeItem = workedExamples[exampleIdx] ?? workedExamples[0];
  const data = activeItem?.data;

  const effectiveBucketId = useMemo(() => {
    if (!data || data.kind !== "small") return "";
    if (
      activeBucketId &&
      data.model.buckets.some((b) => b.bucketId === activeBucketId)
    ) {
      return activeBucketId;
    }
    return data.model.buckets[0]?.bucketId ?? "";
  }, [activeBucketId, data]);

  const effectiveCandidateId = useMemo(() => {
    if (!data || data.kind !== "small") return null;
    if (
      activeCandidateId &&
      data.model.candidates.some((c) => c.candidateId === activeCandidateId)
    ) {
      return activeCandidateId;
    }
    return data.model.candidates[0]?.candidateId ?? null;
  }, [activeCandidateId, data]);

  const candidateById = useMemo(() => {
    const map = new Map<string, ShenlunMethodCandidate>();
    if (!data || data.kind !== "small") return map;
    for (const c of data.model.candidates) {
      map.set(c.candidateId, c);
    }
    return map;
  }, [data]);

  const activeBucketCandidateIds = useMemo(() => {
    if (!data || data.kind !== "small") return new Set<string>();
    const bucket = data.model.buckets.find(
      (b) => b.bucketId === effectiveBucketId,
    );
    return new Set(bucket?.candidateIds ?? []);
  }, [data, effectiveBucketId]);

  const handleSwitchExample = (nextIdx: number) => {
    setExampleIdx(nextIdx);
    setStep(1);
    setSelectedMatId("all");
    setStep2Filter("all");
    setActiveChunkIdx(0);
    setActiveCandidateId(null);
    setActiveBucketId("");
    setActiveEssayAnchorParaId(null);
    setActiveTracePointId(null);
  };

  const ensureMaterialVisible = useCallback(
    (materialId?: string): boolean => {
      const isWide = (containerRef.current?.clientWidth ?? 1024) >= 860;
      let needsWait = false;
      if (isWide && !wideMaterialOpen) {
        setWideMaterialOpen(true);
        needsWait = true;
      } else if (!isWide && narrowView === "steps") {
        setNarrowView("stacked");
        needsWait = true;
      }
      if (materialId && selectedMatId !== "all" && selectedMatId !== materialId) {
        setSelectedMatId("all");
        needsWait = true;
      }
      return needsWait;
    },
    [narrowView, selectedMatId, wideMaterialOpen],
  );

  const locateCandidate = useCallback(
    (cid: string) => {
      setActiveCandidateId(cid);
      const cand = candidateById.get(cid);
      const needsWait = ensureMaterialVisible(cand?.materialId);
      if (needsWait) {
        window.requestAnimationFrame(() => scrollToDomId(`guided-cand-${cid}`));
      } else {
        scrollToDomId(`guided-cand-${cid}`);
      }
    },
    [candidateById, ensureMaterialVisible],
  );

  const locatePointSource = useCallback(
    (pointId: string, paragraphId?: string) => {
      setActiveTracePointId(pointId);
      setStep4ShowHints(true);
      if (!data || data.kind !== "small") return;
      const matchingCand = data.model.candidates.find(
        (c) => c.pointId === pointId,
      );
      if (matchingCand) {
        locateCandidate(matchingCand.candidateId);
        return;
      }
      if (paragraphId) {
        const needsWait = ensureMaterialVisible();
        if (needsWait) {
          window.requestAnimationFrame(() =>
            scrollToDomId(`guided-essay-anchor-${paragraphId}`),
          );
        } else {
          scrollToDomId(`guided-essay-anchor-${paragraphId}`);
        }
      }
    },
    [data, ensureMaterialVisible, locateCandidate],
  );

  const locateEssayAnchor = useCallback(
    (materialId: string, paragraphId: string) => {
      setActiveEssayAnchorParaId(paragraphId);
      const needsWait = ensureMaterialVisible(materialId);
      if (needsWait) {
        window.requestAnimationFrame(() =>
          scrollToDomId(`guided-essay-anchor-${paragraphId}`),
        );
      } else {
        scrollToDomId(`guided-essay-anchor-${paragraphId}`);
      }
    },
    [ensureMaterialVisible],
  );

  const handleSelectCandidateFromMaterial = useCallback(
    (cid: string) => {
      setActiveCandidateId(cid);
      if (step === 2 && data?.kind === "small") {
        const cand = candidateById.get(cid);
        if (cand) {
          const isPoint = cand.pointId !== null && cand.trap === null;
          if (
            (step2Filter === "points" && !isPoint) ||
            (step2Filter === "traps" && isPoint)
          ) {
            setStep2Filter("all");
          }
        }
        window.requestAnimationFrame(() => scrollToDomId(`worked-card-${cid}`));
      }
    },
    [candidateById, data?.kind, step, step2Filter],
  );

  if (!activeItem || !data) {
    return (
      <div className="riso-sheet p-5 text-sm text-muted">
        本讲示范真题数据暂未加载，请先检查题库构建状态。
      </div>
    );
  }

  const stepLabels =
    data.kind === "small"
      ? ([
          [1, "① 审题定界"],
          [2, "② 读材留点砍噪"],
          [3, "③ 加工与红笔升格"],
          [4, "④ 25格成品溯源"],
        ] as const)
      : ([
          [1, "① 审题锁关键词"],
          [2, "② 读材定 3 分论点"],
          [3, "③ 段落解剖与升格"],
          [4, "④ 25格整篇范文"],
        ] as const);

  return (
    <div
      ref={containerRef}
      data-worked-theater
      className="@container/guided space-y-3"
    >
      {/* 紧凑示范控制栏：例题/年份 + 题目 + 4 步切换条 */}
      <section className="riso-sheet space-y-2.5 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {workedExamples.length > 1 ? (
              <div
                role="tablist"
                aria-label="选择本讲示范真题"
                className="inline-flex flex-wrap gap-1"
              >
                {workedExamples.map((ex, idx) => {
                  const active = idx === exampleIdx;
                  return (
                    <button
                      key={ex.config.questionKey}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSwitchExample(idx)}
                      className={cn(
                        "tap-compact rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                        active
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {ex.config.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="shrink-0 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {activeItem.config.label}
              </span>
            )}
            <span className="num shrink-0 font-mono text-xs font-semibold text-mark">
              {data.year} {data.provinceDisplay}
            </span>
            <h2 className="min-w-0 truncate font-display text-sm font-bold text-ink sm:text-base">
              {data.title}
            </h2>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {!wideMaterialOpen ? (
              <button
                type="button"
                onClick={() => setWideMaterialOpen(true)}
                className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
              >
                <PanelLeftOpen className="size-3.5" aria-hidden />
                展开材料
              </button>
            ) : null}
            <Link
              href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}`)}`}
              className="riso-tool tap-control inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
            >
              <BookOpen className="size-3" aria-hidden />
              完整试卷
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-2.5">
          {/* 4 步示范切步条 */}
          <div
            role="tablist"
            aria-label="真题示范四步流程"
            className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap"
          >
            {stepLabels.map(([num, label]) => {
              const active = step === num;
              const passed = step > num;
              return (
                <button
                  key={num}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setStep(num);
                    if (narrowView === "material") setNarrowView("stacked");
                  }}
                  className={cn(
                    "whitespace-nowrap rounded-control border px-3 py-1.5 text-xs transition-colors",
                    active
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : passed
                        ? "border-positive/35 bg-positive/8 font-medium text-ink hover:bg-positive/15"
                        : "border-transparent bg-surface-2/70 font-medium text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="min-w-0 flex-1 text-xs leading-5 text-muted @[1050px]/guided:text-right">
            <strong className="font-semibold text-mark">本例重点：</strong>
            {activeItem.config.focusNote}
          </p>
        </div>
      </section>

      {/* 双栏主体：桌面端等高视口锁定 + 左右各自独立滚动 */}
      <div
        className={cn(
          "grid items-stretch gap-3.5 @[800px]/guided:h-[calc(100dvh-168px)] @[800px]/guided:min-h-[540px] @[800px]/guided:grid-rows-[minmax(0,1fr)]",
          wideMaterialOpen
            ? "@[800px]/guided:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)]"
            : "grid-cols-1",
        )}
      >
        <div
          className={cn(
            "min-h-0 min-w-0",
            !wideMaterialOpen && "@[800px]/guided:hidden",
            narrowView === "steps" && "hidden @[800px]/guided:block",
          )}
        >
          <GuidedMaterialPane
            data={data}
            step={step}
            selectedMatId={selectedMatId}
            onSelectMatId={setSelectedMatId}
            activeCandidateId={effectiveCandidateId}
            activeBucketCandidateIds={activeBucketCandidateIds}
            onSelectCandidate={handleSelectCandidateFromMaterial}
            activeChunkIdx={activeChunkIdx}
            onSelectChunkIdx={setActiveChunkIdx}
            activeEssayAnchorParaId={activeEssayAnchorParaId}
            onSelectEssayAnchor={setActiveEssayAnchorParaId}
            step4ShowHints={step4ShowHints}
            onToggleStep4Hints={() => setStep4ShowHints((v) => !v)}
            narrowMode={narrowView === "material" ? "material" : "stacked"}
            onToggleNarrowExpand={() =>
              setNarrowView((m) => (m === "material" ? "stacked" : "material"))
            }
            onCloseMaterial={() => {
              const isWide = (containerRef.current?.clientWidth ?? 1024) >= 800;
              if (isWide) setWideMaterialOpen(false);
              else setNarrowView("steps");
            }}
            onJumpToSteps={() => {
              setNarrowView("stacked");
              window.requestAnimationFrame(() => {
                if (stepsPaneRef.current) {
                  scrollIntoViewSafe(stepsPaneRef.current, { block: "start" });
                }
              });
            }}
            showSourceMeta={false}
            fillSplitHeight
          />
        </div>

        <section
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet flex min-h-0 min-w-0 flex-col overflow-hidden",
            narrowView === "material" && "hidden @[800px]/guided:flex",
          )}
        >
          {narrowView === "steps" ? (
            <div className="shrink-0 border-b border-line bg-surface-2/50 px-4 py-2 flex justify-end @[800px]/guided:hidden">
              <button
                type="button"
                onClick={() => setNarrowView("stacked")}
                className="riso-pill inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink"
              >
                <PanelLeftOpen className="size-3" aria-hidden />
                展开题干与材料
              </button>
            </div>
          ) : null}

          {data.kind === "small" ? (
            <SmallTheaterRight
              item={activeItem}
              data={data}
              step={step}
              activeChunkIdx={activeChunkIdx}
              onSelectChunkIdx={setActiveChunkIdx}
              step2Filter={step2Filter}
              onChangeFilter={setStep2Filter}
              activeCandidateId={effectiveCandidateId}
              onSelectCandidate={locateCandidate}
              activeBucketId={effectiveBucketId}
              candidateById={candidateById}
              onSelectBucket={(bid, firstCid) => {
                setActiveBucketId(bid);
                if (firstCid) locateCandidate(firstCid);
              }}
              onLocateSourceCandidate={locateCandidate}
              onLocatePointSource={locatePointSource}
              activeTracePointId={activeTracePointId}
              onPrev={() =>
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))
              }
              onNext={() =>
                setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))
              }
              onGoToPractice={onGoToPractice}
            />
          ) : (
            <EssayTheaterRight
              item={activeItem}
              data={data}
              step={step}
              activeChunkIdx={activeChunkIdx}
              onSelectChunkIdx={setActiveChunkIdx}
              onLocateEssayAnchor={locateEssayAnchor}
              onPrev={() =>
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))
              }
              onNext={() =>
                setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : 4))
              }
              onGoToPractice={onGoToPractice}
            />
          )}
        </section>
      </div>
    </div>
  );
}
