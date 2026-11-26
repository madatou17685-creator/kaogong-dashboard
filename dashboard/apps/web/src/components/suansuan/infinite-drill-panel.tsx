"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  INFINITE_DRILL_KINDS,
  INFINITE_DRILL_LABELS,
  generateInfiniteDrillSet,
  gradeInfiniteAnswer,
  type InfiniteDrillQuestion,
  type InfiniteDrillSelection,
  type InfiniteGradeResult,
} from "@kg/suansuan";
import { ScratchPad, type ScratchStroke } from "./scratch-pad";
import { cn } from "@/lib/cn";

export function InfiniteDrillPanel({
  onRunSynced,
}: {
  onRunSynced?: () => void;
} = {}) {
  const [selection, setSelection] = useState<InfiniteDrillSelection>("mixed");
  const [count, setCount] = useState<10 | 20>(10);
  const [questions, setQuestions] = useState<InfiniteDrillQuestion[]>([]);
  const [cursor, setCursor] = useState(0);
  const [input, setInput] = useState("");
  const [grade, setGrade] = useState<InfiniteGradeResult | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratchStrokes, setScratchStrokes] = useState<ScratchStroke[]>([]);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const [syncError, setSyncError] = useState<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const syncedRef = useRef<boolean>(false);
  const runIdRef = useRef<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const active = questions.length > 0 && !finished;
  const current = questions[cursor];

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, 250);
    return () => window.clearInterval(timer);
  }, [active]);

  const startSet = () => {
    const list = generateInfiniteDrillSet(selection, count, Date.now());
    setQuestions(list);
    setCursor(0);
    setInput("");
    setGrade(null);
    setCorrectCount(0);
    setAnsweredCount(0);
    setFinished(false);
    setElapsedMs(0);
    setScratchStrokes([]);
    setSyncStatus("idle");
    setSyncError(null);
    startedAtRef.current = Date.now();
    syncedRef.current = false;
    runIdRef.current = `ss-inf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const toggleSign = () => {
    setInput((prev) =>
      prev.startsWith("-") ? prev.slice(1) : `-${prev}`,
    );
    inputRef.current?.focus();
  };

  const postSyncRun = async (
    finalAnswered: number,
    finalCorrect: number,
    activeMs: number,
  ) => {
    setSyncStatus("syncing");
    setSyncError(null);
    try {
      const body = JSON.stringify({
        action: "suansuan-run",
        run: {
          id: runIdRef.current,
          mode: "infinite",
          practiceMode: "practice",
          label: `资料高频无限练 · ${INFINITE_DRILL_LABELS[selection]}`,
          itemCount: questions.length,
          answeredCount: finalAnswered,
          correctCount: finalCorrect,
          activeMs,
          at: Date.now(),
        },
      });
      const res = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(errJson?.error ?? `HTTP ${res.status}`);
      }
      setSyncStatus("synced");
      onRunSynced?.();
    } catch (error) {
      setSyncStatus("error");
      setSyncError(
        error instanceof Error ? error.message : "同步 learning.db 失败",
      );
    }
  };

  const syncRun = (finalAnswered: number, finalCorrect: number) => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    const activeMs = Math.max(1000, Date.now() - startedAtRef.current);
    setElapsedMs(activeMs);
    void postSyncRun(finalAnswered, finalCorrect, activeMs);
  };

  const handleSubmit = () => {
    if (!current || grade !== null) return;
    const result = gradeInfiniteAnswer(current, input);
    if (result.parsed === null) {
      setGrade(result);
      return;
    }
    const nextAnswered = answeredCount + 1;
    const nextCorrect = correctCount + (result.correct ? 1 : 0);
    setAnsweredCount(nextAnswered);
    setCorrectCount(nextCorrect);
    setGrade(result);
  };

  const handleNext = () => {
    if (cursor + 1 >= questions.length) {
      setFinished(true);
      syncRun(answeredCount, correctCount);
      return;
    }
    setCursor((c) => c + 1);
    setInput("");
    setGrade(null);
    setScratchStrokes([]);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  if (questions.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["mixed", ...INFINITE_DRILL_KINDS] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setSelection(kind)}
              aria-pressed={selection === kind}
              className={cn(
                "rounded-control border px-3 py-1.5 text-xs transition-colors",
                selection === kind
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {INFINITE_DRILL_LABELS[kind]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>每组题数：</span>
            {([10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCount(n)}
                className={cn(
                  "rounded-control border px-2.5 py-1 num",
                  count === n
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {n} 题
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={startSet}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong"
          >
            <Play className="size-3.5" aria-hidden />
            开始随机生成并练笔
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const pct =
      questions.length > 0
        ? Math.round((correctCount / questions.length) * 100)
        : 0;
    return (
      <div className="space-y-3 rounded-control border border-line bg-surface-2/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-ink">
              本组完成 · {correctCount}/{questions.length}（{pct}%）
            </p>
            <p className="mt-0.5 text-2xs num text-muted">
              用时 {(elapsedMs / 1000).toFixed(1)}s · 均题{" "}
              {(elapsedMs / 1000 / Math.max(1, questions.length)).toFixed(1)}s ·{" "}
              {syncStatus === "synced" ? (
                <span className="text-positive">已同步 learning.db</span>
              ) : syncStatus === "error" ? (
                <span className="text-negative">
                  同步失败（{syncError ?? "请重试"}）
                </span>
              ) : (
                <span>正在同步 learning.db…</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {syncStatus === "error" ? (
              <button
                type="button"
                onClick={() => void postSyncRun(answeredCount, correctCount, elapsedMs)}
                className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-negative-soft px-3 py-1.5 text-xs font-medium text-negative hover:opacity-90"
              >
                重试同步
              </button>
            ) : null}
            <button
              type="button"
              onClick={startSet}
              className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
            >
              <Sparkles className="size-3.5" aria-hidden />
              再来一组新题
            </button>
            <button
              type="button"
              onClick={() => setQuestions([])}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-muted hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              重选题型
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="space-y-4 rounded-control border border-line bg-surface-2/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
        <span className="font-medium text-accent">{current.title}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScratchOpen((open) => !open)}
            aria-pressed={scratchOpen}
            className={cn(
              "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-2xs transition-colors",
              scratchOpen
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            <PenTool className="size-3" aria-hidden />
            草稿
          </button>
          <span className="num">
            第 {cursor + 1}/{questions.length} 题 · 对 {correctCount}/{answeredCount} ·{" "}
            {(elapsedMs / 1000).toFixed(1)}s
          </span>
        </div>
      </div>

      <ScratchPad
        open={scratchOpen}
        strokes={scratchStrokes}
        onStrokesChange={setScratchStrokes}
        onClose={() => setScratchOpen(false)}
        label={current.prompt}
      >
        <p className="text-lg font-medium num text-ink">{current.prompt}</p>
        <p className="mt-1.5 font-sans text-xs font-normal text-muted">
          {current.subHint}
        </p>
      </ScratchPad>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (grade && grade.parsed !== null) {
            handleNext();
          } else {
            handleSubmit();
          }
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleSign}
          disabled={grade !== null && grade.parsed !== null}
          title="切换正负号（±）"
          className="inline-flex h-10 w-10 items-center justify-center rounded-control border border-line bg-surface text-sm font-medium text-muted hover:text-ink disabled:opacity-50"
        >
          ±
        </button>
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={input}
          disabled={grade !== null && grade.parsed !== null}
          onChange={(e) => {
            setInput(e.target.value);
            if (grade && grade.parsed === null) setGrade(null);
          }}
          placeholder={
            current.unit ? `输入数值（单位 ${current.unit}）` : "输入估算结果"
          }
          className="h-10 min-w-[160px] flex-1 rounded-control border border-line bg-canvas px-3 text-sm num text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        />
        {current.unit ? (
          <span className="text-xs text-muted">{current.unit}</span>
        ) : null}

        {grade && grade.parsed !== null ? (
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-control bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-strong"
          >
            {cursor + 1 >= questions.length ? "完成并查看汇总" : "下一题 →"}
          </button>
        ) : (
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-control bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-strong"
          >
            判定
          </button>
        )}
        <button
          type="button"
          onClick={() => setQuestions([])}
          className="inline-flex h-10 items-center rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink"
        >
          结束
        </button>
      </form>

      {grade ? (
        <div
          className={cn(
            "rounded-control border p-3 text-xs",
            grade.parsed === null
              ? "border-warning/40 bg-warning-soft text-warning"
              : grade.correct
                ? "border-positive/35 bg-positive-soft text-positive"
                : "border-negative/35 bg-negative-soft text-negative",
          )}
        >
          <p className="flex items-center gap-1.5 font-medium">
            {grade.parsed !== null ? (
              grade.correct ? (
                <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              ) : (
                <XCircle className="size-4 shrink-0" aria-hidden />
              )
            ) : null}
            {grade.detail}
          </p>
          {grade.parsed !== null ? (
            <p className="mt-1 leading-5 text-ink/90">{grade.explanation}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
