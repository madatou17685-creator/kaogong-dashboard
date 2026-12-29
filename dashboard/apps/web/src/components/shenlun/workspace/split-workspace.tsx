"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  GripVertical,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Rows2,
} from "lucide-react";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import type {
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
  ShenlunEssayAssetRecord,
  ShenlunInputMedium,
  ShenlunPaperSessionReport,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import {
  formatShenlunDuration,
  type ShenlunScaffoldData,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  parseScaffold,
  useShenlunWorkspace,
} from "@/components/shenlun/workspace/use-shenlun-workspace";
import { MaterialAnnotator } from "@/components/shenlun/workspace/material-annotator";
import {
  WritingEditor,
  countNonSpaceChars,
  layoutShenlunText,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import {
  resolveShenlunWordLimit,
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "@/lib/shenlun-small-checks";
import {
  computePaperPacingPlan,
  computeSingleQuestionBudgetMin,
} from "@/lib/shenlun-pacing";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import {
  buildReferenceTabLabels,
  computeHonestPointConsensus,
} from "@/components/shenlun/workspace/diagnosis-panel-meta";
import { cn } from "@/lib/cn";

const DynamicBailuSmallBar = dynamic(
  () =>
    import("@/components/shenlun/workspace/bailu-small-bar").then(
      (mod) => mod.BailuSmallBar,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[44px] px-3 py-2 text-2xs text-subtle">
        正在加载小题审题与要点工具栏…
      </div>
    ),
  },
);

const DynamicYuanDongEssayPanel = dynamic(
  () =>
    import("@/components/shenlun/workspace/yuandong-essay-panel").then(
      (mod) => mod.YuanDongEssayPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[44px] px-3 py-2 text-2xs text-subtle">
        正在加载大作文立意与结构工具栏…
      </div>
    ),
  },
);

const DynamicArsenalSideDrawer = dynamic(
  () =>
    import("@/components/shenlun/workspace/arsenal-side-drawer").then(
      (mod) => mod.ArsenalSideDrawer,
    ),
  { ssr: false },
);

const DynamicDiagnosisPanel = dynamic(
  () =>
    import("@/components/shenlun/workspace/diagnosis-panel").then(
      (mod) => mod.DiagnosisPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[360px] p-4 text-xs text-subtle">
        正在加载对照复盘与采分诊断面板…
      </div>
    ),
  },
);

const DynamicDiagnosisReferenceViewer = dynamic(
  () =>
    import("@/components/shenlun/workspace/diagnosis-reference-viewer").then(
      (mod) => mod.DiagnosisReferenceViewer,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[180px] p-4 text-xs text-subtle">
        正在加载参考答案对照视图…
      </div>
    ),
  },
);

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function hydrateInitialScaffold(
  draftScaffoldJson: string | null,
  initialData: ShenlunQuestionWorkspaceData,
  importedOutline?: SavedEssayOutlineDraft | null,
): ShenlunScaffoldData {
  const base = parseScaffold(draftScaffoldJson);
  if (
    importedOutline &&
    (!base.essayOutline ||
      (!base.essayOutline.title.trim() && !base.essayOutline.thesis.trim()))
  ) {
    base.essayOutline = {
      themeType: importedOutline.pickedTheme || "",
      title: importedOutline.title,
      thesis: importedOutline.thesis,
      points: [
        importedOutline.pts[0] ?? "",
        importedOutline.pts[1] ?? "",
        importedOutline.pts[2] ?? "",
      ],
      materialBasis: "",
    };
  }
  if (
    !base.audit &&
    initialData.smallWork?.auditJson
  ) {
    try {
      const parsed = JSON.parse(initialData.smallWork.auditJson) as {
        general?: { verb?: string; object?: string; scope?: string; form?: string };
      };
      if (parsed.general) {
        base.audit = {
          scope: parsed.general.scope ?? "",
          object: parsed.general.object ?? "",
          questionType: parsed.general.verb ?? "",
          form: parsed.general.form ?? "",
        };
      }
    } catch {
      // ignore invalid studio json
    }
  }
  if (
    (!base.smallGroups || base.smallGroups.length === 0) &&
    initialData.smallWork?.bucketsJson
  ) {
    try {
      const parsed = JSON.parse(initialData.smallWork.bucketsJson) as {
        groups?: ShenlunScaffoldData["smallGroups"];
      };
      if (Array.isArray(parsed.groups) && parsed.groups.length > 0) {
        base.smallGroups = parsed.groups;
      }
    } catch {
      // ignore
    }
  }
  if (!base.essayOutline && initialData.essayWork?.slotsJson) {
    try {
      const parsed = JSON.parse(initialData.essayWork.slotsJson) as {
        title?: string;
        thesis?: string;
        point1?: string;
        point2?: string;
        point3?: string;
        point4?: string;
        pointCount?: number;
      };
      const pts: string[] = [
        parsed.point1 ?? "",
        parsed.point2 ?? "",
        parsed.point3 ?? "",
      ];
      if (parsed.pointCount === 4 || parsed.point4) {
        pts.push(parsed.point4 ?? "");
      }
      if (parsed.title || parsed.thesis || pts.some(Boolean)) {
        base.essayOutline = {
          themeType: "",
          title: parsed.title ?? "",
          thesis: parsed.thesis ?? "",
          points:
            pts.length >= 4
              ? [pts[0] ?? "", pts[1] ?? "", pts[2] ?? "", pts[3] ?? ""]
              : [pts[0] ?? "", pts[1] ?? "", pts[2] ?? ""],
          materialBasis: "",
        };
      }
    } catch {
      // ignore
    }
  }
  return base;
}

export interface ExamPauseState {
  pauseCount: number;
  pausedTotalSec: number;
  pausedAt: number | null;
}

function formatPauseMinutes(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  if (safe === 0) return "0 分钟";
  if (safe < 60) return `${Math.max(0.1, Math.round((safe / 60) * 10) / 10)} 分钟（${safe} 秒）`;
  const mins = Math.round((safe / 60) * 10) / 10;
  return `${String(mins).replace(/\.0$/, "")} 分钟`;
}

