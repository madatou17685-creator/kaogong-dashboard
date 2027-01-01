"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Keyboard,
  Menu,
  MinusCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  SkipForward,
  XCircle,
} from "lucide-react";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  SUANSUAN_TYPE_LABELS,
  gradeSuansuanAnswer,
  suansuanConfigLabel,
  suansuanDrillHref,
  suansuanRubricFor,
  suansuanStepDemo,
  suansuanTutorialLinkForType,
  type SuansuanDraft,
  type SuansuanSession,
} from "@kg/suansuan";
import { QuestionCard } from "@/components/suansuan/question-card";
import { type ScratchStroke } from "@/components/suansuan/scratch-pad";
import {
  SuansuanSummary,
  type SuansuanItemResult,
} from "@/components/suansuan/suansuan-summary";
import {
  SuansuanSaveBadge,
  SuansuanStorageErrorBanner,
} from "@/components/suansuan/storage-status";
import { useSuansuanStorage } from "@/components/suansuan/use-suansuan-storage";
import {
  buildSession,
  createDraft,
  createSeed,
  questionSourceText,
  type FeedbackState,
  type Phase,
  type SuansuanDrillProps,
} from "@/components/suansuan/suansuan-drill-helpers";
import {
  SuansuanElapsedClock,
  SuansuanRubricTable,
} from "@/components/suansuan/suansuan-drill-chrome";
import { TouchNumpad } from "@/components/suansuan/touch-numpad";
import {
  HotkeyHelpButton,
  type HotkeyHelpItem,
} from "@/components/workbench/hotkey-help-button";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";

export type { SuansuanDrillProps };

const SUANSUAN_DRILL_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["Enter"], label: "提交判定 / 反馈后下一题", hint: "假设分配中 A 填完按 Enter 自动跳到 X" },
  { keys: ["←", "→"], label: "比较题选 < / >；反馈态按 → 进下一题" },
  { keys: ["P"], label: "开关题上手写草稿" },
  { keys: ["Space", "Esc"], label: "暂停 / 继续计时", hint: "输入框内自动让出，不干扰输入" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

interface SuansuanDrillResumeSnapshot {
  v: 1;
  phase: "answering" | "feedback" | "paused";
  pausedFrom: "answering" | "feedback";
  index: number;
  draft: SuansuanDraft;
  feedback: FeedbackState | null;
  results: SuansuanItemResult[];
  activeMs: number;
  questionActiveMs: number;
  sessionId: string;
  savedAt: number;
}

function buildSuansuanResumeKey(config: SuansuanDrillProps["config"]): string {
  return `kg:suansuan:drill:v1:${config.mode}:${config.practiceMode}:${config.cohort}:${config.assignment ?? ""}:${config.type ?? ""}:${config.count}:${config.seed ?? ""}:${config.ids?.join(",") ?? ""}`;
}

function readSuansuanResume(key: string): SuansuanDrillResumeSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SuansuanDrillResumeSnapshot>;
    if (
      parsed.v !== 1 ||
      (parsed.phase !== "answering" &&
        parsed.phase !== "feedback" &&
        parsed.phase !== "paused") ||
      typeof parsed.index !== "number" ||
      !Array.isArray(parsed.results)
    ) {
      return null;
    }
    return parsed as SuansuanDrillResumeSnapshot;
  } catch {
    return null;
  }
}

function clearSuansuanResume(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // 忽略
  }
}

function applyNumpadChar(
  current: string,
  char: string,
  allowDecimal: boolean,
): string {
  if (char === ".") {
    if (!allowDecimal || current.includes(".")) return current;
    return current.length === 0 || current === "-" ? `${current}0.` : `${current}.`;
  }
  return `${current}${char}`;
}

function toggleSignText(raw: string): string {
  const trimmed = raw.trimStart();
  return trimmed.startsWith("-") ? trimmed.slice(1) : `-${trimmed}`;
}

function ScratchToggle({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls="suansuan-scratch-panel"
      data-suansuan-scratch-toggle="true"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-card border border-line bg-surface px-4 text-sm text-muted hover:text-ink"
    >
      <Pencil className="size-4" aria-hidden />
      {open ? "收起草稿" : "草稿"}
    </button>
  );
}

/**
 * 速算练习 drill（M20 SS3）
 *
 * phase：gate → answering →（practice: feedback）→ … → finished；
 * 暂停是 answering 的遮罩态。计时用 performance.now()，暂停/切后台冻结。
 */
