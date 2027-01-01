"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  RotateCcw,
  SkipForward,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  DIV_CONVERT_METHODS,
  INFINITE_DRILL_LABELS,
  INFINITE_DRILL_SHORT_DESCS,
  INFINITE_DRILL_TUTORIAL_LINKS,
  expectedInfiniteDisplay,
  generateInfiniteDrillSet,
  gradeInfiniteSubmission,
  infiniteConfigLabel,
  infiniteDrillHref,
  infiniteWrongKey,
  medianOfPositive,
  resolveInfiniteSeedNumber,
  type InfiniteDrillConfig,
  type InfiniteDrillQuestion,
  type InfiniteDrillSubmission,
  type InfiniteGradeResult,
  type InfiniteSessionRecord,
} from "@kg/suansuan";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { EmptyState } from "@/components/states";
import { formatSuansuanDuration } from "@/components/suansuan/duration";
import { InfiniteQuestionCard } from "@/components/suansuan/infinite-question-card";
import { type ScratchStroke } from "@/components/suansuan/scratch-pad";
import {
  SuansuanSaveBadge,
  SuansuanStorageErrorBanner,
} from "@/components/suansuan/storage-status";
import { SuansuanElapsedClock } from "@/components/suansuan/suansuan-drill-chrome";
import { TouchNumpad } from "@/components/suansuan/touch-numpad";
import { useInfiniteStorage } from "@/components/suansuan/use-infinite-storage";
import {
  HotkeyHelpButton,
  type HotkeyHelpItem,
} from "@/components/workbench/hotkey-help-button";
import { cn } from "@/lib/cn";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";

type Phase = "gate" | "answering" | "feedback" | "paused" | "finished";

const INFINITE_DRILL_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["Enter"], label: "提交判定 / 反馈后下一题", hint: "双空题 A 填完按 Enter 自动跳 X" },
  { keys: ["→"], label: "反馈态进入下一题" },
  { keys: ["1", "2", "3"], label: "选招题快速选择最优招式" },
  { keys: ["P"], label: "开关题上手写草稿" },
  { keys: ["Space", "Esc"], label: "暂停 / 继续计时", hint: "输入框内自动让出，不干扰输入" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

interface InfiniteResumeSnapshot {
  v: 1;
  phase: "answering" | "feedback" | "paused";
  index: number;
  questions: Array<{ question: InfiniteDrillQuestion; wrongKey: string }>;
  submission: InfiniteDrillSubmission;
  feedback: { grade: InfiniteGradeResult; skipped: boolean } | null;
  results: ItemResult[];
  activeMs: number;
  questionActiveMs: number;
  sessionId: string;
  savedAt: number;
}

function buildInfiniteResumeKey(
  config: InfiniteDrillConfig,
  explicitUrlSeed?: string | null,
): string {
  const seedPart = explicitUrlSeed ? `:${explicitUrlSeed}` : "";
  return `kg:suansuan:infinite:v1:${config.mode}:${config.kind}:${config.count}:${config.practiceMode}${seedPart}`;
}

function readExplicitUrlSeed(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = new URLSearchParams(window.location.search).get("seed");
    if (!raw || raw.trim() === "" || raw.trim() === "random") return null;
    return raw.trim();
  } catch {
    return null;
  }
}

function readInfiniteResume(key: string): InfiniteResumeSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InfiniteResumeSnapshot>;
    if (
      parsed.v !== 1 ||
      (parsed.phase !== "answering" &&
        parsed.phase !== "feedback" &&
        parsed.phase !== "paused") ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0 ||
      typeof parsed.index !== "number"
    ) {
      return null;
    }
    return parsed as InfiniteResumeSnapshot;
  } catch {
    return null;
  }
}

function clearInfiniteResume(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // 忽略
  }
}

function appendInfiniteChar(
  current: string,
  char: string,
  allowDecimal: boolean,
  allowSlash: boolean,
): string {
  if (char === ".") {
    if (!allowDecimal || current.includes(".")) return current;
    return current.length === 0 || current === "-" ? `${current}0.` : `${current}.`;
  }
  if (char === "/") {
    if (!allowSlash || current.includes("/")) return current;
    return `${current}/`;
  }
  return `${current}${char}`;
}

function toggleInfiniteSign(raw: string): string {
  const trimmed = raw.trimStart();
  return trimmed.startsWith("-") ? trimmed.slice(1) : `-${trimmed}`;
}

interface ItemResult {
  question: InfiniteDrillQuestion;
  wrongKey: string;
  status: "correct" | "wrong" | "skipped";
  userDisplay: string;
  expectedDisplay: string;
  detail: string;
  explanation: string;
  patchHint?: string;
  elapsedMs: number;
}

