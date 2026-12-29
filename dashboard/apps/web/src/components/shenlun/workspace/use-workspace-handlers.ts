"use client";

import { useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import type {
  ShenlunAttemptRecord,
  ShenlunInputMedium,
} from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  countNonSpaceChars,
  layoutShenlunText,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";

export function useWorkspaceHandlers({
  question,
  inExamMode,
  stage: _stage,
  writeMode,
  answerText,
  currentGridCells,
  inputMedium,
  scaffold,
  wordLimitCapacity,
  shortSubmitConfirmOpen,
  examSavedFeedback,
  livePaperStages,
  attempts,
  selectedAttempt,
  selectedAttemptId,
  editorRef,
  elapsedSecRef,
  lastSubmittedTextRef,
  scheduleDraftSave,
  scheduleStudioSync,
  submitAttempt,
  deleteAttempt,
  setAnswerText,
  setCurrentGridCells,
  setInputMedium,
  setScaffold,
  setShortSubmitConfirmOpen,
  setExamSavedFeedback,
  setLocalStageOverrides,
  setSubmitting,
  setSelectedAttemptId,
  setPeekReference,
  setAutoOpenDiff,
  setStage,
  setWriteMode,
  setTimerResetToken,
}: {
  question: ShenlunUnifiedQuestionProjection;
  inExamMode: boolean;
  stage: "write" | "review";
  writeMode: "initial" | "revision" | "retest";
  answerText: string;
  currentGridCells: number;
  inputMedium: ShenlunInputMedium;
  scaffold: ShenlunScaffoldData;
  wordLimitCapacity: number;
  shortSubmitConfirmOpen: boolean;
  examSavedFeedback: boolean;
  livePaperStages: Readonly<Record<string, "submitted" | "draft" | "none">>;
  attempts: readonly ShenlunAttemptRecord[];
  selectedAttempt: ShenlunAttemptRecord | null;
  selectedAttemptId: string | null;
  editorRef: RefObject<WritingEditorHandle | null>;
  elapsedSecRef: RefObject<number>;
  lastSubmittedTextRef: RefObject<string | null>;
  scheduleDraftSave: (payload: {
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    inputMedium: ShenlunInputMedium;
    scaffoldJson: string;
  }) => void;
  scheduleStudioSync: (next: ShenlunScaffoldData) => void;
  submitAttempt: (payload: {
    mode: "initial" | "revision" | "retest";
    inputMedium: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson: string;
  }) => Promise<ShenlunAttemptRecord | null>;
  deleteAttempt: (attemptId: string) => Promise<boolean>;
  setAnswerText: Dispatch<SetStateAction<string>>;
  setCurrentGridCells: Dispatch<SetStateAction<number>>;
  setInputMedium: Dispatch<SetStateAction<ShenlunInputMedium>>;
  setScaffold: Dispatch<SetStateAction<ShenlunScaffoldData>>;
  setShortSubmitConfirmOpen: Dispatch<SetStateAction<boolean>>;
  setExamSavedFeedback: (val: boolean) => void;
  setLocalStageOverrides: Dispatch<
    SetStateAction<Record<string, "submitted" | "draft" | "none">>
  >;
  setSubmitting: Dispatch<SetStateAction<boolean>>;
  setSelectedAttemptId: Dispatch<SetStateAction<string | null>>;
  setPeekReference: Dispatch<SetStateAction<boolean>>;
  setAutoOpenDiff: Dispatch<SetStateAction<boolean>>;
  setStage: Dispatch<SetStateAction<"write" | "review">>;
  setWriteMode: Dispatch<SetStateAction<"initial" | "revision" | "retest">>;
  setTimerResetToken: Dispatch<SetStateAction<number>>;
}) {
  void _stage;
  const submittingRef = useRef(false);
  const shortSubmitThreshold = question.isEssay ? 150 : 30;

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
    scheduleDraftSave({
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
    scheduleDraftSave({
      answerText,
      charCount: countNonSpaceChars(answerText),
      gridCells: currentGridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium: nextMedium,
      scaffoldJson: JSON.stringify(scaffold),
    });
  };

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
    handleChangeText(
      next,
      countNonSpaceChars(next),
      layoutShenlunText(next, wordLimitCapacity).physicalCellCount,
    );
  };

  const handleChangeScaffold = (next: ShenlunScaffoldData) => {
    setScaffold(next);
    const gridCells = layoutShenlunText(
      answerText,
      wordLimitCapacity,
    ).physicalCellCount;
    scheduleDraftSave({
      answerText,
      charCount: countNonSpaceChars(answerText),
      gridCells,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: JSON.stringify(next),
    });
    scheduleStudioSync(next);
  };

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
        inputMedium === "paper" && answerText.trim().length === 0
          ? charCount
          : layoutShenlunText(answerText, wordLimitCapacity).physicalCellCount;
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
        setSelectedAttemptId(created.id);
        setPeekReference(false);
        setLocalStageOverrides((prev) => ({
          ...prev,
          [question.questionKey]: "submitted",
        }));
        if (inExamMode) setExamSavedFeedback(true);
        else {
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
    const remaining = attempts.filter((a) => a.id !== attemptId);
    const ok = await deleteAttempt(attemptId);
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

  return {
    shortSubmitThreshold,
    handleChangeText,
    handleChangeMedium,
    handleInsertText,
    handleChangeScaffold,
    handleSubmit,
    handleDeleteAttempt,
    handleStartRevision,
  };
}
