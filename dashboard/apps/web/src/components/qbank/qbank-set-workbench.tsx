"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Layers,
  Maximize2,
  Menu,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import type {
  CourseLearningSnapshot,
  LearningErrorTag,
  LearningQuestionState,
  QbankSessionRecord,
} from "@kg/db";
import {
  QBANK_PITFALL_ACCURACY_THRESHOLD,
  formatPeanutDelta,
  padSetNo,
} from "@kg/qbank/client";
import type { QbankRevealedQuestion } from "@kg/qbank/types";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { QbankAnalysisCard } from "@/components/qbank/qbank-analysis-card";
import {
  QbankMaterialBlocks,
  analyzeMaterialLocatorMatches,
} from "@/components/qbank/qbank-material-panel";
import { LazyQuestionScratchpad, LazyQuestionScratchpadButton } from "@/components/tutorial/workbench/lazy-scratchpad";
import { MaterialSetRunner } from "@/components/tutorial/workbench/material-set-runner";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { LearningSessionProvider } from "@/components/tutorial/workbench/use-learning-session";
import {
  formatClockSec,
  qbankMaterialToGroupIR,
  qbankQuestionToIR,
} from "@/lib/qbank-adapter";
import type { QbankSetPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

type WorkbenchMode = "mock" | "material";
type MockStage = "setup" | "running" | "report" | "review";

const TIME_LIMIT_OPTIONS: ReadonlyArray<{
  label: string;
  sec: number | null;
}> = [
  { label: "20 分钟", sec: 1200 },
  { label: "25 分钟（推荐）", sec: 1500 },
  { label: "30 分钟", sec: 1800 },
  { label: "不限时", sec: null },
];

function emptyQuestionState(
  courseKey: string,
  questionId: string,
  lessonId: string,
): LearningQuestionState {
  return {
    courseKey,
    questionId,
    lessonId,
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: false,
    errorTags: [],
    dueAt: null,
    streak: 0,
    firstAttemptUntraceable: false,
    lapses: 0,
    leech: false,
    fsrsStabilityDays: null,
    fsrsDifficulty: null,
    fsrsState: null,
    attemptCount: 0,
    firstAttemptCorrect: null,
    latestAttemptCorrect: null,
    latestAttemptAt: null,
  };
}

class QbankApiError extends Error {
  status: number;
  code?: string;
  setNo?: number;
  sessionId?: string;

  constructor(
    message: string,
    meta: { status: number; code?: string; setNo?: number; sessionId?: string },
  ) {
    super(message);
    this.name = "QbankApiError";
    this.status = meta.status;
    this.code = meta.code;
    this.setNo = meta.setNo;
    this.sessionId = meta.sessionId;
  }
}

async function postQbank(
  payload: Record<string, unknown>,
  options?: { keepalive?: boolean },
): Promise<Record<string, unknown>> {
  const res = await fetch("/api/qbank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    ...(options?.keepalive ? { keepalive: true } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new QbankApiError(
      typeof data.error === "string" ? data.error : `请求失败 (${res.status})`,
      {
        status: res.status,
        code: typeof data.code === "string" ? data.code : undefined,
        setNo: typeof data.setNo === "number" ? data.setNo : undefined,
        sessionId:
          typeof data.sessionId === "string" ? data.sessionId : undefined,
      },
    );
  }
  return data;
}

