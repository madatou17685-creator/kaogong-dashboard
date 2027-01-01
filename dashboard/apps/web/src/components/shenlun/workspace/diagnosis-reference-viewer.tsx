"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import { isLocalRewriteReference } from "@/components/shenlun/workspace/diagnosis-panel-meta";

const CLICHE_TITLE_RE =
  /^(?:以.{1,12}为(?:笔|墨|翼|帆)|绘就.{0,12}(?:新画卷|新篇章|华章)|谱写.{0,12}(?:新篇|华章)|答好.{0,12}答卷)/u;

const LETTER_SUFFIXES = ["A", "B", "C", "D", "E", "F"] as const;

export function sanitizeReferenceDisplayLabels(
  rawLabels: readonly string[],
): string[] {
  const localIndices: number[] = [];
  const standardIndices: number[] = [];
  const kinds = rawLabels.map((raw, idx) => {
    if (/控格示范/u.test(raw)) return "compact" as const;
    if (/公开解析|公开参考解析/u.test(raw)) return "public" as const;
    if (
      /^示范参考(?:\s+[A-Z0-9]+)?$/u.test(raw) ||
      /示范\s*[（(]本地[）)]|本地示范|[（(]本地[）)]/u.test(raw)
    ) {
      localIndices.push(idx);
      return "demo" as const;
    }
    standardIndices.push(idx);
    return "standard" as const;
  });

  let localCursor = 0;
  let stdCursor = 0;
  return kinds.map((kind) => {
    if (kind === "compact") return "考场控格示范";
    if (kind === "public") return "公开参考解析";
    if (kind === "demo") {
      const letter = LETTER_SUFFIXES[localCursor] ?? String(localCursor + 1);
      localCursor += 1;
      return localIndices.length > 1 ? `示范参考 ${letter}` : "示范参考";
    }
    const letter = LETTER_SUFFIXES[stdCursor] ?? String(stdCursor + 1);
    stdCursor += 1;
    return standardIndices.length > 1 ? `参考答案 ${letter}` : "参考答案";
  });
}

function resolveGridCap(
  wordLimitMax?: number | null,
  wordLimitLabel?: string | null,
  isEssay?: boolean,
): number | null {
  const label = wordLimitLabel ?? "";
  if (typeof wordLimitMax === "number" && wordLimitMax > 0) {
    if (/(?:左右|约)/u.test(label)) {
      return Math.round(wordLimitMax * (isEssay ? 1.05 : 1.1));
    }
    return wordLimitMax;
  }
  const approx = /(?:约\s*(\d+)\s*字|(\d+)\s*字左右)/u.exec(label);
  if (approx) {
    const target = Number(approx[1] ?? approx[2]);
    return Math.round(target * (isEssay ? 1.15 : 1.1));
  }
  return isEssay ? 1150 : null;
}

