"use client";

import { useMemo, useState } from "react";
import { diffShenlunDrafts } from "@/lib/shenlun2-diff";
import type { ShenlunAttemptRecord } from "@kg/db";
import { cn } from "@/lib/cn";

function formatAttemptLabel(
  a: ShenlunAttemptRecord,
  indexFromNewest: number,
  total: number,
): string {
  const versionNo = total - indexFromNewest;
  const kind =
    a.mode === "revision"
      ? "精修稿"
      : a.mode === "retest"
        ? "闭卷稿"
        : "初稿";
  return `第 ${versionNo} 稿 · ${kind}`;
}

export function RevisionDiffPanel({
  attempts,
  initialBeforeId,
  initialAfterId,
  wordLimitMax,
}: {
  attempts: readonly ShenlunAttemptRecord[];
  initialBeforeId: string;
  initialAfterId: string;
  wordLimitMax?: number | null;
}) {
  const [beforeId, setBeforeId] = useState(initialBeforeId);
  const [afterId, setAfterId] = useState(initialAfterId);

  const beforeAttempt =
    attempts.find((a) => a.id === beforeId) ?? attempts[1] ?? attempts[0];
  const afterAttempt =
    attempts.find((a) => a.id === afterId) ?? attempts[0];

  const diff = useMemo(
    () =>
      diffShenlunDrafts(
        beforeAttempt?.answerText ?? "",
        afterAttempt?.answerText ?? "",
      ),
    [afterAttempt?.answerText, beforeAttempt?.answerText],
  );

  if (!beforeAttempt || !afterAttempt) return null;

  const overLimit =
    typeof wordLimitMax === "number" &&
    wordLimitMax > 0 &&
    afterAttempt.gridCells > wordLimitMax;

  return (
    <section
      data-shenlun-diff-view
      className="riso-card-sm space-y-2.5 border-2 border-line-strong bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-ink">逐字修订 Diff：</span>
          <select
            aria-label="对比前稿版本"
            value={beforeAttempt.id}
            onChange={(e) => setBeforeId(e.target.value)}
            className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-2xs text-ink"
          >
            {attempts.map((a, idx) => (
              <option key={a.id} value={a.id}>
                {formatAttemptLabel(a, idx, attempts.length)}
              </option>
            ))}
          </select>
          <span className="text-subtle">→</span>
          <select
            aria-label="对比后稿版本"
            value={afterAttempt.id}
            onChange={(e) => setAfterId(e.target.value)}
            className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-2xs text-ink"
          >
            {attempts.map((a, idx) => (
              <option key={a.id} value={a.id}>
                {formatAttemptLabel(a, idx, attempts.length)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 num">
          <span className="text-muted">
            {diff.beforeChars} → {diff.afterChars} 字（
            <strong
              className={
                overLimit
                  ? "text-negative"
                  : diff.charDelta === 0
                    ? "text-muted"
                    : "text-ink"
              }
            >
              {diff.charDelta > 0 ? `+${diff.charDelta}` : diff.charDelta} 字
              {overLimit ? " · 超限" : ""}
            </strong>
            ）
          </span>
          <span className="text-positive">+{diff.insertedChars}</span>
          <span className="text-negative">-{diff.deletedChars}</span>
        </div>
      </div>

      <p className="whitespace-pre-wrap rounded-control border border-line bg-surface-2 p-3 text-[13.5px] leading-7 text-ink">
        {diff.segments.map((seg, idx) => {
          if (seg.kind === "equal") {
            return <span key={idx}>{seg.text}</span>;
          }
          if (seg.kind === "insert") {
            return (
              <ins
                key={idx}
                className={cn(
                  "rounded-control bg-positive/20 px-0.5 text-positive no-underline",
                )}
              >
                {seg.text}
              </ins>
            );
          }
          return (
            <del
              key={idx}
              className="rounded-control bg-negative/15 px-0.5 text-negative/85 line-through"
            >
              {seg.text}
            </del>
          );
        })}
      </p>
    </section>
  );
}