export function QbankSetWorkbench({
  initialData,
  initialMode = "mock",
}: {
  initialData: QbankSetPageData;
  initialMode?: WorkbenchMode;
}) {
  const { openMobileNav } = useAppShell();
  const { definition, courseKey, set, benchmark, totalQuestions, hasNextSet } =
    initialData;
  const bankKey = definition.bankKey;
  const lessonId = `set-${padSetNo(set.setNo)}`;

  const flatEntries = useMemo(() => {
    const out: Array<{
      materialIndex: number;
      material: QbankSetPageData["set"]["materials"][number];
      subIndex: number;
      question: QbankSetPageData["set"]["materials"][number]["questions"][number];
    }> = [];
    set.materials.forEach((mat, mi) => {
      mat.questions.forEach((q, qi) => {
        out.push({ materialIndex: mi, material: mat, subIndex: qi, question: q });
      });
    });
    return out;
  }, [set.materials]);

  // 共享快照与揭晓表（提交前严禁出现答案）
  const [snapshot, setSnapshot] = useState<CourseLearningSnapshot>(
    initialData.snapshot,
  );
  const [revealedMap, setRevealedMap] = useState<
    Record<string, QbankRevealedQuestion>
  >(initialData.revealedByQuestionId);
  const [sessions, setSessions] = useState<QbankSessionRecord[]>(
    initialData.sessions,
  );
  const [actionError, setActionError] = useState<{
    message: string;
    mockSetNo?: number;
  } | null>(null);
  const [submittingQuestionId, setSubmittingQuestionId] = useState<
    string | null
  >(null);

  // 模式与单篇精练状态（若有进行中模考，强制锁死初始 mode="mock" 防直链绕过剧透）
  const hasInitialActiveMock = Boolean(initialData.activeMockSession);
  const [mode, setMode] = useState<WorkbenchMode>(
    hasInitialActiveMock ? "mock" : initialMode,
  );
  const [materialIdx, setMaterialIdx] = useState(0);
  const [subCursor, setSubCursor] = useState(0);
  const [locatorHighlights, setLocatorHighlights] = useState<
    Record<string, boolean>
  >({});

  // 模考会话状态
  const [activeSession, setActiveSession] = useState<QbankSessionRecord | null>(
    initialData.activeMockSession,
  );
  const [mockStage, setMockStage] = useState<MockStage>(() =>
    initialData.activeMockSession
      ? "running"
      : initialData.initialReportSession
        ? "report"
        : "setup",
  );
  const [wideMaterialPane, setWideMaterialPane] = useState(false);
  const [selectedLimitSec, setSelectedLimitSec] = useState<number | null>(
    set.recommendedMinutes * 60,
  );
  const [mockCursor, setMockCursor] = useState(
    initialData.activeMockSession?.currentIndex ?? 0,
  );
  const [mockAnswers, setMockAnswers] = useState<Record<string, string>>(
    initialData.activeMockSession?.answers ?? {},
  );
  const [mockExcluded, setMockExcluded] = useState<Record<string, string[]>>(
    initialData.activeMockSession?.excluded ?? {},
  );
  const [mockElapsedSec, setMockElapsedSec] = useState(
    initialData.activeMockSession?.elapsedSec ?? 0,
  );
  const [mockMaterialDurations, setMockMaterialDurations] = useState<
    Record<string, number>
  >(initialData.activeMockSession?.materialDurationsSec ?? {});
  const [mockQuestionDurationsMs, setMockQuestionDurationsMs] = useState<
    Record<string, number>
  >(initialData.activeMockSession?.questionDurationsMs ?? {});
  const [mockPaused, setMockPaused] = useState(false);
  const [mockScratchpadOpen, setMockScratchpadOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmLeaveMockOpen, setConfirmLeaveMockOpen] = useState(
    hasInitialActiveMock && initialMode === "material",
  );
  const [abandoningMock, setAbandoningMock] = useState(false);
  const [needsRevealedRefresh, setNeedsRevealedRefresh] = useState(
    Boolean(initialData.activeMockSession),
  );
  const [submittingMock, setSubmittingMock] = useState(false);
  const [reportSession, setReportSession] = useState<QbankSessionRecord | null>(
    initialData.initialReportSession,
  );
  const [reviewWrongOnly, setReviewWrongOnly] = useState(false);
  const [reviewCursor, setReviewCursor] = useState(0);
  const [mockSaveHint, setMockSaveHint] = useState<string | null>(null);

  const leaveDialogCancelRef = useRef<HTMLButtonElement | null>(null);
  const submitDialogCancelRef = useRef<HTMLButtonElement | null>(null);
  const pauseResumeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  // 最新模考状态快照 Ref：解耦秒级计时与自动保存定时器，防止 15s setInterval 每秒重建失效
  const latestMockRef = useRef<{
    sessionId: string | null;
    status: QbankSessionRecord["status"] | null;
    cursor: number;
    answers: Record<string, string>;
    excluded: Record<string, string[]>;
    elapsedSec: number;
    materialDurationsSec: Record<string, number>;
    questionDurationsMs: Record<string, number>;
  }>({
    sessionId: initialData.activeMockSession?.id ?? null,
    status: initialData.activeMockSession?.status ?? null,
    cursor: initialData.activeMockSession?.currentIndex ?? 0,
    answers: initialData.activeMockSession?.answers ?? {},
    excluded: initialData.activeMockSession?.excluded ?? {},
    elapsedSec: initialData.activeMockSession?.elapsedSec ?? 0,
    materialDurationsSec:
      initialData.activeMockSession?.materialDurationsSec ?? {},
    questionDurationsMs:
      initialData.activeMockSession?.questionDurationsMs ?? {},
  });

  const currentMockEntry = flatEntries[mockCursor] ?? flatEntries[0]!;
  const currentMockMaterialNo = currentMockEntry?.material.materialNo ?? 1;
  const currentMockQuestionId = currentMockEntry?.question.id ?? "";

  // 模考每秒递增总耗时、当前材料耗时与当前单题毫秒耗时（打通 FSRS-6 配速降档）
  useEffect(() => {
    if (
      mode !== "mock" ||
      mockStage !== "running" ||
      !activeSession ||
      mockPaused
    ) {
      return;
    }
    const id = window.setInterval(() => {
      const nextElapsed = latestMockRef.current.elapsedSec + 1;
      const matKey = String(currentMockMaterialNo);
      const nextMatDur = {
        ...latestMockRef.current.materialDurationsSec,
        [matKey]: (latestMockRef.current.materialDurationsSec[matKey] ?? 0) + 1,
      };
      const nextQDur = currentMockQuestionId
        ? {
            ...latestMockRef.current.questionDurationsMs,
            [currentMockQuestionId]:
              (latestMockRef.current.questionDurationsMs[
                currentMockQuestionId
              ] ?? 0) + 1000,
          }
        : latestMockRef.current.questionDurationsMs;
      latestMockRef.current.elapsedSec = nextElapsed;
      latestMockRef.current.materialDurationsSec = nextMatDur;
      latestMockRef.current.questionDurationsMs = nextQDur;
      setMockElapsedSec(nextElapsed);
      setMockMaterialDurations(nextMatDur);
      setMockQuestionDurationsMs(nextQDur);
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    activeSession,
    currentMockMaterialNo,
    currentMockQuestionId,
    mockPaused,
    mockStage,
    mode,
  ]);

  // 串行落盘最新断点进度（零依赖秒级 state，避免定时器每秒重置）
  const saveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);
  const flushMockProgressNow = useCallback(
    (options?: { keepalive?: boolean }) => {
      const snap = latestMockRef.current;
      if (!snap.sessionId || snap.status !== "in_progress") return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const seq = ++saveSeqRef.current;
      void postQbank(
        {
          action: "save-session",
          sessionId: snap.sessionId,
          currentIndex: snap.cursor,
          answers: snap.answers,
          excluded: snap.excluded,
          elapsedSec: snap.elapsedSec,
          materialDurationsSec: snap.materialDurationsSec,
          questionDurationsMs: snap.questionDurationsMs,
        },
        options,
      )
        .then(() => {
          if (seq === saveSeqRef.current) {
            setMockSaveHint("已自动保存");
          }
        })
        .catch(() => {
          if (seq === saveSeqRef.current) {
            setMockSaveHint("保存失败，稍后重试");
          }
        });
    },
    [],
  );

  const scheduleMockSave = useCallback(() => {
    const snap = latestMockRef.current;
    if (!snap.sessionId || snap.status !== "in_progress") return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      flushMockProgressNow();
    }, 150);
  }, [flushMockProgressNow]);

  const activeSessionId = activeSession?.id ?? null;

  // 每 15 秒定期落盘耗时断点 + 页面隐藏/刷新时 keepalive 立即冲刷
  useEffect(() => {
    if (mode !== "mock" || mockStage !== "running" || !activeSessionId) return;
    const id = window.setInterval(() => {
      flushMockProgressNow();
    }, 15_000);
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushMockProgressNow({ keepalive: true });
      }
    };
    const handlePageHide = () => {
      flushMockProgressNow({ keepalive: true });
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [activeSessionId, flushMockProgressNow, mockStage, mode]);

  // 弹窗与暂停遮罩统一键盘 Esc 关闭与焦点管理
  useEffect(() => {
    const openDialog = confirmSubmitOpen
      ? "submit"
      : confirmLeaveMockOpen
        ? "leave"
        : mode === "mock" && mockStage === "running" && mockPaused
          ? "pause"
          : null;
    if (!openDialog) return;

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusTarget =
      openDialog === "submit"
        ? submitDialogCancelRef.current
        : openDialog === "leave"
          ? leaveDialogCancelRef.current
          : pauseResumeBtnRef.current;
    focusTarget?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (openDialog === "submit" && !submittingMock) {
        setConfirmSubmitOpen(false);
      } else if (openDialog === "leave" && !abandoningMock) {
        setConfirmLeaveMockOpen(false);
      } else if (openDialog === "pause") {
        setMockPaused(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      prevFocusRef.current?.focus();
    };
  }, [
    abandoningMock,
    confirmLeaveMockOpen,
    confirmSubmitOpen,
    mockPaused,
    mockStage,
    mode,
    submittingMock,
  ]);

  const handleStartMock = async (forceNew: boolean) => {
    setActionError(null);
    try {
      const res = await postQbank({
        action: "start-session",
        bankKey,
        setNo: set.setNo,
        mode: "mock",
        timeLimitSec: selectedLimitSec,
        forceNew,
      });
      const sess = res.session as QbankSessionRecord;
      latestMockRef.current = {
        sessionId: sess.id,
        status: sess.status,
        cursor: sess.currentIndex,
        answers: sess.answers,
        excluded: sess.excluded,
        elapsedSec: sess.elapsedSec,
        materialDurationsSec: sess.materialDurationsSec,
        questionDurationsMs: sess.questionDurationsMs,
      };
      setActiveSession(sess);
      setMockCursor(sess.currentIndex);
      setMockAnswers(sess.answers);
      setMockExcluded(sess.excluded);
      setMockElapsedSec(sess.elapsedSec);
      setMockMaterialDurations(sess.materialDurationsSec);
      setMockQuestionDurationsMs(sess.questionDurationsMs);
      setMockPaused(false);
      setMockStage("running");
      setMode("mock");
      setMockSaveHint(null);
      // 重刷模考时清空客户端揭晓缓存，保证严密防剧透
      if (forceNew) {
        setRevealedMap({});
        setNeedsRevealedRefresh(true);
      }
      setSessions((prev) => [
        sess,
        ...prev.filter((item) => item.id !== sess.id),
      ]);
    } catch (error) {
      setActionError({
        message: error instanceof Error ? error.message : "启动模考会话失败",
      });
    }
  };

  const handleSubmitMock = async () => {
    if (!activeSession || submittingMock) return;
    setSubmittingMock(true);
    setActionError(null);
    try {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const snap = latestMockRef.current;
      const res = await postQbank({
        action: "submit-mock-session",
        sessionId: activeSession.id,
        bankKey,
        setNo: set.setNo,
        answers: snap.answers,
        elapsedSec: snap.elapsedSec,
        materialDurationsSec: snap.materialDurationsSec,
        questionDurationsMs: snap.questionDurationsMs,
      });
      const completed = res.session as QbankSessionRecord;
      const revealed = res.revealedByQuestionId as Record<
        string,
        QbankRevealedQuestion
      >;
      const nextSnap = res.snapshot as CourseLearningSnapshot;
      latestMockRef.current.status = completed.status;
      setRevealedMap(revealed);
      setNeedsRevealedRefresh(false);
      setSnapshot(nextSnap);
      setActiveSession(null);
      setReportSession(completed);
      setConfirmSubmitOpen(false);
      setMockStage("report");
      setSessions((prev) => [
        completed,
        ...prev.filter((s) => s.id !== completed.id),
      ]);
    } catch (error) {
      setActionError({
        message: error instanceof Error ? error.message : "交卷失败",
      });
    } finally {
      setSubmittingMock(false);
    }
  };

  const refreshMaterialRevealed = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/qbank?mode=set&bankKey=${encodeURIComponent(bankKey)}&setNo=${set.setNo}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const payload = (await res.json()) as QbankSetPageData;
      setRevealedMap(payload.revealedByQuestionId);
      setSnapshot(payload.snapshot);
      setNeedsRevealedRefresh(false);
    } catch {
      // 刷新失败时保留当前视图，不阻塞切换
    }
  }, [bankKey, set.setNo]);

  const handleRequestMaterialMode = useCallback(() => {
    if (
      mockStage === "running" &&
      activeSession &&
      activeSession.status === "in_progress"
    ) {
      setConfirmLeaveMockOpen(true);
      return;
    }
    setMode("material");
    const hasSubmittedWithoutRevealed =
      Object.keys(revealedMap).length === 0 &&
      flatEntries.some((entry) => {
        const st = snapshot.questions[entry.question.id];
        return st?.currentChoice !== null && st?.currentChoice !== undefined;
      });
    if (needsRevealedRefresh || hasSubmittedWithoutRevealed) {
      void refreshMaterialRevealed();
    }
  }, [
    activeSession,
    flatEntries,
    mockStage,
    needsRevealedRefresh,
    refreshMaterialRevealed,
    revealedMap,
    snapshot.questions,
  ]);

  const handleAbandonMockAndSwitchToMaterial = async () => {
    if (!activeSession || abandoningMock) return;
    setAbandoningMock(true);
    setActionError(null);
    try {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const res = await postQbank({
        action: "abandon-session",
        sessionId: activeSession.id,
      });
      const abandoned = res.session as QbankSessionRecord;
      latestMockRef.current.status = abandoned.status;
      setSessions((prev) => [
        abandoned,
        ...prev.filter((item) => item.id !== abandoned.id),
      ]);
      setActiveSession(null);
      setMockStage("setup");
      setConfirmLeaveMockOpen(false);
      await refreshMaterialRevealed();
      setMode("material");
    } catch (error) {
      setActionError({
        message: error instanceof Error ? error.message : "放弃模考会话失败",
      });
    } finally {
      setAbandoningMock(false);
    }
  };

  const handleSingleServerSubmit = useCallback(
    async (questionId: string, choice: string, durationMs: number) => {
      setSubmittingQuestionId(questionId);
      setActionError(null);
      try {
        const res = await postQbank({
          action: "submit-question",
          bankKey,
          questionId,
          choice,
          durationMs,
        });
        const revealed = res.revealed as QbankRevealedQuestion;
        const qState = res.questionState as LearningQuestionState | null;
        setRevealedMap((prev) => ({ ...prev, [questionId]: revealed }));
        if (qState) {
          setSnapshot((prev) => ({
            ...prev,
            questions: {
              ...prev.questions,
              [questionId]: qState,
            },
          }));
        }
      } catch (error) {
        if (error instanceof QbankApiError && error.status === 409) {
          setActionError({
            message: error.message,
            mockSetNo: error.setNo ?? set.setNo,
          });
        } else {
          setActionError({
            message: error instanceof Error ? error.message : "提交判定失败",
          });
        }
      } finally {
        setSubmittingQuestionId(null);
      }
    },
    [bankKey, set.setNo],
  );

  // 构建适配器操作（收藏、笔记、错因、草稿、重做）均路由到 /api/qbank
  const makeAdapter = useCallback(
    (questionId: string, forceChoice?: string | null, forceCorrect?: boolean | null) => {
      const baseState = snapshot.questions[questionId];
      const questionState: LearningQuestionState | undefined =
        forceChoice !== undefined
          ? {
              ...(baseState ?? emptyQuestionState(courseKey, questionId, lessonId)),
              currentChoice: forceChoice,
              currentCorrect: forceCorrect ?? null,
            }
          : baseState;
      return {
        questionState,
        submitAnswer: () => undefined,
        saveDraft: (input: {
          questionId: string;
          lessonId: string;
          choice: string | null;
          excludedKeys: string[];
          payload?: string | null;
        }) => {
          setSnapshot((prev) => {
            const cur =
              prev.questions[input.questionId] ??
              emptyQuestionState(courseKey, input.questionId, input.lessonId);
            return {
              ...prev,
              questions: {
                ...prev.questions,
                [input.questionId]: {
                  ...cur,
                  draftChoice: input.choice,
                  draftExcludedKeys: input.excludedKeys,
                  draftPayload: input.payload ?? null,
                },
              },
            };
          });
          void postQbank({
            action: "save-draft",
            bankKey,
            ...input,
          }).catch(() => undefined);
        },
        redoQuestions: (questionIds: string[]) => {
          setSnapshot((prev) => {
            const nextQs = { ...prev.questions };
            for (const qId of questionIds) {
              const cur = nextQs[qId];
              if (cur) {
                nextQs[qId] = {
                  ...cur,
                  currentChoice: null,
                  currentCorrect: null,
                  draftChoice: null,
                  draftExcludedKeys: [],
                };
              }
            }
            return { ...prev, questions: nextQs };
          });
          setRevealedMap((prev) => {
            const next = { ...prev };
            for (const qId of questionIds) delete next[qId];
            return next;
          });
          void postQbank({
            action: "redo-questions",
            bankKey,
            questionIds,
          }).catch(() => undefined);
        },
        setErrorTags: (qId: string, tags: LearningErrorTag[]) => {
          setSnapshot((prev) => {
            const cur =
              prev.questions[qId] ?? emptyQuestionState(courseKey, qId, lessonId);
            return {
              ...prev,
              questions: {
                ...prev.questions,
                [qId]: { ...cur, errorTags: tags },
              },
            };
          });
          void postQbank({
            action: "set-error-tags",
            bankKey,
            questionId: qId,
            tags,
          }).catch(() => undefined);
        },
        toggleFavorite: (qId: string, lId?: string) => {
          setSnapshot((prev) => {
            const cur =
              prev.questions[qId] ??
              emptyQuestionState(courseKey, qId, lId ?? lessonId);
            return {
              ...prev,
              questions: {
                ...prev.questions,
                [qId]: { ...cur, favorite: !cur.favorite },
              },
            };
          });
          void postQbank({
            action: "toggle-favorite",
            bankKey,
            questionId: qId,
            lessonId: lId ?? lessonId,
          }).catch(() => undefined);
        },
        noteText: snapshot.notes[questionId]?.noteText ?? "",
        onSaveNote: (qId: string, text: string, lId?: string) => {
          setSnapshot((prev) => ({
            ...prev,
            notes: {
              ...prev.notes,
              [qId]: {
                courseKey,
                targetId: qId,
                lessonId: lId ?? lessonId,
                noteText: text,
                updatedAt: Date.now(),
              },
            },
          }));
          void postQbank({
            action: "save-note",
            bankKey,
            targetId: qId,
            noteText: text,
            lessonId: lId ?? lessonId,
          }).catch(() => undefined);
        },
      };
    },
    [bankKey, courseKey, lessonId, snapshot.notes, snapshot.questions],
  );

  // 模考历史已完成记录
  const completedMocks = useMemo(
    () =>
      sessions.filter((s) => s.mode === "mock" && s.status === "completed"),
    [sessions],
  );

  // 复盘列表（报告会话的全部 20 题 或 仅看错题）
  const reviewEntries = useMemo(() => {
    if (!reportSession) return flatEntries;
    return flatEntries.filter((entry) => {
      if (!reviewWrongOnly) return true;
      const rev = revealedMap[entry.question.id];
      const picked = reportSession.answers[entry.question.id] ?? null;
      return !rev || picked !== rev.answer;
    });
  }, [flatEntries, reportSession, revealedMap, reviewWrongOnly]);

  // 模考已答数量
  const mockAnsweredCount = useMemo(
    () =>
      flatEntries.filter(
        (e) =>
          mockAnswers[e.question.id] &&
          mockAnswers[e.question.id] !== "__GIVE_UP__",
      ).length,
    [flatEntries, mockAnswers],
  );

  const activeMockLimit = activeSession?.timeLimitSec ?? null;
  const isMockOverTime =
    activeMockLimit !== null && mockElapsedSec > activeMockLimit;
  const mockDisplayClock =
    activeMockLimit !== null
      ? formatClockSec(Math.max(0, activeMockLimit - mockElapsedSec))
      : formatClockSec(mockElapsedSec);

  const currentMaterial = set.materials[materialIdx] ?? set.materials[0]!;
  const currentMaterialIR = useMemo(
    () => qbankMaterialToGroupIR(currentMaterial),
    [currentMaterial],
  );
  const currentMaterialQuestionsIR = useMemo(
    () =>
      currentMaterial.questions.map((q) =>
        qbankQuestionToIR(q, revealedMap[q.id], {
          materialGroup: currentMaterialIR,
        }),
      ),
    [currentMaterial.questions, currentMaterialIR, revealedMap],
  );

  const activeSubQuestion =
    currentMaterial.questions[subCursor] ?? currentMaterial.questions[0];
  const activeSubRevealed = activeSubQuestion
    ? revealedMap[activeSubQuestion.id]
    : undefined;
  const activeSubHighlighted = activeSubQuestion
    ? Boolean(locatorHighlights[activeSubQuestion.id])
    : false;

  // 战报统计（按材料 & 按题型 & 坑题）
  const reportBreakdown = useMemo(() => {
    if (!reportSession) return null;
    const byMaterial = set.materials.map((mat) => {
      let correct = 0;
      let answered = 0;
      let sourceExam = "";
      for (const q of mat.questions) {
        const picked = reportSession.answers[q.id];
        const rev = revealedMap[q.id];
        if (picked && picked !== "__GIVE_UP__") answered += 1;
        if (rev && picked === rev.answer) correct += 1;
        if (!sourceExam && rev?.sourceExam) sourceExam = rev.sourceExam;
      }
      return {
        materialNo: mat.materialNo,
        title: mat.title,
        total: mat.questions.length,
        answered,
        correct,
        durationSec:
          reportSession.materialDurationsSec[String(mat.materialNo)] ?? 0,
        sourceExam,
      };
    });

    const byCategory = new Map<string, { category: string; total: number; correct: number }>();
    let pitfallTotal = 0;
    let pitfallCorrect = 0;
    for (const entry of flatEntries) {
      const rev = revealedMap[entry.question.id];
      const picked = reportSession.answers[entry.question.id];
      const ok = Boolean(rev && picked === rev.answer);
      if (!rev) continue;
      const cat = byCategory.get(rev.category) ?? {
        category: rev.category,
        total: 0,
        correct: 0,
      };
      cat.total += 1;
      if (ok) cat.correct += 1;
      byCategory.set(rev.category, cat);

      if (rev.referenceAccuracy < QBANK_PITFALL_ACCURACY_THRESHOLD) {
        pitfallTotal += 1;
        if (ok) pitfallCorrect += 1;
      }
    }

    return {
      byMaterial,
      byCategory: [...byCategory.values()].sort(
        (a, b) => a.correct / a.total - b.correct / b.total,
      ),
      pitfallTotal,
      pitfallCorrect,
      delta: formatPeanutDelta(
        reportSession.correctCount,
        benchmark.peanutAvgCorrect,
      ),
    };
  }, [benchmark.peanutAvgCorrect, flatEntries, reportSession, revealedMap, set.materials]);

  return (
    <LearningSessionProvider initialSnapshot={snapshot}>
      <div className="min-w-0 space-y-4">
        {/* 56px 沉浸合并粘性顶栏（实心 bg-canvas，零 backdrop-blur） */}
        <header className="sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between gap-2 border-b-2 border-line-strong bg-canvas px-4 lg:-mx-10 lg:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openMobileNav}
              aria-label="打开导航"
              className="riso-tool tap-expand inline-flex size-9 shrink-0 items-center justify-center text-ink lg:hidden"
            >
              <Menu className="size-4" aria-hidden />
            </button>
            <Link
              href="/qbank"
              className="tap-expand inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-line-sheet bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">返回题库</span>
            </Link>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-ink">
                {definition.title} · {set.title}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* 双模式切换 */}
            <div
              className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5"
              role="tablist"
              aria-label="套卷练习模式"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "mock"}
                onClick={() => setMode("mock")}
                className={cn(
                  "tap-compact rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  mode === "mock"
                    ? "bg-riso-butter text-riso-ink shadow-control"
                    : "text-muted hover:text-ink",
                )}
              >
                整套模考
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "material"}
                onClick={handleRequestMaterialMode}
                className={cn(
                  "tap-compact rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  mode === "material"
                    ? "bg-riso-butter text-riso-ink shadow-control"
                    : "text-muted hover:text-ink",
                )}
              >
                单篇精练
              </button>
            </div>

            {mode === "mock" && mockStage === "running" && activeSession ? (
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border-2 border-line-strong px-2.5 py-1 font-mono text-xs font-bold num",
                    isMockOverTime
                      ? "bg-negative-soft text-negative"
                      : "bg-surface text-ink",
                  )}
                >
                  <Clock className="size-3.5" aria-hidden />
                  {activeMockLimit !== null && !isMockOverTime
                    ? `剩 ${mockDisplayClock}`
                    : isMockOverTime
                      ? `超时 +${formatClockSec(mockElapsedSec - (activeMockLimit ?? 0))}`
                      : mockDisplayClock}
                </span>
                <button
                  type="button"
                  onClick={() => setMockPaused((p) => !p)}
                  aria-label={mockPaused ? "继续模考计时" : "暂停模考计时"}
                  className="riso-tool tap-expand inline-flex size-8 items-center justify-center text-ink"
                >
                  {mockPaused ? (
                    <Play className="size-3.5" aria-hidden />
                  ) : (
                    <Pause className="size-3.5" aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="riso-pill tap-control inline-flex min-h-8 items-center gap-1 bg-accent px-3 py-1 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                >
                  <Send className="size-3" aria-hidden />
                  交卷
                </button>
              </div>
            ) : null}
            <ThemeToggle />
          </div>
        </header>

        {actionError ? (
          <div
            role="alert"
            className="riso-sheet flex flex-wrap items-center justify-between gap-2 border-negative/60 bg-negative-soft px-4 py-2.5 text-xs font-medium text-negative"
          >
            <span>{actionError.message}</span>
            {actionError.mockSetNo ? (
              <Link
                href={`/qbank/${bankKey}/set/${actionError.mockSetNo}?mode=mock`}
                className="riso-pill tap-control inline-flex min-h-8 items-center gap-1 bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink"
              >
                返回第 {padSetNo(actionError.mockSetNo)} 套继续模考
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            ) : null}
          </div>
        ) : null}

        {/* ── 模式 A：单篇精练（一拖五，复用 MaterialSetRunner） ── */}
        {mode === "material" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap gap-2"
                role="tablist"
                aria-label="切换本套材料"
              >
                {set.materials.map((mat, idx) => {
                  const doneCount = mat.questions.filter(
                    (q) =>
                      snapshot.questions[q.id]?.currentChoice !== null &&
                      snapshot.questions[q.id]?.currentChoice !== undefined,
                  ).length;
                  const active = idx === materialIdx;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setMaterialIdx(idx);
                        setSubCursor(0);
                      }}
                      className={cn(
                        "tap-control inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      <span>{mat.title}</span>
                      <span className="font-mono text-2xs num opacity-80">
                        {doneCount}/{mat.questions.length}
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-2xs text-subtle">
                提交前不显示答案、题型与材料定位标注
              </span>
            </div>

            <MaterialSetRunner
              materialGroup={currentMaterialIR}
              questions={currentMaterialQuestionsIR}
              courseKey={courseKey}
              cursor={subCursor}
              onCursorChange={setSubCursor}
              renderMaterialBody={() => (
                <QbankMaterialBlocks
                  bankKey={bankKey}
                  blocks={currentMaterial.blocks}
                  locators={activeSubRevealed?.materialLocators}
                  highlightEnabled={
                    Boolean(activeSubRevealed) && activeSubHighlighted
                  }
                />
              )}
              renderQuestionView={(qIR, idx) => {
                const rawQ = currentMaterial.questions[idx];
                const rev = rawQ ? revealedMap[rawQ.id] : undefined;
                const adapter = makeAdapter(qIR.id);
                return (
                  <PracticeQuestionView
                    key={qIR.id}
                    question={qIR}
                    indexLabel={`第 ${rawQ?.questionNo ?? idx + 1} 题（本篇 ${idx + 1}/${currentMaterial.questions.length}）`}
                    courseKey={courseKey}
                    attemptSource="practice"
                    sessionAdapter={adapter}
                    showScratchpad={false}
                    hideSharedMaterial={true}
                    globalShortcuts
                    hideSourceBeforeSubmit
                    hideDefaultErrorTagLink
                    hideDefaultAnalysis
                    submittingServer={submittingQuestionId === qIR.id}
                    onServerSubmit={(choice, durationMs) =>
                      handleSingleServerSubmit(qIR.id, choice, durationMs)
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          locatorHighlighted={Boolean(locatorHighlights[qIR.id])}
                          locatorMatchKind={
                            analyzeMaterialLocatorMatches(
                              currentMaterial.blocks,
                              rev.materialLocators,
                            ).kind
                          }
                          onToggleLocatorHighlight={() =>
                            setLocatorHighlights((prev) => ({
                              ...prev,
                              [qIR.id]: !prev[qIR.id],
                            }))
                          }
                        />
                      ) : null
                    }
                  />
                );
              }}
            />

            {materialIdx === set.materials.length - 1 && hasNextSet ? (
              <div className="riso-sheet flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="text-xs text-muted">
                  已是本套最后一篇材料（{currentMaterial.title}），完成本篇后可继续下一套：
                </span>
                <Link
                  href={`/qbank/${bankKey}/set/${set.setNo + 1}?mode=material`}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-1.5 text-xs font-bold text-riso-ink"
                >
                  进入第 {padSetNo(set.setNo + 1)} 套单篇精练
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ── 模式 B1：整套模考开始配置页 ─────────────────────── */}
        {mode === "mock" && mockStage === "setup" ? (
          <section className="mx-auto max-w-2xl space-y-5 py-4">
            <div className="riso-card-active space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
                  整套模考 · {totalQuestions} 题
                </span>
                <span className="font-mono text-2xs num text-muted">
                  花生均分 {benchmark.peanutAvgCorrect}/20
                </span>
              </div>
              <h1 className="font-display text-2xl font-bold text-ink">
                {definition.title} · {set.title}
              </h1>
              <p className="text-sm leading-6 text-muted">
                四篇材料共 {totalQuestions} 题，模考期间不展示答案、正确率、题型分类与材料定位标注；支持中途离开断点续做，统一交卷后生成战报并永久保留每次模考历史。
              </p>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">选择限时：</p>
                <div className="flex flex-wrap gap-2">
                  {TIME_LIMIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSelectedLimitSec(opt.sec)}
                      className={cn(
                        "tap-control inline-flex min-h-10 items-center rounded-full border-2 px-4 py-1.5 text-xs font-semibold transition-colors",
                        selectedLimitSec === opt.sec
                          ? "border-line-strong bg-riso-butter text-riso-ink shadow-control"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => void handleStartMock(true)}
                  className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-accent px-5 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong"
                >
                  <Play className="size-4" aria-hidden />
                  开始整套模考
                </button>
                <button
                  type="button"
                  onClick={handleRequestMaterialMode}
                  className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-surface-2"
                >
                  <Layers className="size-4" aria-hidden />
                  先单篇精练
                </button>
              </div>
            </div>

            {completedMocks.length > 0 ? (
              <div className="riso-card space-y-3 p-4">
                <h2 className="text-sm font-bold text-ink">
                  本套历史模考记录（{completedMocks.length} 次）
                </h2>
                <div className="divide-y divide-line">
                  {completedMocks.map((s) => {
                    const delta = formatPeanutDelta(
                      s.correctCount,
                      benchmark.peanutAvgCorrect,
                    );
                    return (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono font-bold num text-ink">
                            {s.correctCount} / {s.totalQuestions}
                          </span>
                          <span className="ml-2 font-mono text-2xs num text-muted">
                            用时 {formatClockSec(s.elapsedSec)}
                          </span>
                          <span
                            className={cn(
                              "ml-2 rounded-full border px-2 py-0.5 font-mono text-2xs num",
                              delta.tone === "positive"
                                ? "border-positive/40 bg-positive-soft text-positive"
                                : "border-negative/40 bg-negative-soft text-negative",
                            )}
                          >
                            {delta.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setActionError(null);
                            try {
                              const res = await fetch(
                                `/api/qbank?mode=session&sessionId=${encodeURIComponent(s.id)}`,
                                { cache: "no-store" },
                              );
                              if (!res.ok) {
                                const err = (await res.json().catch(() => null)) as {
                                  error?: string;
                                } | null;
                                throw new Error(
                                  err?.error ?? `加载战报失败 (${res.status})`,
                                );
                              }
                              const payload = (await res.json()) as {
                                session: QbankSessionRecord;
                                revealedByQuestionId: Record<
                                  string,
                                  QbankRevealedQuestion
                                >;
                              };
                              setRevealedMap(payload.revealedByQuestionId);
                              setReportSession(payload.session);
                              setMockStage("report");
                            } catch (error) {
                              setActionError({
                                message:
                                  error instanceof Error
                                    ? error.message
                                    : "加载历史战报失败",
                              });
                            }
                          }}
                          className="tap-compact rounded-full border border-line-sheet bg-surface px-3 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
                        >
                          查看战报
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* ── 模式 B2：整套模考答题中（零剧透双栏 + 20 题答题卡 + 暂停遮罩） ── */}
        {mode === "mock" && mockStage === "running" && activeSession ? (
          mockPaused ? (
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="mock-pause-title"
              data-testid="mock-pause-curtain"
              className="mx-auto max-w-lg py-10"
            >
              <div className="riso-card-active space-y-4 p-8 text-center">
                <div className="mx-auto inline-flex size-12 items-center justify-center rounded-full border-2 border-line-strong bg-riso-butter text-riso-ink">
                  <Pause className="size-5" aria-hidden />
                </div>
                <h2
                  id="mock-pause-title"
                  className="font-display text-xl font-bold text-ink"
                >
                  模考计时已暂停
                </h2>
                <p className="text-xs leading-6 text-muted">
                  为还原考场计时真实性，暂停期间已隐藏材料与题目内容。累计已答{" "}
                  <span className="font-mono font-bold num text-ink">
                    {mockAnsweredCount}/{totalQuestions}
                  </span>{" "}
                  题，已用时{" "}
                  <span className="font-mono font-bold num text-ink">
                    {formatClockSec(mockElapsedSec)}
                  </span>
                  。
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    ref={pauseResumeBtnRef}
                    type="button"
                    onClick={() => setMockPaused(false)}
                    className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-accent px-5 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong"
                  >
                    <Play className="size-4" aria-hidden />
                    继续模考（Esc）
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMockPaused(false);
                      setConfirmSubmitOpen(true);
                    }}
                    className="riso-pill tap-control inline-flex min-h-11 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
                  >
                    <Send className="size-3.5" aria-hidden />
                    直接交卷
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              <aside
                className={cn(
                  "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
                  wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
                )}
              >
                <section className="riso-sheet relative space-y-3 p-4">
                  <LazyQuestionScratchpad
                    questionId={`mat:${currentMockEntry.material.id}`}
                    courseKey={courseKey}
                    editing={mockScratchpadOpen}
                    onExit={() => setMockScratchpadOpen(false)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-line-strong bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
                        {currentMockEntry.material.title}
                      </span>
                      <span className="font-mono text-2xs num text-muted">
                        本篇用时{" "}
                        {formatClockSec(
                          mockMaterialDurations[String(currentMockMaterialNo)] ??
                            0,
                        )}
                      </span>
                      <span className="font-mono text-2xs num text-subtle">
                        本题{" "}
                        {Math.round(
                          (mockQuestionDurationsMs[currentMockQuestionId] ??
                            0) / 1000,
                        )}
                        s
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {mockSaveHint ? (
                        <span className="text-2xs text-subtle">
                          {mockSaveHint}
                        </span>
                      ) : null}
                      {currentMockEntry.material.blocks.some(
                        (b) => b.type === "table",
                      ) ? (
                        <button
                          type="button"
                          onClick={() => setWideMaterialPane((v) => !v)}
                          aria-pressed={wideMaterialPane}
                          className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
                        >
                          {wideMaterialPane ? (
                            <>
                              <Minimize2 className="size-3" aria-hidden />
                              恢复分栏
                            </>
                          ) : (
                            <>
                              <Maximize2 className="size-3" aria-hidden />
                              宽栏看表
                            </>
                          )}
                        </button>
                      ) : null}
                      <LazyQuestionScratchpadButton
                        questionId={`mat:${currentMockEntry.material.id}`}
                        courseKey={courseKey}
                        editing={mockScratchpadOpen}
                        onToggle={() => setMockScratchpadOpen((v) => !v)}
                      />
                    </div>
                  </div>

                  <QbankMaterialBlocks
                    bankKey={bankKey}
                    blocks={currentMockEntry.material.blocks}
                    highlightEnabled={false}
                  />
                </section>
              </aside>

              <div
                className={cn(
                  "min-w-0 space-y-3",
                  wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
                )}
              >
                {/* 4 篇 × 5 题答题卡 */}
                <div className="riso-sheet space-y-2 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                    <span className="font-medium text-ink">
                      答题卡（已答{" "}
                      <span className="font-mono font-bold num">
                        {mockAnsweredCount}/{totalQuestions}
                      </span>
                      ）
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="font-semibold text-accent hover:underline"
                    >
                      统一交卷出战报
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {set.materials.map((mat) => (
                      <div
                        key={mat.id}
                        className="flex items-center gap-1 rounded-control border border-line bg-surface-2/50 p-1.5"
                      >
                        {mat.questions.map((q) => {
                          const globalIdx = flatEntries.findIndex(
                            (e) => e.question.id === q.id,
                          );
                          const isCur = globalIdx === mockCursor;
                          const answered = Boolean(
                            mockAnswers[q.id] &&
                              mockAnswers[q.id] !== "__GIVE_UP__",
                          );
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                latestMockRef.current.cursor = globalIdx;
                                setMockCursor(globalIdx);
                                scheduleMockSave();
                              }}
                              aria-label={`跳至第 ${q.questionNo} 题`}
                              aria-current={isCur ? "step" : undefined}
                              className={cn(
                                "tap-compact flex h-7 flex-1 items-center justify-center rounded-[4px] border font-mono text-2xs font-medium num transition-colors",
                                isCur
                                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                                  : answered
                                    ? "border-mark/50 bg-mark text-mark-ink"
                                    : "border-line bg-surface text-muted hover:text-ink",
                              )}
                            >
                              {q.questionNo}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 当前模考题目（严格延迟判分态） */}
                <PracticeQuestionView
                  key={`mock-${currentMockEntry.question.id}`}
                  question={qbankQuestionToIR(
                    currentMockEntry.question,
                    undefined,
                    {
                      hideAnswer: true,
                    },
                  )}
                  indexLabel={`第 ${currentMockEntry.question.questionNo} / ${totalQuestions} 题`}
                  courseKey={courseKey}
                  showScratchpad={false}
                  hideSharedMaterial={true}
                  globalShortcuts
                  hideSourceBeforeSubmit
                  sessionAdapter={makeAdapter(
                    currentMockEntry.question.id,
                    null,
                    null,
                  )}
                  deferredSelection={{
                    selectedChoice:
                      mockAnswers[currentMockEntry.question.id] ?? null,
                    excludedKeys:
                      mockExcluded[currentMockEntry.question.id] ?? [],
                    onSelectChoice: (choice) => {
                      const next = { ...latestMockRef.current.answers };
                      if (choice === null) {
                        delete next[currentMockEntry.question.id];
                      } else {
                        next[currentMockEntry.question.id] = choice;
                      }
                      latestMockRef.current.answers = next;
                      setMockAnswers(next);
                      scheduleMockSave();
                    },
                    onToggleExclude: (key) => {
                      const cur = new Set(
                        latestMockRef.current.excluded[
                          currentMockEntry.question.id
                        ] ?? [],
                      );
                      if (cur.has(key)) cur.delete(key);
                      else if (
                        currentMockEntry.question.options.length - cur.size >
                        1
                      ) {
                        cur.add(key);
                      }
                      const nextEx = {
                        ...latestMockRef.current.excluded,
                        [currentMockEntry.question.id]: [...cur],
                      };
                      latestMockRef.current.excluded = nextEx;
                      setMockExcluded(nextEx);
                      scheduleMockSave();
                    },
                  }}
                />

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={mockCursor <= 0}
                    onClick={() => {
                      const nextIdx = Math.max(0, mockCursor - 1);
                      latestMockRef.current.cursor = nextIdx;
                      setMockCursor(nextIdx);
                      scheduleMockSave();
                    }}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    上一题
                  </button>
                  {mockCursor >= totalQuestions - 1 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-5 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                    >
                      <Send className="size-3.5" aria-hidden />
                      交卷查看战报
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = Math.min(
                          totalQuestions - 1,
                          mockCursor + 1,
                        );
                        latestMockRef.current.cursor = nextIdx;
                        setMockCursor(nextIdx);
                        scheduleMockSave();
                      }}
                      className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
                    >
                      下一题
                      <ArrowRight className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        ) : null}

        {/* ── 模式 B3：模考战报视图 ───────────────────────────── */}
        {mode === "mock" &&
        mockStage === "report" &&
        reportSession &&
        reportBreakdown ? (
          <section className="space-y-5">
            <div className="riso-card-active grid grid-cols-1 gap-5 p-6 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <Award className="size-5 text-accent" aria-hidden />
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">
                    模考战报
                  </span>
                </div>
                <p className="font-mono text-5xl font-bold num text-ink">
                  {reportSession.correctCount}
                  <span className="text-xl font-medium text-muted">
                    {" "}
                    / {reportSession.totalQuestions}
                  </span>
                </p>
                <p
                  className={cn(
                    "inline-flex items-center rounded-full border-2 border-line-strong px-3 py-1 font-mono text-xs font-bold num",
                    reportBreakdown.delta.tone === "positive"
                      ? "bg-riso-mint text-riso-ink"
                      : "bg-riso-coral text-riso-ink",
                  )}
                >
                  对比花生均分 {benchmark.peanutAvgCorrect}：
                  {reportBreakdown.delta.label}
                </p>
                <p className="text-xs text-muted num">
                  总用时 {formatClockSec(reportSession.elapsedSec)}
                  {reportSession.timeLimitSec
                    ? ` / 限时 ${formatClockSec(reportSession.timeLimitSec)}`
                    : "（不限时）"}{" "}
                  · 正确率{" "}
                  {Math.round(
                    (reportSession.correctCount / reportSession.totalQuestions) *
                      100,
                  )}
                  %
                </p>
              </div>

              <div className="flex flex-col justify-between gap-4 lg:col-span-7">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <div className="riso-sheet p-3">
                    <p className="text-2xs text-subtle">已作答 / 未作答</p>
                    <p className="mt-1 font-mono text-lg font-bold num text-ink">
                      {reportSession.answeredCount} /{" "}
                      {reportSession.totalQuestions - reportSession.answeredCount}
                    </p>
                  </div>
                  <div className="riso-sheet p-3">
                    <p className="text-2xs text-subtle">坑题命中率（&lt;60%）</p>
                    <p className="mt-1 font-mono text-lg font-bold num text-ink">
                      {reportBreakdown.pitfallCorrect}/
                      {reportBreakdown.pitfallTotal}
                    </p>
                  </div>
                  <div className="riso-sheet p-3">
                    <p className="text-2xs text-subtle">平均每题耗时</p>
                    <p className="mt-1 font-mono text-lg font-bold num text-ink">
                      {Math.round(
                        reportSession.elapsedSec /
                          Math.max(1, reportSession.totalQuestions),
                      )}
                      s
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewWrongOnly(true);
                      setReviewCursor(0);
                      setMockStage("review");
                    }}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
                  >
                    <XCircle className="size-3.5" aria-hidden />
                    仅复盘错题
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewWrongOnly(false);
                      setReviewCursor(0);
                      setMockStage("review");
                    }}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
                  >
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    逐题复盘全部 20 题
                  </button>
                  <button
                    type="button"
                    onClick={() => setMockStage("setup")}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                    再刷一套模考
                  </button>
                  {hasNextSet ? (
                    <Link
                      href={`/qbank/${bankKey}/set/${set.setNo + 1}?mode=mock`}
                      className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink"
                    >
                      进入第 {padSetNo(set.setNo + 1)} 套模考
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="riso-card space-y-3 p-4 lg:col-span-7">
                <h2 className="text-sm font-bold text-ink">
                  四篇材料得分与耗时拆解
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-line text-left text-subtle">
                        <th className="py-2 pr-3 font-medium">材料</th>
                        <th className="py-2 pr-3 font-medium">真题出处</th>
                        <th className="py-2 pr-3 text-right font-medium">得分</th>
                        <th className="py-2 text-right font-medium">耗时</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {reportBreakdown.byMaterial.map((m) => (
                        <tr key={m.materialNo}>
                          <td className="py-2.5 pr-3 font-semibold text-ink">
                            {m.title}
                          </td>
                          <td className="py-2.5 pr-3 text-muted">
                            {m.sourceExam || "—"}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold num text-ink">
                            {m.correct}/{m.total}
                          </td>
                          <td className="py-2.5 text-right font-mono num text-muted">
                            {formatClockSec(m.durationSec)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="riso-card space-y-3 p-4 lg:col-span-5">
                <h2 className="text-sm font-bold text-ink">【题型分类】失分统计</h2>
                <div className="space-y-2">
                  {reportBreakdown.byCategory.map((c) => {
                    const pct = Math.round((c.correct / c.total) * 100);
                    return (
                      <div key={c.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">{c.category}</span>
                          <span className="font-mono num text-muted">
                            {c.correct}/{c.total}（{pct}%）
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full border border-line bg-surface-2">
                          <div
                            className={cn(
                              "h-full transition-all",
                              pct >= 70 ? "bg-positive" : "bg-riso-coral",
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* ── 模式 B4：模考交卷后逐题复盘 ─────────────────────── */}
        {mode === "mock" && mockStage === "review" && reportSession ? (
          <div className="space-y-3">
            <div className="riso-sheet flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMockStage("report")}
                  className="tap-compact inline-flex min-h-8 items-center gap-1 rounded-full border border-line-sheet bg-surface px-3 text-xs font-medium text-ink"
                >
                  <ArrowLeft className="size-3" aria-hidden />
                  返回战报
                </button>
                <span className="text-xs font-medium text-muted">
                  当前复盘：
                  <span className="font-mono font-bold num text-ink">
                    {reviewEntries.length}
                  </span>{" "}
                  题（{reviewWrongOnly ? "仅错题" : "全部"}）
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReviewWrongOnly((v) => !v);
                  setReviewCursor(0);
                }}
                className="tap-compact rounded-full border border-line-strong bg-riso-butter px-3 py-1 text-2xs font-bold text-riso-ink"
              >
                {reviewWrongOnly ? "切换为全部 20 题" : "仅看错题"}
              </button>
            </div>

            {reviewEntries.length === 0 ? (
              <div className="riso-card p-8 text-center text-sm font-medium text-positive">
                太棒了，本次模考全部答对！
              </div>
            ) : (
              (() => {
                const cur = reviewEntries[reviewCursor] ?? reviewEntries[0]!;
                const rev = revealedMap[cur.question.id];
                const picked = reportSession.answers[cur.question.id] ?? "__GIVE_UP__";
                const isOk = Boolean(rev && picked === rev.answer);
                const curDurationMs =
                  reportSession.questionDurationsMs?.[cur.question.id] ?? null;
                const curDurationSec =
                  curDurationMs !== null ? Math.round(curDurationMs / 1000) : null;
                const adapter = makeAdapter(cur.question.id, picked, isOk);
                return (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
                    <aside
                      className={cn(
                        "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
                        wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
                      )}
                    >
                      <section className="riso-sheet space-y-3 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold text-ink">
                            {cur.material.title}
                          </p>
                          <div className="flex items-center gap-1.5">
                            {cur.material.blocks.some(
                              (b) => b.type === "table",
                            ) ? (
                              <button
                                type="button"
                                onClick={() => setWideMaterialPane((v) => !v)}
                                aria-pressed={wideMaterialPane}
                                className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
                              >
                                {wideMaterialPane ? (
                                  <>
                                    <Minimize2 className="size-3" aria-hidden />
                                    恢复分栏
                                  </>
                                ) : (
                                  <>
                                    <Maximize2 className="size-3" aria-hidden />
                                    宽栏看表
                                  </>
                                )}
                              </button>
                            ) : null}
                            {curDurationSec !== null ? (
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 font-mono text-2xs num",
                                  curDurationSec > 75
                                    ? "border-negative/40 bg-negative-soft font-semibold text-negative"
                                    : "border-line bg-surface-2 text-muted",
                                )}
                              >
                                本题用时 {curDurationSec}s
                                {curDurationSec > 75 ? " · 超 75s 预算" : ""}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <QbankMaterialBlocks
                          bankKey={bankKey}
                          blocks={cur.material.blocks}
                          locators={rev?.materialLocators}
                          highlightEnabled={Boolean(locatorHighlights[cur.question.id])}
                        />
                      </section>
                    </aside>
                    <div
                      className={cn(
                        "min-w-0 space-y-3",
                        wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
                      )}
                    >
                      <div className="riso-sheet space-y-2 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                          <span className="font-medium text-ink">复盘答题卡</span>
                          <span className="flex items-center gap-2.5">
                            <span className="inline-flex items-center gap-1">
                              <span className="size-2.5 rounded-[2px] border border-positive/50 bg-positive-soft" />
                              答对
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="size-2.5 rounded-[2px] border border-negative/50 bg-negative-soft" />
                              答错
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="size-2.5 rounded-[2px] border border-dashed border-line bg-surface-2" />
                              未答
                            </span>
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                          {reviewEntries.map((e, i) => {
                            const eRev = revealedMap[e.question.id];
                            const ePicked = reportSession.answers[e.question.id];
                            const eResult =
                              !ePicked || ePicked === "__GIVE_UP__"
                                ? "unanswered"
                                : eRev && ePicked === eRev.answer
                                  ? "correct"
                                  : "wrong";
                            const resultLabel =
                              eResult === "correct"
                                ? "答对"
                                : eResult === "wrong"
                                  ? "答错"
                                  : "未答";
                            return (
                              <button
                                key={e.question.id}
                                type="button"
                                data-result={eResult}
                                aria-label={`第 ${e.question.questionNo} 题（${resultLabel}）`}
                                aria-current={i === reviewCursor ? "step" : undefined}
                                onClick={() => setReviewCursor(i)}
                                className={cn(
                                  "tap-compact inline-flex min-h-8 items-center justify-center rounded-[4px] border px-2 font-mono text-2xs font-medium num transition-colors",
                                  eResult === "correct"
                                    ? "border-positive/50 bg-positive-soft text-positive"
                                    : eResult === "wrong"
                                      ? "border-negative/50 bg-negative-soft text-negative"
                                      : "border-dashed border-line bg-surface-2 text-subtle",
                                  i === reviewCursor &&
                                    "ring-2 ring-line-strong ring-offset-1 ring-offset-canvas font-bold",
                                )}
                              >
                                {e.question.questionNo}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <PracticeQuestionView
                        key={`rev-${cur.question.id}`}
                        question={qbankQuestionToIR(cur.question, rev)}
                        indexLabel={`第 ${cur.question.questionNo} 题（复盘 ${reviewCursor + 1}/${reviewEntries.length}）`}
                        courseKey={courseKey}
                        sessionAdapter={adapter}
                        showScratchpad={false}
                        hideDefaultAnalysis
                        hideDefaultErrorTagLink
                        postSubmitExtra={
                          rev ? (
                            <QbankAnalysisCard
                              bankKey={bankKey}
                              revealed={rev}
                              locatorHighlighted={Boolean(locatorHighlights[cur.question.id])}
                              locatorMatchKind={
                                analyzeMaterialLocatorMatches(
                                  cur.material.blocks,
                                  rev.materialLocators,
                                ).kind
                              }
                              onToggleLocatorHighlight={() =>
                                setLocatorHighlights((prev) => ({
                                  ...prev,
                                  [cur.question.id]: !prev[cur.question.id],
                                }))
                              }
                            />
                          ) : null
                        }
                      />
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={reviewCursor <= 0}
                          onClick={() => setReviewCursor((c) => Math.max(0, c - 1))}
                          className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                        >
                          <ArrowLeft className="size-3.5" aria-hidden />
                          上一题
                        </button>
                        <button
                          type="button"
                          disabled={reviewCursor >= reviewEntries.length - 1}
                          onClick={() =>
                            setReviewCursor((c) =>
                              Math.min(reviewEntries.length - 1, c + 1),
                            )
                          }
                          className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                        >
                          下一题
                          <ArrowRight className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        ) : null}

        {/* 模考中切换单篇精练拦截弹窗（bg-scrim 统一遮罩） */}
        {confirmLeaveMockOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              aria-hidden
              onClick={() => setConfirmLeaveMockOpen(false)}
              className="absolute inset-0 bg-scrim"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="leave-mock-title"
              className="riso-card relative w-full max-w-md space-y-4 p-6"
            >
              <h2
                id="leave-mock-title"
                className="font-display text-lg font-bold text-ink"
              >
                当前整套模考尚未结束
              </h2>
              <p className="text-sm text-muted">
                为防止重刷态缺解析或首刷态提前漏题，切换至「单篇精练」前请先交卷出战报，或放弃本次模考会话（历史已交卷记录不会受影响）。
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  ref={leaveDialogCancelRef}
                  type="button"
                  onClick={() => setConfirmLeaveMockOpen(false)}
                  className="riso-pill tap-control min-h-10 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
                >
                  继续模考
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmLeaveMockOpen(false);
                    setConfirmSubmitOpen(true);
                  }}
                  className="riso-pill tap-control min-h-10 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
                >
                  去交卷
                </button>
                <button
                  type="button"
                  disabled={abandoningMock}
                  onClick={() => void handleAbandonMockAndSwitchToMaterial()}
                  className="riso-pill tap-control min-h-10 bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong disabled:opacity-50"
                >
                  {abandoningMock ? "切换中..." : "放弃本次并切精练"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* 交卷确认弹窗（bg-scrim 统一遮罩） */}
        {confirmSubmitOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              aria-hidden
              onClick={() => setConfirmSubmitOpen(false)}
              className="absolute inset-0 bg-scrim"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="mock-submit-title"
              className="riso-card relative w-full max-w-md space-y-4 p-6"
            >
              <h2
                id="mock-submit-title"
                className="font-display text-lg font-bold text-ink"
              >
                确认交卷并结算战报？
              </h2>
              <p className="text-sm text-muted">
                当前已答{" "}
                <span className="font-mono font-bold num text-ink">
                  {mockAnsweredCount}/{totalQuestions}
                </span>{" "}
                题，未答{" "}
                <span className="font-mono font-bold num text-negative">
                  {totalQuestions - mockAnsweredCount}
                </span>{" "}
                题，累计用时{" "}
                <span className="font-mono font-bold num text-ink">
                  {formatClockSec(mockElapsedSec)}
                </span>
                。交卷后将写入 FSRS-6 学习账本并揭晓全部解析。
              </p>
              <div className="flex justify-end gap-2">
                <button
                  ref={submitDialogCancelRef}
                  type="button"
                  onClick={() => setConfirmSubmitOpen(false)}
                  className="riso-pill tap-control min-h-10 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
                >
                  继续答题
                </button>
                <button
                  type="button"
                  disabled={submittingMock}
                  onClick={() => void handleSubmitMock()}
                  className="riso-pill tap-control min-h-10 bg-accent px-5 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong disabled:opacity-50"
                >
                  {submittingMock ? "结算中..." : "确认交卷"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </LearningSessionProvider>
  );
}
