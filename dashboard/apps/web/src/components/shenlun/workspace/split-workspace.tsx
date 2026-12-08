"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  GripVertical,
} from "lucide-react";
import type {
  ShenlunInputMedium,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  parseScaffold,
  useShenlunWorkspace,
} from "@/components/shenlun/workspace/use-shenlun-workspace";
import { MaterialAnnotator } from "@/components/shenlun/workspace/material-annotator";
import { ScaffoldDrawer } from "@/components/shenlun/workspace/scaffold-drawer";
import {
  WritingEditor,
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import { runShenlunSmallChecks } from "@/lib/shenlun-small-checks";
import { DiagnosisPanel } from "@/components/shenlun/workspace/diagnosis-panel";
import { ShenlunLegacyMigrator } from "@/components/shenlun/shenlun-legacy-migrator";
import { cn } from "@/lib/cn";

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

/** 隔离 1 秒计时状态，避免每秒触发整棵材料与编辑器重渲染 */
function WorkspaceTimer({
  initialElapsedSec,
  running,
  resetToken,
  inExamMode,
  activePaperSession,
  elapsedSecRef,
}: {
  initialElapsedSec: number;
  running: boolean;
  resetToken: number;
  inExamMode: boolean;
  activePaperSession: { startedAt: number; durationLimitSec: number } | null;
  elapsedSecRef: MutableRefObject<number>;
}) {
  const [displaySec, setDisplaySec] = useState<number>(initialElapsedSec);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const prevResetRef = useRef(resetToken);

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

  const examRemainingSec = activePaperSession
    ? Math.max(
        0,
        activePaperSession.durationLimitSec -
          Math.floor((nowMs - activePaperSession.startedAt) / 1000),
      )
    : null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-1 num",
        inExamMode
          ? "border-mark/50 bg-mark/15 font-medium text-mark"
          : "border-line bg-surface-2 text-muted",
      )}
    >
      <Clock3 className="size-3" />
      {inExamMode && examRemainingSec !== null
        ? `考场剩余 ${formatClock(examRemainingSec)}`
        : formatClock(displaySec)}
    </span>
  );
}

