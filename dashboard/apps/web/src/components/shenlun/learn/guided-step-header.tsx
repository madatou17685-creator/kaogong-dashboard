"use client";

import Link from "next/link";
import { BookOpen, CheckCircle2, PanelLeftOpen } from "lucide-react";
import { cn } from "@/lib/cn";

export function GuidedStepHeader({
  lessonSlug,
  paperId,
  questionId,
  year,
  provinceDisplay,
  title,
  focusNote,
  kind,
  step,
  completed,
  wideMaterialOpen,
  onExpandMaterial,
  onSelectStep,
}: {
  lessonSlug: string;
  paperId: string;
  questionId: string;
  year: number;
  provinceDisplay: string;
  title: string;
  focusNote: string;
  kind: "small" | "essay";
  step: 1 | 2 | 3;
  completed: boolean;
  wideMaterialOpen: boolean;
  onExpandMaterial: () => void;
  onSelectStep: (next: 1 | 2 | 3) => void;
}) {
  const stepTabs =
    kind === "small"
      ? ([
          [1, "① 审题定边界"],
          [2, "② 原文划线找点"],
          [3, "③ 成稿与三层反馈"],
        ] as const)
      : ([
          [1, "① 审题与立意提纲"],
          [2, "② 写稿与三层反馈"],
        ] as const);

  return (
    <section className="riso-sheet space-y-2.5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="shrink-0 rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            新题带练
          </span>
          <span className="num shrink-0 font-mono text-xs font-semibold text-mark">
            {year} {provinceDisplay}
          </span>
          <h2 className="min-w-0 truncate font-display text-sm font-bold text-ink sm:text-base">
            {title}
          </h2>
          {completed ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-positive/15 px-2 py-0.5 text-2xs font-bold text-positive">
              <CheckCircle2 className="size-3" aria-hidden />
              已过关
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {!wideMaterialOpen ? (
            <button
              type="button"
              onClick={onExpandMaterial}
              className="riso-pill tap-compact hidden items-center gap-1 bg-riso-mint px-2.5 py-1 text-xs font-bold text-riso-ink hover:bg-riso-butter @[800px]/guided:inline-flex"
            >
              <PanelLeftOpen className="size-3.5" aria-hidden />
              展开材料
            </button>
          ) : null}
          <Link
            href={`/shenlun/q/${paperId}/${questionId}?returnTo=${encodeURIComponent(`/shenlun/learn/${lessonSlug}?tab=practice`)}`}
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
          >
            <BookOpen className="size-3" aria-hidden />
            独立考场
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-2.5">
        <div
          role="tablist"
          aria-label="例题带练步骤"
          className={cn(
            "grid w-full gap-1.5 sm:flex sm:w-auto sm:flex-wrap",
            kind === "small" ? "grid-cols-1" : "grid-cols-2",
          )}
        >
          {stepTabs.map(([num, label]) => {
            const active = step === num;
            const passed = step > num;
            return (
              <button
                key={num}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectStep(num)}
                className={cn(
                  "tap-compact whitespace-nowrap rounded-control border px-3 py-1.5 text-xs transition-colors",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : passed
                      ? "border-positive/35 bg-positive/8 font-medium text-ink"
                      : "border-transparent bg-surface-2/70 font-medium text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="min-w-0 flex-1 text-xs leading-5 text-muted @[1050px]/guided:text-right">
          {focusNote}
        </p>
      </div>
    </section>
  );
}
