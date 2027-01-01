"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  FileImage,
  Lightbulb,
  RotateCcw,
  Star,
  X,
  XCircle,
  ZoomIn,
} from "lucide-react";
import type {
  AttemptSource,
  LearningErrorTag,
  LearningQuestionState,
} from "@kg/db";
import type { RawMedia } from "@kg/tutorial";
import { toAssetUrl } from "@kg/tutorial/asset-url";
import { analyzeCalcInput } from "@kg/tutorial/interactive-blocks";
import type { PracticeOptionIR, PracticeQuestionIR } from "@kg/tutorial/ir-types";
import { XINGCE_DOWNGRADE_ERROR_TAGS } from "@kg/db/fsrs";
import { getErrorTagsForCourse } from "@/lib/tutorial-learning";
import { AnalysisSupplements } from "@/components/tutorial/analysis-supplements";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { SudokuGrid } from "@/components/tutorial/blocks/sudoku-grid";
import { Figure } from "@/components/tutorial/figure";
import { ImageLightbox } from "@/components/tutorial/image-lightbox";
import {
  HintHighlightProvider,
  HighlightedParagraph,
  HighlightedRichText,
} from "@/components/tutorial/hint-highlight-context";
import { RichText } from "@/components/tutorial/rich-text";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
  type CustomScratchpadStorage,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import { useOptionalLearningSession } from "@/components/tutorial/workbench/use-learning-session";
import { cn } from "@/lib/cn";
import { diagnoseCalcEstimateTrap } from "@/lib/calc-diagnostics";
import {
  isEditableTarget,
  isInteractiveControlTarget,
  resolveDrillShortcut,
  resolveEnterModeAction,
  useDrillShortcuts,
} from "@/lib/hooks/use-drill-shortcuts";
import { scrollIntoViewSafe } from "@/lib/motion";

function isBlendableRasterMedia(media: RawMedia): boolean {
  if (media.mediaType === "image/svg+xml") return false;
  const cleanSrc = media.src.split(/[?#]/u)[0]?.toLowerCase() ?? "";
  return (
    cleanSrc.endsWith(".png") ||
    cleanSrc.endsWith(".jpg") ||
    cleanSrc.endsWith(".jpeg") ||
    cleanSrc.endsWith(".webp")
  );
}

export interface PracticeQuestionSessionAdapter {
  questionState: LearningQuestionState | undefined;
  submitAnswer: (input: {
    questionId: string;
    lessonId: string;
    source?: AttemptSource;
    choice: string;
    correct: boolean;
    durationMs?: number | null;
  }) => void;
  saveDraft: (input: {
    questionId: string;
    lessonId: string;
    choice: string | null;
    excludedKeys: string[];
    payload?: string | null;
  }) => void;
  redoQuestions: (questionIds: string[]) => void;
  setErrorTags: (questionId: string, tags: LearningErrorTag[]) => void;
  toggleFavorite: (questionId: string, lessonId?: string) => void;
  noteText?: string;
  onSaveNote?: (questionId: string, text: string, lessonId?: string) => void;
}

function SourceBadge({
  question,
  revealHint,
}: {
  question: PracticeQuestionIR;
  revealHint: boolean;
}) {
  const tone =
    question.sourceTier === "real-exam"
      ? "border-accent/35 bg-accent-soft text-accent"
      : question.sourceTier === "gmat-ext"
        ? "border-warning/35 bg-warning-soft text-warning"
        : "border-line bg-surface-2 text-muted";

  const label =
    !revealHint &&
    question.sourceTier !== "real-exam" &&
    question.sourceLabel.includes("·")
      ? question.sourceLabel.split("·")[0]!.trim()
      : question.sourceLabel;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-2xs font-medium",
        tone,
      )}
    >
      {label}
    </span>
  );
}

function hasVisibleOptionText(text: PracticeOptionIR["text"]): boolean {
  if (text === undefined) return false;
  if (typeof text === "string") return text.trim().length > 0;
  return text.some(
    (t) =>
      (typeof t.text === "string" && t.text.trim().length > 0) ||
      Boolean(t.fraction) ||
      Boolean(t.media),
  );
}

function OptionZoomButton({
  media,
  optionKey,
  courseKey,
}: {
  media: RawMedia;
  optionKey: string;
  courseKey: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`放大查看选项 ${optionKey}`}
        title={`放大查看选项 ${optionKey}`}
        className="tap-expand inline-flex size-7 shrink-0 items-center justify-center rounded-[4px] border border-transparent text-2xs text-subtle transition-colors hover:border-line hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <ZoomIn className="size-3.5" aria-hidden />
      </button>
      <ImageLightbox
        open={open}
        media={media}
        tutorialKey={courseKey}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
      />
    </>
  );
}

function QuestionElapsedClock({
  resetKey,
}: {
  resetKey: string;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    setElapsedSec(0);
  }

  useEffect(() => {
    let startedAt = Date.now();
    let hiddenAccumMs = 0;
    let hiddenAt: number | null =
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? startedAt
        : null;

    const sync = () => {
      if (hiddenAt !== null) return;
      const activeMs = Math.max(0, Date.now() - startedAt - hiddenAccumMs);
      setElapsedSec(Math.floor(activeMs / 1000));
    };
    const onVisibilityChange = () => {
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        if (hiddenAt === null) hiddenAt = now;
      } else if (hiddenAt !== null) {
        hiddenAccumMs += Math.max(0, now - hiddenAt);
        hiddenAt = null;
        sync();
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    const timer = window.setInterval(sync, 1000);
    return () => {
      window.clearInterval(timer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      startedAt = 0;
    };
  }, [resetKey]);

  const overSoftLimit = elapsedSec >= 75;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-xs num",
        overSoftLimit ? "font-semibold text-warning" : "text-subtle",
      )}
      title={
        overSoftLimit
          ? "已超过 75 秒，考场建议先标记跳过避免拖慢整卷节奏"
          : "本题已用时间"
      }
    >
      <Clock className="size-3.5" aria-hidden />
      {elapsedSec}s
      {overSoftLimit ? (
        <span className="rounded-[4px] border border-warning/40 bg-warning-soft px-1 py-0.5 text-2xs font-medium text-warning">
          建议止损
        </span>
      ) : null}
    </span>
  );
}

