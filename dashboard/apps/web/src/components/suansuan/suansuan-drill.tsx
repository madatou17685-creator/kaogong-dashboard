"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  MinusCircle,
  Pause,
  Pencil,
  Play,
  SkipForward,
  XCircle,
} from "lucide-react";
import {
  SUANSUAN_RUBRIC,
  SUANSUAN_SECTION_LABELS,
  SUANSUAN_TYPES,
  SUANSUAN_TYPE_LABELS,
  gradeSuansuanAnswer,
  suansuanAssignmentLabel,
  suansuanConfigLabel,
  suansuanDrillHref,
  suansuanRubricFor,
  type SuansuanConfig,
  type SuansuanDraft,
  type SuansuanGradeResult,
  type SuansuanQuestion,
  type SuansuanSection,
  type SuansuanSession,
  type SuansuanSessionItemStats,
  type SuansuanType,
} from "@kg/suansuan";
import { QuestionCard } from "@/components/suansuan/question-card";
import { type ScratchStroke } from "@/components/suansuan/scratch-pad";
import { formatSuansuanDuration } from "@/components/suansuan/duration";
import {
  SuansuanSummary,
  type SuansuanItemResult,
} from "@/components/suansuan/suansuan-summary";
import {
  SuansuanSaveBadge,
  SuansuanStorageErrorBanner,
} from "@/components/suansuan/storage-status";
import { useSuansuanStorage } from "@/components/suansuan/use-suansuan-storage";

/**
 * 速算练习 drill（M20 SS3）
 *
 * phase：gate → answering →（practice: feedback）→ … → finished；
 * 暂停是 answering 的遮罩态。计时用 performance.now()，暂停/切后台冻结。
 * 练习模式即时反馈；计时模式只在汇总显示对错。跳过不计作答。
 * attempt 立即写；session 只在完成时写一次。review 不写 lastConfig。
 */

type Phase = "gate" | "answering" | "feedback" | "paused" | "finished";

const SECTION_ORDER: readonly SuansuanSection[] = [
  "basic",
  "divide",
  "compare",
  "assume",
];

interface FeedbackState {
  grade: SuansuanGradeResult;
  skipped: boolean;
}

export interface SuansuanDrillProps {
  config: SuansuanConfig;
  questions: readonly SuansuanQuestion[];
  droppedUnknown: number;
}

