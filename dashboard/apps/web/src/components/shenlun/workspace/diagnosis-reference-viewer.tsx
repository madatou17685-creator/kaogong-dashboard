"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";

export function DiagnosisReferenceViewer({
  references,
  refTabLabels,
}: {
  references: ShenlunUnifiedQuestionProjection["references"];
  refTabLabels: readonly string[];
}) {
  const [activeRefIndex, setActiveRefIndex] = useState(0);
  const [compareSideBySide, setCompareSideBySide] = useState(false);

  const metrics = useMemo(
    () =>
      references.map((ref) => ({
        chars: countNonSpaceChars(ref.answerText),
        cells: layoutShenlunText(ref.answerText, 2400).occupiedCellCount,
      })),
    [references],
  );

  if (references.length === 0) return null;
  const primaryRef = references[activeRefIndex] ?? references[0];
  const primaryMetric = metrics[activeRefIndex] ?? metrics[0];

  return (
    <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {references.map((ref, idx) => (
            <button
              key={ref.referenceId}
              type="button"
              onClick={() => {
                setCompareSideBySide(false);
                setActiveRefIndex(idx);
              }}
              className={cn(
                "rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
                !compareSideBySide && activeRefIndex === idx
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              {refTabLabels[idx] ?? `参考 ${idx + 1}`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          {!compareSideBySide && primaryMetric && (
            <span className="font-mono text-[11px] text-subtle num">
              {primaryMetric.chars} 字 / {primaryMetric.cells} 格
            </span>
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
              className="space-y-1 rounded-control border border-line bg-surface-2 p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-2xs">
                <p className="font-semibold text-ink">
                  {refTabLabels[idx] ?? `参考 ${idx + 1}`}
                </p>
                <span className="font-mono text-[11px] text-subtle num">
                  {metrics[idx]?.chars ?? 0} 字 / {metrics[idx]?.cells ?? 0} 格
                </span>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-6 text-muted">
                {ref.answerText}
              </p>
            </div>
          ))}
        </div>
      ) : (
        primaryRef && (
          <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink/90">
            {primaryRef.answerText}
          </p>
        )
      )}
    </section>
  );
}