function createInitialSubmission(
  question: InfiniteDrillQuestion | undefined,
): InfiniteDrillSubmission {
  if (!question) return { kind: "number", value: "" };
  if (question.answerMode === "pair") return { kind: "pair", a: "", x: "" };
  if (question.answerMode === "route_pair") {
    return { kind: "route_pair", method: null, a: "", x: "" };
  }
  if (question.answerMode === "fraction") {
    return { kind: "fraction", value: "" };
  }
  return { kind: "number", value: "" };
}

function createRandomSeed(): string {
  return `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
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
      className="inline-flex min-h-11 items-center gap-1.5 rounded-card border border-line bg-surface px-4 text-sm text-muted hover:text-ink"
    >
      <Pencil className="size-4" aria-hidden />
      {open ? "收起草稿" : "草稿"}
    </button>
  );
}

export function SuansuanInfiniteDrill({
  config,
}: {
  config: InfiniteDrillConfig;
}) {
  const router = useRouter();
  const { openMobileNav, zenSidebarExpanded, toggleZenSidebar } = useAppShell();
  const storage = useInfiniteStorage();

  const [phase, setPhase] = useState<Phase>("gate");
  const [questions, setQuestions] = useState<
    Array<{ question: InfiniteDrillQuestion; wrongKey: string }>
  >([]);
  const [index, setIndex] = useState(0);
  const [submission, setSubmission] = useState<InfiniteDrillSubmission>({
    kind: "number",
    value: "",
  });
  const [feedback, setFeedback] = useState<{
    grade: InfiniteGradeResult;
    skipped: boolean;
  } | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [results, setResults] = useState<ItemResult[]>([]);
  const [pauseReason, setPauseReason] = useState<"manual" | "auto">("manual");
  const [exitConfirm, setExitConfirm] = useState(false);
  const [scratchOpen, setScratchOpen] = useState(false);
  const [scratchStrokes, setScratchStrokes] = useState<ScratchStroke[]>([]);
  const [activeMsSnapshot, setActiveMsSnapshot] = useState(0);
  const [numpadOpen, setNumpadOpen] = useState(false);
  const [activePairField, setActivePairField] = useState<"a" | "x">("a");
  const [resumedNotice, setResumedNotice] = useState(false);
  const [runSyncState, setRunSyncState] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const getResumeKey = useCallback(
    () => buildInfiniteResumeKey(config, readExplicitUrlSeed()),
    [config],
  );
  const resumeHydratedRef = useRef(false);

  const resultsRef = useRef<ItemResult[]>([]);
  const sessionIdRef = useRef("");
  const resumeAtRef = useRef(0);
  const totalActiveRef = useRef(0);
  const questionActiveRef = useRef(0);
  const runningRef = useRef(false);
  const finishedRef = useRef(false);
  const pauseDialogRef = useRef<HTMLDialogElement | null>(null);

  const numberRef = useRef<HTMLInputElement | null>(null);
  const aRef = useRef<HTMLInputElement | null>(null);
  const xRef = useRef<HTMLInputElement | null>(null);

  const previewItems = useMemo(() => {
    if (config.mode === "review") {
      if (!storage.ready) return [];
      return Object.values(storage.value.wrong)
        .filter((entry) =>
          config.kind === "mixed" ? true : entry.question.kind === config.kind,
        )
        .sort((a, b) => b.lastWrongAt - a.lastWrongAt)
        .slice(0, 50)
        .map((entry) => ({
          question: entry.question,
          wrongKey: entry.wrongKey,
        }));
    }
    const numericSeed = resolveInfiniteSeedNumber(config.seed);
    return generateInfiniteDrillSet(config.kind, config.count, numericSeed).map(
      (q) => ({
        question: q,
        wrongKey: infiniteWrongKey(q),
      }),
    );
  }, [config.count, config.kind, config.mode, config.seed, storage.ready, storage.value.wrong]);

  const activeItems = phase === "gate" ? previewItems : questions;
  const currentEntry = activeItems[index];
  const question = currentEntry?.question;
  const total = activeItems.length;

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

  const syncRunToServer = useCallback(
    async (session: InfiniteSessionRecord) => {
      setRunSyncState("syncing");
      try {
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "suansuan-run",
            run: {
              id: session.id,
              mode: "infinite",
              practiceMode: session.practiceMode,
              label: infiniteConfigLabel(config),
              itemCount: session.itemCount,
              answeredCount: session.answeredCount,
              correctCount: session.correctCount,
              activeMs: Math.max(1000, Math.round(session.activeMs)),
              at: session.at,
            },
          }),
          keepalive: true,
        });
        setRunSyncState(res.ok ? "synced" : "error");
      } catch {
        setRunSyncState("error");
      }
    },
    [config],
  );

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    runningRef.current = false;
    const totalMs = Math.max(1000, Math.round(totalActiveRef.current));
    setActiveMsSnapshot(totalMs);

    const list = resultsRef.current;
    const answeredCount = list.filter((r) => r.status !== "skipped").length;
    const correctCount = list.filter((r) => r.status === "correct").length;
    const skippedCount = list.filter((r) => r.status === "skipped").length;

    const sessionRecord: InfiniteSessionRecord = {
      id:
        sessionIdRef.current.length > 0
          ? sessionIdRef.current
          : `ss-inf-${Date.now().toString(36)}`,
      at: Date.now(),
      mode: config.mode,
      kind: config.kind,
      practiceMode: config.practiceMode,
      itemCount: questions.length,
      answeredCount,
      correctCount,
      skippedCount,
      activeMs: totalMs,
    };

    storage.recordSession(sessionRecord);
    void syncRunToServer(sessionRecord);
    clearInfiniteResume(getResumeKey());
    setResumedNotice(false);
    setPhase("finished");
  }, [config.kind, config.mode, config.practiceMode, getResumeKey, questions.length, storage, syncRunToServer]);

  const advance = useCallback(() => {
    if (index + 1 >= questions.length) {
      finish();
      return;
    }
    const nextEntry = questions[index + 1];
    setIndex(index + 1);
    setSubmission(createInitialSubmission(nextEntry?.question));
    setFeedback(null);
    setInputError(null);
    setScratchStrokes([]);
    setActivePairField("a");
    setPhase("answering");
  }, [finish, index, questions]);

  const pause = useCallback(
    (reason: "manual" | "auto") => {
      if (phase !== "answering") return;
      settle();
      runningRef.current = false;
      setPauseReason(reason);
      setPhase("paused");
    },
    [phase, settle],
  );

  const resume = useCallback(() => {
    if (phase !== "paused") return;
    resumeAtRef.current = performance.now();
    runningRef.current = true;
    setPhase("answering");
  }, [phase]);

  const startSessionWith = useCallback(
    (items: Array<{ question: InfiniteDrillQuestion; wrongKey: string }>) => {
      if (!storage.ready || items.length === 0) return;
      sessionIdRef.current = `ss-inf-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      finishedRef.current = false;
      resultsRef.current = [];
      totalActiveRef.current = 0;
      questionActiveRef.current = 0;
      resumeAtRef.current = performance.now();
      runningRef.current = true;
      setQuestions(items);
      setActiveMsSnapshot(0);
      setResults([]);
      setIndex(0);
      setSubmission(createInitialSubmission(items[0]?.question));
      setFeedback(null);
      setInputError(null);
      setScratchStrokes([]);
      setScratchOpen(false);
      setActivePairField("a");
      setResumedNotice(false);
      setRunSyncState("idle");
      setPhase("answering");
      if (config.mode !== "review") storage.saveLastConfig(config);
    },
    [config, storage],
  );

  const start = useCallback(() => {
    startSessionWith(previewItems);
  }, [previewItems, startSessionWith]);

  const submit = useCallback(() => {
    if (phase !== "answering" || !storage.ready || !currentEntry) return;
    const grade = gradeInfiniteSubmission(currentEntry.question, submission);
    if (grade.parsed === null) {
      setInputError(grade.detail);
      return;
    }
    const elapsed = settle();
    const item: ItemResult = {
      question: currentEntry.question,
      wrongKey: currentEntry.wrongKey,
      status: grade.correct ? "correct" : "wrong",
      userDisplay: grade.userDisplay,
      expectedDisplay: grade.expectedDisplay,
      detail: grade.detail,
      explanation: grade.explanation,
      patchHint: grade.patchHint,
      elapsedMs: elapsed,
    };
    resultsRef.current = [...resultsRef.current, item];
    setResults(resultsRef.current);
    storage.recordAttempt({
      question: currentEntry.question,
      at: Date.now(),
      correct: grade.correct,
      elapsedMs: elapsed,
      practiceMode: config.practiceMode,
      sessionId: sessionIdRef.current,
      userText: grade.userDisplay,
      wrongKeyOverride:
        config.mode === "review" ? currentEntry.wrongKey : undefined,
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
  }, [advance, config.mode, config.practiceMode, currentEntry, phase, settle, storage, submission]);

  const skip = useCallback(() => {
    if (phase !== "answering" || !storage.ready || !currentEntry) return;
    const elapsed = settle();
    const expectedDisplay = expectedInfiniteDisplay(currentEntry.question);
    const item: ItemResult = {
      question: currentEntry.question,
      wrongKey: currentEntry.wrongKey,
      status: "skipped",
      userDisplay: "",
      expectedDisplay,
      detail: "已跳过，不计入作答。",
      explanation: currentEntry.question.explanation,
      elapsedMs: elapsed,
    };
    resultsRef.current = [...resultsRef.current, item];
    setResults(resultsRef.current);
    questionActiveRef.current = 0;
    setInputError(null);

    if (config.practiceMode === "practice") {
      runningRef.current = false;
      resumeAtRef.current = performance.now();
      setFeedback({
        grade: {
          parsed: null,
          correct: false,
          expectedDisplay,
          userDisplay: "",
          explanation: currentEntry.question.explanation,
          detail: "已跳过，不计入作答。",
        },
        skipped: true,
      });
      setPhase("feedback");
    } else {
      advance();
    }
  }, [advance, config.practiceMode, currentEntry, phase, settle, storage]);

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

  // 粗指针触屏设备默认展开内置数字小键盘
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    if (window.matchMedia("(pointer: coarse)").matches) {
      const id = window.setTimeout(() => setNumpadOpen(true), 0);
      return () => window.clearTimeout(id);
    }
  }, []);

  // 刷新断点续做：恢复进行中的无限练题目列表、进度与已答结果
  useEffect(() => {
    if (!storage.ready || resumeHydratedRef.current) return;
    resumeHydratedRef.current = true;
    const activeKey = getResumeKey();
    const saved = readInfiniteResume(activeKey);
    if (!saved || saved.questions.length === 0) return;
    const clampedIndex = Math.max(
      0,
      Math.min(saved.questions.length - 1, saved.index),
    );
    const entry = saved.questions[clampedIndex];
    if (!entry) return;

    const timer = window.setTimeout(() => {
      sessionIdRef.current =
        saved.sessionId || `ss-inf-${Date.now().toString(36)}`;
      resultsRef.current = saved.results ?? [];
      totalActiveRef.current = Math.max(0, saved.activeMs || 0);
      questionActiveRef.current = Math.max(0, saved.questionActiveMs || 0);
      finishedRef.current = false;
      resumeAtRef.current = performance.now();
      runningRef.current = saved.phase === "answering";

      setQuestions(saved.questions);
      setResults(saved.results ?? []);
      setIndex(clampedIndex);
      setSubmission(
        saved.submission ?? createInitialSubmission(entry.question),
      );
      setFeedback(saved.feedback ?? null);
      setActiveMsSnapshot(totalActiveRef.current);
      setPhase(saved.phase);
      setResumedNotice(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [getResumeKey, storage.ready]);

  // 持久化无限练进行中状态至 sessionStorage，完成/退出时清理
  useEffect(() => {
    if (!resumeHydratedRef.current) return;
    const activeKey = getResumeKey();
    if (phase === "gate" || phase === "finished" || questions.length === 0) {
      clearInfiniteResume(activeKey);
      return;
    }
    try {
      const snapshot: InfiniteResumeSnapshot = {
        v: 1,
        phase,
        index,
        questions,
        submission,
        feedback,
        results: resultsRef.current,
        activeMs: Math.round(totalActiveRef.current),
        questionActiveMs: Math.round(questionActiveRef.current),
        sessionId: sessionIdRef.current,
        savedAt: Date.now(),
      };
      window.sessionStorage.setItem(activeKey, JSON.stringify(snapshot));
    } catch {
      // 忽略
    }
  }, [feedback, getResumeKey, index, phase, questions, results, submission]);

  useEffect(() => {
    if (phase !== "answering" || !question || scratchOpen || numpadOpen) return;
    // route_pair 不自动抢焦点到输入框，先让用户点选或按 1/2/3 选招
    if (question.answerMode === "route_pair") return;
    const target =
      question.answerMode === "pair" ? aRef.current : numberRef.current;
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
    enabled:
      !exitConfirm &&
      (phase === "answering" || phase === "feedback" || phase === "paused"),
    onNext: phase === "feedback" ? nextFromFeedback : undefined,
    onEnter:
      phase === "feedback"
        ? nextFromFeedback
        : phase === "answering"
          ? submit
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

      if (event.key === "Escape" && phase === "answering") {
        event.preventDefault();
        pause("manual");
        return;
      }

      const target = event.target;
      const inField =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if (
        phase === "answering" &&
        question?.answerMode === "route_pair" &&
        !inField &&
        (event.key === "1" || event.key === "2" || event.key === "3")
      ) {
        const picked = DIV_CONVERT_METHODS[Number(event.key) - 1];
        if (picked) {
          event.preventDefault();
          setSubmission((prev) => ({
            kind: "route_pair",
            method: picked,
            a:
              prev.kind === "route_pair" || prev.kind === "pair" ? prev.a : "",
            x:
              prev.kind === "route_pair" || prev.kind === "pair" ? prev.x : "",
          }));
          setInputError(null);
          if (!numpadOpen) {
            requestAnimationFrame(() => aRef.current?.focus());
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exitConfirm, numpadOpen, pause, phase, question?.answerMode]);

  const isPairMode =
    question?.answerMode === "pair" || question?.answerMode === "route_pair";
  const isFractionMode = question?.answerMode === "fraction";
  const numpadAllowDecimal =
    question?.answerMode === "number" ||
    (isPairMode && activePairField === "x");
  const numpadAllowSign =
    question?.answerMode === "number" ||
    (isPairMode && activePairField === "x");

  const handleNumpadDigit = useCallback(
    (char: string) => {
      if (!question) return;
      setInputError(null);
      setSubmission((prev) => {
        if (question.answerMode === "fraction") {
          const cur = prev.kind === "fraction" ? prev.value : "";
          return {
            kind: "fraction",
            value: appendInfiniteChar(cur, char, false, true),
          };
        }
        if (question.answerMode === "pair" || question.answerMode === "route_pair") {
          const curA =
            prev.kind === "pair" || prev.kind === "route_pair" ? prev.a : "";
          const curX =
            prev.kind === "pair" || prev.kind === "route_pair" ? prev.x : "";
          const nextA =
            activePairField === "a"
              ? appendInfiniteChar(curA, char, false, false)
              : curA;
          const nextX =
            activePairField === "x"
              ? appendInfiniteChar(curX, char, true, false)
              : curX;
          if (question.answerMode === "route_pair") {
            return {
              kind: "route_pair",
              method: prev.kind === "route_pair" ? prev.method : null,
              a: nextA,
              x: nextX,
            };
          }
          return { kind: "pair", a: nextA, x: nextX };
        }
        const cur = prev.kind === "number" ? prev.value : "";
        return {
          kind: "number",
          value: appendInfiniteChar(cur, char, true, false),
        };
      });
    },
    [activePairField, question],
  );

  const handleNumpadBackspace = useCallback(() => {
    if (!question) return;
    setInputError(null);
    setSubmission((prev) => {
      if (question.answerMode === "fraction") {
        const cur = prev.kind === "fraction" ? prev.value : "";
        return { kind: "fraction", value: cur.slice(0, -1) };
      }
      if (question.answerMode === "pair" || question.answerMode === "route_pair") {
        const curA =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.a : "";
        const curX =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.x : "";
        const nextA = activePairField === "a" ? curA.slice(0, -1) : curA;
        const nextX = activePairField === "x" ? curX.slice(0, -1) : curX;
        if (question.answerMode === "route_pair") {
          return {
            kind: "route_pair",
            method: prev.kind === "route_pair" ? prev.method : null,
            a: nextA,
            x: nextX,
          };
        }
        return { kind: "pair", a: nextA, x: nextX };
      }
      const cur = prev.kind === "number" ? prev.value : "";
      return { kind: "number", value: cur.slice(0, -1) };
    });
  }, [activePairField, question]);

  const handleNumpadClear = useCallback(() => {
    if (!question) return;
    setInputError(null);
    setSubmission((prev) => {
      if (question.answerMode === "fraction") {
        return { kind: "fraction", value: "" };
      }
      if (question.answerMode === "pair" || question.answerMode === "route_pair") {
        const curA =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.a : "";
        const curX =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.x : "";
        const nextA = activePairField === "a" ? "" : curA;
        const nextX = activePairField === "x" ? "" : curX;
        if (question.answerMode === "route_pair") {
          return {
            kind: "route_pair",
            method: prev.kind === "route_pair" ? prev.method : null,
            a: nextA,
            x: nextX,
          };
        }
        return { kind: "pair", a: nextA, x: nextX };
      }
      return { kind: "number", value: "" };
    });
  }, [activePairField, question]);

  const handleNumpadToggleSign = useCallback(() => {
    if (!question) return;
    setInputError(null);
    setSubmission((prev) => {
      if (question.answerMode === "pair" || question.answerMode === "route_pair") {
        if (activePairField === "a") return prev;
        const curA =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.a : "";
        const curX =
          prev.kind === "pair" || prev.kind === "route_pair" ? prev.x : "";
        if (question.answerMode === "route_pair") {
          return {
            kind: "route_pair",
            method: prev.kind === "route_pair" ? prev.method : null,
            a: curA,
            x: toggleInfiniteSign(curX),
          };
        }
        return { kind: "pair", a: curA, x: toggleInfiniteSign(curX) };
      }
      if (question.answerMode === "number") {
        const cur = prev.kind === "number" ? prev.value : "";
        return { kind: "number", value: toggleInfiniteSign(cur) };
      }
      return prev;
    });
  }, [activePairField, question]);

  const handleNumpadSubmit = useCallback(() => {
    if (
      isPairMode &&
      activePairField === "a" &&
      (submission.kind === "pair" || submission.kind === "route_pair") &&
      submission.a.trim().length > 0 &&
      submission.x.trim().length === 0
    ) {
      setActivePairField("x");
      return;
    }
    submit();
  }, [activePairField, isPairMode, submission, submit]);

  const onExit = () => {
    if (phase === "answering") {
      settle();
      runningRef.current = false;
      setPauseReason("manual");
      setExitConfirm(true);
      setPhase("paused");
      return;
    }
    router.push("/suansuan");
  };

  const practiceWrongAgain = () => {
    const wrongItems = results
      .filter((r) => r.status === "wrong")
      .map((r) => ({ question: r.question, wrongKey: r.wrongKey }));
    if (wrongItems.length === 0) return;
    startSessionWith(wrongItems);
  };

  const practiceAgain = () => {
    if (config.mode === "review") {
      router.push("/suansuan/infinite?mode=review&practice=" + config.practiceMode);
      return;
    }
    router.push(
      infiniteDrillHref({
        mode: "practice",
        kind: config.kind,
        count: config.count,
        practiceMode: config.practiceMode,
        seed: createRandomSeed(),
      }),
    );
  };

  const label = infiniteConfigLabel(config);
  const practiceModeLabel = config.practiceMode === "timed" ? "计时" : "练习";

  const answeredCount = results.filter((r) => r.status !== "skipped").length;
  const correctCount = results.filter((r) => r.status === "correct").length;
  const skippedCount = results.filter((r) => r.status === "skipped").length;
  const accuracyText =
    answeredCount === 0
      ? "—"
      : `${((correctCount / answeredCount) * 100).toFixed(1)}%`;
  const medianMs = medianOfPositive(
    results.filter((r) => r.status !== "skipped").map((r) => r.elapsedMs),
  );
  const wrongResults = results.filter((r) => r.status !== "correct");

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4" data-suansuan-infinite-drill>
      {/* 沉浸单行顶栏（实底 bg-canvas，禁 backdrop-blur） */}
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
              title={label}
              className="truncate font-display text-sm font-bold tracking-tight text-ink sm:text-base"
            >
              {label}
            </h1>
            <p className="hidden text-2xs text-muted sm:block">
              <span className="num">{total}</span> 题 · {practiceModeLabel}模式 · 自动保存至本机
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SuansuanSaveBadge state={storage.saveState} savedAt={storage.savedAt} />
          <HotkeyHelpButton items={INFINITE_DRILL_HOTKEYS} compact />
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

      {phase === "gate" ? (
        <section className="riso-card bg-surface p-5">
          <h2 className="text-sm font-semibold text-ink">开始前确认</h2>
          {config.mode === "review" && storage.ready && previewItems.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                compact
                title="暂无高频速算待重练错题"
                description="答错的高频无限练题目会自动保存在这里，答对后自动移出。"
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href="/suansuan/infinite?kind=div_to_mul&count=10"
                  className="riso-pill inline-flex min-h-10 items-center bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral"
                >
                  去练化除为乘（10 题）
                </Link>
                <Link
                  href="/suansuan"
                  className="inline-flex min-h-10 items-center px-3 text-sm text-muted hover:text-ink"
                >
                  返回速算首页
                </Link>
              </div>
            </div>
          ) : (
            <>
              <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-muted">题型</dt>
                  <dd className="text-ink">
                    {INFINITE_DRILL_LABELS[config.kind]}
                    {config.mode === "review" ? "（错题重练）" : ""}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-16 shrink-0 text-muted">题量</dt>
                  <dd className="num text-ink">{total} 题</dd>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <dt className="w-16 shrink-0 text-muted">规则</dt>
                  <dd className="text-muted">
                    {INFINITE_DRILL_SHORT_DESCS[config.kind]}
                  </dd>
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <dt className="w-16 shrink-0 text-muted">判分</dt>
                  <dd className="text-ink">
                    {config.practiceMode === "practice"
                      ? "提交后立即显示对错、补丁提醒与步骤解析"
                      : "计时模式：提交后不显示对错，完成整组后统一揭晓"}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs leading-5 text-subtle">
                答题时可在题目卡片上手写演算；答错自动收录至高频错题本，跨会话可随时重练。
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={start}
                  disabled={!storage.ready || previewItems.length === 0}
                  className="inline-flex min-h-11 items-center gap-2 rounded-card bg-accent px-5 text-sm font-semibold text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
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
            </>
          )}
        </section>
      ) : null}

      {phase === "answering" || phase === "feedback" ? (
        <section className="rounded-card border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-accent">
                {question?.title ?? "—"}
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
              style={{ width: `${((index + 1) / Math.max(1, total)) * 100}%` }}
            />
          </div>

          <div
            className="mt-4"
            onFocusCapture={(event) => {
              if (event.target === aRef.current) setActivePairField("a");
              else if (event.target === xRef.current) setActivePairField("x");
            }}
          >
            {question ? (
              <InfiniteQuestionCard
                key={`${question.id}-${index}`}
                question={question}
                submission={submission}
                onSubmissionChange={(next) => {
                  setSubmission(next);
                  setInputError(null);
                }}
                onSubmit={submit}
                disabled={phase !== "answering"}
                practiceMode={config.practiceMode}
                numberRef={numberRef}
                aRef={aRef}
                xRef={xRef}
                scratch={{
                  open: scratchOpen,
                  strokes: scratchStrokes,
                  onStrokesChange: setScratchStrokes,
                  onClose: () => setScratchOpen(false),
                }}
              />
            ) : null}
          </div>

          {inputError !== null && phase === "answering" ? (
            <p
              role="alert"
              className="mt-2 rounded-control border border-negative/40 bg-negative-soft px-2.5 py-2 text-xs text-negative"
            >
              {inputError}
            </p>
          ) : null}

          {phase === "answering" ? (
            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={submit}
                  disabled={!question}
                  className="inline-flex min-h-11 items-center rounded-card bg-accent px-5 text-sm font-semibold text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  提交
                </button>
                <ScratchToggle
                  open={scratchOpen}
                  onToggle={() => setScratchOpen((v) => !v)}
                />
                <button
                  type="button"
                  onClick={() => setNumpadOpen((v) => !v)}
                  aria-expanded={numpadOpen}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-card border border-line bg-surface px-3.5 text-sm text-muted hover:text-ink"
                >
                  <Keyboard className="size-4" aria-hidden />
                  {numpadOpen ? "收起小键盘" : "小键盘"}
                </button>
                <p className="text-xs text-subtle">
                  Enter 提交 · P 草稿 · ? 快捷键
                  {question?.answerMode === "pair" ? "；A 填完 Enter 跳 X" : ""}
                  {question?.answerMode === "route_pair" ? "；按 1/2/3 快速选招" : ""}
                </p>
              </div>
              {question && numpadOpen ? (
                <TouchNumpad
                  allowDecimal={numpadAllowDecimal}
                  allowSlash={isFractionMode}
                  allowSign={numpadAllowSign}
                  fieldTabs={
                    isPairMode
                      ? {
                          activeField: activePairField,
                          onSelectField: setActivePairField,
                          aLabel: "前期 A",
                          xLabel: "变化量 X",
                        }
                      : undefined
                  }
                  submitLabel={
                    isPairMode &&
                    activePairField === "a" &&
                    (submission.kind === "pair" ||
                      submission.kind === "route_pair") &&
                    submission.a.trim().length > 0 &&
                    submission.x.trim().length === 0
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

          {phase === "feedback" && feedback !== null && question ? (
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "mt-4 rounded-card border px-3 py-3",
                feedback.skipped
                  ? "border-line bg-surface-2"
                  : feedback.grade.correct
                    ? "border-positive/40 bg-positive-soft"
                    : "border-negative/40 bg-negative-soft",
              )}
            >
              <p
                className={cn(
                  "flex items-center gap-2 text-sm font-medium",
                  feedback.skipped
                    ? "text-muted"
                    : feedback.grade.correct
                      ? "text-positive"
                      : "text-negative",
                )}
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
                    {feedback.grade.expectedDisplay}
                  </dd>
                </div>
                {!feedback.skipped ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-muted">说明</dt>
                    <dd className="text-ink">{feedback.grade.detail}</dd>
                  </div>
                ) : null}
                {feedback.grade.patchHint ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 font-medium text-warning">补丁提醒</dt>
                    <dd className="font-medium text-ink">
                      {feedback.grade.patchHint}
                    </dd>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <dt className="shrink-0 text-muted">步骤解析</dt>
                  <dd className="text-muted">{feedback.grade.explanation}</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={nextFromFeedback}
                  className="inline-flex min-h-11 items-center rounded-card bg-accent px-4 text-sm font-semibold text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {index + 1 >= total ? "查看汇总" : "下一题"}
                </button>
                <ScratchToggle
                  open={scratchOpen}
                  onToggle={() => setScratchOpen((v) => !v)}
                />
                {!feedback.grade.correct || feedback.skipped ? (
                  <Link
                    href={INFINITE_DRILL_TUTORIAL_LINKS[question.kind].href}
                    className="inline-flex min-h-11 items-center rounded-card border border-accent/40 bg-surface px-3.5 text-xs font-medium text-accent hover:bg-accent-soft"
                  >
                    {INFINITE_DRILL_TUTORIAL_LINKS[question.kind].label} →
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
          aria-labelledby="suansuan-inf-pause-title"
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
                id="suansuan-inf-pause-title"
                className="text-base font-semibold text-ink"
              >
                {exitConfirm ? "确认退出本组？" : "已暂停"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                {exitConfirm
                  ? "已作答记录会保留在错题本与统计中，但本组不计入已完成整组记录。"
                  : pauseReason === "auto"
                    ? "页面切到后台，已自动暂停。回到本页后点「继续」恢复计时。"
                    : "计时已冻结，题目已遮住。点「继续」恢复计时。"}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {exitConfirm ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        clearInfiniteResume(getResumeKey());
                        router.push("/suansuan");
                      }}
                      className="inline-flex min-h-11 items-center rounded-card border border-negative/40 bg-negative-soft px-4 text-sm font-medium text-negative"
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
            </div>
          </div>
        </dialog>
      ) : null}

      {phase === "finished" ? (
        <div className="space-y-4">
          <section className="rounded-card border border-line bg-surface p-4">
            <p className="text-xs tracking-wide text-accent">本组完成</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">{label}</h2>
            <p className="mt-1 text-xs text-muted">
              有效用时不含暂停与后台 ·{" "}
              {runSyncState === "synced"
                ? "已同步至本机记录"
                : runSyncState === "error"
                  ? "本地已保存，整组汇总同步稍后重试"
                  : "正在同步本机记录…"}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
                <dt className="text-xs text-muted">本组正确率</dt>
                <dd className="mt-1 text-2xl font-semibold num text-ink">
                  {accuracyText}
                </dd>
                <dd className="mt-0.5 text-2xs num text-subtle">
                  {correctCount} / {answeredCount}，n={answeredCount}
                </dd>
              </div>
              <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
                <dt className="text-xs text-muted">未作答</dt>
                <dd className="mt-1 text-2xl font-semibold num text-ink">
                  {skippedCount}
                </dd>
                <dd className="mt-0.5 text-2xs num text-subtle">
                  共 {questions.length} 题
                </dd>
              </div>
              <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
                <dt className="text-xs text-muted">有效用时</dt>
                <dd className="mt-1 text-2xl font-semibold num text-ink">
                  {formatSuansuanDuration(activeMsSnapshot)}
                </dd>
                <dd className="mt-0.5 text-2xs text-subtle">暂停不计</dd>
              </div>
              <div className="rounded-control border border-line bg-surface-2 px-3 py-2">
                <dt className="text-xs text-muted">单题中位用时</dt>
                <dd className="mt-1 text-2xl font-semibold num text-ink">
                  {medianMs === null ? "—" : formatSuansuanDuration(medianMs)}
                </dd>
                <dd className="mt-0.5 text-2xs text-subtle">已作答且 &gt;0ms</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-3">
              {results.some((r) => r.status === "wrong") ? (
                <button
                  type="button"
                  onClick={practiceWrongAgain}
                  className="riso-pill inline-flex min-h-10 items-center gap-1.5 bg-riso-coral px-4 text-sm font-bold text-riso-ink hover:opacity-90"
                >
                  <RotateCcw className="size-4" aria-hidden />
                  重练本组错题
                </button>
              ) : null}
              <button
                type="button"
                onClick={practiceAgain}
                className="riso-pill inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 text-sm font-bold text-riso-ink hover:bg-riso-coral"
              >
                <Sparkles className="size-4" aria-hidden />
                再来一组新题
              </button>
              <Link
                href="/suansuan"
                className="inline-flex min-h-10 items-center px-3 text-sm text-muted hover:text-ink"
              >
                返回速算首页
              </Link>
            </div>
          </section>

          {wrongResults.length > 0 ? (
            <section className="rounded-card border border-line bg-surface p-4">
              <h3 className="text-sm font-semibold text-ink">
                错题与未作答复盘（<span className="num">{wrongResults.length}</span>）
              </h3>
              <ul className="mt-3 space-y-3">
                {wrongResults.map((item, idx) => (
                  <li
                    key={`${item.wrongKey}-${idx}`}
                    className="rounded-control border border-line bg-surface-2 px-3 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-ink">
                        {item.question.title}
                        <span className="ml-2 font-mono num text-muted">
                          {item.question.prompt}
                        </span>
                      </span>
                      <span className="text-2xs num text-subtle">
                        {formatSuansuanDuration(item.elapsedMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-muted">
                      参考答案：
                      <span className="font-mono num text-ink">
                        {item.expectedDisplay}
                      </span>
                      {item.status === "skipped" ? (
                        <span className="ml-2 text-subtle">（未作答）</span>
                      ) : (
                        <span className="ml-2">
                          你的作答：
                          <span className="font-mono num text-negative">
                            {item.userDisplay}
                          </span>
                        </span>
                      )}
                    </p>
                    {item.patchHint ? (
                      <p className="mt-1 font-medium text-warning">
                        {item.patchHint}
                      </p>
                    ) : null}
                    <p className="mt-1 leading-5 text-muted">
                      {item.explanation}
                    </p>
                    <Link
                      href={INFINITE_DRILL_TUTORIAL_LINKS[item.question.kind].href}
                      className="mt-1.5 inline-block text-2xs text-accent hover:underline"
                    >
                      {INFINITE_DRILL_TUTORIAL_LINKS[item.question.kind].label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <section className="rounded-card border border-positive/35 bg-positive-soft p-4 text-sm text-positive">
              全对通关！本组没有错题或跳过题。
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