export function SplitWorkspace({
  question,
  initialData,
  migratedKeys,
  initialStage,
  backHref = "/shenlun/practice",
  paperQuestionStages = {},
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialData: ShenlunQuestionWorkspaceData;
  migratedKeys: readonly string[];
  initialStage?: "write" | "review" | "revise";
  backHref?: string;
  paperQuestionStages?: Readonly<Record<string, "submitted" | "draft" | "none">>;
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
      : ws.attempts.length > 0
        ? "revision"
        : "initial",
  );
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(
    ws.attempts[0]?.id ?? null,
  );
  const [answerText, setAnswerText] = useState<string>(() => {
    if (ws.draft?.answerText) return ws.draft.answerText;
    if (initialStage === "revise" && ws.attempts[0]) {
      return ws.attempts[0].answerText;
    }
    return "";
  });
  const [inputMedium, setInputMedium] = useState<ShenlunInputMedium>(
    ws.draft?.inputMedium ?? "keyboard",
  );
  const [scaffold, setScaffold] = useState<ShenlunScaffoldData>(() =>
    parseScaffold(ws.draft?.scaffoldJson ?? null),
  );
  const elapsedSecRef = useRef<number>(ws.draft?.elapsedSec ?? 0);
  const [timerResetToken, setTimerResetToken] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [finishingExam, setFinishingExam] = useState(false);
  const finishingExamRef = useRef(false);
  const lastSubmittedTextRef = useRef<string | null>(
    ws.attempts[0]?.answerText ?? null,
  );
  const [confirmAbandonExam, setConfirmAbandonExam] = useState(false);
  const [examSavedFeedback, setExamSavedFeedback] = useState(false);
  const [focusedParagraphId, setFocusedParagraphId] = useState<string | null>(
    null,
  );
  const [mobilePane, setMobilePane] = useState<"material" | "work">("work");
  const [splitPct, setSplitPct] = useState<number>(52);
  const draggingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  const wordLimitCapacity = question.wordLimit?.max ?? 1200;

  const [currentGridCells, setCurrentGridCells] = useState<number>(
    () => layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount,
  );

  const handleChangeText = (
    nextText: string,
    charCount: number,
    gridCells: number,
  ) => {
    setAnswerText(nextText);
    setCurrentGridCells(gridCells);
    if (examSavedFeedback) setExamSavedFeedback(false);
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

  const liveChecks = useMemo(() => {
    if (question.isEssay || inExamMode) return undefined;
    return runShenlunSmallChecks({
      answerText,
      gridCells: currentGridCells,
      wordLimitMax: question.wordLimit?.max ?? null,
      questionType: question.questionType,
      isShortReview: question.isShortReview,
      prompt: question.prompt,
      requirements: question.requirements,
      checks: question.methodModel?.model.checks ?? null,
    });
  }, [
    answerText,
    currentGridCells,
    inExamMode,
    question.isEssay,
    question.isShortReview,
    question.methodModel,
    question.prompt,
    question.questionType,
    question.requirements,
    question.wordLimit?.max,
  ]);

  const handleInsertText = (snippet: string) => {
    const trimmed = snippet.trim();
    if (!trimmed) return;
    const sep = answerText.trim().length > 0 ? "；" : "";
    const next = `${answerText}${sep}${trimmed}`;
    const gridCells = layoutShenlunText(
      next,
      wordLimitCapacity,
    ).occupiedCellCount;
    handleChangeText(next, countNonSpaceChars(next), gridCells);
  };

  const handleChangeScaffold = (next: ShenlunScaffoldData) => {
    setScaffold(next);
    const gridCells = layoutShenlunText(
      answerText,
      wordLimitCapacity,
    ).occupiedCellCount;
    ws.scheduleDraftSave({
      answerText,
      charCount: countNonSpaceChars(answerText),
      gridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: JSON.stringify(next),
    });
  };

  const handleSubmit = async (paperEstimatedChars?: number) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const charCount =
        inputMedium === "paper"
          ? (paperEstimatedChars ?? countNonSpaceChars(answerText))
          : countNonSpaceChars(answerText);
      const gridCells =
        inputMedium === "paper"
          ? answerText.trim().length > 0
            ? layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount
            : charCount
          : layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount;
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
        if (inExamMode) {
          setExamSavedFeedback(true);
        } else {
          setStage("review");
        }
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleFinishPaperExam = async () => {
    if (finishingExamRef.current) return;
    finishingExamRef.current = true;
    setFinishingExam(true);
    try {
      let submittedNow = false;
      const sessionId = ws.activePaperSession?.id ?? null;
      const alreadySavedSameText =
        examSavedFeedback ||
        lastSubmittedTextRef.current === answerText ||
        ws.attempts.some(
          (a) =>
            (sessionId === null || a.paperSessionId === sessionId) &&
            a.answerText === answerText,
        );
      if (
        answerText.trim().length > 0 &&
        stage === "write" &&
        !alreadySavedSameText
      ) {
        const charCount = countNonSpaceChars(answerText);
        const gridCells = layoutShenlunText(
          answerText,
          wordLimitCapacity,
        ).occupiedCellCount;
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
          submittedNow = true;
        }
      }
      await ws.finishPaperSession("complete");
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
      layoutShenlunText(nextText, wordLimitCapacity).occupiedCellCount,
    );
    elapsedSecRef.current = 0;
    setTimerResetToken((prev) => prev + 1);
    setStage("write");
  };

  const allowReveal = stage === "review" && !inExamMode && selectedAttempt !== null;
  const returnToQuery =
    backHref && backHref !== "/shenlun/practice"
      ? `?returnTo=${encodeURIComponent(backHref)}`
      : "";

  return (
    <div
      data-shenlun-workspace={question.questionKey}
      className="flex -my-7 h-[calc(100dvh-60px)] min-h-[480px] flex-col overflow-hidden lg:-my-9"
    >
      <ShenlunLegacyMigrator
        migratedKeys={migratedKeys}
        onMigrated={() => router.refresh()}
      />

      {/* 极简顶栏 */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3.5" />
            题库
          </Link>
          <span className="text-line">/</span>
          <div className="min-w-0">
            <h1 className="truncate font-serif text-sm font-semibold text-ink">
              {question.year} {question.provinceLabel} · 第 {question.ordinal} 题
              · {question.isShortReview ? "浙江短评" : question.questionType}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-2xs">
          {/* 计时器（独立子组件隔离每秒状态） */}
          <WorkspaceTimer
            initialElapsedSec={ws.draft?.elapsedSec ?? 0}
            running={stage === "write"}
            resetToken={timerResetToken}
            inExamMode={inExamMode}
            activePaperSession={ws.activePaperSession}
            elapsedSecRef={elapsedSecRef}
          />

          {/* 整卷考场模式下的一键交卷与放弃入口 */}
          {inExamMode && (
            <>
              {confirmAbandonExam ? (
                <div className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-negative/10 px-2 py-0.5">
                  <span className="text-negative">确认放弃整卷模考？</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await ws.finishPaperSession("abandon");
                      setConfirmAbandonExam(false);
                    }}
                    className="rounded-[4px] bg-negative px-1.5 py-0.5 text-accent-ink"
                  >
                    确认放弃
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAbandonExam(false)}
                    className="px-1 text-muted hover:text-ink"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmAbandonExam(true)}
                  className="rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-negative/40 hover:text-negative"
                >
                  放弃模考
                </button>
              )}
              <button
                type="button"
                disabled={finishingExam}
                onClick={() => void handleFinishPaperExam()}
                className="rounded-control border border-accent/50 bg-accent/15 px-2.5 py-1 font-medium text-accent hover:bg-accent/20 disabled:opacity-50"
              >
                {finishingExam ? "交卷保存中…" : "交卷并解锁全部复盘"}
              </button>
            </>
          )}

          {/* 阶段切换（未交卷/考场锁定期间不可偷看复盘） */}
          {!inExamMode && ws.attempts.length > 0 && (
            <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
              <button
                type="button"
                onClick={() => setStage("write")}
                className={cn(
                  "rounded-[4px] px-2 py-0.5 font-medium",
                  stage === "write" ? "bg-surface text-ink" : "text-muted",
                )}
              >
                写作
              </button>
              <button
                type="button"
                onClick={() => setStage("review")}
                className={cn(
                  "rounded-[4px] px-2 py-0.5 font-medium",
                  stage === "review" ? "bg-surface text-ink" : "text-muted",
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
                href={`/shenlun/q/${question.paperId}/${question.neighbors.previousQuestionId}${returnToQuery}`}
                className="inline-flex items-center rounded-control border border-line px-1.5 py-1 text-muted hover:text-ink"
                title="上一题"
              >
                <ChevronLeft className="size-3.5" />
              </Link>
            ) : null}
            <span className="px-1 text-subtle num">
              {question.neighbors.index + 1}/{question.neighbors.total}
            </span>
            {question.neighbors.nextQuestionId ? (
              <Link
                href={`/shenlun/q/${question.paperId}/${question.neighbors.nextQuestionId}${returnToQuery}`}
                className="inline-flex items-center rounded-control border border-line px-1.5 py-1 text-muted hover:text-ink"
                title="下一题"
              >
                <ChevronRight className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      {/* 考场整卷答题卡条 */}
      {inExamMode && question.paperQuestions && question.paperQuestions.length > 0 && (
        <div
          data-shenlun-exam-card
          className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-1.5 text-2xs"
        >
          <span className="font-medium text-muted">
            整卷模考答题卡（交卷前锁定答案与透视）：
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {question.paperQuestions.map((pq) => {
              const isCurrent = pq.questionId === question.questionId;
              const status =
                isCurrent && examSavedFeedback
                  ? "submitted"
                  : (paperQuestionStages[pq.questionKey] ?? "none");
              return (
                <Link
                  key={pq.questionId}
                  href={`/shenlun/q/${question.paperId}/${pq.questionId}${returnToQuery}`}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-control border px-2 py-0.5 font-mono transition-colors",
                    isCurrent
                      ? "border-mark/60 bg-mark/15 font-semibold text-mark"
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

      {/* 窄屏切换条 */}
      <div className="grid grid-cols-2 border-b border-line bg-surface-2 text-xs lg:hidden">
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
          给定资料 ({ws.annotations.length})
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

      {/* 主双栏区域 */}
      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 overflow-hidden"
      >
        {/* 左栏：材料阅览与四色划词 */}
        <div
          style={{ width: `${splitPct}%` }}
          className={cn(
            "min-h-0 border-r border-line max-lg:!w-full",
            mobilePane === "material" ? "block" : "hidden lg:block",
          )}
        >
          <MaterialAnnotator
            materials={question.paperMaterials}
            questionMaterialIds={question.questionMaterialIds}
            isEssay={question.isEssay}
            annotations={ws.annotations}
            allowXRay={allowReveal}
            focusedParagraphId={focusedParagraphId}
            evidenceParagraphIds={allEvidenceParagraphIds}
            methodModel={question.methodModel}
            onCreateAnnotation={(payload) => ws.upsertAnnotation(payload)}
            onUpdateAnnotation={async (ann, patch) => {
              await ws.upsertAnnotation({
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
                starred:
                  patch.starred !== undefined ? patch.starred : ann.starred,
              });
            }}
            onDeleteAnnotation={(id) => ws.removeAnnotation(id)}
            onInsertPhrase={stage === "write" ? handleInsertText : undefined}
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
              // 非触摸/不支持捕获环境忽略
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
          className="hidden w-2 touch-none select-none cursor-col-resize items-center justify-center bg-surface-2/60 hover:bg-accent/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent lg:flex"
        >
          <GripVertical className="size-3 text-subtle" />
        </div>

        {/* 右栏：题干 + 写作 / 对照诊断 / 二稿精修 */}
        <div
          style={{ width: `${100 - splitPct}%` }}
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas/40 px-5 py-4 max-lg:!w-full",
            mobilePane === "work" ? "flex" : "hidden lg:flex",
          )}
        >
          {/* 题干与作答要求卡 */}
          <section className="mb-3 space-y-2 rounded-card border border-line bg-surface p-3.5">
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
                  href={`/shenlun/q/${question.paperId}/${question.neighbors.nextQuestionId}${returnToQuery}`}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  前往下一题
                  <ChevronRight className="size-3.5" aria-hidden />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={finishingExam}
                  onClick={() => void handleFinishPaperExam()}
                  className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  已完成最后一题，立即交卷
                </button>
              )}
            </div>
          )}

          {stage === "write" ? (
            <div className="flex flex-1 flex-col space-y-3">
              {/* 二稿精修置顶漏点提醒条 */}
              {pinnedWeakLabels.length > 0 && (
                <div className="rounded-card border border-mark/40 bg-mark/10 px-3 py-2 text-2xs">
                  <p className="font-semibold text-mark">
                    二稿精修目标（优先补齐上一稿未达标项）：
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink/90">
                    {pinnedWeakLabels.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 可选脚手架（考场模式下隐藏） */}
              {!inExamMode && (
                <ScaffoldDrawer
                  isEssay={question.isEssay}
                  questionType={question.questionType}
                  isShortReview={question.isShortReview}
                  promptText={question.prompt}
                  scaffold={scaffold}
                  annotations={ws.annotations}
                  methodModel={question.methodModel}
                  onChangeScaffold={handleChangeScaffold}
                  onInsertText={handleInsertText}
                />
              )}

              {/* 主编辑器 */}
              <WritingEditor
                answerText={answerText}
                inputMedium={inputMedium}
                wordLimitMax={question.wordLimit?.max ?? null}
                wordLimitLabel={question.wordLimit?.label ?? null}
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
                liveChecks={liveChecks}
                onChangeText={handleChangeText}
                onChangeMedium={handleChangeMedium}
                onSubmit={(chars) => void handleSubmit(chars)}
              />
            </div>
          ) : (
            selectedAttempt && (
              <DiagnosisPanel
                question={question}
                attempts={ws.attempts}
                selectedAttempt={selectedAttempt}
                reviews={currentReviews}
                onSelectAttempt={setSelectedAttemptId}
                onUpsertReview={ws.upsertReview}
                onLocateParagraph={(pid) => {
                  setFocusedParagraphId(pid);
                  setMobilePane("material");
                }}
                onStartRevision={handleStartRevision}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