export function DiagnosisReferenceViewer({
  references,
  refTabLabels,
  paperId,
  wordLimitMax,
  wordLimitLabel,
  isEssay = false,
}: {
  references: ShenlunUnifiedQuestionProjection["references"];
  refTabLabels: readonly string[];
  paperId?: string;
  wordLimitMax?: number | null;
  wordLimitLabel?: string | null;
  isEssay?: boolean;
}) {
  const [activeRefIndex, setActiveRefIndex] = useState(0);
  const [compareSideBySide, setCompareSideBySide] = useState(false);

  const displayTabLabels = useMemo(
    () => sanitizeReferenceDisplayLabels(refTabLabels),
    [refTabLabels],
  );

  const gridCap = useMemo(
    () => resolveGridCap(wordLimitMax, wordLimitLabel, isEssay),
    [isEssay, wordLimitLabel, wordLimitMax],
  );

  const metrics = useMemo(
    () =>
      references.map((ref) => {
        const chars = countNonSpaceChars(ref.answerText);
        const cells = layoutShenlunText(ref.answerText, 2400).physicalCellCount;
        const isCompactDemo = ref.referenceGroup === "local-compact-demo";
        const isLocalDemo = isLocalRewriteReference(ref, paperId);
        const isPublicRecollection = ref.referenceGroup === "public-analysis";
        const exceedsGrid = gridCap !== null && cells > gridCap;
        const isGridControlled = gridCap !== null && cells <= gridCap;
        const firstLine = ref.answerText.split("\n")[0]?.trim() ?? "";
        const hasClicheTitle = isEssay && CLICHE_TITLE_RE.test(firstLine);
        return {
          chars,
          cells,
          isCompactDemo,
          isLocalDemo,
          isPublicRecollection,
          exceedsGrid,
          isGridControlled,
          hasClicheTitle,
          notes: ref.notes ?? null,
        };
      }),
    [gridCap, isEssay, paperId, references],
  );

  if (references.length === 0) return null;
  const primaryRef = references[activeRefIndex] ?? references[0];
  const primaryMetric = metrics[activeRefIndex] ?? metrics[0];

  const renderProvenanceHint = (m: (typeof metrics)[number] | undefined) => {
    if (!m) return null;
    if (m.isCompactDemo) {
      return (
        <p className="rounded-control border border-positive/35 bg-positive/10 px-2.5 py-1 text-[11px] text-ink">
          <strong className="text-positive">考场控格示范参考（已控格）</strong>
          {" · "}
          实测 {m.cells} 格{gridCap ? ` ≤ ${gridCap} 格红线` : ""}，不计入多版本共识。
          {m.notes ? ` ${m.notes}` : ""}
        </p>
      );
    }
    if (m.isLocalDemo) {
      return (
        <p className="rounded-control border border-line-strong/30 bg-riso-butter/35 px-2.5 py-1 text-[11px] text-riso-ink">
          <strong>方法示范参考</strong> · 供结构拆解与 25 格压字对照，不计入多版本共识计数。
        </p>
      );
    }
    if (m.isPublicRecollection) {
      return (
        <p className="rounded-control border border-warning/35 bg-warning/10 px-2.5 py-1 text-[11px] text-warning">
          <strong>回忆卷网络公开解析</strong> · 仅供要点思路参考，题干与解析均来自回忆整理。
        </p>
      );
    }
    if (m.exceedsGrid || m.hasClicheTitle) {
      const reasons: string[] = [];
      if (m.exceedsGrid && gridCap) {
        reasons.push(`实测占 ${m.cells} 格，超过 ${gridCap} 格考场上限`);
      }
      if (m.hasClicheTitle) {
        reasons.push("含传统套壳标题");
      }
      return (
        <p className="rounded-control border border-line bg-surface-2 px-2.5 py-1 text-[11px] text-muted">
          <strong>原卷参考稿提醒：</strong>
          {reasons.join("、")}；实战写稿建议优先控格、去套壳并保留核心采分点。
        </p>
      );
    }
    return null;
  };

  return (
    <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {references.map((ref, idx) => {
            const m = metrics[idx];
            const isControlled = Boolean(m?.isGridControlled);
            return (
              <button
                key={ref.referenceId}
                type="button"
                onClick={() => {
                  setCompareSideBySide(false);
                  setActiveRefIndex(idx);
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
                  !compareSideBySide && activeRefIndex === idx
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line text-muted hover:text-ink",
                )}
              >
                <span>{displayTabLabels[idx] ?? `参考 ${idx + 1}`}</span>
                {m?.isCompactDemo && isControlled ? (
                  <span
                    data-grid-controlled-badge
                    className="rounded border border-positive/40 bg-positive/15 px-1 py-0 text-[10px] font-bold text-positive"
                  >
                    已控格
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          {!compareSideBySide && primaryMetric && (
            <>
              {primaryMetric.isGridControlled ? (
                <span
                  data-grid-controlled-badge
                  className="rounded-full border border-positive/35 bg-positive/15 px-2 py-0.5 text-[11px] font-bold text-positive"
                >
                  已控格
                </span>
              ) : null}
              <span className="font-mono text-[11px] text-subtle num">
                {primaryMetric.chars} 字 / {primaryMetric.cells} 格
              </span>
            </>
          )}
          {references.length > 1 && (
            <button
              type="button"
              onClick={() => setCompareSideBySide((v) => !v)}
              className="text-2xs text-accent hover:underline"
            >
              {compareSideBySide ? "单版查看" : "多版并排对照"}
            </button>
          )}
        </div>
      </div>

      {compareSideBySide ? (
        <div className="grid gap-3 md:grid-cols-2">
          {references.map((ref, idx) => (
            <div
              key={ref.referenceId}
              className="space-y-1.5 rounded-control border border-line bg-surface-2 p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-2xs">
                <p className="font-semibold text-ink">
                  {displayTabLabels[idx] ?? `参考 ${idx + 1}`}
                </p>
                <span className="font-mono text-[11px] text-subtle num">
                  {metrics[idx]?.chars ?? 0} 字 / {metrics[idx]?.cells ?? 0} 格
                </span>
              </div>
              {renderProvenanceHint(metrics[idx])}
              <p className="whitespace-pre-wrap text-xs leading-6 text-muted">
                {ref.answerText}
              </p>
            </div>
          ))}
        </div>
      ) : (
        primaryRef && (
          <div className="space-y-2">
            {renderProvenanceHint(primaryMetric)}
            <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink/90">
              {primaryRef.answerText}
            </p>
          </div>
        )
      )}
    </section>
  );
}
