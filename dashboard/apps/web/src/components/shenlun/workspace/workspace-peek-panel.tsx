"use client";

import dynamic from "next/dynamic";
import { computeHonestPointConsensus } from "@/components/shenlun/workspace/diagnosis-panel-meta";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

const DynamicDiagnosisReferenceViewer = dynamic(
  () =>
    import("@/components/shenlun/workspace/diagnosis-reference-viewer").then(
      (mod) => mod.DiagnosisReferenceViewer,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[180px] p-4 text-xs text-subtle">
        正在加载参考答案对照视图…
      </div>
    ),
  },
);

export function WorkspacePeekPanel({
  question,
  refTabLabels,
  onExitPeek,
  onLocateParagraph,
}: {
  question: ShenlunUnifiedQuestionProjection;
  refTabLabels: readonly string[];
  onExitPeek: () => void;
  onLocateParagraph: (paragraphId: string) => void;
}) {
  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line-strong bg-riso-butter/40 px-3.5 py-2.5 text-2xs">
        <div className="space-y-0.5">
          <p className="font-bold text-riso-ink">
            只读解析模式（不会写入作答记录，也不影响待自批/练习进度统计）
          </p>
          <p className="text-muted">
            左侧已临时开启材料透视；若已在线下纸笔写完并想记入复盘档案，可返回写作切到「纸笔手写」交卷。
          </p>
        </div>
        <button
          type="button"
          onClick={onExitPeek}
          className="riso-pill tap-compact shrink-0 bg-riso-butter px-3 py-1 font-bold text-riso-ink hover:bg-riso-coral"
        >
          返回写作
        </button>
      </div>

      <DynamicDiagnosisReferenceViewer
        references={question.references}
        refTabLabels={refTabLabels}
        paperId={question.paperId}
        wordLimitMax={question.wordLimit?.max ?? null}
        wordLimitLabel={question.wordLimit?.label ?? null}
        isEssay={question.isEssay}
      />

      {!question.isEssay && question.points.length > 0 && (
        <section className="riso-sheet space-y-2 p-3.5 text-xs">
          <h3 className="font-display text-sm font-bold text-ink">
            参考要点清单（共 {question.points.length} 条）
          </h3>
          <ul className="space-y-2">
            {question.points.map((pt, idx) => {
              const consensus = computeHonestPointConsensus(
                pt.referenceIds,
                question.references,
                question.paperId,
              );
              return (
                <li
                  key={pt.pointId}
                  className="rounded-control border border-line bg-surface-2/60 p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-ink">
                        {idx + 1}. {pt.label}
                      </span>
                      <span
                        title={consensus.badgeTitle}
                        className={cn(
                          "rounded px-1.5 py-0.5 text-2xs font-medium",
                          consensus.isMultiSource
                            ? "bg-mark/12 text-mark"
                            : "bg-surface text-subtle",
                        )}
                      >
                        {consensus.badgeLabel}
                      </span>
                    </div>
                    {pt.materialEvidence[0]?.paragraphId && (
                      <button
                        type="button"
                        onClick={() =>
                          onLocateParagraph(pt.materialEvidence[0]!.paragraphId)
                        }
                        className="text-2xs font-medium text-mark hover:underline"
                      >
                        定位材料出处 →
                      </button>
                    )}
                  </div>
                  {pt.note && (
                    <p className="mt-1 text-2xs text-subtle">{pt.note}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {question.answerNote && (
        <section className="riso-sheet space-y-1.5 p-3.5 text-xs">
          <h3 className="font-display text-sm font-bold text-ink">解析说明</h3>
          <p className="whitespace-pre-wrap leading-6 text-muted">
            {question.answerNote}
          </p>
        </section>
      )}
    </div>
  );
}
