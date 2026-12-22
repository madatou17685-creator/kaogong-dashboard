"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { ArrowRight, Check, RotateCcw, Sparkles, X } from "lucide-react";
import type { RawRichParagraph, RawStepDrillBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraphs, RichText } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

interface StepDrillState {
  cursor: number;
  answers: Record<string, string>;
}

const EMPTY_STEP_DRILL_STATE: StepDrillState = { cursor: 0, answers: {} };
const stepDrillCache = new Map<string, { raw: string | null; parsed: StepDrillState }>();
const stepDrillListeners = new Map<string, Set<() => void>>();

function subscribeStepDrill(key: string, listener: () => void): () => void {
  let set = stepDrillListeners.get(key);
  if (!set) {
    set = new Set();
    stepDrillListeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

function readStepDrillState(key: string): StepDrillState {
  if (typeof window === "undefined") return EMPTY_STEP_DRILL_STATE;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(key);
  } catch {
    return stepDrillCache.get(key)?.parsed ?? EMPTY_STEP_DRILL_STATE;
  }
  const cached = stepDrillCache.get(key);
  if (cached && cached.raw === raw) return cached.parsed;
  if (!raw) {
    stepDrillCache.set(key, { raw: null, parsed: EMPTY_STEP_DRILL_STATE });
    return EMPTY_STEP_DRILL_STATE;
  }
  try {
    const parsed = JSON.parse(raw) as { cursor?: unknown; answers?: unknown };
    const answers: Record<string, string> = {};
    if (
      parsed &&
      typeof parsed.answers === "object" &&
      parsed.answers !== null &&
      !Array.isArray(parsed.answers)
    ) {
      for (const [k, v] of Object.entries(parsed.answers)) {
        if (typeof v === "string") answers[k] = v;
      }
    }
    const cursor =
      typeof parsed.cursor === "number" && Number.isInteger(parsed.cursor) && parsed.cursor >= 0
        ? parsed.cursor
        : 0;
    const state: StepDrillState = { cursor, answers };
    stepDrillCache.set(key, { raw, parsed: state });
    return state;
  } catch {
    stepDrillCache.set(key, { raw, parsed: EMPTY_STEP_DRILL_STATE });
    return EMPTY_STEP_DRILL_STATE;
  }
}

function writeStepDrillState(key: string, next: StepDrillState): void {
  const isEmpty = next.cursor === 0 && Object.keys(next.answers).length === 0;
  const raw = isEmpty ? null : JSON.stringify(next);
  stepDrillCache.set(key, { raw, parsed: isEmpty ? EMPTY_STEP_DRILL_STATE : next });
  if (typeof window !== "undefined") {
    try {
      if (raw === null) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, raw);
    } catch {
      // 隐私模式写满时仍保持内存态可用
    }
  }
  const listeners = stepDrillListeners.get(key);
  if (listeners) {
    for (const listener of listeners) listener();
  }
}

function StepText({
  value,
  className,
}: {
  value: string | RawRichParagraph;
  className?: string;
}) {
  if (typeof value === "string") {
    return <span className={className}>{value}</span>;
  }
  return (
    <span className={cn("leading-[1.75]", className)}>
      <RichText tokens={value} />
    </span>
  );
}

/**
 * 随堂分步过关微练（StepDrillBlock）
 *
 * 用于「学方法」正文内的交互排雷/阈值快判，逐关作答后解锁下一关，不写入正式盲测错题统计。
 */
