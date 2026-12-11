"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import type { MethodMicroPracticeBlock } from "@kg/tutorial/shenlun-method";
import { cn } from "@/lib/cn";

export function MicroPracticeCard({
  block,
  initialChoice,
  initialCorrect,
  onSubmitAnswer,
}: {
  block: MethodMicroPracticeBlock;
  initialChoice?: string | null;
  initialCorrect?: boolean | null;
  onSubmitAnswer: (
    blockId: string,
    choice: string,
    correct: boolean,
  ) => void;
}) {
  const [selected, setSelected] = useState<string[]>(() =>
    initialChoice ? initialChoice.split(",").filter(Boolean) : [],
  );
  const [submitted, setSubmitted] = useState<boolean>(Boolean(initialChoice));
  const [isCorrect, setIsCorrect] = useState<boolean>(Boolean(initialCorrect));

  const toggleOption = (key: string) => {
    if (submitted) return;
    if (block.mode === "single") {
      setSelected([key]);
    } else {
      setSelected((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key].sort(),
      );
    }
  };

  const handleSubmit = () => {
    if (selected.length === 0) return;
    const normalizedSel = [...selected].sort().join(",");
    const normalizedAns = [...block.answers].sort().join(",");
    const correct = normalizedSel === normalizedAns;
    setSubmitted(true);
    setIsCorrect(correct);
    onSubmitAnswer(block.id, normalizedSel, correct);
  };

  const handleReset = () => {
    setSelected([]);
    setSubmitted(false);
    setIsCorrect(false);
  };

  return (
    <section
      data-method-block="micro-practice"
      className="rounded-card border border-line bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded-control border border-accent/40 bg-accent/10 px-1.5 py-0.5 font-mono text-2xs font-medium text-accent">
            微判别 · {block.badge}
          </span>
          <span className="text-2xs text-subtle">
            {block.mode === "multiple" ? "多选题" : "单选题"}
          </span>
        </div>
        {submitted && (
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 text-2xs font-semibold",
                isCorrect ? "text-positive" : "text-negative",
              )}
            >
              {isCorrect ? (
                <>
                  <CheckCircle2 className="size-3.5" />
                  判断准确
                </>
              ) : (
                <>
                  <XCircle className="size-3.5" />
                  再核对一下（答案：{block.answers.join(" / ")}）
                </>
              )}
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-0.5 text-2xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              <RotateCcw className="size-3" />
              重选
            </button>
          </div>
        )}
      </div>

      <div className="space-y-3 px-4 py-3.5">
        <h3 className="text-sm font-semibold text-ink">{block.title}</h3>
        {block.context && (
          <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-xs leading-6 text-muted">
            {block.context}
          </div>
        )}
        <p className="text-xs font-medium text-ink">{block.stem}</p>

        <div className="space-y-2">
          {block.options.map((opt) => {
            const picked = selected.includes(opt.key);
            const rightOpt = block.answers.includes(opt.key);
            const optClass = !submitted
              ? picked
                ? "border-mark/60 bg-mark/10 text-ink"
                : "border-line bg-surface hover:bg-surface-2/50 text-ink"
              : rightOpt
                ? "border-positive/50 bg-positive/10 text-ink"
                : picked
                  ? "border-negative/50 bg-negative/10 text-ink"
                  : "border-line bg-surface-2/30 text-muted";

            return (
              <button
                key={opt.key}
                type="button"
                disabled={submitted}
                onClick={() => toggleOption(opt.key)}
                className={cn(
                  "flex w-full flex-col gap-1 rounded-control border px-3 py-2.5 text-left text-xs transition-colors",
                  optClass,
                )}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-control border font-mono text-2xs font-semibold",
                      picked
                        ? "border-mark/60 bg-mark/20 text-mark"
                        : "border-line bg-surface-2 text-subtle",
                    )}
                  >
                    {opt.key}
                  </span>
                  <span className="leading-5">{opt.text}</span>
                </div>
                {submitted && (
                  <p className="pl-7 text-[11px] leading-5 text-muted">
                    {opt.explanation}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {!submitted ? (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={selected.length === 0}
              onClick={handleSubmit}
              className="rounded-control border border-accent/50 bg-accent/15 px-3.5 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              核对判断
            </button>
          </div>
        ) : (
          <div className="rounded-control border border-line bg-surface-2/40 px-3 py-2 text-xs leading-5 text-ink">
            <span className="font-semibold text-mark">实战结论：</span>
            {block.takeaway}
          </div>
        )}
      </div>
    </section>
  );
}