export function SuansuanDrill({
  config,
  questions,
  droppedUnknown,
}: SuansuanDrillProps) {
  const router = useRouter();
  const storage = useSuansuanStorage();

  const [phase, setPhase] = useState<Phase>("gate");
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<SuansuanDraft>(() =>
    questions[0] === undefined
      ? { kind: "number", value: "" }
      : createDraft(questions[0]),
  );
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [results, setResults] = useState<readonly SuansuanItemResult[]>([]);
  const [session, setSession] = useState<SuansuanSession | null>(null);
  const [pauseReason, setPauseReason] = useState<"manual" | "auto">("manual");
  const [pausedFrom, setPausedFrom] = useState<"answering" | "feedback">(
    "answering",
  );
  const [exitConfirm, setExitConfirm] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratchStrokes, setScratchStrokes] = useState<ScratchStroke[]>([]);
  const [activeMsSnapshot, setActiveMsSnapshot] = useState(0);
  const [numpadOpen, setNumpadOpen] = useState(false);
  const [activePairField, setActivePairField] = useState<"a" | "x">("a");
  const [resumedNotice, setResumedNotice] = useState(false);
  const resumeKey = buildSuansuanResumeKey(config);
  const resumeHydratedRef = useRef(false);

  const resultsRef = useRef<SuansuanItemResult[]>([]);
  const sessionIdRef = useRef("");
  const resumeAtRef = useRef(0);
  const totalActiveRef = useRef(0);
  const pauseDialogRef = useRef<HTMLDialogElement | null>(null);
  const questionActiveRef = useRef(0);
  const runningRef = useRef(false);
  const finishedRef = useRef(false);
  const sessionSavedRef = useRef(false);

  const numberRef = useRef<HTMLInputElement | null>(null);
  const aRef = useRef<HTMLInputElement | null>(null);
  const xRef = useRef<HTMLInputElement | null>(null);
  const compareRef = useRef<HTMLButtonElement | null>(null);

  const question = questions[index];
  const total = questions.length;
  const computedOnlyCount = questions.filter(
    (item) => item.keyStatus === "missing",
  ).length;

  const settle = useCallback((): number => {
    const now = performance.now();
    const delta = runningRef.current ? now - resumeAtRef.current : 0;
    if (delta > 0) {
      totalActiveRef.current += delta;
      questionActiveRef.current += delta;
      setActiveMsSnapshot(totalActiveRef.current);
    }
    resumeAtRef.current = now;
    return questionActiveRef.current;
  }, []);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    runningRef.current = false;
    setActiveMsSnapshot(totalActiveRef.current);
    const id =
      sessionIdRef.current.length > 0
        ? sessionIdRef.current
        : `ss-${Date.now().toString(36)}`;
    const built = buildSession(
      config,
      questions,
      resultsRef.current,
      totalActiveRef.current,
      id,
    );
    setSession(built);
    if (!sessionSavedRef.current) {
      sessionSavedRef.current = true;
      storage.recordSession(built);
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "suansuan-run",
          run: {
            id: built.id,
            mode: built.mode,
            practiceMode: built.practiceMode,
            label: suansuanConfigLabel(config),
            itemCount: built.itemCount,
            answeredCount: built.answeredCount,
            correctCount: built.correctCount,
            activeMs: Math.round(built.activeMs),
            at: built.at,
          },
        }),
      }).catch(() => {
        // IndexedDB 已落盘，后台写入 learning.db 失败不阻断界面
      });
    }
    clearSuansuanResume(resumeKey);
    setResumedNotice(false);
    setPhase("finished");
  }, [config, questions, resumeKey, storage]);

  const advance = useCallback(() => {
    if (index + 1 >= total) {
      finish();
      return;
    }
    const next = questions[index + 1];
    setIndex(index + 1);
    setDraft(
      next === undefined ? { kind: "number", value: "" } : createDraft(next),
    );
    setFeedback(null);
    setInputError(null);
    setScratchStrokes([]);
    setActivePairField("a");
    setPhase("answering");
  }, [finish, index, questions, total]);

  const pause = useCallback(
    (reason: "manual" | "auto") => {
      if (phase !== "answering") return;
      settle();
      runningRef.current = false;
      setPausedFrom("answering");
      setPauseReason(reason);
      setPhase("paused");
    },
    [phase, settle],
  );

  const resume = useCallback(() => {
    if (phase !== "paused") return;
    if (pausedFrom === "answering") {
      resumeAtRef.current = performance.now();
      runningRef.current = true;
    }
    setPhase(pausedFrom);
  }, [pausedFrom, phase]);

  const start = useCallback(() => {
    if (!storage.ready) return;
    const first = questions[0];
    if (first === undefined) return;
    sessionIdRef.current = `ss-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    finishedRef.current = false;
    sessionSavedRef.current = false;
    resultsRef.current = [];
    totalActiveRef.current = 0;
    questionActiveRef.current = 0;
    resumeAtRef.current = performance.now();
    runningRef.current = true;
    setActiveMsSnapshot(0);
    setResults([]);
    setIndex(0);
    setDraft(createDraft(first));
    setFeedback(null);
    setInputError(null);
    setSession(null);
    setScratchStrokes([]);
    setScratchOpen(false);
    setActivePairField("a");
    setResumedNotice(false);
    setPhase("answering");
    storage.saveSettings({ practiceMode: config.practiceMode });
    if (config.mode !== "review") storage.saveConfig(config);
  }, [config, questions, storage]);

  const submit = useCallback(
    (forced?: "<" | ">") => {
      if (phase !== "answering" || !storage.ready) return;
      if (question === undefined) return;
      const activeDraft: SuansuanDraft =
        forced === undefined ? draft : { kind: "compare", value: forced };
      const grade = gradeSuansuanAnswer(question, activeDraft);
      if (!grade.parsed || grade.answer === null) {
        setInputError(grade.detail);
        return;
      }
      const elapsed = settle();
      const result: SuansuanItemResult = {
        questionId: question.id,
        status: grade.correct ? "correct" : "wrong",
        answer: grade.answer,
        userText: grade.userText,
        elapsedMs: elapsed,
      };
      resultsRef.current = [...resultsRef.current, result];
      setResults(resultsRef.current);
      storage.recordAttempt({
        questionId: question.id,
        at: Date.now(),
        answer: grade.answer,
        correct: grade.correct,
        elapsedMs: elapsed,
        practiceMode: config.practiceMode,
        sessionId: sessionIdRef.current,
      });
      questionActiveRef.current = 0;
      setInputError(null);
      if (config.practiceMode === "practice") {
        runningRef.current = false;
        resumeAtRef.current = performance.now();
        setFeedback({ grade, skipped: false });
        setPhase("feedback");
      } else {
        advance();
      }
    },
    [advance, config.practiceMode, draft, phase, question, settle, storage],
  );

  const skip = useCallback(() => {
    if (phase !== "answering" || !storage.ready) return;
    if (question === undefined) return;
    const elapsed = settle();
    const result: SuansuanItemResult = {
      questionId: question.id,
      status: "skipped",
      answer: null,
      userText: "",
      elapsedMs: elapsed,
    };
    resultsRef.current = [...resultsRef.current, result];
    setResults(resultsRef.current);
    questionActiveRef.current = 0;
    setInputError(null);
    if (config.practiceMode === "practice") {
      const base = gradeSuansuanAnswer(question, createDraft(question));
      runningRef.current = false;
      resumeAtRef.current = performance.now();
      setFeedback({
        grade: {
          ...base,
          parsed: false,
          correct: false,
          answer: null,
          userText: "",
          detail: "已跳过，不计入作答。",
        },
        skipped: true,
      });
      setPhase("feedback");
    } else {
      advance();
    }
  }, [advance, config.practiceMode, phase, question, settle, storage]);

  const nextFromFeedback = useCallback(() => {
    if (phase !== "feedback") return;
    resumeAtRef.current = performance.now();
    runningRef.current = true;
    advance();
  }, [advance, phase]);

  useEffect(() => {
    if (phase !== "paused") return;
    const dialog = pauseDialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-pause-primary]")?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [phase]);

  // 触屏设备（粗指针）默认展开内置数字小键盘，避免系统软键盘遮挡题目与草稿
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    if (window.matchMedia("(pointer: coarse)").matches) {
      const id = window.setTimeout(() => setNumpadOpen(true), 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  // 刷新断点续做：从 sessionStorage 恢复进行中的速算进度
  useEffect(() => {
    if (!storage.ready || resumeHydratedRef.current) return;
    resumeHydratedRef.current = true;
    const saved = readSuansuanResume(resumeKey);
    if (!saved || questions.length === 0) return;
    const clampedIndex = Math.max(0, Math.min(questions.length - 1, saved.index));
    const q = questions[clampedIndex];
    if (!q) return;

    const timer = window.setTimeout(() => {
      sessionIdRef.current =
        saved.sessionId || `ss-${Date.now().toString(36)}`;
      resultsRef.current = saved.results;
      totalActiveRef.current = Math.max(0, saved.activeMs || 0);
      questionActiveRef.current = Math.max(0, saved.questionActiveMs || 0);
      finishedRef.current = false;
      sessionSavedRef.current = false;
      resumeAtRef.current = performance.now();
      runningRef.current = saved.phase === "answering";

      setResults(saved.results);
      setIndex(clampedIndex);
      setDraft(saved.draft ?? createDraft(q));
      setFeedback(saved.feedback ?? null);
      setPausedFrom(saved.pausedFrom ?? "answering");
      setActiveMsSnapshot(totalActiveRef.current);
      setPhase(saved.phase === "paused" ? "paused" : saved.phase);
      setResumedNotice(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [questions, resumeKey, storage.ready]);

  // 实时同步进行中的 phase / index / results 至 sessionStorage，完成/退出时清理
  useEffect(() => {
    if (!resumeHydratedRef.current) return;
    if (phase === "gate" || phase === "finished") {
      clearSuansuanResume(resumeKey);
      return;
    }
    try {
      const snapshot: SuansuanDrillResumeSnapshot = {
        v: 1,
        phase,
        pausedFrom,
        index,
        draft,
        feedback,
        results: resultsRef.current,
        activeMs: Math.round(totalActiveRef.current),
        questionActiveMs: Math.round(questionActiveRef.current),
        sessionId: sessionIdRef.current,
        savedAt: Date.now(),
      };
      window.sessionStorage.setItem(resumeKey, JSON.stringify(snapshot));
    } catch {
      // 忽略
    }
  }, [draft, feedback, index, pausedFrom, phase, results, resumeKey]);

  useEffect(() => {
    if (phase !== "answering" || question === undefined) return;
    // 打开手写草稿板或内置数字小键盘时不抢焦点，避免移动/iPadOS 反复弹出系统软键盘
    if (scratchOpen || numpadOpen) return;
    const target =
      question.type === "compare"
        ? compareRef.current
        : question.type === "assume"
          ? aRef.current
          : numberRef.current;
    const frame = requestAnimationFrame(() => target?.focus());
    return () => cancelAnimationFrame(frame);
  }, [phase, index, question, scratchOpen, numpadOpen]);

  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState !== "hidden") return;
      if (phase === "answering" && runningRef.current) pause("auto");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [pause, phase]);

  useDrillShortcuts({
    enabled: !exitConfirm && (phase === "answering" || phase === "feedback" || phase === "paused"),
    onPrev:
      phase === "answering" && question?.type === "compare"
        ? () => submit("<")
        : undefined,
    onNext:
      phase === "answering" && question?.type === "compare"
        ? () => submit(">")
        : phase === "feedback"
          ? nextFromFeedback
          : undefined,
    onEnter:
      phase === "feedback"
        ? nextFromFeedback
        : phase === "answering"
          ? () => submit()
          : undefined,
    onToggleScratchpad:
      phase === "answering" || phase === "feedback"
        ? () => setScratchOpen((v) => !v)
        : undefined,
    onTogglePause:
      phase === "answering"
        ? () => pause("manual")
        : phase === "paused"
          ? resume
          : undefined,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.isComposing || event.keyCode === 229) return;
      if (event.defaultPrevented) return;

      if (exitConfirm) {
        if (event.key === "Escape") {
          event.preventDefault();
          setExitConfirm(false);
        }
        return;
      }

      if (event.key === "Escape") {
        if (phase === "answering") {
          event.preventDefault();
          pause("manual");
        }
        return;
      }

      if (phase !== "answering" || question === undefined) return;

      if (question.type === "compare") {
        if (event.key === "<") {
          event.preventDefault();
          submit("<");
          return;
        }
        if (event.key === ">") {
          event.preventDefault();
          submit(">");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exitConfirm, pause, phase, question, submit]);

  const onExit = (): void => {
    if (phase === "gate" || phase === "finished") {
      router.push("/suansuan");
      return;
    }
    if (phase === "answering") {
      pause("manual");
    } else if (phase === "feedback") {
      setPausedFrom("feedback");
      setPauseReason("manual");
      setPhase("paused");
    }
    setExitConfirm(true);
  };

  const practiceAgain = (): void => {
    router.push(suansuanDrillHref({ ...config, seed: createSeed() }));
  };

  const practiceWrongAgain = (): void => {
    const ids = resultsRef.current
      .filter((item) => item.status !== "correct")
      .map((item) => item.questionId)
      .slice(0, 50);
    if (ids.length === 0) return;
    router.push(
      suansuanDrillHref({
        mode: "review",
        practiceMode: config.practiceMode,
        cohort: "mixed",
        assignment: null,
        type: null,
        count: ids.length,
        seed: createSeed(),
        ids,
      }),
    );
  };

  const handleDraftChange = useCallback((next: SuansuanDraft) => {
    setDraft(next);
    setInputError(null);
  }, []);

  const canUseNumpad =
    phase === "answering" &&
    question !== undefined &&
    question.type !== "compare";
  const numpadAllowDecimal =
    question?.type === "multiply" ||
    question?.type === "divide" ||
    (question?.type === "assume" && activePairField === "x");
  const numpadAllowSign =
    question?.type === "subtract" ||
    (question?.type === "assume" && activePairField === "x");

  const handleNumpadDigit = useCallback(
    (char: string) => {
      if (!question || question.type === "compare") return;
      setInputError(null);
      setDraft((prev) => {
        if (question.type === "assume") {
          const curA = prev.kind === "pair" ? prev.a : "";
          const curX = prev.kind === "pair" ? prev.x : "";
          return activePairField === "a"
            ? { kind: "pair", a: applyNumpadChar(curA, char, false), x: curX }
            : { kind: "pair", a: curA, x: applyNumpadChar(curX, char, true) };
        }
        const curVal = prev.kind === "number" ? prev.value : "";
        return {
          kind: "number",
          value: applyNumpadChar(curVal, char, numpadAllowDecimal),
        };
      });
    },
    [activePairField, numpadAllowDecimal, question],
  );

  const handleNumpadBackspace = useCallback(() => {
    if (!question || question.type === "compare") return;
    setInputError(null);
    setDraft((prev) => {
      if (question.type === "assume") {
        const curA = prev.kind === "pair" ? prev.a : "";
        const curX = prev.kind === "pair" ? prev.x : "";
        return activePairField === "a"
          ? { kind: "pair", a: curA.slice(0, -1), x: curX }
          : { kind: "pair", a: curA, x: curX.slice(0, -1) };
      }
      const curVal = prev.kind === "number" ? prev.value : "";
      return { kind: "number", value: curVal.slice(0, -1) };
    });
  }, [activePairField, question]);

  const handleNumpadClear = useCallback(() => {
    if (!question || question.type === "compare") return;
    setInputError(null);
    setDraft((prev) => {
      if (question.type === "assume") {
        const curA = prev.kind === "pair" ? prev.a : "";
        const curX = prev.kind === "pair" ? prev.x : "";
        return activePairField === "a"
          ? { kind: "pair", a: "", x: curX }
          : { kind: "pair", a: curA, x: "" };
      }
      return { kind: "number", value: "" };
    });
  }, [activePairField, question]);

  const handleNumpadToggleSign = useCallback(() => {
    if (!question || question.type === "compare") return;
    setInputError(null);
    setDraft((prev) => {
      if (question.type === "assume") {
        const curA = prev.kind === "pair" ? prev.a : "";
        const curX = prev.kind === "pair" ? prev.x : "";
        if (activePairField === "a") return prev;
        return { kind: "pair", a: curA, x: toggleSignText(curX) };
      }
      const curVal = prev.kind === "number" ? prev.value : "";
      return { kind: "number", value: toggleSignText(curVal) };
    });
  }, [activePairField, question]);

  const handleNumpadSubmit = useCallback(() => {
    if (
      question?.type === "assume" &&
      activePairField === "a" &&
      draft.kind === "pair" &&
      draft.a.trim().length > 0 &&
      draft.x.trim().length === 0
    ) {
      setActivePairField("x");
      return;
    }
    submit();
  }, [activePairField, draft, question?.type, submit]);

  const { openMobileNav, zenSidebarExpanded, toggleZenSidebar } = useAppShell();
  const practiceModeLabel = config.practiceMode === "timed" ? "计时" : "练习";
  const rubricSection = question?.section ?? null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4" data-suansuan-drill>
      {/* 沉浸单行合并顶栏（54px） */}
      <header className="sticky top-0 z-30 -mx-4 flex min-h-[54px] items-center justify-between gap-2 border-b border-line-sheet bg-canvas px-4 py-1.5 lg:-mx-10 lg:px-10">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={openMobileNav}
            aria-label="打开主导航"
            title="主导航"
            className="riso-tool tap-expand inline-flex size-8 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink lg:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={toggleZenSidebar}
            aria-expanded={zenSidebarExpanded}
            aria-controls="desktop-sidebar"
            aria-keyshortcuts="["
            aria-label={zenSidebarExpanded ? "收起全局导航侧栏" : "展开全局导航侧栏"}
            title={zenSidebarExpanded ? "收起侧栏（[）" : "展开侧栏（[）"}
            className="riso-tool tap-expand hidden size-8 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink lg:inline-flex"
          >
            {zenSidebarExpanded ? (
              <PanelLeftClose className="size-4" aria-hidden />
            ) : (
              <PanelLeftOpen className="size-4" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label="返回速算首页"
            className="riso-tool tap-expand inline-flex h-8 shrink-0 items-center gap-1 px-2.5 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">速算首页</span>
          </button>
          <div className="min-w-0">
            <h1
              title={suansuanConfigLabel(config)}
              className="truncate font-display text-sm font-bold tracking-tight text-ink sm:text-base"
            >
              {suansuanConfigLabel(config)}
            </h1>
            <p className="hidden text-2xs text-muted sm:block">
              {total} 题 · {practiceModeLabel}模式 · 本机记录
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SuansuanSaveBadge state={storage.saveState} savedAt={storage.savedAt} />
          <HotkeyHelpButton items={SUANSUAN_DRILL_HOTKEYS} compact />
          <ThemeToggle />
        </div>
      </header>

      {storage.storageError !== null ? (
        <SuansuanStorageErrorBanner
          message={storage.storageError}
          exportJson={storage.exportJson}
          onRetry={storage.retrySave}
          onDismiss={storage.dismissError}
        />
      ) : null}

      {droppedUnknown > 0 ? (
        <p
          role="status"
          className="rounded-control border border-line bg-surface-2 px-3 py-2 text-xs text-muted"
        >
          题库已更新：{droppedUnknown} 道题不在当前题库，已从本组跳过。
        </p>
      ) : null}

      {phase === "gate" ? (
        <section
          className="rounded-card border border-line bg-surface p-4"
          data-suansuan-phase="gate"
        >
          <h2 className="text-sm font-semibold text-ink">开始前确认</h2>
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-muted">范围</dt>
              <dd className="text-ink">{suansuanConfigLabel(config)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-muted">题量</dt>
              <dd className="num text-ink">{total} 题</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-muted">来源</dt>
              <dd className="text-ink">
                {config.mode === "assignment" &&
                config.cohort !== "mixed" &&
                config.assignment !== null
                  ? `${config.cohort}期作业 PDF 第 ${config.assignment * 2 + 1}–${config.assignment * 2 + 2} 页（印刷 p${config.assignment * 2}–p${config.assignment * 2 + 1}）`
                  : config.mode === "review"
                    ? "错题记录（最近错题优先）"
                    : "题库 61/62 期 · 作业一–十四"}
              </dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-muted">判分</dt>
              <dd className="text-ink">
                {config.practiceMode === "practice"
                  ? "提交后显示对错与方法提示"
                  : "提交后不显示对错，汇总才显示"}
              </dd>
            </div>
          </dl>

          <SuansuanRubricTable rubricSection={rubricSection} total={total} />

          {config.mode === "type" && rubricSection !== null ? (
            <p className="mt-2 text-xs leading-5 text-subtle">
              {suansuanRubricFor(rubricSection, total) === null
                ? `本组题量（${total}）与材料分节题量不一致：汇总只显示用时与正确率，不评级。`
                : "本组题量与材料分节一致：汇总会给出分节评级。"}
            </p>
          ) : null}
          {config.mode === "assignment" ? (
            <p className="mt-2 text-xs leading-5 text-subtle">
              整套练习按分节对照网页标准（材料 + 输入补偿）；材料未给「合计」标准，因此不算总评级。
            </p>
          ) : null}
          {config.mode === "review" ? (
            <p className="mt-2 text-xs leading-5 text-subtle">
              错题重练按题型统计；只有题量恰好等于某个分节时才对该分节评级。
            </p>
          ) : null}
          {computedOnlyCount > 0 ? (
            <p className="mt-2 rounded-control border border-line bg-surface-2 px-2.5 py-2 text-xs leading-5 text-muted">
              该套答案 PDF 缺失，{computedOnlyCount} 题答案由公式计算；判分用公式精确值。
            </p>
          ) : null}

          <p className="mt-2 text-xs leading-5 text-subtle">
            答题时可在题目卡片上手写演算；换题自动清空，仅本机内存。
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={start}
              disabled={!storage.ready}
              className="inline-flex min-h-11 items-center gap-2 rounded-card bg-accent px-5 text-sm font-semibold text-canvas hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="size-4" aria-hidden />
              {storage.ready ? "开始" : "正在载入本机记录…"}
            </button>
            <Link
              href="/suansuan"
              className="inline-flex min-h-11 items-center px-2 text-sm text-muted hover:text-ink"
            >
              返回速算首页
            </Link>
          </div>
        </section>
      ) : null}

      {phase === "answering" || phase === "feedback" ? (
        <section
          className="rounded-card border border-line bg-surface p-4"
          data-suansuan-phase={phase}
          data-suansuan-question={question?.id ?? ""}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted">
                {question === undefined
                  ? "—"
                  : SUANSUAN_TYPE_LABELS[question.type]}
                {question === undefined ? null : (
                  <span className="ml-2 text-subtle">
                    {questionSourceText(question)}
                  </span>
                )}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium num text-ink">
                <span>
                  第 {index + 1} 题，共 {total} 题
                </span>
                {resumedNotice ? (
                  <span className="rounded-full border border-mark/40 bg-mark-soft px-2 py-0.5 text-2xs font-medium text-mark">
                    已续接上次进度
                  </span>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SuansuanElapsedClock
                running={phase === "answering"}
                baseActiveMs={activeMsSnapshot}
                syncToken={`${phase}-${index}`}
              />
              <button
                type="button"
                onClick={() => pause("manual")}
                disabled={phase !== "answering"}
                className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink disabled:opacity-50"
              >
                <Pause className="size-3.5" aria-hidden />
                暂停
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.currentTarget.blur();
                  skip();
                }}
                disabled={phase !== "answering"}
                className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink disabled:opacity-50"
              >
                <SkipForward className="size-3.5" aria-hidden />
                跳过
              </button>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="本组进度"
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={index + 1}
            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${((index + 1) / total) * 100}%` }}
            />
          </div>

          <div
            className="mt-4"
            onFocusCapture={(event) => {
              if (event.target === aRef.current) setActivePairField("a");
              else if (event.target === xRef.current) setActivePairField("x");
            }}
          >
            {question === undefined ? (
              <p className="text-sm text-muted">本组没有题目。</p>
            ) : (
              <QuestionCard
                key={question.id}
                question={question}
                draft={draft}
                onDraftChange={handleDraftChange}
                onSubmit={() => submit()}
                onCompare={(value) => submit(value)}
                disabled={phase !== "answering"}
                numberRef={numberRef}
                aRef={aRef}
                xRef={xRef}
                compareRef={compareRef}
                scratch={{
                  open: scratchOpen,
                  strokes: scratchStrokes,
                  onStrokesChange: setScratchStrokes,
                  onClose: () => setScratchOpen(false),
                }}
              />
            )}
          </div>

          {inputError !== null && phase === "answering" ? (
            <p
              role="alert"
              className="mt-2 rounded-control border border-negative/40 bg-negative/10 px-2.5 py-2 text-xs text-negative"
            >
              {inputError}
            </p>
          ) : null}

          {phase === "answering" ? (
            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => submit()}
                  disabled={question === undefined}
                  className="inline-flex min-h-11 items-center rounded-card bg-accent px-5 text-sm font-semibold text-canvas hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  提交
                </button>
                <ScratchToggle
                  open={scratchOpen}
                  onToggle={() => setScratchOpen((value) => !value)}
                />
                {canUseNumpad ? (
                  <button
                    type="button"
                    onClick={() => setNumpadOpen((v) => !v)}
                    aria-expanded={numpadOpen}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-card border border-line bg-surface px-3.5 text-sm text-muted hover:text-ink"
                  >
                    <Keyboard className="size-4" aria-hidden />
                    {numpadOpen ? "收起小键盘" : "小键盘"}
                  </button>
                ) : null}
                <p className="text-xs text-subtle">
                  Enter 提交 · P 草稿 · ? 快捷键
                  {question?.type === "assume" ? "；A 填完 Enter 跳 X" : ""}
                  {question?.type === "compare" ? "；也可直接按 < / >" : ""}
                </p>
              </div>
              {canUseNumpad && numpadOpen ? (
                <TouchNumpad
                  allowDecimal={numpadAllowDecimal}
                  allowSign={numpadAllowSign}
                  fieldTabs={
                    question.type === "assume"
                      ? {
                          activeField: activePairField,
                          onSelectField: setActivePairField,
                          aLabel: "前期 A",
                          xLabel: "变化量 X",
                        }
                      : undefined
                  }
                  submitLabel={
                    question.type === "assume" &&
                    activePairField === "a" &&
                    draft.kind === "pair" &&
                    draft.a.trim().length > 0 &&
                    draft.x.trim().length === 0
                      ? "下一栏 X"
                      : "确认提交"
                  }
                  onDigit={handleNumpadDigit}
                  onBackspace={handleNumpadBackspace}
                  onClear={handleNumpadClear}
                  onToggleSign={handleNumpadToggleSign}
                  onSubmit={handleNumpadSubmit}
                  onClose={() => setNumpadOpen(false)}
                />
              ) : null}
            </div>
          ) : null}

          {phase === "feedback" && feedback !== null ? (
            <div
              role="status"
              aria-live="polite"
              data-suansuan-feedback={
                feedback.skipped
                  ? "skipped"
                  : feedback.grade.correct
                    ? "correct"
                    : "wrong"
              }
              className={`mt-4 rounded-card border px-3 py-3 ${
                feedback.skipped
                  ? "border-line bg-surface-2"
                  : feedback.grade.correct
                    ? "border-positive/40 bg-positive/10"
                    : "border-negative/40 bg-negative/10"
              }`}
            >
              <p
                className={`flex items-center gap-2 text-sm font-medium ${
                  feedback.skipped
                    ? "text-muted"
                    : feedback.grade.correct
                      ? "text-positive"
                      : "text-negative"
                }`}
              >
                {feedback.skipped ? (
                  <MinusCircle className="size-4" aria-hidden />
                ) : feedback.grade.correct ? (
                  <CheckCircle2 className="size-4" aria-hidden />
                ) : (
                  <XCircle className="size-4" aria-hidden />
                )}
                {feedback.skipped
                  ? "未作答"
                  : feedback.grade.correct
                    ? "正确"
                    : "再看一遍"}
              </p>
              <dl className="mt-2 space-y-1 text-xs leading-5">
                <div className="flex gap-2">
                  <dt className="shrink-0 text-muted">参考答案</dt>
                  <dd className="font-mono num text-ink">
                    {feedback.grade.expectedText}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="shrink-0 text-muted">方法提示</dt>
                  <dd className="text-muted">{feedback.grade.hint}</dd>
                </div>
                {question !== undefined &&
                (!feedback.grade.correct || feedback.skipped) ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 font-medium text-accent">首步拆解</dt>
                    <dd className="text-ink">{suansuanStepDemo(question)}</dd>
                  </div>
                ) : null}
                {!feedback.skipped ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-muted">说明</dt>
                    <dd className="text-muted">{feedback.grade.detail}</dd>
                  </div>
                ) : null}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={nextFromFeedback}
                  className="inline-flex min-h-11 items-center rounded-card bg-accent px-4 text-sm font-semibold text-canvas hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {index + 1 >= total ? "查看汇总" : "下一题"}
                </button>
                <ScratchToggle
                  open={scratchOpen}
                  onToggle={() => setScratchOpen((value) => !value)}
                />
                {question !== undefined &&
                (!feedback.grade.correct || feedback.skipped) ? (
                  <Link
                    href={suansuanTutorialLinkForType(question.type).href}
                    className="inline-flex min-h-11 items-center rounded-card border border-accent/40 bg-surface px-3.5 text-xs font-medium text-accent hover:bg-accent-soft"
                  >
                    {suansuanTutorialLinkForType(question.type).label} →
                  </Link>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-subtle">Enter 继续</p>
            </div>
          ) : null}
        </section>
      ) : null}

      {phase === "paused" ? (
        <dialog
          ref={pauseDialogRef}
          aria-labelledby="suansuan-pause-title"
          data-suansuan-phase="paused"
          onCancel={(event) => {
            event.preventDefault();
            if (exitConfirm) {
              setExitConfirm(false);
              return;
            }
            resume();
          }}
          className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-scrim p-0 backdrop:bg-transparent"
        >
          <div className="flex h-full items-center justify-center px-4">
            <div className="riso-card w-full max-w-sm bg-surface p-5">
              <h2
                id="suansuan-pause-title"
                className="text-base font-semibold text-ink"
              >
                {exitConfirm ? "确认退出本组？" : "已暂停"}
              </h2>
              {exitConfirm ? (
                <p className="mt-2 text-sm leading-6 text-muted">
                  已作答记录会保留，但本组不计入整组记录（未完成）。确认退出后回到速算首页。
                </p>
              ) : (
                <p className="mt-2 text-sm leading-6 text-muted">
                  {pauseReason === "auto"
                    ? "页面切到后台，已自动暂停。回到本页后计时仍然暂停，点「继续」恢复。"
                    : "计时已冻结，题目已遮住。点「继续」恢复计时。"}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                {exitConfirm ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        clearSuansuanResume(resumeKey);
                        router.push("/suansuan");
                      }}
                      className="inline-flex min-h-11 items-center rounded-card border border-negative/40 bg-negative/10 px-4 text-sm font-medium text-negative hover:bg-negative/15"
                    >
                      确认退出
                    </button>
                    <button
                      type="button"
                      data-pause-primary
                      onClick={() => {
                        setExitConfirm(false);
                        resume();
                      }}
                      className="inline-flex min-h-11 items-center rounded-card bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90"
                    >
                      继续练习
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      data-pause-primary
                      onClick={resume}
                      className="inline-flex min-h-11 items-center gap-2 rounded-card bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Play className="size-4" aria-hidden />
                      继续
                    </button>
                    <button
                      type="button"
                      onClick={() => setExitConfirm(true)}
                      className="inline-flex min-h-11 items-center rounded-card border border-line bg-surface px-4 text-sm text-muted hover:text-ink"
                    >
                      退出本组
                    </button>
                  </>
                )}
              </div>
              <p className="mt-3 text-xs leading-5 text-subtle">
                已作答记录已立即保存；退出不会写入整组记录。
              </p>
            </div>
          </div>
        </dialog>
      ) : null}

      {phase === "finished" && session !== null ? (
        <div data-suansuan-phase="finished">
          <SuansuanSummary
            config={config}
            questions={questions}
            results={results}
            session={session}
            activeMs={activeMsSnapshot}
            onPracticeWrong={practiceWrongAgain}
            onPracticeAgain={practiceAgain}
          />
        </div>
      ) : null}
    </div>
  );
}