function getNextPracticePrescription(
  courseKey: string,
  errorTags: readonly LearningErrorTag[],
  hideDefaultErrorTagLink = false,
): { label: string; href: string } | null {
  if (errorTags.length > 0) {
    const primary = errorTags[0]!;
    if (
      primary === "估算精度" ||
      primary === "方法选慢" ||
      primary === "计算"
    ) {
      return {
        label: `针对「${primary}」去速算训练营练 1 组`,
        href: "/suansuan",
      };
    }
    if (
      primary === "公式/题型误判" ||
      primary === "方法不熟" ||
      primary === "大类定偏"
    ) {
      return {
        label: `针对「${primary}」去做题型秒判`,
        href: `/tutorials/practice?mode=recognize&course=${courseKey}`,
      };
    }
    if (hideDefaultErrorTagLink) return null;
    return {
      label: `按「${primary}」错因专项清零`,
      href: `/tutorials/practice?mode=error-tag&course=${courseKey}&errorTag=${encodeURIComponent(primary)}`,
    };
  }
  if (hideDefaultErrorTagLink) return null;
  return {
    label: "去错题与笔记按错因原地清零",
    href: `/tutorials/practice?mode=error-tag&course=${courseKey}`,
  };
}

export function PracticeQuestionView({
  question,
  indexLabel,
  courseKey,
  showHintBeforeSubmit = false,
  attemptSource = "lesson",
  sessionAdapter,
  lessonHref,
  lessonLabel,
  scheduleFeedback,
  showScratchpad = true,
  customScratchpadStorage,
  scratchpadTargetId,
  hideSharedMaterial = false,
  globalShortcuts = false,
  clockEpoch,
  hideDefaultErrorTagLink = false,
  hideSourceBeforeSubmit = false,
  zoomable,
  onOpenSourcePage,
  onBackToMethods,
  onSubmitted,
  onNextQuestion,
  onServerSubmit,
  submittingServer = false,
  postSubmitExtra,
  hideDefaultAnalysis = false,
  deferredSelection,
}: {
  question: PracticeQuestionIR;
  indexLabel: string;
  courseKey: string;
  /** 仅特殊复习视角可传 true；教程内盲测一律默认 false，防剧透考点 */
  showHintBeforeSubmit?: boolean;
  attemptSource?: AttemptSource;
  /** 跨课刷题引擎注入自定义适配器；省略时自动读取单课 LearningSessionProvider */
  sessionAdapter?: PracticeQuestionSessionAdapter;
  lessonHref?: string;
  lessonLabel?: string;
  scheduleFeedback?: string | null;
  showScratchpad?: boolean;
  /** 可选自定义手写草稿存储（如 /qbank 经 /api/qbank 写入并按模考会话隔离） */
  customScratchpadStorage?: CustomScratchpadStorage;
  /** 可选自定义手写草稿目标键（默认 question.id） */
  scratchpadTargetId?: string;
  /** 在分屏 MaterialSetRunner 内嵌子问时设为 true，避免重复渲染共享材料 */
  hideSharedMaterial?: boolean;
  /** 单题专注视图可开启全局 A-E/1-5/Enter 快捷键 */
  globalShortcuts?: boolean;
  /** 整组视图下传入递增序号，上一题提交后自动复位后续未作答题计时起点 */
  clockEpoch?: number;
  /** 已在错因清零模式内时隐藏重复的「去讲义夹按错因原地清零」入口 */
  hideDefaultErrorTagLink?: boolean;
  /** 无标签统一刷题提交前隐藏 sourceLabel，防止「一拖五/三段论/混合模型」泄密 */
  hideSourceBeforeSubmit?: boolean;
  zoomable?: boolean;
  onOpenSourcePage?: (pageNumber: number) => void;
  onBackToMethods?: () => void;
  onSubmitted?: (correct: boolean, durationMs?: number) => void;
  /** 统一 Enter 快捷键翻题钩子：即判模式提交后按 Enter，或延迟模考已选答按 Enter 进下一题 */
  onNextQuestion?: () => void;
  /** 服务端判分钩子（如独立题库 /qbank，提交前前端零答案） */
  onServerSubmit?: (choice: string, durationMs: number) => Promise<void> | void;
  /** 服务端判分中禁用重复提交 */
  submittingServer?: boolean;
  /** 提交后附加的专属解析区（如参考正确率、题型分类、花生批注） */
  postSubmitExtra?: ReactNode;
  /** 当 postSubmitExtra 已包含完整解析时隐藏默认「解析拆解」块 */
  hideDefaultAnalysis?: boolean;
  /** 整套模考延迟判分态：仅选答与排除，不展示提交按钮/计时警告/任何答案提示 */
  deferredSelection?: {
    selectedChoice: string | null;
    excludedKeys: readonly string[];
    onSelectChoice: (key: string | null) => void;
    onToggleExclude: (key: string) => void;
  };
}) {
  const contextSession = useOptionalLearningSession();
  const activeAdapter = useMemo<PracticeQuestionSessionAdapter>(() => {
    if (sessionAdapter) return sessionAdapter;
    if (!contextSession) {
      throw new Error(
        "PracticeQuestionView 必须在 LearningSessionProvider 内使用，或传入 sessionAdapter",
      );
    }
    return {
      questionState: contextSession.snapshot.questions[question.id],
      submitAnswer: contextSession.submitAnswer,
      saveDraft: contextSession.saveDraft,
      redoQuestions: contextSession.redoQuestions,
      setErrorTags: contextSession.setErrorTags,
      toggleFavorite: contextSession.toggleFavorite,
      noteText: contextSession.snapshot.notes[question.id]?.noteText ?? "",
      onSaveNote: contextSession.saveNote,
    };
  }, [contextSession, question.id, sessionAdapter]);

  const {
    questionState: qState,
    submitAnswer,
    saveDraft,
    redoQuestions,
    setErrorTags,
    toggleFavorite,
    noteText: adapterNoteText,
    onSaveNote,
  } = activeAdapter;
  const isDeferred = Boolean(deferredSelection);
  const submittedChoice = isDeferred ? null : (qState?.currentChoice ?? null);
  const submitted = !isDeferred && submittedChoice !== null;
  const isCorrect = qState?.currentCorrect ?? false;
  const excludedSet = useMemo(
    () =>
      new Set(
        deferredSelection
          ? deferredSelection.excludedKeys
          : (qState?.draftExcludedKeys ?? []),
      ),
    [deferredSelection, qState?.draftExcludedKeys],
  );
  const errorTags = useMemo(
    () => qState?.errorTags ?? [],
    [qState?.errorTags],
  );
  const favorite = qState?.favorite ?? false;

  const [pendingChoiceState, setPendingChoice] = useState<string | null>(
    qState?.draftChoice ?? null,
  );
  const pendingChoice = deferredSelection
    ? deferredSelection.selectedChoice
    : pendingChoiceState;
  const [estimateInput, setEstimateInput] = useState<string>(
    qState?.draftPayload ?? "",
  );
  const [showEstimateHint, setShowEstimateHint] = useState(false);
  const [scratchpadEditing, setScratchpadEditing] = useState(false);
  const [noteOpen, setNoteOpen] = useState<boolean>(
    () => Boolean(adapterNoteText && adapterNoteText.trim().length > 0),
  );
  const [noteDraft, setNoteDraft] = useState<string>(adapterNoteText ?? "");
  const [noteSaved, setNoteSaved] = useState(false);
  const [tagFeedback, setTagFeedback] = useState<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const hiddenAccumMsRef = useRef<number>(0);
  const hiddenStartRef = useRef<number | null>(null);
  const feedbackBannerRef = useRef<HTMLDivElement | null>(null);
  const justSubmittedRef = useRef<boolean>(false);
  const clockResetKey =
    clockEpoch !== undefined ? `${question.id}:list:${clockEpoch}` : question.id;

  useEffect(() => {
    if (!submitted || !justSubmittedRef.current) return;
    justSubmittedRef.current = false;
    const raf = window.requestAnimationFrame(() => {
      scrollIntoViewSafe(feedbackBannerRef.current, { block: "nearest" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [question.id, submitted]);

  const [prevQuestionId, setPrevQuestionId] = useState(question.id);
  const [prevAdapterNote, setPrevAdapterNote] = useState(adapterNoteText);
  if (prevQuestionId !== question.id || prevAdapterNote !== adapterNoteText) {
    if (prevQuestionId !== question.id) {
      setPrevQuestionId(question.id);
      setScratchpadEditing(false);
      setTagFeedback(null);
    }
    setPrevAdapterNote(adapterNoteText);
    setNoteDraft(adapterNoteText ?? "");
    setNoteOpen(Boolean(adapterNoteText && adapterNoteText.trim().length > 0));
    setNoteSaved(false);
  }

  const syncKey = `${question.id}:${submitted ? "1" : "0"}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setPendingChoice(qState?.draftChoice ?? null);
    setEstimateInput(qState?.draftPayload ?? "");
    setShowEstimateHint(false);
  }

  // 仅在切题、整组视图推进或提交态切换（如重做）时复位计时；切后台自动暂停，点选草稿不清零
  useEffect(() => {
    if (submitted) return;
    const now = Date.now();
    startedAtRef.current = now;
    hiddenAccumMsRef.current = 0;
    hiddenStartRef.current =
      typeof document !== "undefined" && document.visibilityState === "hidden"
        ? now
        : null;

    const onVisibilityChange = () => {
      const ts = Date.now();
      if (document.visibilityState === "hidden") {
        if (hiddenStartRef.current === null) hiddenStartRef.current = ts;
      } else if (hiddenStartRef.current !== null) {
        hiddenAccumMsRef.current += Math.max(0, ts - hiddenStartRef.current);
        hiddenStartRef.current = null;
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    return () => {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
    };
  }, [clockResetKey, submitted]);

  const computeElapsedMs = useCallback(() => {
    const now = Date.now();
    const pendingHidden =
      hiddenStartRef.current !== null
        ? Math.max(0, now - hiddenStartRef.current)
        : 0;
    return Math.max(
      0,
      now - startedAtRef.current - hiddenAccumMsRef.current - pendingHidden,
    );
  }, []);

  const selectChoice = useCallback(
    (key: string) => {
      if (submitted) return;
      if (deferredSelection) {
        deferredSelection.onSelectChoice(
          deferredSelection.selectedChoice === key ? null : key,
        );
        return;
      }
      const next = pendingChoice === key ? null : key;
      setPendingChoice(next);
      // 如果之前被标记排除，直接取消该排除
      const nextExcluded = excludedSet.has(key)
        ? [...excludedSet].filter((k) => k !== key)
        : [...excludedSet];
      saveDraft({
        questionId: question.id,
        lessonId: question.lessonId,
        choice: next,
        excludedKeys: nextExcluded,
      });
    },
    [deferredSelection, excludedSet, pendingChoice, question.id, question.lessonId, saveDraft, submitted],
  );

  const toggleExclude = (key: string) => {
    if (submitted) return;
    if (deferredSelection) {
      deferredSelection.onToggleExclude(key);
      return;
    }
    const next = new Set(excludedSet);
    if (next.has(key)) {
      next.delete(key);
    } else {
      // 保留至少 1 个未排除选项
      if (question.options.length - next.size <= 1) return;
      next.add(key);
      if (pendingChoice === key) setPendingChoice(null);
    }
    saveDraft({
      questionId: question.id,
      lessonId: question.lessonId,
      choice: pendingChoice === key ? null : pendingChoice,
      excludedKeys: [...next],
    });
  };

  const handleSubmitChoice = useCallback(() => {
    if (isDeferred || submitted || submittingServer || !pendingChoice) return;
    justSubmittedRef.current = true;
    const durationMs = computeElapsedMs();
    if (onServerSubmit) {
      void onServerSubmit(pendingChoice, durationMs);
      return;
    }
    const correct = pendingChoice === question.answer;
    submitAnswer({
      questionId: question.id,
      lessonId: question.lessonId,
      source: attemptSource,
      choice: pendingChoice,
      correct,
      durationMs,
    });
    onSubmitted?.(correct, durationMs);
  }, [
    attemptSource,
    computeElapsedMs,
    isDeferred,
    onServerSubmit,
    onSubmitted,
    pendingChoice,
    question.answer,
    question.id,
    question.lessonId,
    submitAnswer,
    submitted,
    submittingServer,
  ]);

  const optionKeys = useMemo(
    () =>
      !submitted && question.kind !== "numeric-estimate"
        ? question.options.map((opt) => opt.key)
        : undefined,
    [question.kind, question.options, submitted],
  );

  const enterDecision = useMemo(
    () =>
      resolveEnterModeAction({
        mode: isDeferred ? "deferred" : "immediate",
        submitted,
        hasSelection: Boolean(pendingChoice),
        hasNext: Boolean(onNextQuestion),
      }),
    [isDeferred, onNextQuestion, pendingChoice, submitted],
  );

  const handleEnterShortcut = useCallback(() => {
    if (enterDecision === "submit") {
      if (question.kind !== "numeric-estimate") handleSubmitChoice();
    } else if (enterDecision === "next") {
      onNextQuestion?.();
    }
  }, [enterDecision, handleSubmitChoice, onNextQuestion, question.kind]);

  const toggleScratchpadEditing = useCallback(() => {
    setScratchpadEditing((v) => !v);
  }, []);

  useDrillShortcuts({
    enabled: globalShortcuts,
    optionKeys,
    onSelectOption: optionKeys ? (key) => selectChoice(key) : undefined,
    onEnter: enterDecision !== "noop" ? handleEnterShortcut : undefined,
    onToggleScratchpad: showScratchpad ? toggleScratchpadEditing : undefined,
  });

  const handleSubmitEstimate = () => {
    if (submitted || !question.estimateSpec) return;
    const cleaned = estimateInput.trim().replace(/,/gu, "");
    const analysis = analyzeCalcInput(
      {
        answerValue: question.estimateSpec.answerValue,
        tolerance: question.estimateSpec.tolerance,
        unit: question.estimateSpec.unit,
      },
      cleaned,
    );
    if (analysis.value === null) return;
    justSubmittedRef.current = true;
    const durationMs = computeElapsedMs();
    submitAnswer({
      questionId: question.id,
      lessonId: question.lessonId,
      source: attemptSource,
      choice: cleaned,
      correct: analysis.correct,
      durationMs,
    });
    onSubmitted?.(analysis.correct, durationMs);
  };

  const estimateAnalysis = useMemo(() => {
    if (!submitted || !question.estimateSpec || submittedChoice === null) {
      return null;
    }
    return analyzeCalcInput(
      {
        answerValue: question.estimateSpec.answerValue,
        tolerance: question.estimateSpec.tolerance,
        unit: question.estimateSpec.unit,
      },
      submittedChoice,
    );
  }, [question.estimateSpec, submitted, submittedChoice]);

  const estimateTrapDiagnosis = useMemo(() => {
    if (
      !submitted ||
      !question.estimateSpec ||
      !estimateAnalysis ||
      estimateAnalysis.correct ||
      estimateAnalysis.value === null
    ) {
      return null;
    }
    const stemPlain =
      typeof question.stem === "string"
        ? question.stem
        : question.stem.map((t) => t.text).join("");
    return diagnoseCalcEstimateTrap({
      stemText: stemPlain,
      answerValue: question.estimateSpec.answerValue,
      userValue: estimateAnalysis.value,
      tolerance: question.estimateSpec.tolerance,
    });
  }, [estimateAnalysis, question.estimateSpec, question.stem, submitted]);

  const handleGiveUpChoice = useCallback(() => {
    if (isDeferred || submitted || submittingServer) return;
    justSubmittedRef.current = true;
    const durationMs = computeElapsedMs();
    if (onServerSubmit) {
      void onServerSubmit("__GIVE_UP__", durationMs);
      return;
    }
    submitAnswer({
      questionId: question.id,
      lessonId: question.lessonId,
      source: attemptSource,
      choice: "__GIVE_UP__",
      correct: false,
      durationMs,
    });
    if (!errorTags.includes("不会")) {
      setErrorTags(question.id, [...errorTags, "不会"]);
    }
    onSubmitted?.(false, durationMs);
  }, [
    attemptSource,
    computeElapsedMs,
    errorTags,
    isDeferred,
    onServerSubmit,
    onSubmitted,
    question.id,
    question.lessonId,
    setErrorTags,
    submitAnswer,
    submitted,
    submittingServer,
  ]);

  const isQbankCourse = courseKey.startsWith("qbank:");
  const toggleErrorTag = (tag: LearningErrorTag) => {
    const adding = !errorTags.includes(tag);
    const next = adding
      ? [...errorTags, tag]
      : errorTags.filter((t) => t !== tag);
    setErrorTags(question.id, next);
    setTagFeedback(
      adding
        ? isQbankCourse
          ? `已标记「${tag}」并同步至题库错题本`
          : `已标记「${tag}」并同步至错题与笔记`
        : `已取消「${tag}」`,
    );
  };

  const resolvedZoomable =
    zoomable ??
    (Boolean(question.stemMedia) ||
      question.options.some((opt) => Boolean(opt.media)));
  const hasOptionMedia = question.options.some((opt) => Boolean(opt.media));
  const isPureVisualOptions =
    hasOptionMedia &&
    question.options.every((opt) => !hasVisibleOptionText(opt.text));
  const revealHint = submitted || showHintBeforeSubmit;
  const nextPrescription = useMemo(
    () =>
      submitted && !isCorrect
        ? getNextPracticePrescription(
            courseKey,
            errorTags,
            hideDefaultErrorTagLink,
          )
        : null,
    [courseKey, errorTags, hideDefaultErrorTagLink, isCorrect, submitted],
  );
  const defaultScheduleNote = useMemo(() => {
    if (scheduleFeedback) return scheduleFeedback;
    if (!submitted) return null;
    if (!isCorrect) {
      if (qState?.leech) {
        return isQbankCourse
          ? `顽固错题（累计错 ${qState.lapses} 次）已排入明日复测，建议优先复盘薄弱题型`
          : `顽固错题（累计错 ${qState.lapses} 次）已排入明日复测，建议回原课重学方法`;
      }
      return isQbankCourse
        ? "已加入题库错题本 · 明天复测，可随时盲测清零"
        : "已加入错题本 · 明天复测，可随时在「错题与笔记」原地清零";
    }
    if (qState?.dueAt) {
      const refAt = qState.currentAt ?? qState.dueAt;
      const days = Math.max(
        1,
        Math.round((qState.dueAt - refAt) / (24 * 60 * 60 * 1000)),
      );
      const downgradeTag = qState.errorTags.find((t) =>
        XINGCE_DOWNGRADE_ERROR_TAGS.has(t),
      );
      if (downgradeTag) {
        return `已标记「${downgradeTag}」· ${days} 天后复测（暂不计入过关）`;
      }
      return `已答对 · ${days} 天后复测`;
    }
    return "本机已保存";
  }, [isCorrect, isQbankCourse, qState, scheduleFeedback, submitted]);

  return (
    <HintHighlightProvider>
      <article
        tabIndex={-1}
        data-practice-question={question.id}
        onKeyDown={(e) => {
          if (globalShortcuts) return;
          const action = resolveDrillShortcut(
            {
              key: e.key,
              code: e.code,
              shiftKey: e.shiftKey,
              ctrlKey: e.ctrlKey,
              metaKey: e.metaKey,
              altKey: e.altKey,
              defaultPrevented: e.defaultPrevented,
              targetEditable: isEditableTarget(e.target),
              targetInteractive: isInteractiveControlTarget(e.target),
            },
            {
              optionKeys,
              canEnter: enterDecision !== "noop",
              canToggleScratchpad: showScratchpad,
            },
          );
          if (!action) return;
          e.preventDefault();
          if (action.type === "select-option") selectChoice(action.optionKey);
          else if (action.type === "enter") handleEnterShortcut();
          else if (action.type === "toggle-scratchpad") {
            toggleScratchpadEditing();
          }
        }}
        className={cn(
          "riso-sheet relative p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          scratchpadEditing && "border-accent/70",
        )}
      >
        <div className="space-y-4">
          {/* 顶部元信息行：题号 + 题源分级 + 原稿页跳转 + 计时/草稿/收藏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[4px] bg-surface-2 px-2 py-0.5 font-mono text-xs font-medium num text-ink">
              {indexLabel}
            </span>
            {!hideSourceBeforeSubmit || submitted ? (
              <SourceBadge question={question} revealHint={revealHint} />
            ) : (
              <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-subtle">
                来源已隐去
              </span>
            )}
            {question.isFiveOption ? (
              <span className="rounded-[4px] border border-warning/30 bg-warning-soft px-1.5 py-0.5 text-2xs text-warning">
                5 选项拓展
              </span>
            ) : null}
            {revealHint
              ? question.sourcePageNumbers.map((pn) =>
                  onOpenSourcePage ? (
                    <button
                      key={pn}
                      type="button"
                      onClick={() => onOpenSourcePage(pn)}
                      className="tap-compact inline-flex min-h-7 items-center gap-1 rounded-[4px] border border-line px-2 py-0.5 font-mono text-2xs num text-muted hover:border-accent/50 hover:text-accent"
                    >
                      <FileImage className="size-3" aria-hidden />
                      原稿 p.{pn}
                    </button>
                  ) : null,
                )
              : null}
          </div>

          <div className="flex items-center gap-2">
            {isDeferred ? (
              <span className="inline-flex items-center rounded-control border border-line bg-surface-2 px-2 py-0.5 font-mono text-2xs text-muted">
                {pendingChoice ? `已选 ${pendingChoice}` : "未作答"}
              </span>
            ) : !submitted ? (
              <QuestionElapsedClock resetKey={clockResetKey} />
            ) : (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-control px-2 py-0.5 text-xs font-medium",
                  isCorrect
                    ? "bg-positive-soft text-positive"
                    : "bg-negative-soft text-negative",
                )}
              >
                {isCorrect ? (
                  <>
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    {qState?.firstAttemptCorrect === false
                      ? "重做答对（首答错）"
                      : "答对"}
                  </>
                ) : (
                  <>
                    <XCircle className="size-3.5" aria-hidden />
                    {submittedChoice === "__GIVE_UP__"
                      ? `未选（不会）· 答案 ${question.answer}`
                      : `答错 · 答案 ${question.answer}`}
                  </>
                )}
              </span>
            )}

            {showScratchpad ? (
              <LazyQuestionScratchpadButton
                questionId={scratchpadTargetId ?? question.id}
                courseKey={courseKey}
                editing={scratchpadEditing}
                onToggle={() => setScratchpadEditing((v) => !v)}
                customStorage={customScratchpadStorage}
              />
            ) : null}

            <button
              type="button"
              onClick={() => toggleFavorite(question.id, question.lessonId)}
              aria-pressed={favorite}
              aria-label={favorite ? "取消收藏本题" : "收藏本题"}
              title={favorite ? "取消收藏" : "收藏本题"}
              className={cn(
                "riso-tool tap-expand inline-flex size-8 items-center justify-center text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                favorite
                  ? "border-mark/60 bg-mark-soft text-mark"
                  : "text-muted hover:text-ink",
              )}
            >
              <Star
                className={cn("size-3.5", favorite && "fill-mark")}
                aria-hidden
              />
            </button>
          </div>
        </div>

        {/* 剧透防护：提交后才揭晓原 block.title 里的考点/方法提示 */}
        {revealHint && question.methodHintTitle ? (
          <p className="rounded-control border border-accent/25 bg-accent-soft px-3 py-1.5 text-xs text-accent">
            考点/解法定位：
            {question.methodHintTitle.replace(/^真题\s*\d+\s*·\s*/u, "")}
          </p>
        ) : null}

        {/* 题干与图表 */}
        <div className="space-y-3">
          {!hideSharedMaterial && question.materialGroup ? (
            <div className="space-y-2.5 rounded-control border border-line bg-surface-2/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-1.5">
                <span className="text-xs font-medium text-ink">
                  {question.materialGroup.title}
                </span>
                <span className="rounded-[4px] border border-accent/25 bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] num text-accent">
                  第 {question.materialGroup.questionIndex} /{" "}
                  {question.materialGroup.totalInGroup} 问
                </span>
              </div>
              {typeof question.materialGroup.stem === "string" ? (
                <div className="whitespace-pre-wrap text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85] text-ink">
                  {question.materialGroup.stem}
                </div>
              ) : (
                <HighlightedParagraph
                  tokens={question.materialGroup.stem}
                  tutorialKey={courseKey}
                  className="text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85]"
                />
              )}
              {question.materialGroup.stemTable ? (
                <DataTable
                  table={question.materialGroup.stemTable}
                  renderText={(tokens) => (
                    <HighlightedRichText
                      tokens={tokens}
                      tutorialKey={courseKey}
                    />
                  )}
                />
              ) : null}
            </div>
          ) : null}

          {question.stemMedia && question.stemMediaLayout === "above" ? (
            <Figure
              media={
                revealHint
                  ? question.stemMedia
                  : {
                      ...question.stemMedia,
                      alt: `${indexLabel} 题干图（点击放大查看）`,
                      caption: undefined,
                    }
              }
              tutorialKey={courseKey}
              zoomable={resolvedZoomable}
            />
          ) : null}

          {typeof question.stem === "string" ? (
            <div className="whitespace-pre-wrap text-[length:calc(15px*var(--wb-scale,1))] leading-[1.9] text-ink">
              {question.stem}
            </div>
          ) : (
            <HighlightedParagraph
              tokens={question.stem}
              tutorialKey={courseKey}
              className="whitespace-pre-wrap text-[length:calc(15px*var(--wb-scale,1))] leading-[1.9]"
            />
          )}

          {question.sudokuSpec ? (
            <SudokuGrid
              spec={question.sudokuSpec}
              interactive={!submitted}
              submitted={submitted}
            />
          ) : question.stemTable ? (
            <DataTable
              table={question.stemTable}
              renderText={(tokens) => (
                <HighlightedRichText tokens={tokens} tutorialKey={courseKey} />
              )}
            />
          ) : null}

          {question.stemMedia && question.stemMediaLayout !== "above" ? (
            <Figure
              media={
                revealHint
                  ? question.stemMedia
                  : {
                      ...question.stemMedia,
                      alt: `${indexLabel} 题干图（点击放大查看）`,
                      caption: undefined,
                    }
              }
              tutorialKey={courseKey}
              zoomable={resolvedZoomable}
            />
          ) : null}
        </div>

        {/* 交互作答区：选择题 vs 数值估算 */}
        {question.kind === "numeric-estimate" && question.estimateSpec ? (
          <div className="space-y-3 rounded-control border border-line bg-surface-2/40 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`est-${question.id}`}
                className="text-xs font-medium text-ink"
              >
                输入估算数值：
              </label>
              <input
                id={`est-${question.id}`}
                type="text"
                inputMode="decimal"
                disabled={submitted}
                value={submitted ? (submittedChoice ?? "") : estimateInput}
                onChange={(e) => {
                  setEstimateInput(e.target.value);
                  saveDraft({
                    questionId: question.id,
                    lessonId: question.lessonId,
                    choice: null,
                    excludedKeys: [],
                    payload: e.target.value,
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSubmitEstimate();
                }}
                placeholder="例如 597"
                className="h-9 w-36 rounded-control border border-line bg-surface px-3 font-mono text-sm num text-ink focus:border-accent"
              />
              {question.estimateSpec.unit ? (
                <span className="text-xs text-muted">
                  {question.estimateSpec.unit}
                </span>
              ) : null}
              {!submitted ? (
                <button
                  type="button"
                  onClick={handleSubmitEstimate}
                  disabled={estimateInput.trim().length === 0}
                  className="tap-control ml-auto rounded-control bg-accent px-4 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong disabled:opacity-40"
                >
                  提交估算
                </button>
              ) : null}
            </div>

            {!submitted && question.estimateSpec.hint ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowEstimateHint((v) => !v)}
                  className="inline-flex items-center gap-1 text-2xs text-accent hover:underline"
                >
                  <Lightbulb className="size-3" aria-hidden />
                  {showEstimateHint ? "收起方向提示" : "需要算前方向提示？"}
                </button>
                {showEstimateHint ? (
                  <div className="mt-1.5 text-xs text-muted">
                    {typeof question.estimateSpec.hint === "string" ? (
                      question.estimateSpec.hint
                    ) : (
                      <RichText
                        tokens={question.estimateSpec.hint}
                        courseKey={courseKey}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}

            {submitted ? (
              <div className="space-y-1.5 text-xs">
                <p className="font-mono num text-muted">
                  参考答案：{question.estimateSpec.answerValue}{" "}
                  {question.estimateSpec.unit ?? ""}（允许容差 ±
                  {question.estimateSpec.tolerance}）
                </p>
                {estimateAnalysis ? (
                  <p className="text-muted">
                    {estimateAnalysis.direction === "exact"
                      ? "精确命中！"
                      : estimateAnalysis.direction === "over"
                        ? `偏高 ${Math.abs(estimateAnalysis.diff ?? 0).toFixed(2).replace(/\.00$/, "")}`
                        : `偏低 ${Math.abs(estimateAnalysis.diff ?? 0).toFixed(2).replace(/\.00$/, "")}`}
                    {estimateAnalysis.relativeError !== null
                      ? `（相对误差 ${(estimateAnalysis.relativeError * 100).toFixed(1)}%）`
                      : ""}
                    {estimateAnalysis.magnitudeFactor !== null
                      ? ` · 疑似数量级差 ${estimateAnalysis.magnitudeFactor} 倍（检查小数点或单位换算）`
                      : ""}
                    {estimateAnalysis.percentLooksDecimal
                      ? " · 单位为 %，请填百分数数值（如 12.5 而非 0.125）"
                      : ""}
                  </p>
                ) : null}
                {estimateTrapDiagnosis ? (
                  <p className="rounded-[4px] border border-negative/30 bg-negative-soft/70 px-2.5 py-1.5 text-xs leading-5 text-ink">
                    <span className="font-semibold text-negative">错因定位：</span>
                    {estimateTrapDiagnosis}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2.5">
            <ul
              className={
                isPureVisualOptions
                  ? submitted
                    ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                    : "grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                  : hasOptionMedia
                    ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                    : "space-y-2"
              }
            >
              {question.options.map((opt) => {
                const isSelected = submitted
                  ? submittedChoice === opt.key
                  : pendingChoice === opt.key;
                const isAnswer = opt.key === question.answer;
                const isExcluded = !submitted && excludedSet.has(opt.key);
                const showOptText = hasVisibleOptionText(opt.text);
                const notePlain =
                  opt.note !== undefined
                    ? typeof opt.note === "string"
                      ? opt.note
                      : opt.note.map((t) => t.text).join("")
                    : "";

                let rowStyle =
                  "border-line bg-surface hover:border-line-strong";
                if (submitted) {
                  if (isAnswer) {
                    rowStyle = "border-positive/60 bg-positive-soft";
                  } else if (isSelected && !isAnswer) {
                    rowStyle = "border-negative/60 bg-negative-soft";
                  } else {
                    rowStyle = "border-line bg-surface/60 opacity-85";
                  }
                } else if (isSelected) {
                  rowStyle = "border-accent bg-accent-soft";
                } else if (isExcluded) {
                  rowStyle = "border-line bg-surface-2/40 opacity-50";
                }

                if (isPureVisualOptions) {
                  return (
                    <li key={opt.key} className="h-full">
                      <div
                        className={cn(
                          "flex h-full flex-col rounded-control border p-2.5 transition-colors",
                          rowStyle,
                        )}
                      >
                        <div className="mb-2 flex items-center justify-between gap-1.5">
                          <span
                            className={cn(
                              "grid size-6 shrink-0 place-items-center rounded-[4px] border font-mono text-xs font-medium",
                              submitted && isAnswer
                                ? "border-positive bg-positive text-accent-ink"
                                : submitted && isSelected && !isAnswer
                                  ? "border-negative bg-negative text-accent-ink"
                                  : isSelected
                                    ? "border-accent bg-accent text-accent-ink"
                                    : "border-line bg-surface-2 text-ink",
                            )}
                          >
                            {opt.key}
                          </span>

                          <div className="flex items-center gap-0.5">
                            {opt.media && resolvedZoomable ? (
                              <OptionZoomButton
                                media={
                                  revealHint
                                    ? opt.media
                                    : { ...opt.media, alt: `选项 ${opt.key} 图形` }
                                }
                                optionKey={opt.key}
                                courseKey={courseKey}
                              />
                            ) : null}
                            {!submitted ? (
                              <button
                                type="button"
                                onClick={() => toggleExclude(opt.key)}
                                aria-pressed={isExcluded}
                                aria-label={isExcluded ? `取消排除选项 ${opt.key}` : `排除选项 ${opt.key}`}
                                title={isExcluded ? "取消排除" : "排除此项"}
                                className={cn(
                                  "tap-expand inline-flex size-8 sm:size-7 shrink-0 items-center justify-center rounded-[4px] border text-2xs transition-colors",
                                  isExcluded
                                    ? "border-warning/40 bg-warning-soft text-warning"
                                    : "border-transparent text-subtle hover:border-line hover:text-ink",
                                )}
                              >
                                <X className="size-3.5" aria-hidden />
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={submitted}
                          onClick={() => selectChoice(opt.key)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && isSelected && !submitted) {
                              if (!isDeferred) {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSubmitChoice();
                              } else if (onNextQuestion) {
                                e.preventDefault();
                                e.stopPropagation();
                                onNextQuestion();
                              }
                            }
                          }}
                          aria-pressed={isSelected}
                          aria-label={`选择选项 ${opt.key}`}
                          className="flex flex-1 flex-col items-center justify-center rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          {opt.media ? (
                            <div
                              className={cn(
                                "flex w-full items-center justify-center rounded-card border border-line bg-media-paper p-2",
                                isExcluded && "opacity-60 grayscale",
                              )}
                            >
                              <img
                                src={toAssetUrl(opt.media.src, courseKey)}
                                alt={
                                  revealHint
                                    ? opt.media.alt || `选项 ${opt.key}`
                                    : `选项 ${opt.key} 图形`
                                }
                                loading="lazy"
                                decoding="async"
                                className={cn(
                                  "mx-auto block max-h-36 w-auto max-w-full object-contain",
                                  isBlendableRasterMedia(opt.media) &&
                                    "media-bitmap-blend",
                                )}
                              />
                            </div>
                          ) : null}
                        </button>

                        {submitted && notePlain.length > 0 ? (
                          <p
                            data-option-note={opt.key}
                            className={cn(
                              "mt-2 rounded-[4px] px-2.5 py-1.5 text-xs leading-5",
                              opt.noteTone === "positive"
                                ? "bg-positive/10 text-positive"
                                : opt.noteTone === "negative"
                                  ? "bg-negative/10 text-negative"
                                  : "bg-surface-2 text-muted",
                            )}
                          >
                            {typeof opt.note === "string" ? (
                              opt.note
                            ) : (
                              <RichText
                                tokens={opt.note!}
                                courseKey={courseKey}
                              />
                            )}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={opt.key}>
                    <div
                      className={cn(
                        "flex h-full items-center gap-2 rounded-control border px-3 py-1 transition-colors",
                        rowStyle,
                      )}
                    >
                      <button
                        type="button"
                        disabled={submitted}
                        onClick={() => selectChoice(opt.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && isSelected && !submitted) {
                            if (!isDeferred) {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSubmitChoice();
                            } else if (onNextQuestion) {
                              e.preventDefault();
                              e.stopPropagation();
                              onNextQuestion();
                            }
                          }
                        }}
                        aria-pressed={isSelected}
                        className="flex min-h-11 min-w-0 flex-1 items-start gap-2.5 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <span
                          className={cn(
                            "mt-0.5 grid size-6 shrink-0 place-items-center rounded-[4px] border font-mono text-xs font-medium",
                            submitted && isAnswer
                              ? "border-positive bg-positive text-accent-ink"
                              : submitted && isSelected && !isAnswer
                                ? "border-negative bg-negative text-accent-ink"
                                : isSelected
                                  ? "border-accent bg-accent text-accent-ink"
                                  : "border-line bg-surface-2 text-ink",
                          )}
                        >
                          {opt.key}
                        </span>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          {showOptText ? (
                            <div
                              className={cn(
                                "text-[length:calc(14.5px*var(--wb-scale,1))] leading-[1.7] text-ink",
                                isExcluded && "line-through",
                              )}
                            >
                              {typeof opt.text === "string" ? (
                                opt.text
                              ) : (
                                <HighlightedRichText
                                  tokens={opt.text!}
                                  tutorialKey={courseKey}
                                />
                              )}
                            </div>
                          ) : null}

                          {opt.media ? (
                            <Figure
                              media={opt.media}
                              tutorialKey={courseKey}
                              zoomable={false}
                            />
                          ) : null}

                          {/* 提交后统一呈现逐项选项诊断 */}
                          {submitted && notePlain.length > 0 ? (
                            <p
                              data-option-note={opt.key}
                              className={cn(
                                "rounded-[4px] px-2.5 py-1.5 text-xs leading-5",
                                opt.noteTone === "positive"
                                  ? "bg-positive/10 text-positive"
                                  : opt.noteTone === "negative"
                                    ? "bg-negative/10 text-negative"
                                    : "bg-surface-2 text-muted",
                              )}
                            >
                              {typeof opt.note === "string" ? (
                                opt.note
                              ) : (
                                <RichText
                                  tokens={opt.note!}
                                  courseKey={courseKey}
                                />
                              )}
                            </p>
                          ) : null}
                        </div>
                      </button>

                      <div className="mt-0.5 flex shrink-0 items-center gap-0.5">
                        {opt.media && resolvedZoomable ? (
                          <OptionZoomButton
                            media={opt.media}
                            optionKey={opt.key}
                            courseKey={courseKey}
                          />
                        ) : null}
                        {!submitted ? (
                          <button
                            type="button"
                            onClick={() => toggleExclude(opt.key)}
                            aria-pressed={isExcluded}
                            aria-label={isExcluded ? `取消排除选项 ${opt.key}` : `排除选项 ${opt.key}`}
                            title={isExcluded ? "取消排除" : "排除此项"}
                            className={cn(
                              "tap-expand inline-flex size-8 sm:size-7 shrink-0 items-center justify-center rounded-[4px] border text-2xs transition-colors",
                              isExcluded
                                ? "border-warning/40 bg-warning-soft text-warning"
                                : "border-transparent text-subtle hover:border-line hover:text-ink",
                            )}
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {!submitted && !isDeferred ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-2xs text-subtle">
                  提示：点击选项选定，点右侧 × 可排除干扰项；按 Enter 提交
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submittingServer}
                    onClick={handleGiveUpChoice}
                    className="tap-control inline-flex min-h-11 sm:min-h-9 items-center gap-1 rounded-control border border-line bg-surface px-3.5 py-2 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:bg-surface-2 hover:text-ink disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    不会，直接看解析
                  </button>
                  <button
                    type="button"
                    disabled={!pendingChoice || submittingServer}
                    onClick={handleSubmitChoice}
                    className="tap-control inline-flex min-h-11 sm:min-h-9 items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Check className="size-3.5" aria-hidden />
                    {submittingServer ? "判分中..." : "提交判定"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* 提交后：醒目对错反馈条 + 完整解析 + 快捷错因标签 + 原课直达 / 重做 */}
        {submitted ? (
          <div className="space-y-4 border-t border-line pt-4">
            <div
              ref={feedbackBannerRef}
              role="status"
              aria-live="polite"
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-control border px-3.5 py-2.5 text-xs",
                isCorrect
                  ? "border-positive/45 bg-positive-soft text-ink"
                  : "border-negative/45 bg-negative-soft text-ink",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                {isCorrect ? (
                  <CheckCircle2
                    className="size-4 shrink-0 text-positive"
                    aria-hidden
                  />
                ) : (
                  <XCircle
                    className="size-4 shrink-0 text-negative"
                    aria-hidden
                  />
                )}
                <span
                  className={cn(
                    "font-semibold",
                    isCorrect ? "text-positive" : "text-negative",
                  )}
                >
                  {isCorrect
                    ? qState?.firstAttemptCorrect === false
                      ? "重做答对（首答错）"
                      : "回答正确"
                    : submittedChoice === "__GIVE_UP__"
                      ? `未选（不会）· 正确答案 ${question.answer}`
                      : `回答错误 · 正确答案 ${question.answer}`}
                </span>
                {qState?.leech ? (
                  <span className="inline-flex items-center rounded-[4px] border border-negative/50 bg-surface px-1.5 py-0.5 text-2xs font-bold text-negative num">
                    顽固错题 · 错 {qState.lapses} 次
                  </span>
                ) : null}
                <span className="text-muted num">
                  {defaultScheduleNote ?? "本机已保存"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {!isCorrect && onBackToMethods ? (
                  <button
                    type="button"
                    onClick={onBackToMethods}
                    className="inline-flex items-center gap-1 font-medium text-mark hover:underline"
                  >
                    回看本节方法
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </button>
                ) : null}
                {nextPrescription ? (
                  <Link
                    href={nextPrescription.href}
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    下一步：{nextPrescription.label}
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                ) : null}
                {question.relatedLessonId && question.relatedMethodLabel ? (
                  <Link
                    href={`/tutorials/${courseKey}/${question.relatedLessonId}`}
                    className="inline-flex items-center gap-1 font-medium text-mark hover:underline"
                  >
                    对应方法：{question.relatedMethodLabel}
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                ) : null}
                {lessonHref ? (
                  <Link
                    href={lessonHref}
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    回原课看方法{lessonLabel ? ` · ${lessonLabel}` : ""}
                    <ArrowUpRight className="size-3.5" aria-hidden />
                  </Link>
                ) : null}
              </div>
            </div>

            {!hideDefaultAnalysis ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-accent">
                  解析拆解
                </p>
                <div className="space-y-2">
                  {question.analysis.map((para, i) => (
                    <HighlightedParagraph
                      key={i}
                      tokens={para}
                      tutorialKey={courseKey}
                    />
                  ))}
                </div>
                {question.analysisSupplements ? (
                  <AnalysisSupplements
                    supplements={question.analysisSupplements}
                    tutorialKey={courseKey}
                  />
                ) : null}
              </div>
            ) : null}

            {postSubmitExtra}

            {/* 一键错因标签（点即写入 learning.db，无需多一步弹窗） */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface-2/50 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-2xs text-subtle">
                  <Bookmark className="mr-1 inline size-3" aria-hidden />
                  {isCorrect ? "复盘标签（可选）：" : "记录错因（自动排期复习）："}
                </span>
                {getErrorTagsForCourse(courseKey).map((tag) => {
                  const active = errorTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleErrorTag(tag)}
                      aria-pressed={active}
                      className={cn(
                        "tap-compact inline-flex min-h-9 sm:min-h-7 items-center rounded-[4px] border px-2.5 py-1 text-2xs transition-colors",
                        active
                          ? "border-mark bg-mark-soft font-medium text-ink"
                          : "border-line bg-surface text-muted hover:text-ink",
                      )}
                    >
                      {tag}
                    </button>
                  );
                })}
                {tagFeedback ? (
                  <span
                    role="status"
                    aria-live="polite"
                    className="ml-1 text-2xs font-medium text-mark"
                  >
                    {tagFeedback}
                  </span>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => redoQuestions([question.id])}
                className="tap-expand inline-flex min-h-9 sm:min-h-7 items-center gap-1 rounded-[4px] px-2 py-1 text-2xs text-muted hover:bg-surface hover:text-ink"
              >
                <RotateCcw className="size-3" aria-hidden />
                重做本题（保留首答记录）
              </button>
            </div>

            {onSaveNote ? (
              <div className="rounded-control border border-line bg-surface-2/30 px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteOpen((v) => !v)}
                    aria-expanded={noteOpen}
                    className="text-xs font-medium text-muted transition-colors hover:text-ink"
                  >
                    {noteOpen ? "收起本题笔记" : noteDraft.trim() ? "查看 / 编辑本题笔记" : "+ 添加本题笔记 / 错因复盘"}
                  </button>
                  {noteSaved ? (
                    <span role="status" aria-live="polite" className="text-2xs text-positive">
                      已自动保存
                    </span>
                  ) : null}
                </div>
                {noteOpen ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={3}
                      aria-label="本题笔记与错因复盘"
                      value={noteDraft}
                      onChange={(e) => {
                        setNoteDraft(e.target.value);
                        setNoteSaved(false);
                      }}
                      onBlur={() => {
                        if (noteDraft !== (adapterNoteText ?? "")) {
                          onSaveNote(question.id, noteDraft, question.lessonId);
                          setNoteSaved(true);
                        }
                      }}
                      placeholder="记录本题题眼、干扰项特征或个人易错思路…"
                      className="w-full rounded-control border border-line bg-canvas/60 px-3 py-2 text-xs leading-5 text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveNote(question.id, noteDraft, question.lessonId);
                          setNoteSaved(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-2xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
                      >
                        <Check className="size-3" aria-hidden />
                        保存笔记
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        </div>

        {/* 按需懒加载整卡透明手写叠加层 */}
        {showScratchpad ? (
          <LazyQuestionScratchpad
            questionId={scratchpadTargetId ?? question.id}
            courseKey={courseKey}
            editing={scratchpadEditing}
            onExit={() => setScratchpadEditing(false)}
            customStorage={customScratchpadStorage}
          />
        ) : null}
      </article>
    </HintHighlightProvider>
  );
}
