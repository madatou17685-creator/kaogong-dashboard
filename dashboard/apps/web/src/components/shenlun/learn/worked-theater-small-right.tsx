"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Grid3X3,
  Layers,
} from "lucide-react";
import type { ShenlunMethodCandidate } from "@kg/tutorial/shenlun-method-model";
import { AUDIT_ROLE_STYLE } from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  SmallGuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { cn } from "@/lib/cn";
import {
  EmbeddedDiffCard,
  FORM_ZH,
  ROLE_ZH,
  chunkPreview,
  formatScopeMaterialIds,
  type Step2Filter,
} from "./worked-theater-shared";
import { SmallTheaterStep4 } from "./worked-theater-small-step4";

export function SmallTheaterRight({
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
              <div className="shenlun-scaled-sm rounded-r-control border-l-2 border-mark bg-surface-2/60 px-3.5 py-2.5">
                <p className="font-semibold text-mark">
                  {AUDIT_ROLE_STYLE[activeChunk.role].label} · 「
                  {activeChunk.text}」
                </p>
                <p className="mt-1 text-ink">{activeChunk.note}</p>
              </div>
            ) : null}
          </div>

          {audit.traps.length > 0 ? (
            <div className="space-y-1.5 rounded-r-control border-l-2 border-negative bg-negative/5 px-3.5 py-3">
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

          {item.config.embeddedDiff ? (
            <EmbeddedDiffCard block={item.config.embeddedDiff} />
          ) : null}

          {activeShape ? (
            <div className="space-y-1.5 rounded-r-control border-l-2 border-mark bg-surface-2/50 px-3.5 py-3 text-xs">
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

  return (
    <SmallTheaterStep4
      item={item}
      data={data}
      activeTracePointId={activeTracePointId}
      onLocatePointSource={onLocatePointSource}
      onPrev={onPrev}
      onGoToPractice={onGoToPractice}
    />
  );
}
