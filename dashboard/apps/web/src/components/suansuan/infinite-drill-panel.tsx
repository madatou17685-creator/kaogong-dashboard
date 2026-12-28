"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Play } from "lucide-react";
import {
  INFINITE_DRILL_KINDS,
  INFINITE_DRILL_LABELS,
  INFINITE_DRILL_SHORT_DESCS,
  infiniteDrillHref,
  type InfiniteDrillKind,
  type InfiniteDrillSelection,
  type SuansuanPracticeMode,
} from "@kg/suansuan";
import { cn } from "@/lib/cn";

export function InfiniteDrillPanel({
  wrongByKind = {},
}: {
  wrongByKind?: Partial<Record<InfiniteDrillKind, number>>;
} = {}) {
  const router = useRouter();
  const [selection, setSelection] = useState<InfiniteDrillSelection>("div_to_mul");
  const [count, setCount] = useState<10 | 20>(10);
  const [practiceMode, setPracticeMode] =
    useState<SuansuanPracticeMode>("practice");

  const startSet = () => {
    const seed = `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    router.push(
      infiniteDrillHref({
        mode: "practice",
        kind: selection,
        count,
        practiceMode,
        seed,
      }),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["mixed", ...INFINITE_DRILL_KINDS] as const).map((kind) => {
          const wrongCount = kind === "mixed" ? 0 : (wrongByKind[kind] ?? 0);
          return (
            <button
              key={kind}
              type="button"
              onClick={() => setSelection(kind)}
              aria-pressed={selection === kind}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selection === kind
                  ? "border-accent bg-accent-soft font-semibold text-accent"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <span>{INFINITE_DRILL_LABELS[kind]}</span>
              {wrongCount > 0 ? (
                <span className="rounded-full bg-negative-soft px-1.5 py-0.5 text-2xs num font-medium text-negative">
                  错{wrongCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="rounded-control border border-line bg-surface-2 px-3 py-2 text-xs leading-5 text-muted">
        {INFINITE_DRILL_SHORT_DESCS[selection]}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <div className="flex items-center gap-1.5">
            <span>题量：</span>
            {([10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCount(n)}
                aria-pressed={count === n}
                className={cn(
                  "min-h-9 rounded-control border px-2.5 py-1 num focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  count === n
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {n} 题
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span>模式：</span>
            {(
              [
                ["practice", "练习"],
                ["timed", "计时"],
              ] as const
            ).map(([mode, text]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPracticeMode(mode)}
                aria-pressed={practiceMode === mode}
                className={cn(
                  "min-h-9 rounded-control border px-2.5 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  practiceMode === mode
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={startSet}
          className="riso-pill inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Play className="size-3.5" aria-hidden />
          进入专练
          <ArrowRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