export function StepDrillBlock({ block }: { block: RawStepDrillBlock }) {
  const steps = useMemo(() => block.steps ?? [], [block.steps]);
  const storageKey = `kg:step-drill:v1:${block.id}`;
  const subscribe = useCallback(
    (listener: () => void) => subscribeStepDrill(storageKey, listener),
    [storageKey],
  );
  const getSnapshot = useCallback(
    () => readStepDrillState(storageKey),
    [storageKey],
  );
  const state = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => EMPTY_STEP_DRILL_STATE,
  );
  const cursor = state.cursor;
  const answers = state.answers;

  const setCursor = useCallback(
    (nextCursor: number) => {
      const cur = readStepDrillState(storageKey);
      writeStepDrillState(storageKey, { ...cur, cursor: nextCursor });
    },
    [storageKey],
  );

  if (steps.length === 0) return null;

  const safeCursor = Math.min(cursor, steps.length - 1);
  const currentStep = steps[safeCursor]!;
  const chosen = answers[currentStep.id];
  const answered = chosen !== undefined;
  const isCorrect = answered && chosen === currentStep.answer;

  const answeredCount = steps.filter((s) => answers[s.id] !== undefined).length;
  const correctCount = steps.filter((s) => answers[s.id] === s.answer).length;
  const allDone = answeredCount === steps.length;

  const maxUnlocked = Math.min(
    steps.length - 1,
    steps.findIndex((s) => answers[s.id] === undefined) === -1
      ? steps.length - 1
      : steps.findIndex((s) => answers[s.id] === undefined),
  );

  const pickOption = (key: string) => {
    if (answered) return;
    const cur = readStepDrillState(storageKey);
    writeStepDrillState(storageKey, {
      ...cur,
      answers: { ...cur.answers, [currentStep.id]: key },
    });
  };

  const resetAll = () => {
    writeStepDrillState(storageKey, EMPTY_STEP_DRILL_STATE);
  };

  return (
    <section
      data-step-drill={block.id}
      className="riso-sheet space-y-3 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded-[4px] border border-accent/35 bg-accent-soft px-1.5 py-0.5 font-mono text-2xs font-medium text-accent">
            随堂微练
          </span>
          {block.title ? <BlockHeading>{block.title}</BlockHeading> : null}
        </div>
        <div className="flex items-center gap-2 text-2xs text-muted font-mono num">
          <span>
            进度 {answeredCount}/{steps.length}
          </span>
          {answeredCount > 0 ? (
            <span className="text-positive">正确 {correctCount}</span>
          ) : null}
          {answeredCount > 0 ? (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-0.5 text-muted hover:text-ink"
            >
              <RotateCcw className="size-3" strokeWidth={1.5} aria-hidden />
              重练
            </button>
          ) : null}
        </div>
      </div>

      {block.intro && block.intro.length > 0 ? (
        <RichParagraphs paragraphs={block.intro} compact />
      ) : null}

      {/* 关卡切换指示条 */}
      {steps.length > 1 ? (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="微练关卡">
          {steps.map((s, idx) => {
            const pick = answers[s.id];
            const done = pick !== undefined;
            const ok = done && pick === s.answer;
            const isCur = idx === safeCursor;
            const locked = idx > maxUnlocked && !done;

            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={isCur}
                disabled={locked}
                onClick={() => setCursor(idx)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-control border px-2 py-1 font-mono text-2xs num transition-colors disabled:opacity-45",
                  isCur
                    ? "border-mark bg-mark font-semibold text-mark-ink"
                    : done
                      ? ok
                        ? "border-positive/40 bg-positive-soft text-positive"
                        : "border-negative/40 bg-negative-soft text-negative"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                <span>第 {idx + 1} 关</span>
                {done ? (
                  ok ? (
                    <Check className="size-3" strokeWidth={2} aria-hidden />
                  ) : (
                    <X className="size-3" strokeWidth={2} aria-hidden />
                  )
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 当前关题干与选项 */}
      <div className="rounded-control border border-line bg-canvas/70 p-3.5 space-y-3">
        <div className="text-sm font-medium leading-6 text-ink whitespace-pre-line">
          <StepText value={currentStep.prompt} />
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {currentStep.options.map((opt) => {
            const isRight = opt.key === currentStep.answer;
            const isPicked = opt.key === chosen;

            return (
              <button
                key={opt.key}
                type="button"
                disabled={answered}
                onClick={() => pickOption(opt.key)}
                className={cn(
                  "tap-control flex items-start gap-2 rounded-control border px-3 py-2 text-left text-xs leading-5 transition-colors",
                  !answered
                    ? "border-line bg-surface text-ink hover:border-accent/60 hover:bg-accent-soft/40"
                    : isRight
                      ? "border-positive/50 bg-positive-soft text-positive"
                      : isPicked
                        ? "border-negative/50 bg-negative-soft text-negative"
                        : "border-line bg-surface/60 text-muted opacity-70",
                )}
              >
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] border border-current/25 font-mono text-[11px] font-semibold">
                  {opt.key}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-ink">
                    <StepText value={opt.text} />
                  </span>
                  {answered && opt.note ? (
                    <span className="block text-2xs text-muted">
                      <StepText value={opt.note} />
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {answered ? (
          <div
            className={cn(
              "rounded-control border px-3 py-2.5 text-xs leading-5 space-y-1.5",
              isCorrect
                ? "border-positive/35 bg-positive-soft/70 text-ink"
                : "border-negative/35 bg-negative-soft/70 text-ink",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "font-semibold",
                  isCorrect ? "text-positive" : "text-negative",
                )}
              >
                {isCorrect
                  ? `回答正确（${currentStep.answer}）`
                  : `选了 ${chosen}，正确答案是 ${currentStep.answer}`}
              </span>

              {safeCursor < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCursor(safeCursor + 1)}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  下一关
                  <ArrowRight className="size-3" strokeWidth={1.5} aria-hidden />
                </button>
              ) : null}
            </div>

            {currentStep.explanation && currentStep.explanation.length > 0 ? (
              <RichParagraphs paragraphs={currentStep.explanation} compact />
            ) : null}
          </div>
        ) : null}
      </div>

      {allDone && block.summary && block.summary.length > 0 ? (
        <div className="rounded-control border border-positive/35 bg-positive-soft/60 px-3.5 py-2.5 text-xs leading-5 text-ink space-y-1">
          <p className="inline-flex items-center gap-1 font-semibold text-positive">
            <Sparkles className="size-3.5" strokeWidth={1.5} aria-hidden />
            通关复盘（{correctCount}/{steps.length}）
          </p>
          <RichParagraphs paragraphs={block.summary} compact />
        </div>
      ) : null}
    </section>
  );
}