function createSeed(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function createDraft(question: SuansuanQuestion): SuansuanDraft {
  if (question.type === "compare") return { kind: "compare", value: null };
  if (question.type === "assume") return { kind: "pair", a: "", x: "" };
  return { kind: "number", value: "" };
}

function emptyItemStats(): SuansuanSessionItemStats {
  return { count: 0, answered: 0, correct: 0, activeMs: 0 };
}

function buildSession(
  config: SuansuanConfig,
  questions: readonly SuansuanQuestion[],
  results: readonly SuansuanItemResult[],
  activeMs: number,
  id: string,
): SuansuanSession {
  const perType = {} as Record<SuansuanType, SuansuanSessionItemStats>;
  for (const type of SUANSUAN_TYPES) perType[type] = emptyItemStats();
  const perSection = {} as Record<SuansuanSection, SuansuanSessionItemStats>;
  for (const section of SECTION_ORDER) perSection[section] = emptyItemStats();

  const byId = new Map(results.map((item) => [item.questionId, item]));
  let answered = 0;
  let correct = 0;
  let skipped = 0;

  for (const question of questions) {
    const result = byId.get(question.id);
    const elapsed = result?.elapsedMs ?? 0;
    perType[question.type].count += 1;
    perType[question.type].activeMs += elapsed;
    perSection[question.section].count += 1;
    perSection[question.section].activeMs += elapsed;
    if (result === undefined || result.status === "skipped") {
      skipped += 1;
      continue;
    }
    answered += 1;
    perType[question.type].answered += 1;
    perSection[question.section].answered += 1;
    if (result.status === "correct") {
      correct += 1;
      perType[question.type].correct += 1;
      perSection[question.section].correct += 1;
    }
  }

  return {
    id,
    at: Date.now(),
    mode: config.mode,
    practiceMode: config.practiceMode,
    cohort: config.cohort,
    assignment: config.assignment,
    type: config.type,
    itemCount: questions.length,
    answeredCount: answered,
    correctCount: correct,
    skippedCount: skipped,
    activeMs,
    perType,
    perSection,
  };
}

function questionSourceText(question: SuansuanQuestion): string {
  return `${question.cohort}期${suansuanAssignmentLabel(question.assignment)} · 印刷 p${question.source.workbookPrintedPage}`;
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

function SuansuanElapsedClock({
  running,
  totalActiveRef,
  resumeAtRef,
  syncToken,
}: {
  running: boolean;
  totalActiveRef: RefObject<number>;
  resumeAtRef: RefObject<number>;
  syncToken: string;
}) {
  const [, setTick] = useState(0);

  useEffect(() => {
    setTick((value) => value + 1);
  }, [syncToken, running]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 250);
    return () => window.clearInterval(timer);
  }, [running]);

  const elapsedDisplay =
    totalActiveRef.current +
    (running ? performance.now() - resumeAtRef.current : 0);

  return (
    <span
      aria-live="off"
      className="inline-flex min-w-16 justify-end rounded-control border border-line bg-surface-2 px-2 py-1 text-sm num text-ink"
      title="有效用时：暂停与切后台不计"
    >
      {formatSuansuanDuration(elapsedDisplay)}
    </span>
  );
}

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
    }
    resumeAtRef.current = now;
    return questionActiveRef.current;
  }, []);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    runningRef.current = false;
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
    setPhase("finished");
  }, [config, questions, storage]);

  const advance = useCallback(() => {
    if (index + 1 >= total) {
      finish();
      return;
    }
    const next = questions[index + 1];
    setIndex(index + 1);
    setDraft(next === undefined ? { kind: "number", value: "" } : createDraft(next));
    setFeedback(null);
    setInputError(null);
    setScratchStrokes([]);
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
    setResults([]);
    setIndex(0);
    setDraft(createDraft(first));
    setFeedback(null);
    setInputError(null);
    setSession(null);
    setScratchStrokes([]);
    setScratchOpen(false);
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

  // 暂停弹窗：原生 dialog 负责 inert / 焦点包含 / Esc；这里只做 showModal 与初始焦点。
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

  // 每题自动聚焦
  useEffect(() => {
    if (phase !== "answering" || question === undefined) return;
    const target =
      question.type === "compare"
        ? compareRef.current
        : question.type === "assume"
          ? aRef.current
          : numberRef.current;
    const frame = requestAnimationFrame(() => target?.focus());
    return () => cancelAnimationFrame(frame);
  }, [phase, index, question]);

  // 切后台自动暂停（回来保持暂停）
  useEffect(() => {
    const onVisibility = (): void => {
      if (document.visibilityState !== "hidden") return;
      if (phase === "answering" && runningRef.current) pause("auto");
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [pause, phase]);

  // 键盘：Esc 暂停/恢复；Enter 提交或下一题；比较题 < > / ← →
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.isComposing || event.keyCode === 229) return;
      // 输入框自己的 Enter 处理已经 preventDefault：避免同一次按键被
      // 反馈态的新闭包再处理一遍（否则会直接跳过反馈）。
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

      const target = event.target;
      const inField =
        target instanceof HTMLElement &&
        target.closest("input, textarea, select, [contenteditable='true']") !== null;
      const onControl =
        target instanceof HTMLElement &&
        target.closest("button, a, summary") !== null;

      if (phase === "feedback") {
        if (event.key === "Enter" && !onControl) {
          event.preventDefault();
          nextFromFeedback();
        }
        return;
      }

      if (phase !== "answering" || question === undefined) return;

      if (question.type === "compare") {
        if (event.key === "<" || event.key === "ArrowLeft") {
          event.preventDefault();
          submit("<");
          return;
        }
        if (event.key === ">" || event.key === "ArrowRight") {
          event.preventDefault();
          submit(">");
          return;
        }
      }

      if (event.key === "Enter" && !inField && !onControl) {
        event.preventDefault();
        submit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    exitConfirm,
    nextFromFeedback,
    pause,
    phase,
    question,
    resume,
    submit,
  ]);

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

  const practiceModeLabel = config.practiceMode === "timed" ? "计时" : "练习";
  const rubricSection = question?.section ?? null;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4" data-suansuan-drill>
      <header className="space-y-2">
        <Link
          href="/suansuan"
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          速算首页
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs tracking-wide text-accent">速算练习</p>
            <h1 className="mt-1 text-lg font-semibold tracking-tight text-ink">
              {suansuanConfigLabel(config)}
            </h1>
            <p className="mt-0.5 text-xs text-muted">
              {total} 题 · {practiceModeLabel}模式 · 本机记录
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SuansuanSaveBadge state={storage.saveState} savedAt={storage.savedAt} />
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-3 text-xs text-muted hover:text-ink"
            >
              退出
            </button>
          </div>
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

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <caption className="text-left text-xs leading-5 text-muted">
                网页作答 = 材料建议时间（作业 PDF 第 2 页）+ 每题输入补偿（基础/除法
                5s、比较 1s、假设分配 10s）；小字为材料原值与补偿。只有题量与分节一致时才评级。
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th scope="col" className="py-2 pr-2 font-medium">
                    分节
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right font-medium">
                    题量
                  </th>
                  <th scope="col" className="py-2 pr-2 text-right font-medium">
                    优秀（网页）
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    及格（网页）
                  </th>
                </tr>
              </thead>
              <tbody>
                {SUANSUAN_RUBRIC.map((row) => {
                  const highlighted =
                    rubricSection !== null &&
                    rubricSection === row.section &&
                    total === row.questionCount;
                  return (
                    <tr
                      key={row.section}
                      className={`border-b border-line/60 ${highlighted ? "text-ink" : "text-muted"}`}
                    >
                      <th
                        scope="row"
                        className="py-2 pr-2 text-left font-normal"
                      >
                        {SUANSUAN_SECTION_LABELS[row.section]}
                        {highlighted ? (
                          <span className="ml-1 text-2xs text-accent">
                            本组
                          </span>
                        ) : null}
                      </th>
                      <td className="py-2 pr-2 text-right num">
                        {row.questionCount}
                      </td>
                      <td className="py-2 pr-2 text-right num">
                        {formatSuansuanDuration(row.web.excellent.seconds * 1000)}
                        <span className="block text-2xs text-subtle">
                          材料 {formatSuansuanDuration(row.material.excellent.seconds * 1000)} +
                          {formatSuansuanDuration((row.web.excellent.seconds - row.material.excellent.seconds) * 1000)}
                        </span>
                        <span className="block text-2xs text-subtle">
                          错≤{row.web.excellent.maxWrong}
                        </span>
                      </td>
                      <td className="py-2 text-right num">
                        {formatSuansuanDuration(row.web.pass.seconds * 1000)}
                        <span className="block text-2xs text-subtle">
                          材料 {formatSuansuanDuration(row.material.pass.seconds * 1000)} +
                          {formatSuansuanDuration((row.web.pass.seconds - row.material.pass.seconds) * 1000)}
                        </span>
                        <span className="block text-2xs text-subtle">
                          错≤{row.web.pass.maxWrong}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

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
              <p className="mt-0.5 text-sm font-medium num text-ink">
                第 {index + 1} 题，共 {total} 题
              </p>
            </div>
            <div className="flex items-center gap-2">
              <SuansuanElapsedClock
                running={phase === "answering"}
                totalActiveRef={totalActiveRef}
                resumeAtRef={resumeAtRef}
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

          <div className="mt-4">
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
            <div className="mt-4 flex flex-wrap items-center gap-3">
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
              <p className="text-xs text-subtle">
                Enter 提交
                {question?.type === "assume" ? "；A 输入后 Enter 跳到 X" : ""}
                {question?.type === "compare" ? "；也可直接按 &lt; / &gt;" : ""}
              </p>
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
          className="m-0 h-dvh max-h-none w-[100vw] max-w-none border-0 bg-canvas/95 p-0 backdrop:bg-transparent"
        >
          <div className="flex h-full items-center justify-center px-4">
            <div className="w-full max-w-sm rounded-card border border-line bg-surface p-5">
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
                      onClick={() => router.push("/suansuan")}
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
                      className="inline-flex min-h-11 items-center rounded-card bg-accent px-4 text-sm font-semibold text-canvas hover:opacity-90"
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
                      className="inline-flex min-h-11 items-center gap-2 rounded-card bg-accent px-4 text-sm font-semibold text-canvas hover:opacity-90"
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
            activeMs={totalActiveRef.current}
            onPracticeWrong={practiceWrongAgain}
            onPracticeAgain={practiceAgain}
          />
        </div>
      ) : null}
    </div>
  );
}
