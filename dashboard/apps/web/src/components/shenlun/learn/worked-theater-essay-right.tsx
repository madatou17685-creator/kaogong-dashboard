"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Grid3X3, MapPin } from "lucide-react";
import { ESSAY_ROLE_STYLE } from "@/components/shenlun/learn/shenlun-guided-material-pane";
import type {
  EssayGuidedExampleData,
  WorkedExampleLoadedItem,
} from "@/components/shenlun/learn/shenlun-guided-types";
import { cn } from "@/lib/cn";
import { EmbeddedDiffCard, ReferenceAnswer25Grid } from "./worked-theater-shared";

export function EssayTheaterRight({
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
            <p className="font-bold text-ink">题干切块（点击同步高亮左侧）</p>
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

          <div className="shenlun-scaled-sm space-y-1 rounded-r-control border-l-2 border-mark bg-surface-2/55 px-3.5 py-3">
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

          {drill.bodyParagraphAnatomy ? (
            <div
              className={cn(
                "space-y-2 border-l-2 py-1 pl-3.5 text-xs",
                item.config.essayFocusSection === "argument"
                  ? "rounded-r-control border-l-mark bg-riso-butter/15 py-2.5 pr-3"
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

          {drill.flawComparison ? (
            <div className="space-y-2 text-xs">
              <p className="font-bold text-negative">
                高频病根对照 · {drill.flawComparison.flawType}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-r-control border-l-2 border-negative bg-negative/5 px-3 py-2.5">
                  <p className="font-bold text-negative">失分病段</p>
                  <p className="shenlun-scaled-xs mt-1 text-muted">
                    {drill.flawComparison.badSnippet}
                  </p>
                  <p className="mt-1 text-2xs text-negative">
                    病因：{drill.flawComparison.diagnosis}
                  </p>
                </div>
                <div className="rounded-r-control border-l-2 border-positive bg-positive/6 px-3 py-2.5">
                  <p className="font-bold text-positive">升格示范</p>
                  <p className="shenlun-scaled-xs mt-1 text-ink">
                    {drill.flawComparison.upgradedSnippet}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {item.config.embeddedDiff ? (
            <EmbeddedDiffCard block={item.config.embeddedDiff} />
          ) : null}

          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div
              className={cn(
                "space-y-1 text-xs",
                item.config.essayFocusSection === "opening" &&
                  "rounded-r-control border-l-2 border-mark bg-riso-butter/15 px-3 py-2",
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
                  "rounded-r-control border-l-2 border-mark bg-riso-butter/15 px-3 py-2",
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
            <p className="text-xs text-muted">点击锚点可回溯左侧材料出处。</p>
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
            <div className="shenlun-scaled-text whitespace-pre-line rounded-r-control border-l-2 border-mark bg-surface-2/50 px-4 py-3.5 text-ink">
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