/** 暂停遮罩内的独立计时显示，避免每秒触发整页重渲染 */
function ExamPauseOverlay({
  paperTitle,
  pauseCount,
  pausedTotalSec,
  pausedAt,
  onResume,
}: {
  paperTitle: string;
  pauseCount: number;
  pausedTotalSec: number;
  pausedAt: number;
  onResume: () => void;
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const currentPauseSec = Math.max(0, Math.floor((nowMs - pausedAt) / 1000));
  const cumulativeSec = pausedTotalSec + currentPauseSec;

  return (
    <div
      data-shenlun-exam-pause-overlay
      role="dialog"
      aria-modal="true"
      aria-label="整卷模考已暂停"
      className="fixed inset-0 z-50 flex items-center justify-center bg-canvas p-4"
    >
      <div className="riso-card w-full max-w-md space-y-4 bg-surface p-6 text-center">
        <div className="mx-auto inline-flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-riso-butter text-riso-ink">
          <Pause className="size-5" aria-hidden />
        </div>
        <div className="space-y-1.5">
          <p className="text-2xs font-bold text-mark">{paperTitle}</p>
          <h2 className="font-display text-lg font-bold text-ink">
            整卷模考已临时暂停
          </h2>
          <p className="text-xs leading-6 text-muted">
            题干、给定资料与编辑区已自动隐藏，防止占用免费审题时间；本次暂停次数与时长将如实记录在交卷成绩单中。
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-control border border-line bg-surface-2/80 p-3 text-xs">
          <div>
            <p className="text-2xs text-subtle">本次暂停</p>
            <p className="num font-mono text-base font-bold text-ink">
              {formatClock(currentPauseSec)}
            </p>
          </div>
          <div>
            <p className="text-2xs text-subtle">本场累计</p>
            <p className="num font-mono text-base font-bold text-ink">
              第 {pauseCount} 次 · {formatClock(cumulativeSec)}
            </p>
          </div>
        </div>
        <button
          type="button"
          autoFocus
          data-shenlun-exam-resume-btn
          onClick={onResume}
          className="riso-pill tap-control inline-flex min-h-11 w-full items-center justify-center gap-2 bg-riso-mint px-5 py-2 text-xs font-bold text-riso-ink hover:bg-riso-butter"
        >
          <Play className="size-4" aria-hidden />
          恢复模考计时并继续作答
        </button>
      </div>
    </div>
  );
}

/** 隔离 1 秒计时状态，避免每秒触发整棵材料与编辑器重渲染 */
function WorkspaceTimer({
  initialElapsedSec,
  running,
  resetToken,
  inExamMode,
  activePaperSession,
  pausedTotalSec = 0,
  pausedAt = null,
  singleBudgetMin,
  defaultSingleCountdown = false,
  essaySwitchThresholdSec = 3900,
  elapsedSecRef,
  onWarnEssayPacing,
  onWarn15Min,
  onExpired,
}: {
  initialElapsedSec: number;
  running: boolean;
  resetToken: number;
  inExamMode: boolean;
  activePaperSession: { startedAt: number; durationLimitSec: number } | null;
  pausedTotalSec?: number;
  pausedAt?: number | null;
  singleBudgetMin: number;
  defaultSingleCountdown?: boolean;
  essaySwitchThresholdSec?: number;
  elapsedSecRef: MutableRefObject<number>;
  onWarnEssayPacing?: (shouldSwitchToEssay: boolean) => void;
  onWarn15Min?: (nearExpiry: boolean) => void;
  onExpired?: () => void;
}) {
  const [displaySec, setDisplaySec] = useState<number>(initialElapsedSec);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [singleCountdown, setSingleCountdown] = useState<boolean>(
    defaultSingleCountdown,
  );
  const prevResetRef = useRef(resetToken);
  const expiredNotifiedRef = useRef(false);

  useEffect(() => {
    if (prevResetRef.current !== resetToken) {
      prevResetRef.current = resetToken;
      elapsedSecRef.current = 0;
      setDisplaySec(0);
    }
  }, [elapsedSecRef, resetToken]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
      if (running) {
        elapsedSecRef.current += 1;
        setDisplaySec(elapsedSecRef.current);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [elapsedSecRef, running]);

  const activePauseSec =
    pausedAt !== null ? Math.max(0, Math.floor((nowMs - pausedAt) / 1000)) : 0;
  const effectiveWallElapsedSec = activePaperSession
    ? Math.max(
        0,
        Math.floor((nowMs - activePaperSession.startedAt) / 1000) -
          pausedTotalSec -
          activePauseSec,
      )
    : 0;

  const examRemainingSec = activePaperSession
    ? Math.max(0, activePaperSession.durationLimitSec - effectiveWallElapsedSec)
    : null;

  useEffect(() => {
    if (!inExamMode || examRemainingSec === null || pausedAt !== null) return;
    onWarnEssayPacing?.(
      examRemainingSec > 900 && examRemainingSec <= essaySwitchThresholdSec,
    );
    onWarn15Min?.(examRemainingSec > 0 && examRemainingSec <= 900);
    if (examRemainingSec === 0 && !expiredNotifiedRef.current) {
      expiredNotifiedRef.current = true;
      onExpired?.();
    }
  }, [
    essaySwitchThresholdSec,
    examRemainingSec,
    inExamMode,
    onExpired,
    onWarn15Min,
    onWarnEssayPacing,
    pausedAt,
  ]);

  if (inExamMode && examRemainingSec !== null) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-control border px-2 py-1 num",
          examRemainingSec <= 900
            ? "border-line-strong bg-riso-coral font-bold text-riso-ink"
            : "border-line-strong bg-riso-butter font-bold text-riso-ink",
        )}
      >
        <Clock3 className="size-3" />
        考场剩余 {formatClock(examRemainingSec)}
      </span>
    );
  }

  const budgetSec = singleBudgetMin * 60;
  const singleRemaining = budgetSec - displaySec;
  const isOverBudget = singleRemaining < 0;

  return (
    <button
      type="button"
      onClick={() => setSingleCountdown((v) => !v)}
      title={
        singleCountdown
          ? `单题建议预算 ${singleBudgetMin} 分钟（点击切换为正计时）`
          : `单题建议预算 ${singleBudgetMin} 分钟（点击切换为目标倒计时）`
      }
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-1 num transition-colors",
        isOverBudget
          ? "border-negative/50 bg-negative/12 font-bold text-negative"
          : singleCountdown
            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
            : "border-line bg-surface-2 text-muted hover:text-ink",
      )}
    >
      <Clock3 className="size-3" />
      {singleCountdown
        ? isOverBudget
          ? `超时 +${formatClock(-singleRemaining)}`
          : `限时余 ${formatClock(singleRemaining)}`
        : `${formatClock(displaySec)} / ${singleBudgetMin}分`}
    </button>
  );
}

