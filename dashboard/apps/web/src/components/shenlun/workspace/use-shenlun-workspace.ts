"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAiFeedbackStyle,
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
  ShenlunAttemptMode,
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunPaperSessionRecord,
  ShenlunPaperSessionReport,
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
  const [aiFeedbackByAttempt, setAiFeedbackByAttempt] = useState<
    Record<string, ShenlunAiFeedbackRecord>
  >(initial.aiFeedbackByAttempt);
  const [annotations, setAnnotations] = useState<ShenlunAnnotationRecord[]>(
    initial.annotations,
  );
  const [activePaperSession, setActivePaperSession] =
    useState<ShenlunPaperSessionRecord | null>(initial.activePaperSession);
  const [prevInitialSessionId, setPrevInitialSessionId] = useState<string | null>(
    initial.activePaperSession?.id ?? null,
  );
  const nextInitialSessionId = initial.activePaperSession?.id ?? null;
  if (nextInitialSessionId !== prevInitialSessionId) {
    setPrevInitialSessionId(nextInitialSessionId);
    setActivePaperSession(initial.activePaperSession);
  }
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
        setAttempts((prev) => [
          created,
          ...prev.filter((a) => a.id !== created.id),
        ]);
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

  const deleteAttempt = useCallback(
    async (attemptId: string): Promise<boolean> => {
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "deleteAttempt",
            attemptId,
            questionKey,
          }),
        });
        const json = (await res.json()) as { deleted?: boolean; error?: string };
        if (!res.ok || !json.deleted) {
          throw new Error(json.error ?? `HTTP ${res.status}`);
        }
        setAttempts((prev) => prev.filter((a) => a.id !== attemptId));
        setReviewsByAttempt((prev) => {
          if (!(attemptId in prev)) return prev;
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        setAiFeedbackByAttempt((prev) => {
          if (!(attemptId in prev)) return prev;
          const next = { ...prev };
          delete next[attemptId];
          return next;
        });
        setSaveState("saved");
        setSaveError(null);
        return true;
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "作废此稿失败");
        return false;
      }
    },
    [questionKey],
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

  const batchUpsertReviews = useCallback(
    async (
      attemptId: string,
      items: ReadonlyArray<{
        itemKind: ShenlunReviewItemKind;
        itemId: string;
        status: ShenlunReviewStatus;
        errorCauses?: readonly ShenlunUnifiedErrorCause[];
        matchedQuote?: string | null;
        note?: string | null;
      }>,
    ): Promise<boolean> => {
      if (items.length === 0) return true;
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "batchUpsertReviews",
            attemptId,
            questionKey,
            items,
          }),
        });
        if (!res.ok) {
          throw new Error(`批量自评保存失败（HTTP ${res.status}）`);
        }
        const json = (await res.json()) as { reviews?: ShenlunReviewRecord[] };
        if (!json.reviews) {
          throw new Error("批量自评响应缺失 reviews");
        }
        setReviewsByAttempt((prev) => {
          const existing = prev[attemptId] ?? [];
          const byKey = new Map<string, ShenlunReviewRecord>();
          for (const r of existing) byKey.set(`${r.itemKind}:${r.itemId}`, r);
          for (const r of json.reviews!) byKey.set(`${r.itemKind}:${r.itemId}`, r);
          return { ...prev, [attemptId]: [...byKey.values()] };
        });
        setSaveState("saved");
        setSaveError(null);
        return true;
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "批量自评保存失败");
        return false;
      }
    },
    [questionKey],
  );

  const saveAiFeedback = useCallback(
    async (payload: {
      attemptId: string;
      style: ShenlunAiFeedbackStyle;
      rawText: string;
      estimatedScore: number | null;
      tier: string | null;
      summary: string | null;
      topActions: string[];
      parsedJson: string | null;
    }): Promise<ShenlunAiFeedbackRecord | null> => {
      try {
        const res = await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveAiFeedback",
            questionKey,
            ...payload,
          }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errJson?.error ?? `HTTP ${res.status}`);
        }
        const json = (await res.json()) as { feedback?: ShenlunAiFeedbackRecord };
        if (!json.feedback) throw new Error("AI 批改响应缺失");
        const saved = json.feedback;
        setAiFeedbackByAttempt((prev) => ({
          ...prev,
          [saved.attemptId]: saved,
        }));
        setSaveState("saved");
        setSaveError(null);
        return saved;
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "AI 精批保存失败");
        return null;
      }
    },
    [questionKey],
  );

  const deleteAiFeedback = useCallback(async (attemptId: string) => {
    try {
      const res = await fetch("/api/shenlun", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteAiFeedback", attemptId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAiFeedbackByAttempt((prev) => {
        const next = { ...prev };
        delete next[attemptId];
        return next;
      });
    } catch (err) {
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "删除 AI 批改失败");
    }
  }, []);

  const syncSmallWork = useCallback(
    async (patch: { auditJson?: string | null; bucketsJson?: string | null }) => {
      try {
        await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveSmallWork",
            questionKey,
            ...patch,
          }),
        });
      } catch {
        // non-blocking sync
      }
    },
    [questionKey],
  );

  const syncEssayWork = useCallback(
    async (patch: { slotsJson?: string | null }) => {
      try {
        await fetch("/api/shenlun", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "saveEssayWork",
            questionKey,
            ...patch,
          }),
        });
      } catch {
        // non-blocking sync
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setAnnotations((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "删除批注失败");
    }
  }, []);

  const finishPaperSession = useCallback(
    async (
      outcome: "complete" | "abandon",
    ): Promise<{
      paperQuestionStages: Record<string, "submitted" | "draft" | "none"> | null;
      report: ShenlunPaperSessionReport | null;
    } | null> => {
      if (!activePaperSession) return null;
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
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          paperQuestionStages?: Record<string, "submitted" | "draft" | "none">;
          report?: ShenlunPaperSessionReport | null;
        };
        setActivePaperSession(null);
        return {
          paperQuestionStages: json.paperQuestionStages ?? null,
          report: json.report ?? null,
        };
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "结束模考状态保存失败");
        return null;
      }
    },
    [activePaperSession],
  );

  return {
    draft,
    attempts,
    reviewsByAttempt,
    aiFeedbackByAttempt,
    annotations,
    activePaperSession,
    saveState,
    saveError,
    scheduleDraftSave,
    flushDraft,
    submitAttempt,
    deleteAttempt,
    upsertReview,
    batchUpsertReviews,
    saveAiFeedback,
    deleteAiFeedback,
    syncSmallWork,
    syncEssayWork,
    upsertAnnotation,
    removeAnnotation,
    finishPaperSession,
  };
}
