"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";

export function DiagnosisReferenceViewer({
  references,
  refTabLabels,
}: {
  references: ShenlunUnifiedQuestionProjection["references"];
  refTabLabels: readonly string[];
}) {
  const [activeRefIndex, setActiveRefIndex] = useState(0);
  const [compareSideBySide, setCompareSideBySide] = useState(false);

  if (references.length === 0) return null;
  const primaryRef = references[activeRefIndex] ?? references[0];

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
                "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                !compareSideBySide && activeRefIndex === idx
                  ? "border-accent/50 bg-accent/10 text-accent"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              {refTabLabels[idx] ?? `参考 ${idx + 1}`}
            </button>
          ))}
        </div>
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

      {compareSideBySide ? (
        <div className="grid gap-3 md:grid-cols-2">
          {references.map((ref, idx) => (
            <div
              key={ref.referenceId}
              className="space-y-1 rounded-control border border-line bg-surface-2/40 p-2.5"
            >
              <p className="text-2xs font-semibold text-ink">
                {refTabLabels[idx] ?? `参考 ${idx + 1}`}
              </p>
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