export function SplitWorkspace({
  question,
  initialData,
  initialStage,
  initialShowDiff = false,
  initialTargetMin = null,
  initialImportedOutline = null,
  initialExamPause = null,
  backHref = "/shenlun/practice",
  paperQuestionStages = {},
  personalAssets = [],
  starredArsenalIds = [],
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialData: ShenlunQuestionWorkspaceData;
  migratedKeys?: readonly string[];
  initialStage?: "write" | "review" | "revise";
  initialShowDiff?: boolean;
  initialTargetMin?: number | null;
  initialImportedOutline?: SavedEssayOutlineDraft | null;
  initialExamPause?: ExamPauseState | null;
  backHref?: string;
  paperQuestionStages?: Readonly<Record<string, "submitted" | "draft" | "none">>;
  personalAssets?: readonly ShenlunEssayAssetRecord[];
  starredArsenalIds?: readonly string[];
}) {
  const router = useRouter();
  const ws = useShenlunWorkspace({
    questionKey: question.questionKey,
    paperId: question.paperId,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    initial: initialData,
  });

  const inExamMode =
    ws.activePaperSession !== null && ws.activePaperSession.examMode;

  const activeSessionAttempt = useMemo(() => {
    if (!inExamMode || !ws.activePaperSession) return null;
    return (
      ws.attempts.find(
        (a) => a.paperSessionId === ws.activePaperSession!.id,
      ) ?? null
    );
  }, [inExamMode, ws.activePaperSession, ws.attempts]);

  const defaultStage = (): "write" | "review" => {
    if (initialStage === "revise") return "write";
    if (initialStage === "review" && ws.attempts.length > 0 && !inExamMode) {
      return "review";
    }
    if (!inExamMode && ws.attempts.length > 0 && !ws.draft) return "review";
    return "write";
  };

  const [stage, setStage] = useState<"write" | "review">(defaultStage);
  const [writeMode, setWriteMode] = useState<"initial" | "revision" | "retest">(
    initialStage === "revise" && ws.attempts.length > 0
      ? "revision"
      : inExamMode
        ? "initial"
        : ws.attempts.length > 0
          ? "revision"
          : "initial",
  );
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(
    ws.attempts[0]?.id ?? null,
  );
  const [answerText, setAnswerText] = useState<string>(() => {
    if (ws.draft?.answerText) return ws.draft.answerText;
    if (activeSessionAttempt) return activeSessionAttempt.answerText;
    if (initialStage === "revise" && ws.attempts[0]) {
      return ws.attempts[0].answerText;
    }
    return "";
  });
  const [inputMedium, setInputMedium] = useState<ShenlunInputMedium>(
    ws.draft?.inputMedium ?? activeSessionAttempt?.inputMedium ?? "keyboard",
  );
  const [editorViewMode, setEditorViewMode] = useState<"text" | "grid">("text");
  const [scaffold, setScaffold] = useState<ShenlunScaffoldData>(() =>
    hydrateInitialScaffold(
      ws.draft?.scaffoldJson ?? activeSessionAttempt?.scaffoldJson ?? null,
      initialData,
      initialImportedOutline,
    ),
  );
  const elapsedSecRef = useRef<number>(
    ws.draft?.elapsedSec ?? activeSessionAttempt?.elapsedSec ?? 0,
  );
  const [timerResetToken, setTimerResetToken] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [finishingExam, setFinishingExam] = useState(false);
  const finishingExamRef = useRef(false);
  const lastSubmittedTextRef = useRef<string | null>(
    activeSessionAttempt?.answerText ?? ws.attempts[0]?.answerText ?? null,
  );
  const [confirmAbandonExam, setConfirmAbandonExam] = useState(false);
  const [confirmFinishExamOpen, setConfirmFinishExamOpen] = useState(false);
  const [examPause, setExamPause] = useState<ExamPauseState>(() => ({
    pauseCount: initialExamPause?.pauseCount ?? 0,
    pausedTotalSec: initialExamPause?.pausedTotalSec ?? 0,
    pausedAt: initialExamPause?.pausedAt ?? null,
  }));
  const [completedPauseStats, setCompletedPauseStats] = useState<{
    pauseCount: number;
    pausedTotalSec: number;
  } | null>(null);
  const [examSavedFeedback, setExamSavedFeedback] = useState(false);
  const [examNearExpiry, setExamNearExpiry] = useState(false);
  const [examEssayPacingWarn, setExamEssayPacingWarn] = useState(false);
  const [examSummaryOpen, setExamSummaryOpen] = useState(false);
  const [examReport, setExamReport] = useState<ShenlunPaperSessionReport | null>(
    null,
  );
  const [examExpiredDialogOpen, setExamExpiredDialogOpen] = useState(false);
  const [peekReference, setPeekReference] = useState(false);
  const [shortSubmitConfirmOpen, setShortSubmitConfirmOpen] = useState(false);
  const [autoOpenDiff, setAutoOpenDiff] = useState(initialShowDiff);
  const [localStageOverrides, setLocalStageOverrides] = useState<
    Record<string, "submitted" | "draft" | "none">
  >({});
  const livePaperStages = useMemo(
    () => ({ ...paperQuestionStages, ...localStageOverrides }),
    [localStageOverrides, paperQuestionStages],
  );
  const [focusedParagraphState, setFocusedParagraphState] = useState<{
    id: string;
    seq: number;
  } | null>(null);
  const [mobilePane, setMobilePane] = useState<"material" | "work">("work");
  const [splitPct, setSplitPct] = useState<number>(50);
  const draggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<WritingEditorHandle | null>(null);
  const studioSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (studioSyncTimerRef.current !== null) {
        window.clearTimeout(studioSyncTimerRef.current);
      }
    };
  }, []);

  const selectedAttempt = useMemo(() => {
    if (selectedAttemptId) {
      const found = ws.attempts.find((a) => a.id === selectedAttemptId);
      if (found) return found;
    }
    return ws.attempts[0] ?? null;
  }, [selectedAttemptId, ws.attempts]);

  const currentReviews = selectedAttempt
    ? (ws.reviewsByAttempt[selectedAttempt.id] ?? [])
    : [];
  const currentAiFeedback = selectedAttempt
    ? (ws.aiFeedbackByAttempt[selectedAttempt.id] ?? null)
    : null;

  // 二稿精修时，钉住上一稿标为遗漏/部分/待改进的要点
  const pinnedWeakLabels = useMemo(() => {
    if (stage !== "write" || writeMode !== "revision" || !ws.attempts[0]) {
      return [];
    }
    const latestReviews = ws.reviewsByAttempt[ws.attempts[0].id] ?? [];
    const weakIds = new Set(
      latestReviews
        .filter(
          (r) =>
            r.status === "missed" ||
            r.status === "partial" ||
            r.status === "needs-work",
        )
        .map((r) => r.itemId),
    );
    if (weakIds.size === 0) return [];
    if (question.isEssay) {
      return question.essayCriteria
        .filter((c) => weakIds.has(c.criterionId))
        .map((c) => c.label);
    }
    return question.points
      .filter((p) => weakIds.has(p.pointId))
      .map((p) => p.label);
  }, [question.essayCriteria, question.isEssay, question.points, stage, writeMode, ws.attempts, ws.reviewsByAttempt]);

  const allEvidenceParagraphIds = useMemo(
    () =>
      question.points.flatMap((p) =>
        p.materialEvidence.map((e) => e.paragraphId),
      ),
    [question.points],
  );

  const resolvedWordLimit = useMemo(
    () =>
      resolveShenlunWordLimit(question.wordLimit, {
        isEssay: question.isEssay,
        province: question.province,
        paperId: question.paperId,
      }),
    [question.isEssay, question.paperId, question.province, question.wordLimit],
  );

  const wordLimitCapacity = resolvedWordLimit.max ?? 1200;

  const [currentGridCells, setCurrentGridCells] = useState<number>(
    () => layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount,
  );

  const handleChangeText = (
    nextText: string,
    charCount: number,
    gridCells: number,
  ) => {
    setAnswerText(nextText);
    setCurrentGridCells(gridCells);
    if (shortSubmitConfirmOpen) setShortSubmitConfirmOpen(false);
    if (examSavedFeedback) setExamSavedFeedback(false);
    if (inExamMode && nextText.trim().length > 0) {
      setLocalStageOverrides((prev) =>
        livePaperStages[question.questionKey] === "submitted"
          ? prev
          : { ...prev, [question.questionKey]: "draft" },
      );
    }
    ws.scheduleDraftSave({
      answerText: nextText,
      charCount,
      gridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: JSON.stringify(scaffold),
    });
  };

  const handleChangeMedium = (nextMedium: ShenlunInputMedium) => {
    setInputMedium(nextMedium);
    ws.scheduleDraftSave({
      answerText,
      charCount: countNonSpaceChars(answerText),
      gridCells: currentGridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium: nextMedium,
      scaffoldJson: JSON.stringify(scaffold),
    });
  };

  const hidePreSubmitEssayHints = inExamMode || ws.attempts.length === 0;
  // 低风险编辑态隔离（决策 6）：用 useDeferredValue 延后实时硬伤正则体检与大作文结构分析，
  // 保持输入响应流畅且不动整体状态机。
  const deferredAnswerText = useDeferredValue(answerText);
  const deferredGridCells = useDeferredValue(currentGridCells);

  const materialCorpus = useMemo(() => {
    const idSet = new Set(question.questionMaterialIds);
    const scoped =
      idSet.size > 0
        ? question.paperMaterials.filter((m) => idSet.has(m.materialId))
        : question.paperMaterials;
    const source = scoped.length > 0 ? scoped : question.paperMaterials;
    return source
      .flatMap((m) => m.paragraphs.map((p) => p.text))
      .join("\n");
  }, [question.paperMaterials, question.questionMaterialIds]);

  const liveChecks = useMemo(() => {
    if (inExamMode) return undefined;
    if (question.isEssay) {
      const rawKws = question.essayDrill?.keywords ?? null;
      const filterPromptKw = (kw?: string) => {
        if (!kw) return undefined;
        if (!hidePreSubmitEssayHints) return kw;
        const clean = kw.replace(/（.*?）|\(.*?\)/gu, "").trim();
        const inPrompt = clean
          .split(/[/／、|]/u)
          .some((v) => v.trim().length > 0 && question.prompt.includes(v.trim()));
        return inPrompt ? kw : undefined;
      };
      const safeKeywords = rawKws
        ? {
            a: filterPromptKw(rawKws.a) ?? "",
            b: filterPromptKw(rawKws.b),
            c: filterPromptKw(rawKws.c),
          }
        : null;
      return runShenlunEssayChecks({
        answerText: deferredAnswerText,
        gridCells: deferredGridCells,
        province: question.province,
        paperId: question.paperId,
        wordLimitMin: question.wordLimit?.min ?? null,
        wordLimitMax: question.wordLimit?.max ?? null,
        wordLimitLabel: question.wordLimit?.label ?? null,
        keywords: safeKeywords,
      });
    }
    return runShenlunSmallChecks({
      answerText: deferredAnswerText,
      gridCells: deferredGridCells,
      wordLimitMax: question.wordLimit?.max ?? null,
      wordLimitLabel: question.wordLimit?.label ?? null,
      questionType: question.questionType,
      isShortReview: question.isShortReview,
      prompt: question.prompt,
      requirements: question.requirements,
      checks: question.methodModel?.model.checks ?? null,
      materialCorpus,
    });
  }, [
    deferredAnswerText,
    deferredGridCells,
    hidePreSubmitEssayHints,
    inExamMode,
    materialCorpus,
    question.essayDrill,
    question.isEssay,
    question.isShortReview,
    question.methodModel,
    question.paperId,
    question.prompt,
    question.province,
    question.questionType,
    question.requirements,
    question.wordLimit?.label,
    question.wordLimit?.max,
    question.wordLimit?.min,
  ]);

  const handleInsertText = (
    snippet: string,
    mode: "cursor" | "append" | "replace" = "cursor",
  ) => {
    if (editorRef.current) {
      editorRef.current.insertAtCursor(snippet, mode);
      return;
    }
    const trimmed = snippet.trim();
    if (!trimmed) return;
    const next =
      mode === "replace"
        ? trimmed
        : `${answerText}${answerText.trim().length > 0 ? "；" : ""}${trimmed}`;
    const gridCells = layoutShenlunText(
      next,
      wordLimitCapacity,
    ).physicalCellCount;
    handleChangeText(next, countNonSpaceChars(next), gridCells);
  };

  // 稳定传给 MaterialAnnotator 的回调引用，避免每次按键导致左侧材料树重渲染
  const insertTextLatestRef = useRef(handleInsertText);
  useEffect(() => {
    insertTextLatestRef.current = handleInsertText;
  });

  const upsertAnnotation = ws.upsertAnnotation;
  const handleUpdateAnnotation = useCallback(
    async (
      ann: ShenlunAnnotationRecord,
      patch: {
        tag?: ShenlunAnnotationTag;
        refinedPhrase?: string | null;
        starred?: boolean;
      },
    ) => {
      await upsertAnnotation({
        id: ann.id,
        materialId: ann.materialId,
        paragraphId: ann.paragraphId,
        startOffset: ann.startOffset,
        endOffset: ann.endOffset,
        quote: ann.quote,
        tag: patch.tag ?? ann.tag,
        refinedPhrase:
          patch.refinedPhrase !== undefined
            ? patch.refinedPhrase
            : ann.refinedPhrase,
        starred: patch.starred !== undefined ? patch.starred : ann.starred,
      });
    },
    [upsertAnnotation],
  );

  const handleInsertPhraseStable = useCallback((phrase: string) => {
    insertTextLatestRef.current(phrase, "cursor");
  }, []);

  const handleChangeScaffold = (next: ShenlunScaffoldData) => {
    setScaffold(next);
    const gridCells = layoutShenlunText(
      answerText,
      wordLimitCapacity,
    ).physicalCellCount;
    ws.scheduleDraftSave({
      answerText,
      charCount: countNonSpaceChars(answerText),
      gridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: JSON.stringify(next),
    });

    if (studioSyncTimerRef.current !== null) {
      window.clearTimeout(studioSyncTimerRef.current);
    }
    studioSyncTimerRef.current = window.setTimeout(() => {
      if (question.isEssay && next.essayOutline) {
        let prevSlots: Record<string, unknown> = {};
        if (initialData.essayWork?.slotsJson) {
          try {
            prevSlots = JSON.parse(initialData.essayWork.slotsJson) as Record<string, unknown>;
          } catch {
            // ignore
          }
        }
        const eo = next.essayOutline;
        const merged = {
          ...prevSlots,
          title: eo.title,
          thesis: eo.thesis,
          point1: eo.points[0] ?? "",
          point2: eo.points[1] ?? "",
          point3: eo.points[2] ?? "",
          point4: eo.points[3] ?? "",
          pointCount: eo.points.length >= 4 ? 4 : 3,
        };
        void ws.syncEssayWork({ slotsJson: JSON.stringify(merged) });
      } else if (!question.isEssay) {
        let prevAudit: Record<string, unknown> = {};
        if (initialData.smallWork?.auditJson) {
          try {
            prevAudit = JSON.parse(initialData.smallWork.auditJson) as Record<string, unknown>;
          } catch {
            // ignore
          }
        }
        let prevBuckets: Record<string, unknown> = {};
        if (initialData.smallWork?.bucketsJson) {
          try {
            prevBuckets = JSON.parse(initialData.smallWork.bucketsJson) as Record<string, unknown>;
          } catch {
            // ignore
          }
        }
        const auditJson = next.audit
          ? JSON.stringify({
              ...prevAudit,
              general: {
                verb: next.audit.questionType,
                object: next.audit.object,
                scope: next.audit.scope,
                form: next.audit.form,
              },
            })
          : undefined;
        const bucketsJson = next.smallGroups
          ? JSON.stringify({
              format: question.isShortReview
                ? "short-review"
                : question.questionType === "公文写作"
                  ? "official-doc"
                  : "bullets",
              ...prevBuckets,
              groups: next.smallGroups,
            })
          : undefined;
        if (auditJson !== undefined || bucketsJson !== undefined) {
          void ws.syncSmallWork({ auditJson, bucketsJson });
        }
      }
    }, 900);
  };

  const shortSubmitThreshold = question.isEssay ? 150 : 30;

  const handleSubmit = async (
    paperEstimatedChars?: number,
    options?: { forceShort?: boolean },
  ) => {
    if (submittingRef.current) return;
    const charCount =
      inputMedium === "paper"
        ? (paperEstimatedChars ?? countNonSpaceChars(answerText))
        : countNonSpaceChars(answerText);

    if (
      !options?.forceShort &&
      !inExamMode &&
      inputMedium === "keyboard" &&
      charCount < shortSubmitThreshold
    ) {
      setShortSubmitConfirmOpen(true);
      return;
    }
    setShortSubmitConfirmOpen(false);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const gridCells =
        inputMedium === "paper"
          ? answerText.trim().length > 0
            ? layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount
            : charCount
          : layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount;
      const created = await ws.submitAttempt({
        mode: writeMode,
        inputMedium,
        answerText,
        charCount,
        gridCells,
        elapsedSec: elapsedSecRef.current,
        scaffoldJson: JSON.stringify(scaffold),
      });
      if (created) {
        lastSubmittedTextRef.current = created.answerText;
        setSelectedAttemptId(created.id);
        setPeekReference(false);
        setLocalStageOverrides((prev) => ({
          ...prev,
          [question.questionKey]: "submitted",
        }));
        if (inExamMode) {
          setExamSavedFeedback(true);
        } else {
          setAutoOpenDiff(created.mode === "revision");
          setStage("review");
        }
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDeleteAttempt = async (attemptId: string): Promise<boolean> => {
    const remaining = ws.attempts.filter((a) => a.id !== attemptId);
    const ok = await ws.deleteAttempt(attemptId);
    if (!ok) return false;
    if (remaining.length === 0) {
      setSelectedAttemptId(null);
      setWriteMode("initial");
      setStage("write");
    } else if (selectedAttemptId === attemptId) {
      setSelectedAttemptId(remaining[0]!.id);
    }
    return true;
  };

  const persistExamPause = useCallback(
    (sessionId: string, nextState: ExamPauseState) => {
      const body = JSON.stringify({
        action: "setPref",
        key: "exam_session_pauses",
        value: { [sessionId]: nextState },
      });
      void fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    },
    [],
  );

  const handlePauseExam = useCallback(() => {
    if (!inExamMode || !ws.activePaperSession || examPause.pausedAt !== null) {
      return;
    }
    const nextState: ExamPauseState = {
      pauseCount: examPause.pauseCount + 1,
      pausedTotalSec: examPause.pausedTotalSec,
      pausedAt: Date.now(),
    };
    setExamPause(nextState);
    persistExamPause(ws.activePaperSession.id, nextState);
  }, [examPause, inExamMode, persistExamPause, ws.activePaperSession]);

  const handleResumeExam = useCallback(() => {
    if (!ws.activePaperSession || examPause.pausedAt === null) return;
    const addedSec = Math.max(
      0,
      Math.round((Date.now() - examPause.pausedAt) / 1000),
    );
    const nextState: ExamPauseState = {
      pauseCount: examPause.pauseCount,
      pausedTotalSec: examPause.pausedTotalSec + addedSec,
      pausedAt: null,
    };
    setExamPause(nextState);
    persistExamPause(ws.activePaperSession.id, nextState);
  }, [examPause, persistExamPause, ws.activePaperSession]);

  const isExamPaused = inExamMode && examPause.pausedAt !== null;

  const examFinishChecklist = useMemo(() => {
    const items = (question.paperQuestions ?? []).map((pq) => {
      const isCurrent = pq.questionKey === question.questionKey;
      let status: "submitted" | "draft" | "none" =
        livePaperStages[pq.questionKey] ?? "none";
      if (isCurrent) {
        const hasUnsavedEdit =
          answerText.trim().length > 0 &&
          answerText !== (activeSessionAttempt?.answerText ?? null) &&
          !examSavedFeedback;
        if (hasUnsavedEdit) {
          status = "draft";
        } else if (
          activeSessionAttempt ||
          examSavedFeedback ||
          status === "submitted"
        ) {
          status = "submitted";
        } else if (answerText.trim().length > 0) {
          status = "draft";
        } else {
          status = "none";
        }
      }
      return { pq, status, isCurrent };
    });
    const submittedCount = items.filter((i) => i.status === "submitted").length;
    const draftCount = items.filter((i) => i.status === "draft").length;
    const emptyCount = items.filter((i) => i.status === "none").length;
    return { items, submittedCount, draftCount, emptyCount };
  }, [
    activeSessionAttempt,
    answerText,
    examSavedFeedback,
    livePaperStages,
    question.paperQuestions,
    question.questionKey,
  ]);

  const handleFinishPaperExam = async () => {
    if (finishingExamRef.current) return;
    finishingExamRef.current = true;
    setFinishingExam(true);
    setConfirmFinishExamOpen(false);
    setExamExpiredDialogOpen(false);
    try {
      const finalPauseCount = examPause.pauseCount;
      let finalPausedTotalSec = examPause.pausedTotalSec;
      if (examPause.pausedAt !== null) {
        finalPausedTotalSec += Math.max(
          0,
          Math.round((Date.now() - examPause.pausedAt) / 1000),
        );
        const closedPause: ExamPauseState = {
          pauseCount: finalPauseCount,
          pausedTotalSec: finalPausedTotalSec,
          pausedAt: null,
        };
        setExamPause(closedPause);
        if (ws.activePaperSession) {
          persistExamPause(ws.activePaperSession.id, closedPause);
        }
      }
      setCompletedPauseStats({
        pauseCount: finalPauseCount,
        pausedTotalSec: finalPausedTotalSec,
      });

      let submittedNow = false;
      const sessionId = ws.activePaperSession?.id ?? null;
      const alreadySavedSameText =
        examSavedFeedback ||
        (lastSubmittedTextRef.current !== null &&
          lastSubmittedTextRef.current === answerText) ||
        ws.attempts.some(
          (a) =>
            (sessionId === null || a.paperSessionId === sessionId) &&
            a.answerText === answerText &&
            answerText.trim().length > 0,
        );
      if (
        stage === "write" &&
        !alreadySavedSameText &&
        (answerText.trim().length > 0 || inputMedium === "paper")
      ) {
        const charCount =
          inputMedium === "paper" && answerText.trim().length === 0
            ? (ws.draft?.charCount ?? 0)
            : countNonSpaceChars(answerText);
        if (charCount > 0 || answerText.trim().length > 0) {
          const gridCells =
            answerText.trim().length > 0
              ? layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount
              : charCount;
          const created = await ws.submitAttempt({
            mode: writeMode,
            inputMedium,
            answerText,
            charCount,
            gridCells,
            elapsedSec: elapsedSecRef.current,
            scaffoldJson: JSON.stringify(scaffold),
          });
          if (created) {
            lastSubmittedTextRef.current = created.answerText;
            setSelectedAttemptId(created.id);
            setLocalStageOverrides((prev) => ({
              ...prev,
              [question.questionKey]: "submitted",
            }));
            submittedNow = true;
          }
        }
      }
      const finishOutcome = await ws.finishPaperSession("complete");
      if (finishOutcome?.paperQuestionStages) {
        setLocalStageOverrides((prev) => ({
          ...prev,
          ...finishOutcome.paperQuestionStages,
        }));
      }
      if (finishOutcome?.report) {
        setExamReport(finishOutcome.report);
      }
      setExamSummaryOpen(true);
      if (submittedNow || ws.attempts.length > 0) {
        setStage("review");
      }
    } finally {
      finishingExamRef.current = false;
      setFinishingExam(false);
    }
  };

  const handleStartRevision = (mode: "revision" | "retest") => {
    const nextText =
      mode === "revision" && selectedAttempt ? selectedAttempt.answerText : "";
    setWriteMode(mode);
    setAnswerText(nextText);
    setCurrentGridCells(
      layoutShenlunText(nextText, wordLimitCapacity).physicalCellCount,
    );
    elapsedSecRef.current = 0;
    setTimerResetToken((prev) => prev + 1);
    setStage("write");
  };

  const examDurationMin = Math.round(
    (ws.activePaperSession?.durationLimitSec ??
      examReport?.durationLimitSec ??
      9000) / 60,
  );

  const singleBudgetMin = useMemo(
    () =>
      computeSingleQuestionBudgetMin({
        isEssay: question.isEssay,
        isShortReview: question.isShortReview,
        questionType: question.questionType,
        maxScore: question.maxScore,
        targetMinOverride: initialTargetMin,
      }),
    [
      initialTargetMin,
      question.isEssay,
      question.isShortReview,
      question.maxScore,
      question.questionType,
    ],
  );

  const paperPacing = useMemo(
    () =>
      computePaperPacingPlan(
        (question.paperQuestions ?? []).map((pq) => ({
          questionId: pq.questionId,
          ordinal: pq.ordinal,
          questionType: pq.questionType,
          isShortReview: pq.isShortReview,
          maxScore: pq.maxScore ?? null,
        })),
        examDurationMin,
      ),
    [examDurationMin, question.paperQuestions],
  );

  const pacingByQuestionId = useMemo(
    () => new Map(paperPacing.items.map((item) => [item.questionId, item])),
    [paperPacing.items],
  );

  // 考场模式清场：隐藏考前历史批注与跨题历史划词，仅展示本次模考内新建批注
  const visibleAnnotations = useMemo(() => {
    if (!inExamMode || !ws.activePaperSession) return ws.annotations;
    const startedAt = ws.activePaperSession.startedAt;
    return ws.annotations.filter((ann) => ann.createdAt >= startedAt);
  }, [inExamMode, ws.activePaperSession, ws.annotations]);

  const visiblePaperAnnotations = useMemo(() => {
    if (inExamMode) return [];
    return initialData.paperAnnotations;
  }, [inExamMode, initialData.paperAnnotations]);

  const allowReveal = stage === "review" && !inExamMode && selectedAttempt !== null;
  const allowXRay = allowReveal || (peekReference && !inExamMode);
  const peekRefTabLabels = useMemo(
    () => buildReferenceTabLabels(question.references, question.paperId),
    [question.paperId, question.references],
  );
  const buildQuestionHref = useCallback(
    (targetQuestionId: string, extra?: Record<string, string>) => {
      const sp = new URLSearchParams();
      if (inExamMode && ws.activePaperSession) {
        sp.set("mode", "exam");
        sp.set("session", ws.activePaperSession.id);
      }
      if (backHref && backHref !== "/shenlun/practice") {
        sp.set("returnTo", backHref);
      }
      if (extra) {
        for (const [k, v] of Object.entries(extra)) {
          sp.set(k, v);
        }
      }
      const qs = sp.toString();
      return `/shenlun/q/${question.paperId}/${targetQuestionId}${qs ? `?${qs}` : ""}`;
    },
    [backHref, inExamMode, question.paperId, ws.activePaperSession],
  );
  const backLabel =
    backHref === "/shenlun"
      ? "题型精学"
      : backHref.startsWith("/shenlun/learn")
        ? "返回课节"
        : backHref.startsWith("/shenlun/review")
          ? "精修复盘"
          : "真题考场";

  const matchedLesson = question.matchedLesson ?? null;

  const { openMobileNav, zenSidebarExpanded, toggleZenSidebar } = useAppShell();
  const [tabletStacked, setTabletStacked] = useState(false);
  const [arsenalDrawerOpen, setArsenalDrawerOpen] = useState(false);

  return (
    <div
      data-shenlun-workspace={question.questionKey}
      className="flex h-[100dvh] min-h-[480px] flex-col overflow-hidden"
    >
      {/* 沉浸单行合并顶栏（支持窄宽防裁切折行） */}
      <header className="flex min-h-[54px] flex-wrap items-center justify-between gap-x-2 gap-y-1.5 border-b border-line-sheet bg-canvas px-3 py-1.5 lg:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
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
            data-shenlun-zen-sidebar-toggle
            onClick={toggleZenSidebar}
            aria-expanded={zenSidebarExpanded}
            aria-label={zenSidebarExpanded ? "收起全局导航侧栏" : "展开全局导航侧栏"}
            title={
              zenSidebarExpanded
                ? "收起全局导航侧栏（快捷键 [）"
                : "展开全局导航侧栏（快捷键 [）"
            }
            className="riso-tool tap-expand hidden size-8 shrink-0 items-center justify-center text-ink hover:bg-riso-butter hover:text-riso-ink lg:inline-flex"
          >
            {zenSidebarExpanded ? (
              <PanelLeftClose className="size-4" aria-hidden />
            ) : (
              <PanelLeftOpen className="size-4" aria-hidden />
            )}
          </button>
          <Link
            href={backHref}
            className="riso-tool tap-expand inline-flex h-8 shrink-0 items-center gap-1 px-2 text-xs font-medium text-ink hover:bg-riso-mint hover:text-riso-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">{backLabel}</span>
          </Link>
          <div className="min-w-0 flex-1">
            <h1
              title={`${question.year} ${question.provinceLabel} · 第 ${question.ordinal} 题 · ${question.isShortReview ? "新闻短评" : question.questionType}`}
              className="truncate font-display text-sm font-bold text-ink"
            >
              {question.year} {question.provinceLabel} · Q{question.ordinal} ·{" "}
              {question.isShortReview ? "新闻短评" : question.questionType}
            </h1>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 text-2xs">
          {!inExamMode && matchedLesson ? (
            <Link
              href={`/shenlun/learn/${matchedLesson.slug}`}
              title={`回看本题型方法课：${matchedLesson.title}`}
              className="riso-tool tap-compact hidden h-8 items-center gap-1 px-2.5 text-2xs font-medium text-ink hover:bg-riso-butter hover:text-riso-ink xl:inline-flex"
            >
              <BookOpen className="size-3.5" aria-hidden />
              本题型方法课
            </Link>
          ) : null}

          {/* iPad 竖屏（md..lg）支持上下分屏对照材料与作答 */}
          <button
            type="button"
            onClick={() => setTabletStacked((v) => !v)}
            aria-pressed={tabletStacked}
            title={tabletStacked ? "切回单栏切换" : "开启平板上下分屏（边看材料边作答）"}
            className={cn(
              "riso-tool tap-compact hidden h-8 items-center gap-1 px-2.5 text-2xs font-medium md:inline-flex lg:hidden",
              tabletStacked && "border-line-strong bg-riso-butter text-riso-ink",
            )}
          >
            <Rows2 className="size-3.5" aria-hidden />
            {tabletStacked ? "上下分屏" : "单栏"}
          </button>

          {/* 计时器（独立子组件隔离每秒状态；支持单题建议预算倒计时 + 整卷动态节拍提醒 + 暂停冻结） */}
          <WorkspaceTimer
            initialElapsedSec={
              ws.draft?.elapsedSec ?? activeSessionAttempt?.elapsedSec ?? 0
            }
            running={stage === "write" && !isExamPaused}
            resetToken={timerResetToken}
            inExamMode={inExamMode}
            activePaperSession={ws.activePaperSession}
            pausedTotalSec={examPause.pausedTotalSec}
            pausedAt={examPause.pausedAt}
            singleBudgetMin={singleBudgetMin}
            defaultSingleCountdown={initialTargetMin !== null}
            essaySwitchThresholdSec={paperPacing.essaySwitchRemainingSec}
            elapsedSecRef={elapsedSecRef}
            onWarnEssayPacing={setExamEssayPacingWarn}
            onWarn15Min={setExamNearExpiry}
            onExpired={() => setExamExpiredDialogOpen(true)}
          />

          {/* 整卷考场模式下的临时暂停、一键交卷与放弃入口 */}
          {inExamMode && (
            <>
              <button
                type="button"
                data-shenlun-exam-pause-btn
                onClick={handlePauseExam}
                className="tap-compact inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-line-strong hover:text-ink"
              >
                <Pause className="size-3" aria-hidden />
                临时暂停
              </button>
              {confirmAbandonExam ? (
                <div className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-negative/10 px-2 py-0.5">
                  <span className="text-negative">确认放弃整卷模考？</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await ws.finishPaperSession("abandon");
                      setConfirmAbandonExam(false);
                      router.push(backHref || "/shenlun/practice");
                      router.refresh();
                    }}
                    className="tap-compact rounded-control bg-negative px-1.5 py-0.5 text-accent-ink"
                  >
                    确认放弃
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAbandonExam(false)}
                    className="tap-compact px-1 text-muted hover:text-ink"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAbandonExam(true)}
                  className="tap-compact rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-negative/40 hover:text-negative"
                >
                  放弃模考
                </button>
              )}
              <button
                type="button"
                data-shenlun-exam-finish-btn
                disabled={finishingExam}
                onClick={() => setConfirmFinishExamOpen(true)}
                className="riso-pill tap-compact inline-flex h-8 items-center bg-riso-butter px-2.5 font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
              >
                {finishingExam ? "交卷保存中…" : "交卷并解锁全部复盘"}
              </button>
            </>
          )}

          {/* 阶段切换（未交卷/考场锁定期间不可偷看复盘；平时练题提供「仅看解析」不污染作答记录） */}
          {!inExamMode && ws.attempts.length === 0 && (
            <button
              type="button"
              data-shenlun-peek-reference
              onClick={() => setPeekReference((v) => !v)}
              className={cn(
                "riso-tool tap-expand inline-flex h-8 items-center gap-1 px-2.5 font-medium",
                peekReference
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              {peekReference ? (
                <>
                  <EyeOff className="size-3.5" aria-hidden />
                  返回作答
                </>
              ) : (
                <>
                  <Eye className="size-3.5" aria-hidden />
                  仅看解析
                </>
              )}
            </button>
          )}
          {!inExamMode && ws.attempts.length > 0 && (
            <div className="inline-flex rounded-full border-[1.5px] border-line-sheet bg-surface-2 p-0.5">
              <button
                type="button"
                onClick={() => setStage("write")}
                className={cn(
                  "tap-expand inline-flex h-7 items-center rounded-full px-2.5 font-medium",
                  stage === "write"
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                写作
              </button>
              <button
                type="button"
                onClick={() => setStage("review")}
                className={cn(
                  "tap-expand inline-flex h-7 items-center rounded-full px-2.5 font-medium",
                  stage === "review"
                    ? "bg-riso-butter font-bold text-riso-ink"
                    : "text-muted hover:text-ink",
                )}
              >
                对照复盘 ({ws.attempts.length})
              </button>
            </div>
          )}

          {/* 同卷前后题 */}
          <div className="inline-flex items-center gap-1">
            {question.neighbors.previousQuestionId ? (
              <Link
                href={buildQuestionHref(question.neighbors.previousQuestionId)}
                aria-label="上一题"
                className="riso-tool tap-expand inline-flex size-7 items-center justify-center text-muted hover:text-ink"
                title="上一题"
              >
                <ChevronLeft className="size-3.5" aria-hidden />
              </Link>
            ) : null}
            <span className="px-1 text-subtle num">
              {question.neighbors.index}/{question.neighbors.total}
            </span>
            {question.neighbors.nextQuestionId ? (
              <Link
                href={buildQuestionHref(question.neighbors.nextQuestionId)}
                aria-label="下一题"
                className="riso-tool tap-expand inline-flex size-7 items-center justify-center text-muted hover:text-ink"
                title="下一题"
              >
                <ChevronRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>

          <ThemeToggle />
        </div>
      </header>

      {inExamMode && examEssayPacingWarn && !question.isEssay && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5 text-2xs font-medium text-mark">
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5" aria-hidden />
            考场配速节拍提醒：距交卷已不足 {Math.round(paperPacing.essaySwitchRemainingSec / 60)} 分钟，请尽快收尾小题，务必为大作文稳留 {paperPacing.essayBudgetMin} 分钟！
          </span>
          {question.paperQuestions?.find((pq) => pq.questionType === "综合写作") ? (
            <Link
              href={buildQuestionHref(
                question.paperQuestions.find((pq) => pq.questionType === "综合写作")!
                  .questionId,
              )}
              className="riso-tool tap-compact px-2.5 py-0.5 text-2xs font-bold text-ink hover:bg-riso-butter hover:text-riso-ink"
            >
              直达本卷大作文 →
            </Link>
          ) : null}
        </div>
      )}

      {inExamMode && examNearExpiry && (
        <div className="flex items-center justify-between gap-2 border-b border-line-strong bg-riso-butter px-4 py-1.5 text-xs font-semibold text-riso-ink">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5" />
            距 {examDurationMin} 分钟考场限时已不足 15 分钟，请注意统筹收尾！
          </span>
          <button
            type="button"
            disabled={finishingExam}
            onClick={() => setConfirmFinishExamOpen(true)}
            className="riso-pill bg-surface px-2.5 py-0.5 text-2xs font-bold text-ink"
          >
            提前交卷
          </button>
        </div>
      )}

      {/* 考场整卷答题卡条 */}
      {inExamMode && question.paperQuestions && question.paperQuestions.length > 0 && (
        <div
          data-shenlun-exam-card
          className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5 text-2xs"
        >
          <span className="font-medium text-muted">
            整卷模考答题卡（交卷前锁定答案与透视）：
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {question.paperQuestions.map((pq) => {
              const isCurrent = pq.questionId === question.questionId;
              const status = livePaperStages[pq.questionKey] ?? "none";
              return (
                <Link
                  key={pq.questionId}
                  href={buildQuestionHref(pq.questionId)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 font-mono transition-colors motion-reduce:transition-none",
                    isCurrent
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : status === "submitted"
                        ? "border-positive/40 bg-positive/10 text-positive"
                        : status === "draft"
                          ? "border-warning/40 bg-warning/10 text-warning"
                          : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  Q{pq.ordinal}
                  <span className="font-sans">
                    {pq.isShortReview ? "短评" : pq.questionType.slice(0, 2)}
                  </span>
                  {pacingByQuestionId.get(pq.questionId) ? (
                    <span className="opacity-75">
                      ·{pacingByQuestionId.get(pq.questionId)!.budgetMin}m
                    </span>
                  ) : null}
                  {status === "submitted"
                    ? " · 已存"
                    : status === "draft"
                      ? " · 草稿"
                      : ""}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* 窄屏切换条（平板上下分屏开启时自动隐藏） */}
      <div
        className={cn(
          "grid grid-cols-2 border-b border-line bg-surface-2 text-xs lg:hidden",
          tabletStacked && "md:hidden",
        )}
      >
        <button
          type="button"
          onClick={() => setMobilePane("material")}
          className={cn(
            "py-2 font-medium",
            mobilePane === "material"
              ? "border-b-2 border-mark text-mark"
              : "text-muted",
          )}
        >
          给定资料 ({visibleAnnotations.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("work")}
          className={cn(
            "py-2 font-medium",
            mobilePane === "work"
              ? "border-b-2 border-mark text-mark"
              : "text-muted",
          )}
        >
          {stage === "review" ? "对照与复盘" : "审题与作答"}
        </button>
      </div>

      {/* 主双栏区域（支持桌面左右分屏 + 平板竖屏上下分屏） */}
      <div
        ref={containerRef}
        className={cn(
          "flex min-h-0 flex-1 overflow-hidden",
          tabletStacked ? "md:flex-col lg:flex-row" : "flex-row",
        )}
      >
        {/* 左栏/上栏：材料阅览与四色划词 */}
        <div
          style={{ width: `${splitPct}%` }}
          className={cn(
            "min-h-0 border-r border-line max-lg:!w-full",
            tabletStacked
              ? mobilePane === "material"
                ? "block md:h-[42%] md:border-b md:border-r-0 lg:h-auto lg:border-b-0 lg:border-r"
                : "hidden md:block md:h-[42%] md:border-b md:border-r-0 lg:h-auto lg:border-b-0 lg:border-r"
              : mobilePane === "material"
                ? "block"
                : "hidden lg:block",
          )}
        >
          <MaterialAnnotator
            materials={question.paperMaterials}
            questionMaterialIds={question.questionMaterialIds}
            questionType={question.questionType}
            isEssay={question.isEssay}
            allowSignalRadar={!inExamMode}
            annotations={visibleAnnotations}
            paperAnnotations={visiblePaperAnnotations}
            currentQuestionKey={question.questionKey}
            allowXRay={allowXRay}
            focusedParagraphId={focusedParagraphState?.id ?? null}
            focusedParagraphSeq={focusedParagraphState?.seq ?? 0}
            evidenceParagraphIds={allEvidenceParagraphIds}
            methodModel={question.methodModel}
            onCreateAnnotation={ws.upsertAnnotation}
            onUpdateAnnotation={handleUpdateAnnotation}
            onDeleteAnnotation={ws.removeAnnotation}
            onInsertPhrase={
              stage === "write" ? handleInsertPhraseStable : undefined
            }
          />
        </div>

        {/* 桌面可拖拽分隔柄（支持键盘左右方向键微调） */}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="调整左右栏宽度比例"
          aria-valuenow={splitPct}
          aria-valuemin={32}
          aria-valuemax={68}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setSplitPct((p) => Math.max(32, p - 2));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setSplitPct((p) => Math.min(68, p + 2));
            } else if (e.key === "Home") {
              e.preventDefault();
              setSplitPct(32);
            } else if (e.key === "End") {
              e.preventDefault();
              setSplitPct(68);
            }
          }}
          onPointerDown={(e) => {
            draggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current || !containerRef.current) return;
            const rect = containerRef.current.getBoundingClientRect();
            if (rect.width <= 0) return;
            const pct = ((e.clientX - rect.left) / rect.width) * 100;
            setSplitPct(Math.max(32, Math.min(68, Math.round(pct))));
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
          }}
          onPointerCancel={(e) => {
            draggingRef.current = false;
            try {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            } catch {
              // ignore
            }
          }}
          className="relative hidden w-2 touch-none select-none cursor-col-resize items-center justify-center bg-surface-2 hover:bg-riso-butter before:absolute before:inset-y-0 before:-inset-x-2.5 before:content-[''] lg:flex"
        >
          <GripVertical className="size-3 text-subtle" />
        </div>

        {/* 右栏/下栏：题干 + 写作 / 对照诊断 / 二稿精修 */}
        <div
          style={{ width: `${100 - splitPct}%` }}
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas px-4 py-3 lg:px-5 lg:py-4 max-lg:!w-full",
            tabletStacked
              ? mobilePane === "work"
                ? "flex md:flex-1"
                : "hidden md:flex md:flex-1"
              : mobilePane === "work"
                ? "flex"
                : "hidden lg:flex",
          )}
        >
          {/* 题干与作答要求卡 */}
          <section className="riso-sheet mb-3 space-y-2 p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-2xs text-subtle">
              <span>
                {question.maxScore !== null ? `${question.maxScore} 分` : ""}
                {question.wordLimit ? ` · ${question.wordLimit.label}` : ""}
              </span>
              <span>{question.sourceLabel}</span>
            </div>
            <p className="text-sm font-medium leading-6 text-ink">
              {question.prompt}
            </p>
            {question.requirements.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted">
                {question.requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            )}
          </section>

          {ws.saveError && (
            <p className="mb-3 rounded-control border border-negative/40 bg-negative/10 px-3 py-1.5 text-2xs text-negative">
              {ws.saveError}
            </p>
          )}

          {inExamMode && examSavedFeedback && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/35 bg-positive-soft px-3 py-2 text-xs text-positive">
              <span>已保存本题答卷（模考锁定期间暂不揭示参考解析）</span>
              {question.neighbors.nextQuestionId ? (
                <Link
                  href={buildQuestionHref(question.neighbors.nextQuestionId)}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  前往下一题
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={finishingExam}
                  onClick={() => setConfirmFinishExamOpen(true)}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  已完成最后一题，核对并交卷
                </button>
              )}
            </div>
          )}

          {stage === "write" && peekReference && !inExamMode ? (
            <div className="space-y-4 pb-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line-strong bg-riso-butter/40 px-3.5 py-2.5 text-2xs">
                <div className="space-y-0.5">
                  <p className="font-bold text-riso-ink">
                    只读解析模式（不会写入作答记录，也不影响待自批/练习进度统计）
                  </p>
                  <p className="text-muted">
                    左侧已临时开启材料透视；若已在线下纸笔写完并想记入复盘档案，可返回写作切到「纸笔手写」交卷。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPeekReference(false)}
                  className="riso-pill tap-compact shrink-0 bg-riso-butter px-3 py-1 font-bold text-riso-ink hover:bg-riso-coral"
                >
                  返回写作
                </button>
              </div>

              <DynamicDiagnosisReferenceViewer
                references={question.references}
                refTabLabels={peekRefTabLabels}
                paperId={question.paperId}
                wordLimitMax={question.wordLimit?.max ?? null}
                wordLimitLabel={question.wordLimit?.label ?? null}
                isEssay={question.isEssay}
              />

              {!question.isEssay && question.points.length > 0 && (
                <section className="riso-sheet space-y-2 p-3.5 text-xs">
                  <h3 className="font-display text-sm font-bold text-ink">
                    参考要点清单（共 {question.points.length} 条）
                  </h3>
                  <ul className="space-y-2">
                    {question.points.map((pt, idx) => {
                      const consensus = computeHonestPointConsensus(
                        pt.referenceIds,
                        question.references,
                        question.paperId,
                      );
                      return (
                      <li
                        key={pt.pointId}
                        className="rounded-control border border-line bg-surface-2/60 p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-ink">
                              {idx + 1}. {pt.label}
                            </span>
                            <span
                              title={consensus.badgeTitle}
                              className={cn(
                                "rounded px-1.5 py-0.5 text-2xs font-medium",
                                consensus.isMultiSource
                                  ? "bg-mark/12 text-mark"
                                  : "bg-surface text-subtle",
                              )}
                            >
                              {consensus.badgeLabel}
                            </span>
                          </div>
                          {pt.materialEvidence[0]?.paragraphId && (
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedParagraphState((prev) => ({
                                  id: pt.materialEvidence[0]!.paragraphId,
                                  seq: (prev?.seq ?? 0) + 1,
                                }));
                                setMobilePane("material");
                              }}
                              className="text-2xs font-medium text-mark hover:underline"
                            >
                              定位材料出处 →
                            </button>
                          )}
                        </div>
                        {pt.note && (
                          <p className="mt-1 text-2xs text-subtle">
                            {pt.note}
                          </p>
                        )}
                      </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {question.answerNote && (
                <section className="riso-sheet space-y-1.5 p-3.5 text-xs">
                  <h3 className="font-display text-sm font-bold text-ink">
                    解析说明
                  </h3>
                  <p className="whitespace-pre-wrap leading-6 text-muted">
                    {question.answerNote}
                  </p>
                </section>
              )}
            </div>
          ) : stage === "write" ? (
            <div className="flex flex-1 flex-col space-y-3">
              {/* 过短键盘稿二次确认条（防误触/防占位撬锁污染统计） */}
              {shortSubmitConfirmOpen && (
                <div
                  role="alert"
                  className="space-y-2 rounded-card border-2 border-warning/60 bg-warning/10 px-3.5 py-2.5 text-2xs"
                >
                  <p className="font-bold text-ink">
                    当前仅输入 {countNonSpaceChars(answerText)} 字（低于常规{question.isEssay ? "大作文" : "小题"}字数门槛 {shortSubmitThreshold} 字），确定作为正式答卷提交吗？
                  </p>
                  <p className="text-muted">
                    如果只是想直接看参考答案与材料透视，请点「仅看解析」，不会写入垃圾稿或污染待自批统计。
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setShortSubmitConfirmOpen(false)}
                      className="riso-tool tap-compact px-2.5 py-1 font-semibold text-ink hover:bg-surface"
                    >
                      继续完善草稿
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShortSubmitConfirmOpen(false);
                        setPeekReference(true);
                      }}
                      className="riso-tool tap-compact border-mark/40 px-2.5 py-1 font-semibold text-mark hover:bg-surface"
                    >
                      仅看解析（不记作答）
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSubmit(undefined, { forceShort: true })
                      }
                      className="tap-compact rounded-control border border-negative/40 bg-negative/10 px-2.5 py-1 font-semibold text-negative hover:bg-negative/20"
                    >
                      仍要正式提交
                    </button>
                  </div>
                </div>
              )}

              {/* 二稿精修置顶漏点提醒条 */}
              {pinnedWeakLabels.length > 0 && (
                <div className="rounded-card border border-line-strong bg-riso-butter/40 px-3 py-2 text-2xs">
                  <p className="font-bold text-riso-ink">
                    二稿精修目标（优先补齐上一稿未达标项）：
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink">
                    {pinnedWeakLabels.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 白鹭小题引擎 / 袁东大作文引擎（考场模考模式下自动隐藏，零强迫） */}
              {!inExamMode && !question.isEssay && (
                <DynamicBailuSmallBar
                  questionType={question.questionType}
                  isShortReview={question.isShortReview}
                  prompt={question.prompt}
                  requirements={question.requirements}
                  wordLimit={question.wordLimit}
                  annotations={ws.annotations}
                  scaffold={scaffold}
                  onChangeScaffold={handleChangeScaffold}
                  onInsertText={(text, mode) =>
                    handleInsertText(text, mode ?? "cursor")
                  }
                  onOpenArsenal={() => setArsenalDrawerOpen(true)}
                />
              )}
              {!inExamMode &&
                question.isEssay &&
                initialImportedOutline &&
                (initialImportedOutline.title || initialImportedOutline.thesis) && (
                  <div className="rounded-control border border-positive/35 bg-positive/8 px-3 py-2 text-2xs text-ink">
                    <strong className="text-positive">
                      ✓ 已带入 10 分钟立意提纲（{singleBudgetMin} 分钟限时成文已启动）：
                    </strong>
                    <span className="text-muted">
                      点下方「提纲脚手架」可查看或一键汇入标题《{initialImportedOutline.title || "待拟"}》与 3 条分论点。
                    </span>
                  </div>
                )}

              {!inExamMode && question.isEssay && (
                <DynamicYuanDongEssayPanel
                  answerText={deferredAnswerText}
                  gridCells={deferredGridCells}
                  wordLimit={question.wordLimit}
                  essayDrill={question.essayDrill}
                  prompt={question.prompt}
                  hidePreSubmitHints={hidePreSubmitEssayHints}
                  province={question.province}
                  paperId={question.paperId}
                  scaffold={scaffold}
                  onChangeScaffold={handleChangeScaffold}
                  onInsertText={handleInsertText}
                  onOpenArsenal={() => setArsenalDrawerOpen(true)}
                />
              )}

              {/* 主编辑器 */}
              <WritingEditor
                editorRef={editorRef}
                answerText={answerText}
                inputMedium={inputMedium}
                wordLimitMax={resolvedWordLimit.max}
                wordLimitLabel={question.wordLimit?.label ?? null}
                printTitle={`${question.year} ${question.provinceLabel} · 第 ${question.ordinal} 题 · ${question.isShortReview ? "新闻短评" : question.questionType}`}
                viewMode={editorViewMode}
                onChangeViewMode={setEditorViewMode}
                placeholder={
                  question.isEssay
                    ? "结合左侧给定资料与立意提纲，直接起笔成文…"
                    : "紧扣题干与左侧材料划词要点，直接精炼作答…"
                }
                submitLabel={
                  inExamMode
                    ? "保存本题答卷"
                    : writeMode === "revision"
                      ? "提交二稿并查看 Diff"
                      : "提交并进入对照复盘"
                }
                submitting={submitting}
                saveState={ws.saveState}
                saveError={ws.saveError}
                liveChecks={liveChecks}
                onChangeText={handleChangeText}
                onChangeMedium={handleChangeMedium}
                onSubmit={(chars) => void handleSubmit(chars)}
              />
            </div>
          ) : (
            selectedAttempt && (
              <DynamicDiagnosisPanel
                question={question}
                attempts={ws.attempts}
                selectedAttempt={selectedAttempt}
                reviews={currentReviews}
                aiFeedback={currentAiFeedback}
                initialShowDiff={autoOpenDiff}
                onSelectAttempt={setSelectedAttemptId}
                onUpsertReview={ws.upsertReview}
                onBatchUpsertReviews={ws.batchUpsertReviews}
                onSaveAiFeedback={ws.saveAiFeedback}
                onDeleteAiFeedback={ws.deleteAiFeedback}
                onLocateParagraph={(pid) => {
                  setFocusedParagraphState((prev) => ({
                    id: pid,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                  setMobilePane("material");
                }}
                onStartRevision={handleStartRevision}
                onDeleteAttempt={handleDeleteAttempt}
              />
            )
          )}
        </div>
      </div>

      {/* 武器库侧栏抽屉（模考模式下禁用；按需打开后才拉取动态分包） */}
      {!inExamMode && arsenalDrawerOpen && (
        <DynamicArsenalSideDrawer
          open={arsenalDrawerOpen}
          defaultCategory={
            question.isEssay ? "case-quote" : "phrase-convert"
          }
          personalAssets={personalAssets}
          starredIds={starredArsenalIds}
          contextHint={`${question.title} ${question.prompt}`}
          onClose={() => setArsenalDrawerOpen(false)}
          onInsertText={(text) => {
            handleInsertText(text, "cursor");
            setArsenalDrawerOpen(false);
          }}
        />
      )}

      {/* 整卷模考暂停全遮罩（彻底隐藏题干、材料与编辑器，防止白嫖审题时间） */}
      {isExamPaused && examPause.pausedAt !== null && (
        <ExamPauseOverlay
          paperTitle={question.paperTitle}
          pauseCount={examPause.pauseCount}
          pausedTotalSec={examPause.pausedTotalSec}
          pausedAt={examPause.pausedAt}
          onResume={handleResumeExam}
        />
      )}

      {/* 整卷模考交卷二次确认清单弹窗 */}
      {inExamMode && confirmFinishExamOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            className="absolute inset-0 bg-scrim"
            onClick={() => setConfirmFinishExamOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="确认交卷并解锁全部复盘"
            data-shenlun-exam-finish-confirm
            className="riso-card relative z-10 w-full max-w-lg space-y-4 bg-surface p-5"
          >
            <div className="space-y-1">
              <p className="text-2xs font-bold text-mark">交卷前二次核对</p>
              <h2 className="font-display text-lg font-bold text-ink">
                确认交卷并永久解锁全卷复盘？
              </h2>
              <p className="text-xs leading-5 text-muted">
                交卷后本次整卷模考将立即结束并揭晓全部参考答案与采分点（不可撤销）。当前进度：
                <strong className="num text-ink">
                  {" "}
                  已存 {examFinishChecklist.submittedCount} 题 · 草稿将自动提交{" "}
                  {examFinishChecklist.draftCount} 题 · 未写{" "}
                  {examFinishChecklist.emptyCount} 题
                </strong>
                。
              </p>
            </div>

            <div className="space-y-1.5">
              {examFinishChecklist.items.map(({ pq, status, isCurrent }) => (
                <div
                  key={pq.questionKey}
                  className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-ink">
                    Q{pq.ordinal} · {pq.isShortReview ? "新闻短评" : pq.questionType}
                    {isCurrent ? "（当前题）" : ""}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-2xs font-semibold",
                      status === "submitted"
                        ? "bg-positive/15 text-positive"
                        : status === "draft"
                          ? "bg-warning/15 text-warning"
                          : "bg-surface text-subtle",
                    )}
                  >
                    {status === "submitted"
                      ? "已存答卷"
                      : status === "draft"
                        ? "草稿 · 交卷自动提交"
                        : "未写"}
                  </span>
                </div>
              ))}
            </div>

            {examPause.pauseCount > 0 && (
              <p className="rounded-control border border-warning/40 bg-warning-soft px-3 py-1.5 text-2xs text-warning num">
                诚实记录提示：本场中途暂停 {examPause.pauseCount} 次 · 共{" "}
                {formatPauseMinutes(examPause.pausedTotalSec)}，将同步写入成绩单。
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmFinishExamOpen(false)}
                className="riso-pill tap-control bg-surface px-4 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
              >
                返回继续作答
              </button>
              <button
                type="button"
                data-shenlun-exam-finish-confirm-btn
                disabled={finishingExam}
                onClick={() => void handleFinishPaperExam()}
                className="riso-pill tap-control bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50"
              >
                {finishingExam ? "交卷保存中…" : "确认交卷并解锁复盘"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 整卷模考交卷成绩单弹窗 */}
      {examSummaryOpen && question.paperQuestions && question.paperQuestions.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div aria-hidden className="absolute inset-0 bg-scrim" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="整卷模考成绩单"
            data-shenlun-exam-summary
            className="riso-card relative z-10 w-full max-w-xl space-y-4 bg-surface p-5"
          >
            <div className="space-y-1">
              <p className="text-2xs font-bold text-mark">
                {examDurationMin} 分钟整卷模考成绩单
              </p>
              <h2 className="font-display text-lg font-bold text-ink">
                {question.paperTitle} · 全卷复盘已解锁
              </h2>
              <p className="text-xs text-muted">
                本场已作答题目已全部入库，所有参考答案、多源采分点、材料透视与红笔二稿 Diff 均已解锁。
              </p>
            </div>

            {examReport && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 rounded-control border border-line bg-surface-2/70 p-3 text-center">
                  <div>
                    <p className="text-[11px] text-subtle">已交题数</p>
                    <p className="num font-display text-base font-bold text-ink">
                      {examReport.items.length} / {question.paperQuestions.length} 题
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-subtle">净作答耗时 / 限时</p>
                    <p className="num font-display text-base font-bold text-ink">
                      {formatShenlunDuration(
                        Math.max(
                          0,
                          examReport.wallElapsedSec -
                            (completedPauseStats?.pausedTotalSec ?? 0),
                        ),
                      )}{" "}
                      / {examDurationMin}分
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-subtle">全卷总字数</p>
                    <p className="num font-display text-base font-bold text-ink">
                      {examReport.totalChars} 字
                    </p>
                  </div>
                </div>
                <p
                  data-shenlun-exam-pause-record
                  className={cn(
                    "num rounded-control border px-3 py-1.5 text-2xs font-medium",
                    completedPauseStats && completedPauseStats.pauseCount > 0
                      ? "border-warning/40 bg-warning-soft text-warning"
                      : "border-positive/35 bg-positive-soft text-positive",
                  )}
                >
                  {completedPauseStats && completedPauseStats.pauseCount > 0
                    ? `中途暂停 ${completedPauseStats.pauseCount} 次 · 共 ${formatPauseMinutes(completedPauseStats.pausedTotalSec)}`
                    : "全程无暂停（标准闭卷模考）"}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              {question.paperQuestions.map((pq) => {
                const st = livePaperStages[pq.questionKey] ?? "none";
                const item = examReport?.items.find(
                  (it) => it.questionKey === pq.questionKey,
                );
                return (
                  <Link
                    key={pq.questionKey}
                    href={`/shenlun/q/${question.paperId}/${pq.questionId}?stage=review&returnTo=${encodeURIComponent(backHref)}`}
                    onClick={() => setExamSummaryOpen(false)}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs hover:border-line-strong hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-ink">
                        第 {pq.ordinal} 题 · {pq.isShortReview ? "新闻短评" : pq.questionType}
                      </span>
                      {item ? (
                        <span className="ml-2 text-2xs text-subtle num">
                          {item.charCount} 字
                          {item.elapsedSec > 0
                            ? ` · 用时 ${formatShenlunDuration(item.elapsedSec)}`
                            : ""}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-2xs font-semibold text-accent">
                      {st === "submitted" || item
                        ? "已交卷 · 去 10 秒快评 →"
                        : "未作答 · 看解析 →"}
                    </span>
                  </Link>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setExamSummaryOpen(false)}
                className="riso-pill tap-control bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink"
              >
                留在当前题复盘
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 整卷模考到期确认提示弹窗 */}
      {examExpiredDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div aria-hidden className="absolute inset-0 bg-scrim" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${examDurationMin} 分钟整卷模考已到时`}
            className="riso-card relative z-10 w-full max-w-md space-y-3 bg-surface p-5"
          >
            <h2 className="font-display text-base font-bold text-ink">
              {examDurationMin} 分钟整卷模考时间已到
            </h2>
            <p className="text-xs leading-6 text-muted">
              当前考场倒计时已归零。你可以立即交卷保存所有已作答题目并解锁全部复盘解析，或先暂留本页再补最后几句后手动点击交卷。
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExamExpiredDialogOpen(false)}
                className="riso-pill tap-control bg-surface px-3.5 py-1.5 text-xs text-ink"
              >
                先留在考场收尾
              </button>
              <button
                type="button"
                disabled={finishingExam}
                onClick={() => void handleFinishPaperExam()}
                className="riso-pill tap-control bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-coral"
              >
                {finishingExam ? "交卷中…" : "立即统一交卷解锁复盘"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
