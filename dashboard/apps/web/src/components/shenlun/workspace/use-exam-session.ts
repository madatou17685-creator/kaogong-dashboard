"use client";

import { useCallback, useMemo, useRef, useState, type MutableRefObject } from "react";
import type {
  ShenlunAttemptMode,
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunPaperSessionRecord,
  ShenlunPaperSessionReport,
} from "@kg/db";
import {
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import type { ExamPauseState } from "./workspace-helpers";

export interface ExamFinishChecklistItem {
  pq: NonNullable<ShenlunUnifiedQuestionProjection["paperQuestions"]>[number];
  status: "submitted" | "draft" | "none";
  isCurrent: boolean;
}

export function useExamSession({
  question,
  inExamMode,
  activePaperSession,
  activeSessionAttempt,
  attempts,
  draftCharCount,
  stage,
  writeMode,
  answerText,
  inputMedium,
  scaffold,
  wordLimitCapacity,
  elapsedSecRef,
  livePaperStages,
  initialExamPause,
  lastSubmittedTextRef,
  submitAttempt,
  finishPaperSession,
  onAfterFinish,
}: {
  question: ShenlunUnifiedQuestionProjection;
  inExamMode: boolean;
  activePaperSession: ShenlunPaperSessionRecord | null;
  activeSessionAttempt: ShenlunAttemptRecord | null;
  attempts: readonly ShenlunAttemptRecord[];
  draftCharCount: number;
  stage: "write" | "review";
  writeMode: "initial" | "revision" | "retest";
  answerText: string;
  inputMedium: ShenlunInputMedium;
  scaffold: ShenlunScaffoldData;
  wordLimitCapacity: number;
  elapsedSecRef: MutableRefObject<number>;
  livePaperStages: Readonly<Record<string, "submitted" | "draft" | "none">>;
  initialExamPause: ExamPauseState | null;
  lastSubmittedTextRef: MutableRefObject<string | null>;
  submitAttempt: (payload: {
    mode: Exclude<ShenlunAttemptMode, "draft">;
    inputMedium: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson: string | null;
  }) => Promise<ShenlunAttemptRecord | null>;
  finishPaperSession: (outcome: "complete" | "abandon") => Promise<{
    paperQuestionStages: Record<string, "submitted" | "draft" | "none"> | null;
    report: ShenlunPaperSessionReport | null;
  } | null>;
  onAfterFinish: (outcome: {
    submittedAttemptId: string | null;
    paperQuestionStages: Record<string, "submitted" | "draft" | "none"> | null;
    shouldSwitchToReview: boolean;
  }) => void;
}) {
  const [finishingExam, setFinishingExam] = useState(false);
  const finishingExamRef = useRef(false);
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
  const [examReport, setExamReport] =
    useState<ShenlunPaperSessionReport | null>(null);
  const [examExpiredDialogOpen, setExamExpiredDialogOpen] = useState(false);

  const persistExamPause = useCallback(
    (sessionId: string, nextState: ExamPauseState) => {
      const body = JSON.stringify({
        action: "upsertExamPause",
        sessionId,
        pauseState: nextState,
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
    if (!inExamMode || !activePaperSession || examPause.pausedAt !== null) {
      return;
    }
    const nextState: ExamPauseState = {
      pauseCount: examPause.pauseCount + 1,
      pausedTotalSec: examPause.pausedTotalSec,
      pausedAt: Date.now(),
    };
    setExamPause(nextState);
    persistExamPause(activePaperSession.id, nextState);
  }, [activePaperSession, examPause, inExamMode, persistExamPause]);

  const handleResumeExam = useCallback(() => {
    if (!activePaperSession || examPause.pausedAt === null) return;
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
    persistExamPause(activePaperSession.id, nextState);
  }, [activePaperSession, examPause, persistExamPause]);

  const isExamPaused = inExamMode && examPause.pausedAt !== null;

  const examFinishChecklist = useMemo(() => {
    const items: ExamFinishChecklistItem[] = (question.paperQuestions ?? []).map(
      (pq) => {
        const isCurrent = pq.questionKey === question.questionKey;
        let status: "submitted" | "draft" | "none" =
          livePaperStages[pq.questionKey] ?? "none";
        if (isCurrent) {
          const hasUnsavedEdit =
            answerText.trim().length > 0 &&
            answerText !== (activeSessionAttempt?.answerText ?? null) &&
            !examSavedFeedback;
          if (hasUnsavedEdit) status = "draft";
          else if (
            activeSessionAttempt ||
            examSavedFeedback ||
            status === "submitted"
          ) {
            status = "submitted";
          } else if (answerText.trim().length > 0) status = "draft";
          else status = "none";
        }
        return { pq, status, isCurrent };
      },
    );
    return {
      items,
      submittedCount: items.filter((i) => i.status === "submitted").length,
      draftCount: items.filter((i) => i.status === "draft").length,
      emptyCount: items.filter((i) => i.status === "none").length,
    };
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
        if (activePaperSession) {
          persistExamPause(activePaperSession.id, closedPause);
        }
      }
      setCompletedPauseStats({
        pauseCount: finalPauseCount,
        pausedTotalSec: finalPausedTotalSec,
      });

      let submittedAttemptId: string | null = null;
      const sessionId = activePaperSession?.id ?? null;
      const alreadySavedSameText =
        examSavedFeedback ||
        (lastSubmittedTextRef.current !== null &&
          lastSubmittedTextRef.current === answerText) ||
        attempts.some(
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
            ? draftCharCount
            : countNonSpaceChars(answerText);
        if (charCount > 0 || answerText.trim().length > 0) {
          const gridCells =
            answerText.trim().length > 0
              ? layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount
              : charCount;
          const created = await submitAttempt({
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
            submittedAttemptId = created.id;
          }
        }
      }
      const finishOutcome = await finishPaperSession("complete");
      if (finishOutcome?.report) {
        setExamReport(finishOutcome.report);
      }
      setExamSummaryOpen(true);
      onAfterFinish({
        submittedAttemptId,
        paperQuestionStages: finishOutcome?.paperQuestionStages ?? null,
        shouldSwitchToReview: Boolean(submittedAttemptId) || attempts.length > 0,
      });
    } finally {
      finishingExamRef.current = false;
      setFinishingExam(false);
    }
  };

  return {
    finishingExam,
    confirmAbandonExam,
    setConfirmAbandonExam,
    confirmFinishExamOpen,
    setConfirmFinishExamOpen,
    examPause,
    completedPauseStats,
    examSavedFeedback,
    setExamSavedFeedback,
    examNearExpiry,
    setExamNearExpiry,
    examEssayPacingWarn,
    setExamEssayPacingWarn,
    examSummaryOpen,
    setExamSummaryOpen,
    examReport,
    examExpiredDialogOpen,
    setExamExpiredDialogOpen,
    isExamPaused,
    examFinishChecklist,
    handlePauseExam,
    handleResumeExam,
    handleFinishPaperExam,
  };
}
