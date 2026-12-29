"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ShenlunInputMedium } from "@kg/db";
import { encodeGuidedDraftPayload } from "@/lib/shenlun-guided-pass";

export function useGuidedPersistence({
  courseKey,
  lessonSlug,
  questionKey,
  paperId,
  inputMedium,
  draftText,
  gridCells,
  charCount,
  submittedPaperChars,
  checkedPoints,
  blindAbandonedDate,
  initialEncoded,
}: {
  courseKey: string;
  lessonSlug: string;
  questionKey: string;
  paperId: string;
  inputMedium: ShenlunInputMedium;
  draftText: string;
  gridCells: number;
  charCount: number;
  submittedPaperChars: number;
  checkedPoints: readonly string[];
  blindAbandonedDate: string | null;
  initialEncoded: string;
}) {
  const lastSavedRef = useRef<string>(initialEncoded);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [archiving, setArchiving] = useState(false);
  const [archivedToBank, setArchivedToBank] = useState(false);

  useEffect(() => {
    lastSavedRef.current = initialEncoded;
  }, [initialEncoded, lessonSlug]);

  const persistDraft = useCallback(
    (
      textVal: string,
      checkedVal: readonly string[] = checkedPoints,
      abandonedVal: string | null = blindAbandonedDate,
    ) => {
      const encoded = encodeGuidedDraftPayload(textVal, checkedVal, abandonedVal);
      lastSavedRef.current = encoded;
      setSaveState("saving");
      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "draft",
          courseKey,
          questionId: `guided:${lessonSlug}`,
          lessonId: lessonSlug,
          payload: encoded,
        }),
      })
        .then((res) => setSaveState(res.ok ? "saved" : "error"))
        .catch(() => setSaveState("error"));
    },
    [blindAbandonedDate, checkedPoints, courseKey, lessonSlug],
  );

  useEffect(() => {
    const encoded = encodeGuidedDraftPayload(
      draftText,
      checkedPoints,
      blindAbandonedDate,
    );
    if (encoded === lastSavedRef.current) return;
    if (
      draftText.replace(/\s+/gu, "").length === 0 &&
      checkedPoints.length === 0 &&
      !blindAbandonedDate
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistDraft(draftText, checkedPoints, blindAbandonedDate);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [blindAbandonedDate, checkedPoints, draftText, persistDraft]);

  const handleArchiveToReviewCenter = useCallback(
    async (overrideChars?: number) => {
      if (archiving) return;
      setArchiving(true);
      try {
        const finalChars = overrideChars ?? Math.max(charCount, submittedPaperChars);
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submitAttempt",
            questionKey,
            paperId,
            mode: "initial",
            inputMedium,
            answerText: draftText,
            charCount: finalChars,
            gridCells:
              inputMedium === "paper" && charCount === 0 ? finalChars : gridCells,
            elapsedSec: 0,
          }),
        });
        if (res.ok) setArchivedToBank(true);
      } finally {
        setArchiving(false);
      }
    },
    [
      archiving,
      charCount,
      draftText,
      gridCells,
      inputMedium,
      paperId,
      questionKey,
      submittedPaperChars,
    ],
  );

  return {
    saveState,
    setSaveState,
    archiving,
    archivedToBank,
    setArchivedToBank,
    persistDraft,
    handleArchiveToReviewCenter,
  };
}
