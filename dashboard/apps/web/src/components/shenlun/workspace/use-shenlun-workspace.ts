"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
  ShenlunAttemptMode,
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunPaperSessionRecord,
  ShenlunQuestionWorkspaceData,
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import type { ShenlunScaffoldData } from "@/lib/shenlun2-types";

export type SaveIndicator = "idle" | "saving" | "saved" | "error";

export function parseScaffold(raw: string | null): ShenlunScaffoldData {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as ShenlunScaffoldData;
    }
    return {};
  } catch {
    return {};
  }
}

export function useShenlunWorkspace(input: {
  questionKey: string;
  paperId: string;
  questionHash: string;
  rubricVersion: string;
  initial: ShenlunQuestionWorkspaceData;
}) {
  const { questionKey, paperId, questionHash, rubricVersion, initial } = input;

  const [draft, setDraft] = useState<ShenlunAttemptRecord | null>(initial.draft);
  const [attempts, setAttempts] = useState<ShenlunAttemptRecord[]>(
    initial.attempts,
  );
  const [reviewsByAttempt, setReviewsByAttempt] = useState<
    Record<string, ShenlunReviewRecord[]>
  >(initial.reviewsByAttempt);
  const [annotations, setAnnotations] = useState<ShenlunAnnotationRecord[]>(
    initial.annotations,
  );
  const [activePaperSession, setActivePaperSession] =
    useState<ShenlunPaperSessionRecord | null>(initial.activePaperSession);
  const [saveState, setSaveState] = useState<SaveIndicator>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const activePaperSessionId = activePaperSession?.id ?? null;

  const pendingDraftRef = useRef<{
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    inputMedium: ShenlunInputMedium;
    scaffoldJson: string | null;
  } | null>(null);
  const timerRef = useRef<number | null>(null);
  const flushDraftRef = useRef<() => Promise<void>>(async () => {});

  const flushDraft = useCallback(async () => {
    const payload = pendingDraftRef.current;
    if (!payload) return;
    pendingDraftRef.current = null;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setSaveState("saving");
    setSaveError(null);
    try {
      const body = JSON.stringify({
        action: "saveDraft",
        questionKey,
        paperId,
        paperSessionId: activePaperSessionId,
        questionHash,
        rubricVersion,
        ...payload,
      });
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        ...(body.length <= 60_000 ? { keepalive: true } : {}),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { draft?: ShenlunAttemptRecord };
      if (json.draft) setDraft(json.draft);
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "草稿保存失败");
    }
  }, [activePaperSessionId, paperId, questionHash, questionKey, rubricVersion]);

  useEffect(() => {
    flushDraftRef.current = flushDraft;
  }, [flushDraft]);

  const scheduleDraftSave = useCallback(
    (payload: {
      answerText: string;
      charCount: number;
      gridCells: number;
      elapsedSec: number;
      inputMedium: ShenlunInputMedium;
      scaffoldJson: string | null;
    }) => {
      pendingDraftRef.current = payload;
      setSaveState("saving");
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        void flushDraft();
      }, 500);
    },
    [flushDraft],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        void flushDraftRef.current();
      }
    };
    const onPageHide = () => {
      void flushDraftRef.current();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      void flushDraftRef.current();
    };
  }, []);

  const submitAttempt = useCallback(
    async (payload: {
      mode: Exclude<ShenlunAttemptMode, "draft">;
      inputMedium: ShenlunInputMedium;
      answerText: string;
      charCount: number;
      gridCells: number;
      elapsedSec: number;
      scaffoldJson: string | null;
    }): Promise<ShenlunAttemptRecord | null> => {
      pendingDraftRef.current = null;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submitAttempt",
            questionKey,
            paperId,
            paperSessionId: activePaperSessionId,
            questionHash,
            rubricVersion,
            ...payload,
          }),
        });
        const json = (await res.json()) as {
          attempt?: ShenlunAttemptRecord;
          error?: string;
        };
        if (!res.ok || !json.attempt) {
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        const created = json.attempt;
        setDraft(null);
        setAttempts((prev) => [created, ...prev]);
        setSaveState("saved");
        return created;
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "提交失败");
        return null;
      }
    },
    [activePaperSessionId, paperId, questionHash, questionKey, rubricVersion],
  );

  const upsertReview = useCallback(
    async (payload: {
      attemptId: string;
      itemKind: ShenlunReviewItemKind;
      itemId: string;
      status: ShenlunReviewStatus;
      errorCauses?: ShenlunUnifiedErrorCause[];
      matchedQuote?: string | null;
      note?: string | null;
    }) => {
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upsertReview",
            questionKey,
            ...payload,
          }),
        });
        if (!res.ok) {
          throw new Error(`自评保存失败（HTTP ${res.status}）`);
        }
        const json = (await res.json()) as { review?: ShenlunReviewRecord };
        if (!json.review) {
          throw new Error("自评响应缺失 review 数据");
        }
        const saved = json.review;
        setReviewsByAttempt((prev) => {
          const list = prev[saved.attemptId] ?? [];
          const next = list.filter(
            (r) => !(r.itemKind === saved.itemKind && r.itemId === saved.itemId),
          );
          return { ...prev, [saved.attemptId]: [...next, saved] };
        });
        setSaveState("saved");
        setSaveError(null);
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "自评保存失败");
      }
    },
    [questionKey],
  );

  const upsertAnnotation = useCallback(
    async (payload: {
      id?: string;
      materialId: string;
      paragraphId: string;
      startOffset: number;
      endOffset: number;
      quote: string;
      tag: ShenlunAnnotationTag;
      refinedPhrase?: string | null;
      starred?: boolean;
    }): Promise<ShenlunAnnotationRecord | null> => {
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "upsertAnnotation",
            questionKey,
            paperId,
            ...payload,
          }),
        });
        if (!res.ok) return null;
        const json = (await res.json()) as {
          annotation?: ShenlunAnnotationRecord;
        };
        if (!json.annotation) return null;
        const saved = json.annotation;
        setAnnotations((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          return exists
            ? prev.map((item) => (item.id === saved.id ? saved : item))
            : [...prev, saved];
        });
        return saved;
      } catch {
        return null;
      }
    },
    [paperId, questionKey],
  );

  const removeAnnotation = useCallback(async (id: string) => {
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteAnnotation", id }),
      });
      if (res.ok) {
        setAnnotations((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      // ignore
    }
  }, []);

  const finishPaperSession = useCallback(
    async (outcome: "complete" | "abandon") => {
      if (!activePaperSession) return;
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "finishPaperSession",
            sessionId: activePaperSession.id,
            outcome,
          }),
        });
        if (res.ok) setActivePaperSession(null);
      } catch {
        // ignore
      }
    },
    [activePaperSession],
  );

  return {
    draft,
    attempts,
    reviewsByAttempt,
    annotations,
    activePaperSession,
    saveState,
    saveError,
    scheduleDraftSave,
    flushDraft,
    submitAttempt,
    upsertReview,
    upsertAnnotation,
    removeAnnotation,
    finishPaperSession,
  };
}
