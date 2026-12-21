"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Grid3X3,
  Layers,
  MapPin,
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

function ReferenceAnswer25Grid({
  text,
  wordLimitMax,
}: {
  text: string;
  wordLimitMax: number;
}) {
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

  return (
    <div className="space-y-1.5">
      <div
        data-worked-25-grid
        className="max-h-[420px] overflow-auto rounded-card border-2 border-line-strong bg-surface-2 p-2 shadow-card-sm"
      >
        <div className="min-w-[490px] space-y-0.5">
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
                  className="grid gap-px"
                  style={{
                    gridTemplateColumns: `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
                  }}
                >
                  {row.cells.map((cell) => (
                    <span
                      key={`${row.index}-${cell.column}`}
                      className={cn(
                        "flex aspect-square items-center justify-center border text-[11px] leading-none",
                        cell.empty
                          ? "border-line/70 bg-surface/40 text-transparent"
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
                  <div className="flex justify-end pr-0.5 font-mono text-[10px] num text-subtle">
                    {isLimitRow
                      ? `▲ 第 ${endCell} 格（上限约 ${wordLimitMax} 格）`
                      : `${endCell} 格`}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
        <span>25 格/行标准考场排布（自动识别标题居中、顶格称谓、空 2 格与右对齐落款）</span>
        <span className="num font-mono font-semibold text-ink">
          净字 {layout.logicalCharCount} · 纸面占 {layout.physicalCellCount} 格
        </span>
      </div>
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
  const [refView, setRefView] = useState<"grid" | "text">("grid");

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
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 1 步 · 审题定界
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            先划清这 4 道作答边界，再动眼读左栏材料
          </h3>
        </div>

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
            <p className="text-2xs text-subtle">呈现形式与要点预判</p>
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
            <p className="text-2xs text-subtle">核心作答对象</p>
            <p className="mt-0.5 font-bold text-ink">{audit.expected.object}</p>
          </div>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface p-3.5">
          <p className="text-2xs font-bold text-subtle">
            题干逐块拆解（点击同步高亮左栏题干）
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
                    "tap-compact rounded-full border px-2.5 py-0.5 text-2xs transition-colors",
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
                [{AUDIT_ROLE_STYLE[activeChunk.role].label}] 「
                {activeChunk.text}」
              </p>
              <p className="mt-1 text-ink">{activeChunk.note}</p>
            </div>
          ) : null}
        </div>

        {audit.traps.length > 0 ? (
          <div className="space-y-1.5 rounded-control border border-negative/30 bg-negative/5 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-bold text-negative">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              本题审题雷区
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
            第 2 步：看名师读材留点与砍噪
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
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint/60 px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 2 步 · 读材留点与砍噪
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            左栏已红绿透视：点击任意线索双向定位原文
          </h3>
          <p className="text-xs text-muted">
            保留 <strong className="num text-positive">{points.length}</strong>{" "}
            处实分句，砍掉{" "}
            <strong className="num text-negative">{traps.length}</strong>{" "}
            处背景/故事/干扰项。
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
                "riso-pill tap-compact px-3 py-1 text-2xs",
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
          className="max-h-[min(54dvh,520px)] space-y-2 overflow-y-auto p-0.5 pr-1"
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
                    {c.materialId.toUpperCase()} · 定位左栏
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
            第 3 步：看归并提炼与红笔升格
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
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 3 步 · 归并加工与红笔升格
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            点选归并桶看“散点 → 得分条”，再看红笔怎么去水分升格
          </h3>
        </div>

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
                        前置词：{bucket.label}
                      </span>
                    </div>
                    <span className="num rounded-full border border-line bg-surface-2 px-2 py-0.5 text-2xs text-subtle">
                      {bucket.labelSource === "material"
                        ? "材料原词"
                        : "凝练提炼"}{" "}
                      · {bucket.candidateIds.length} 句合成
                    </span>
                  </div>
                  <p className="mt-1 leading-5 text-muted">{bucket.rationale}</p>
                </button>
                {active && sources.length > 0 ? (
                  <div className="space-y-1 border-t border-line-strong/20 bg-surface/80 px-3 py-2">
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
          <div className="space-y-2 rounded-control border border-mark/35 bg-surface-2/60 p-3 text-xs">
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
            <p className="shenlun-scaled-sm text-ink">{activeShape.structure}</p>
            <p className="text-2xs leading-5 text-negative">
              <strong>避坑：</strong>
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
            <Grid3X3 className="size-3.5" aria-hidden />
            第 4 步：看 25 格满分成品与逐点溯源
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // Step 4: 25 格考场成品逐句溯源
  const activeRef =
    data.references[refIdx % Math.max(1, data.references.length)];
  const gongwenTier = item.config.gongwenTierId
    ? getGongwenFormatSpecimen(item.config.gongwenTierId)
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 4 步 · 25 格成品逐句溯源
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看完整成品如何落进 25 格答题纸，点击下方采分点反向溯源原文
          </h3>
        </div>

        <div className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-2xs">
          <button
            type="button"
            aria-pressed={refView === "grid"}
            onClick={() => setRefView("grid")}
            className={cn(
              "tap-compact rounded-full px-2.5 py-0.5",
              refView === "grid"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            25 格方格纸
          </button>
          <button
            type="button"
            aria-pressed={refView === "text"}
            onClick={() => setRefView("text")}
            className={cn(
              "tap-compact rounded-full px-2.5 py-0.5",
              refView === "text"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            纯文本阅读
          </button>
        </div>
      </div>

      {/* 公文题专属：叠加格式档位标尺 */}
      {gongwenTier ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-mark/40 bg-mark/8 px-3 py-2 text-2xs">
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
                  "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5",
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
          <span className="text-2xs text-subtle">参考成品版本：</span>
          {data.references.map((r, i) => (
            <button
              key={r.referenceId}
              type="button"
              aria-pressed={i === refIdx % data.references.length}
              onClick={() => setRefIdx(i)}
              className={cn(
                "tap-compact rounded-full border px-2.5 py-0.5 text-2xs",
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

      {/* 25 格 / 纯文本 参考答案 */}
      {activeRef ? (
        refView === "grid" ? (
          <ReferenceAnswer25Grid
            text={activeRef.answerText}
            wordLimitMax={data.wordLimit?.max ?? 400}
          />
        ) : (
          <div className="shenlun-scaled-sm whitespace-pre-line rounded-control border border-line-strong bg-surface p-4 text-ink">
            {activeRef.answerText}
          </div>
        )
      ) : null}

      {/* 成品采分点反向点击溯源原文 */}
      {data.points.length > 0 ? (
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3.5">
          <p className="text-2xs font-bold text-ink">
            采分点反向溯源（点击任意一条，左栏立刻定位到材料原始出处）：
          </p>
          <div className="space-y-1.5">
            {data.points.map((pt, idx) => {
              const active = activeTracePointId === pt.pointId;
              const ev = pt.materialEvidence[0];
              return (
                <button
                  key={pt.pointId}
                  type="button"
                  onClick={() => onLocatePointSource(pt.pointId, ev?.paragraphId)}
                  className={cn(
                    "flex w-full items-start justify-between gap-2 rounded-control border px-2.5 py-2 text-left text-xs transition-colors",
                    active
                      ? "border-line-strong bg-riso-butter/40 text-ink"
                      : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-medium">
                      <span className="mr-1.5 font-mono text-2xs text-mark">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      {pt.label}
                    </p>
                    {ev ? (
                      <p className="line-clamp-1 text-2xs text-muted">
                        材料出处：「{ev.quote}」
                      </p>
                    ) : null}
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-2xs font-semibold text-accent">
                    <MapPin className="size-3" aria-hidden />
                    定位
                  </span>
                </button>
              );
            })}
          </div>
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
          onClick={onGoToPractice}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          方法看懂了 · 换一道新真题进入「2 · 例题带练」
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
  const [refView, setRefView] = useState<"grid" | "text">("grid");

  if (step === 1) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 1 步 · 审题判型与锁关键词
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            拆透题干角色与关键词关系，确保总立意零偏移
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
            <p className="text-2xs text-subtle">必须全程锁死的核心词</p>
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

        <div className="space-y-2 rounded-control border border-line bg-surface p-3.5 text-xs">
          <p className="text-2xs font-bold text-subtle">
            题干切块角色（点击同步高亮左栏题干）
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
                    "tap-compact rounded-full border px-2.5 py-0.5 text-2xs",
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

        <div className="shenlun-scaled-sm space-y-1.5 rounded-control border border-mark/40 bg-surface-2/70 p-3.5">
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
            第 2 步：看 3 条分论点与材料锚点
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
            第 2 步 · 读材定锚与 3 条分论点骨架
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看范文怎么从左栏材料中拔出 3 条不交叉的分论点
          </h3>
        </div>

        <ol className="space-y-2.5">
          {drill.referencePoints.map((pt, idx) => (
            <li
              key={idx}
              className="rounded-control border border-line bg-surface p-3 text-xs"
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
                    范文落脚：「{pt.quote}」
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {drill.materialAnchors && drill.materialAnchors.length > 0 ? (
          <div className="space-y-2 rounded-control border border-line bg-surface p-3 text-xs">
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
              查看 {drill.alternativeAngles.length} 套其他高分替代立意（审题不唯单一模板）
            </summary>
            <div className="mt-2 space-y-2 border-t border-line pt-2">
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
                    {alt.subpoints.map((s, si) => (
                      <li key={si}>{s}</li>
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
            第 3 步：看首尾主体解剖与红笔升格
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 3 步 · 段落结构解剖与红笔升格
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看一类文首尾与主力主体段如何排兵布阵，避开病段套话
          </h3>
        </div>

        {/* 主体论证段解剖 */}
        {drill.bodyParagraphAnatomy ? (
          <div
            className={cn(
              "space-y-2 rounded-control border p-3.5 text-xs",
              item.config.essayFocusSection === "argument"
                ? "border-2 border-line-strong bg-riso-butter/20"
                : "border-line bg-surface",
            )}
          >
            <p className="font-bold text-mark">
              主力主体段分层解剖 · {drill.bodyParagraphAnatomy.subpoint}
            </p>
            <ol className="space-y-1.5">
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

        {/* 病段 vs 升格对照 */}
        {drill.flawComparison ? (
          <div className="space-y-2 rounded-control border border-line bg-surface p-3.5 text-xs">
            <p className="font-bold text-negative">
              高频病根对照 · {drill.flawComparison.flawType}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-control border border-negative/35 bg-negative/6 p-2.5">
                <p className="font-bold text-negative">失分病段</p>
                <p className="mt-1 leading-6 text-muted">
                  {drill.flawComparison.badSnippet}
                </p>
                <p className="mt-1 text-2xs text-negative">
                  病因：{drill.flawComparison.diagnosis}
                </p>
              </div>
              <div className="rounded-control border border-positive/40 bg-positive/8 p-2.5">
                <p className="font-bold text-positive">一类升格示范</p>
                <p className="mt-1 leading-6 text-ink">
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

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div
            className={cn(
              "rounded-control border p-3 text-xs",
              item.config.essayFocusSection === "opening"
                ? "border-line-strong bg-riso-butter/25"
                : "border-line bg-surface",
            )}
          >
            <p className="font-bold text-mark">示范开头段</p>
            <p className="mt-1 leading-6 text-ink">{drill.opening.quote}</p>
            <p className="mt-1 text-2xs text-muted">{drill.opening.text}</p>
          </div>
          <div
            className={cn(
              "rounded-control border p-3 text-xs",
              item.config.essayFocusSection === "ending" ||
                item.config.essayFocusSection === "revision"
                ? "border-line-strong bg-riso-butter/25"
                : "border-line bg-surface",
            )}
          >
            <p className="font-bold text-mark">示范结尾段</p>
            <p className="mt-1 leading-6 text-ink">{drill.ending.quote}</p>
            <p className="mt-1 text-2xs text-muted">{drill.ending.text}</p>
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
            <Grid3X3 className="size-3.5" aria-hidden />
            第 4 步：看 25 格整篇范文成品
            <ArrowRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  // Step 4: 大作文 25 格成品展示 + 锚点溯源
  const activeRef =
    data.references[refIdx % Math.max(1, data.references.length)];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            第 4 步 · 25 格整篇成品透视
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            看完整一类范文的 25 格段落配重，点击锚点回溯材料出处
          </h3>
        </div>
        <div className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5 text-2xs">
          <button
            type="button"
            aria-pressed={refView === "grid"}
            onClick={() => setRefView("grid")}
            className={cn(
              "tap-compact rounded-full px-2.5 py-0.5",
              refView === "grid"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            25 格方格纸
          </button>
          <button
            type="button"
            aria-pressed={refView === "text"}
            onClick={() => setRefView("text")}
            className={cn(
              "tap-compact rounded-full px-2.5 py-0.5",
              refView === "text"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            纯文本阅读
          </button>
        </div>
      </div>

      {data.references.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-2xs text-subtle">范文版本：</span>
          {data.references.map((r, i) => (
            <button
              key={r.referenceId}
              type="button"
              aria-pressed={i === refIdx % data.references.length}
              onClick={() => setRefIdx(i)}
              className={cn(
                "tap-compact rounded-full border px-2.5 py-0.5 text-2xs",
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
          <div className="shenlun-scaled-sm whitespace-pre-line rounded-control border border-line-strong bg-surface p-4 text-ink">
            {activeRef.answerText}
          </div>
        )
      ) : null}

      {drill.materialAnchors && drill.materialAnchors.length > 0 ? (
        <div className="space-y-1.5 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
          <p className="text-2xs font-bold text-ink">
            范文论据与立意回溯左栏材料（点击定位）：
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
          onClick={onGoToPractice}
          className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral"
        >
          方法看懂了 · 换一道新真题进入「2 · 例题带练」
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
      className="@container/guided space-y-3.5"
    >
      {/* 顶栏：例题切换器 + 4 步示范进度 */}
      <section className="riso-sheet space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {workedExamples.length > 1 ? (
              <div
                role="tablist"
                aria-label="选择本讲示范真题"
                className="inline-flex flex-wrap gap-1.5"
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
                        "riso-pill tap-compact px-3 py-1 text-xs transition-colors",
                        active
                          ? "bg-riso-butter font-bold text-riso-ink"
                          : "bg-surface font-medium text-muted hover:text-ink",
                      )}
                    >
                      {ex.config.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                {activeItem.config.label}
              </span>
            )}
            <span className="num font-mono text-2xs font-semibold text-muted">
              {data.year} {data.provinceDisplay}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!wideMaterialOpen ? (
              <button
                type="button"
                onClick={() => setWideMaterialOpen(true)}
                className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
              >
                <PanelLeftOpen className="size-3.5" aria-hidden />
                展开左侧真题材料
              </button>
            ) : null}
            <Link
              href={`/shenlun/q/${data.paperId}/${data.questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}`)}`}
              className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
            >
              <BookOpen className="size-3" aria-hidden />
              去考场看本题完整试卷
            </Link>
          </div>
        </div>

        <div className="space-y-0.5">
          <h2 className="font-display text-base font-bold text-ink">
            {data.title}
          </h2>
          <p className="text-xs leading-5 text-muted">
            <strong className="text-mark">本例必盯动作：</strong>
            {activeItem.config.focusNote}
          </p>
        </div>

        {/* 4 步示范切步条 */}
        <div
          role="tablist"
          aria-label="真题示范四步流程"
          className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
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
                  "tap-compact rounded-control border px-2.5 py-2 text-left text-xs transition-colors",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : passed
                      ? "border-positive/40 bg-positive/8 font-medium text-ink hover:bg-positive/15"
                      : "border-line bg-surface-2/60 font-medium text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 双栏主体：左栏真题材料 + 右栏 4 步名师逐刀拆解 */}
      <div
        className={cn(
          "grid items-start gap-4",
          wideMaterialOpen
            ? "@[800px]/guided:grid-cols-[1.06fr_1fr]"
            : "grid-cols-1",
        )}
      >
        <div
          className={cn(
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
          />
        </div>

        <section
          ref={stepsPaneRef}
          className={cn(
            "riso-sheet p-4 sm:p-5",
            narrowView === "material" && "hidden @[800px]/guided:block",
          )}
        >
          {narrowView === "steps" ? (
            <div className="mb-3 flex justify-end @[800px]/guided:hidden">
              <button
                type="button"
                onClick={() => setNarrowView("stacked")}
                className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink"
              >
                <PanelLeftOpen className="size-3" aria-hidden />
                展开题干与材料原文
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
