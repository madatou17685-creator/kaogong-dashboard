"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  MapPin,
  Sparkles,
  Target,
} from "lucide-react";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAttemptRecord,
  ShenlunReviewRecord,
} from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { cn } from "@/lib/cn";

export function RevisionWorkbenchBar({
  question,
  baseAttempt,
  baseReviews,
  baseAiFeedback,
  currentCharCount,
  currentGridCells,
  wordLimitMax,
  onLocateParagraph,
}: {
  question: ShenlunUnifiedQuestionProjection;
  baseAttempt: ShenlunAttemptRecord;
  baseReviews: readonly ShenlunReviewRecord[];
  baseAiFeedback: ShenlunAiFeedbackRecord | null;
  currentCharCount: number;
  currentGridCells: number;
  wordLimitMax: number | null;
  onLocateParagraph: (paragraphId: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const weakItems = useMemo(() => {
    const weakSet = new Set(
      baseReviews
        .filter(
          (r) =>
            r.status === "missed" ||
            r.status === "partial" ||
            r.status === "needs-work",
        )
        .map((r) => r.itemId),
    );
    if (question.isEssay) {
      return question.essayCriteria
        .filter((c) => weakSet.has(c.criterionId))
        .map((c) => ({
          id: c.criterionId,
          label: c.label,
          paragraphId: null as string | null,
        }));
    }
    return question.points
      .filter((p) => weakSet.has(p.pointId))
      .map((p) => ({
        id: p.pointId,
        label: p.label,
        paragraphId: p.materialEvidence[0]?.paragraphId ?? null,
      }));
  }, [baseReviews, question.essayCriteria, question.isEssay, question.points]);

  const topActions = baseAiFeedback?.topActions.slice(0, 3) ?? [];
  const charDelta = currentCharCount - baseAttempt.charCount;
  const baseCells = baseAttempt.gridCells || baseAttempt.charCount;
  const cellDelta = currentGridCells - baseCells;
  const limit = wordLimitMax && wordLimitMax > 0 ? wordLimitMax : null;
  const baseOver = limit !== null && baseCells > limit;
  const curOver = limit !== null && currentGridCells > limit;

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <section
      data-shenlun-revision-workbench
      aria-label="红笔二稿靶向三联精修工作台"
      className="riso-card-sm sticky top-0 z-10 border-2 border-line-strong bg-today-surface p-2.5 text-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-bold text-riso-ink">
            <Target className="size-3" aria-hidden />
            红笔二稿三联工作台
          </span>
          <span className="num font-mono text-ink">
            漏点 {weakItems.length} 项 · AI 指令 {topActions.length} 条 · 较一稿{" "}
            <strong
              className={cn(
                cellDelta < 0
                  ? "text-positive"
                  : cellDelta > 0
                    ? "text-warning"
                    : "text-muted",
              )}
            >
              {charDelta >= 0 ? `+${charDelta}` : charDelta}字 /{" "}
              {cellDelta >= 0 ? `+${cellDelta}` : cellDelta}格
            </strong>
          </span>
          {limit !== null ? (
            <span
              className={cn(
                "num rounded-full px-2 py-0.5 font-semibold",
                curOver
                  ? "bg-negative/15 text-negative"
                  : baseOver
                    ? "bg-positive/15 text-positive"
                    : "bg-surface-2 text-muted",
              )}
            >
              {curOver
                ? `仍超红线 +${currentGridCells - limit} 格`
                : baseOver
                  ? `已压回 ${limit} 格内`
                  : `稳守 ${limit} 格内`}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="riso-tool tap-compact inline-flex items-center gap-0.5 px-2 py-0.5 text-2xs text-ink hover:bg-surface"
        >
          {expanded ? (
            <ChevronDown className="size-3" aria-hidden />
          ) : (
            <ChevronRight className="size-3" aria-hidden />
          )}
          {expanded ? "折叠" : "展开"}
        </button>
      </div>

      {expanded ? (
        <div className="mt-2.5 grid gap-2 border-t border-line pt-2.5 md:grid-cols-3">
          {/* 联 1：一稿漏点 + 原文跳链 */}
          <div className="space-y-1.5 rounded-control border border-line bg-surface p-2">
            <p className="font-bold text-ink">
              ① 一稿漏点（{checkedIds.length}/{weakItems.length} 已勾补齐）
            </p>
            {weakItems.length === 0 ? (
              <p className="text-subtle">一稿未标出漏点，重点打磨压字与规范表达。</p>
            ) : (
              <ul className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                {weakItems.map((it) => {
                  const done = checkedIds.includes(it.id);
                  return (
                    <li
                      key={it.id}
                      className="flex items-start justify-between gap-1.5"
                    >
                      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5">
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => toggleChecked(it.id)}
                          className="mt-0.5 shrink-0 accent-positive"
                        />
                        <span
                          className={cn(
                            "leading-4",
                            done ? "text-subtle line-through" : "text-ink",
                          )}
                        >
                          {it.label}
                        </span>
                      </label>
                      {it.paragraphId ? (
                        <button
                          type="button"
                          onClick={() => onLocateParagraph(it.paragraphId!)}
                          className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-accent hover:underline"
                        >
                          <MapPin className="size-3" aria-hidden />
                          原文
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 联 2：外部 AI Top 3 指令 */}
          <div className="space-y-1.5 rounded-control border border-line bg-surface p-2">
            <p className="inline-flex items-center gap-1 font-bold text-ink">
              <Sparkles className="size-3 text-mark" aria-hidden />
              ② 外部 AI Top 3 修改指令
            </p>
            {topActions.length > 0 ? (
              <ol className="list-decimal space-y-1 pl-4 leading-4 text-ink">
                {topActions.map((act, idx) => (
                  <li key={`${idx}-${act}`}>{act}</li>
                ))}
              </ol>
            ) : (
              <p className="leading-4 text-subtle">
                暂未粘贴一稿外部 AI 反馈；回到复盘页粘贴即可自动钉住 Top 3 改稿指令。
              </p>
            )}
          </div>

          {/* 联 3：与一稿实时字数/格数差 */}
          <div className="space-y-1.5 rounded-control border border-line bg-surface p-2">
            <p className="font-bold text-ink">③ 与一稿实时字/格差</p>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded bg-surface-2/70 px-2 py-1 text-center">
                <p className="text-[10px] text-subtle">净字数差</p>
                <p className="num font-mono text-xs font-bold text-ink">
                  {charDelta >= 0 ? `+${charDelta}` : charDelta} 字
                </p>
                <p className="num text-[10px] text-subtle">
                  {baseAttempt.charCount} → {currentCharCount}
                </p>
              </div>
              <div className="rounded bg-surface-2/70 px-2 py-1 text-center">
                <p className="text-[10px] text-subtle">物理格差</p>
                <p
                  className={cn(
                    "num font-mono text-xs font-bold",
                    cellDelta < 0
                      ? "text-positive"
                      : cellDelta > 0
                        ? "text-warning"
                        : "text-ink",
                  )}
                >
                  {cellDelta >= 0 ? `+${cellDelta}` : cellDelta} 格
                </p>
                <p className="num text-[10px] text-subtle">
                  {baseCells} → {currentGridCells}
                </p>
              </div>
            </div>
            {limit !== null ? (
              <p className="num text-[11px] text-muted">
                红线目标：≤ {limit} 格（当前{curOver ? `超 ${currentGridCells - limit}` : `余 ${limit - currentGridCells}`} 格）
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
