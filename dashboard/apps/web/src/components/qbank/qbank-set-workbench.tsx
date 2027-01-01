"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Menu,
  Pause,
  Pencil,
  Play,
  Send,
} from "lucide-react";
import type {
  CourseLearningSnapshot,
  LearningErrorTag,
  LearningQuestionState,
  QbankSessionRecord,
} from "@kg/db";
import {
  formatPeanutDelta,
  formatQbankSetDisplayTitle,
  isQbankPitfallQuestion,
  padSetNo,
} from "@kg/qbank/client";
import type { QbankRevealedQuestion } from "@kg/qbank/types";
import { useAppShell } from "@/components/app-shell-context";
import { ThemeToggle } from "@/components/theme-toggle";
import { QbankAnalysisCard } from "@/components/qbank/qbank-analysis-card";
import {
  QbankApiError,
  emptyQbankQuestionState,
  postQbank,
} from "@/components/qbank/qbank-client-api";
import {
  QbankMaterialBlocks,
  analyzeMaterialLocatorMatches,
} from "@/components/qbank/qbank-material-panel";
import {
  MockElapsedReadout,
  MockHeaderClock,
  createMockClockStore,
} from "@/components/qbank/qbank-mock-clock";
import {
  QbankMockReport,
  type QbankMockReportBreakdown,
} from "@/components/qbank/qbank-mock-report";
import {
  QbankMockReview,
  type QbankFlatEntry,
} from "@/components/qbank/qbank-mock-review";
import { QbankMockRunner } from "@/components/qbank/qbank-mock-runner";
import { QbankMockSetup } from "@/components/qbank/qbank-mock-setup";
import type { CustomScratchpadStorage } from "@/components/tutorial/workbench/lazy-scratchpad";
import { MaterialSetRunner } from "@/components/tutorial/workbench/material-set-runner";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { LearningSessionProvider } from "@/components/tutorial/workbench/use-learning-session";
import {
  HotkeyHelpButton,
  type HotkeyHelpItem,
} from "@/components/workbench/hotkey-help-button";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";
import { qbankMaterialToGroupIR, qbankQuestionToIR } from "@/lib/qbank-adapter";
import type { QbankSetPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

const DynamicBlankScratchpadDrawer = dynamic(
  () =>
    import("@/components/workbench/blank-scratchpad-drawer").then(
      (mod) => mod.BlankScratchpadDrawer,
    ),
  { ssr: false },
);

const QBANK_MOCK_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["A–D", "1–4"], label: "选中选项" },
  { keys: ["Enter"], label: "已选答后进下一题" },
  { keys: ["←", "→"], label: "上一题 / 下一题" },
  { keys: ["P"], label: "开关空白演草纸 / 手写草稿" },
  { keys: ["Space"], label: "暂停 / 继续模考计时" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

const QBANK_MATERIAL_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["A–D", "1–4"], label: "选中选项" },
  { keys: ["Enter"], label: "提交判定 / 判后进下一题" },
  { keys: ["←", "→"], label: "上一题 / 下一题" },
  { keys: ["P"], label: "开关空白演草纸 / 手写草稿" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

type WorkbenchMode = "mock" | "material";
type MockStage = "setup" | "running" | "report" | "review";

export function QbankSetWorkbench({
  initialData,
  initialMode = "mock",
}: {
  initialData: QbankSetPageData;
  initialMode?: WorkbenchMode;
}) {
  const { openMobileNav } = useAppShell();
  const {
    definition,
    courseKey,
    set,
    benchmark,
    totalQuestions,
    speedBudgetSec,
    hasNextSet,
  } = initialData;
  const bankKey = definition.bankKey;
  const isStandalone = definition.structure?.kind === "standalone-sets";
  const hasRefAcc = definition.structure?.hasReferenceAccuracy !== false;
  const hasBenchmark = definition.structure?.hasBenchmark !== false;
  const notesHeading = definition.subject === "tuxing" ? "笔记点拨" : "花生批注";
  const practiceModeLabel = isStandalone ? "逐题精练" : "单篇精练";
  const lessonId = `set-${padSetNo(set.setNo)}`;
  const setDisplayTitle = formatQbankSetDisplayTitle(
    definition.title,
    set.title,
    set.setNo,
  );

  const flatEntries = useMemo<QbankFlatEntry[]>(() => {
    const out: QbankFlatEntry[] = [];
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

  // 模考会话状态（秒级计时独立托管至 clockStore，绝不触发整树重渲染）
  const [clockStore] = useState(() =>
    createMockClockStore({
      elapsedSec: initialData.activeMockSession?.elapsedSec ?? 0,
      materialDurationsSec:
        initialData.activeMockSession?.materialDurationsSec ?? {},
      questionDurationsMs:
        initialData.activeMockSession?.questionDurationsMs ?? {},
    }),
  );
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
  const [mockPaused, setMockPaused] = useState(false);
  const [mockScratchpadOpen, setMockScratchpadOpen] = useState(false);
  const [blankPadOpen, setBlankPadOpen] = useState(false);
  const [hideMaterialInk, setHideMaterialInk] = useState(false);
  const [materialMobilePane, setMaterialMobilePane] = useState<
    "split" | "material" | "question"
  >("split");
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

  const latestMockRef = useRef<{
    sessionId: string | null;
    status: QbankSessionRecord["status"] | null;
    cursor: number;
    answers: Record<string, string>;
    excluded: Record<string, string[]>;
  }>({
    sessionId: initialData.activeMockSession?.id ?? null,
    status: initialData.activeMockSession?.status ?? null,
    cursor: initialData.activeMockSession?.currentIndex ?? 0,
    answers: initialData.activeMockSession?.answers ?? {},
    excluded: initialData.activeMockSession?.excluded ?? {},
  });

  const currentMockEntry = flatEntries[mockCursor] ?? flatEntries[0]!;
  const currentMockMaterialNo = currentMockEntry?.material.materialNo ?? 1;
  const currentMockQuestionId = currentMockEntry?.question.id ?? "";
  const activeSessionId = activeSession?.id ?? null;

  // 秒级计时仅更新 clockStore（局部重渲染时钟胶囊，不触发大表与题卡重渲染）
  useEffect(() => {
    if (
      mode !== "mock" ||
      mockStage !== "running" ||
      !activeSessionId ||
      mockPaused
    ) {
      return;
    }
    const id = window.setInterval(() => {
      clockStore.tick(currentMockMaterialNo, currentMockQuestionId);
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    activeSessionId,
    clockStore,
    currentMockMaterialNo,
    currentMockQuestionId,
    mockPaused,
    mockStage,
    mode,
  ]);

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
      const clock = clockStore.getSnapshot();
      const seq = ++saveSeqRef.current;
      void postQbank(
        {
          action: "save-session",
          sessionId: snap.sessionId,
          currentIndex: snap.cursor,
          answers: snap.answers,
          excluded: snap.excluded,
          elapsedSec: clock.elapsedSec,
          materialDurationsSec: clock.materialDurationsSec,
          questionDurationsMs: clock.questionDurationsMs,
        },
        options,
      )
        .then(() => {
          if (seq === saveSeqRef.current) setMockSaveHint("已自动保存");
        })
        .catch(() => {
          if (seq === saveSeqRef.current) setMockSaveHint("保存失败，稍后重试");
        });
    },
    [clockStore],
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

  // 15 秒定期落盘 + visibilitychange / pagehide keepalive 冲刷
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

  // 弹窗与暂停遮罩键盘 Esc + 焦点恢复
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

  // 统一经 POST /api/qbank { action: "save-annotation" } 持久化手写笔迹（零 /api/learning 请求）
  const saveQbankAnnotation = useCallback(
    (targetId: string, strokesJson: string, aspect: number | null) => {
      const updatedAt = Date.now();
      setSnapshot((prev) => ({
        ...prev,
        annotations: {
          ...prev.annotations,
          [targetId]: {
            courseKey,
            targetId,
            strokesJson,
            aspect,
            updatedAt,
          },
        },
      }));
      void postQbank({
        action: "save-annotation",
        bankKey,
        targetId,
        strokesJson,
        aspect,
      }).catch(() => undefined);
    },
    [bankKey, courseKey],
  );

  const getScratchpadStorage = useCallback(
    (targetId: string): CustomScratchpadStorage => {
      const rec = snapshot.annotations[targetId];
      return {
        strokesJson: rec?.strokesJson,
        aspect: rec?.aspect ?? null,
        updatedAt: rec?.updatedAt,
        onSave: (strokesJson, aspect) =>
          saveQbankAnnotation(targetId, strokesJson, aspect),
      };
    },
    [saveQbankAnnotation, snapshot.annotations],
  );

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
      };
      clockStore.reset({
        elapsedSec: sess.elapsedSec,
        materialDurationsSec: sess.materialDurationsSec,
        questionDurationsMs: sess.questionDurationsMs,
      });
      setActiveSession(sess);
      setMockCursor(sess.currentIndex);
      setMockAnswers(sess.answers);
      setMockExcluded(sess.excluded);
      setMockPaused(false);
      setMockScratchpadOpen(false);
      setMockStage("running");
      setMode("mock");
      setMockSaveHint(null);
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
      const clock = clockStore.getSnapshot();
      const res = await postQbank({
        action: "submit-mock-session",
        sessionId: activeSession.id,
        bankKey,
        setNo: set.setNo,
        answers: snap.answers,
        elapsedSec: clock.elapsedSec,
        materialDurationsSec: clock.materialDurationsSec,
        questionDurationsMs: clock.questionDurationsMs,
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
      // 刷新失败保留当前视图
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

  const handleOpenHistoryReport = useCallback(async (sessionId: string) => {
    setActionError(null);
    try {
      const res = await fetch(
        `/api/qbank?mode=session&sessionId=${encodeURIComponent(sessionId)}`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(err?.error ?? `加载战报失败 (${res.status})`);
      }
      const payload = (await res.json()) as {
        session: QbankSessionRecord;
        revealedByQuestionId: Record<string, QbankRevealedQuestion>;
      };
      setRevealedMap(payload.revealedByQuestionId);
      setReportSession(payload.session);
      setMockStage("report");
    } catch (error) {
      setActionError({
        message: error instanceof Error ? error.message : "加载历史战报失败",
      });
    }
  }, []);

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
            questions: { ...prev.questions, [questionId]: qState },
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

  const makeAdapter = useCallback(
    (
      questionId: string,
      forceChoice?: string | null,
      forceCorrect?: boolean | null,
    ) => {
      const baseState = snapshot.questions[questionId];
      const questionState: LearningQuestionState | undefined =
        forceChoice !== undefined
          ? {
              ...(baseState ??
                emptyQbankQuestionState(courseKey, questionId, lessonId)),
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
              emptyQbankQuestionState(courseKey, input.questionId, input.lessonId);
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
          void postQbank({ action: "save-draft", bankKey, ...input }).catch(
            () => undefined,
          );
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
              prev.questions[qId] ??
              emptyQbankQuestionState(courseKey, qId, lessonId);
            return {
              ...prev,
              questions: { ...prev.questions, [qId]: { ...cur, errorTags: tags } },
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
              emptyQbankQuestionState(courseKey, qId, lId ?? lessonId);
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

  const completedMocks = useMemo(
    () => sessions.filter((s) => s.mode === "mock" && s.status === "completed"),
    [sessions],
  );

  const reviewEntries = useMemo(() => {
    if (!reportSession) return flatEntries;
    return flatEntries.filter((entry) => {
      if (!reviewWrongOnly) return true;
      const rev = revealedMap[entry.question.id];
      const picked = reportSession.answers[entry.question.id] ?? null;
      return !rev || picked !== rev.answer;
    });
  }, [flatEntries, reportSession, revealedMap, reviewWrongOnly]);

  const mockAnsweredCount = useMemo(
    () =>
      flatEntries.filter(
        (e) =>
          mockAnswers[e.question.id] &&
          mockAnswers[e.question.id] !== "__GIVE_UP__",
      ).length,
    [flatEntries, mockAnswers],
  );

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

  const reportBreakdown = useMemo<QbankMockReportBreakdown | null>(() => {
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

    const byCategory = new Map<
      string,
      { category: string; total: number; correct: number; durationSec: number }
    >();
    const slowQuestions: QbankMockReportBreakdown["slowQuestions"] = [];
    let pitfallTotal = 0;
    let pitfallCorrect = 0;
    for (const entry of flatEntries) {
      const rev = revealedMap[entry.question.id];
      const picked = reportSession.answers[entry.question.id];
      const ok = Boolean(rev && picked === rev.answer);
      const durMs =
        reportSession.questionDurationsMs?.[entry.question.id] ?? 0;
      const durSec = Math.round(durMs / 1000);
      if (!rev) continue;
      const cat = byCategory.get(rev.category) ?? {
        category: rev.category,
        total: 0,
        correct: 0,
        durationSec: 0,
      };
      cat.total += 1;
      if (ok) cat.correct += 1;
      cat.durationSec += durSec;
      byCategory.set(rev.category, cat);

      if (isQbankPitfallQuestion(rev)) {
        pitfallTotal += 1;
        if (ok) pitfallCorrect += 1;
      }

      if (durSec > speedBudgetSec) {
        slowQuestions.push({
          questionId: entry.question.id,
          questionNo: entry.question.questionNo,
          category: rev.category,
          questionType: rev.questionType,
          durationSec: durSec,
          correct: ok,
        });
      }
    }

    slowQuestions.sort((a, b) => b.durationSec - a.durationSec);

    return {
      byMaterial,
      byCategory: [...byCategory.values()].sort(
        (a, b) => a.correct / a.total - b.correct / b.total,
      ),
      slowQuestions,
      pitfallTotal,
      pitfallCorrect,
      delta:
        benchmark && hasBenchmark
          ? formatPeanutDelta(
              reportSession.correctCount,
              benchmark.peanutAvgCorrect,
            )
          : null,
    };
  }, [
    benchmark,
    flatEntries,
    hasBenchmark,
    reportSession,
    revealedMap,
    set.materials,
    speedBudgetSec,
  ]);

  const isMockRunning =
    mode === "mock" && mockStage === "running" && Boolean(activeSession);

  const jumpMockCursor = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(totalQuestions - 1, idx));
      latestMockRef.current.cursor = clamped;
      setMockCursor(clamped);
      scheduleMockSave();
    },
    [scheduleMockSave, totalQuestions],
  );

  useDrillShortcuts({
    enabled:
      !confirmSubmitOpen &&
      !confirmLeaveMockOpen &&
      (isMockRunning || mode === "material"),
    onPrev: isMockRunning
      ? !mockPaused && mockCursor > 0
        ? () => jumpMockCursor(mockCursor - 1)
        : undefined
      : subCursor > 0
        ? () => setSubCursor((i) => Math.max(0, i - 1))
        : undefined,
    onNext: isMockRunning
      ? !mockPaused && mockCursor < totalQuestions - 1
        ? () => jumpMockCursor(mockCursor + 1)
        : undefined
      : subCursor < currentMaterial.questions.length - 1
        ? () =>
            setSubCursor((i) =>
              Math.min(currentMaterial.questions.length - 1, i + 1),
            )
        : undefined,
    onToggleScratchpad:
      !isStandalone && (!isMockRunning || !mockPaused)
        ? () => setBlankPadOpen((v) => !v)
        : undefined,
    onTogglePause: isMockRunning
      ? () => setMockPaused((p) => !p)
      : undefined,
  });

  const activeBlankSheetKey = isMockRunning
    ? `mock:${activeSession?.id ?? "sess"}:${currentMockQuestionId}`
    : `mat:${currentMaterial.id}:${activeSubQuestion?.id ?? subCursor}`;
  const activeBlankSheetLabel = isMockRunning
    ? `第 ${currentMockEntry.question.questionNo} 题 · 空白演草纸`
    : `${currentMaterial.title} · 第 ${activeSubQuestion?.questionNo ?? subCursor + 1} 题演草纸`;
  const currentMaterialInkRecord = snapshot.annotations[`mat:${currentMaterial.id}`];
  const hasCurrentMaterialInk = Boolean(
    currentMaterialInkRecord?.strokesJson &&
      currentMaterialInkRecord.strokesJson !== "[]" &&
      currentMaterialInkRecord.strokesJson.trim() !== "",
  );
  const materialRunnerScratchpadStorage = useMemo<CustomScratchpadStorage>(() => {
    const base = getScratchpadStorage(`mat:${currentMaterial.id}`);
    return hideMaterialInk ? { ...base, strokesJson: undefined } : base;
  }, [currentMaterial.id, getScratchpadStorage, hideMaterialInk]);

  return (
    <LearningSessionProvider initialSnapshot={snapshot}>
      <div className={cn("min-w-0 space-y-4", blankPadOpen && "pb-72")}>
        <header className="sticky top-0 z-30 -mx-4 flex h-14 items-center justify-between gap-2 border-b-2 border-line-strong bg-canvas px-4 lg:-mx-10 lg:px-10">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={openMobileNav}
              aria-label="打开导航"
              className="riso-tool tap-expand inline-flex size-10 shrink-0 items-center justify-center text-ink sm:size-9 lg:hidden"
            >
              <Menu className="size-4" aria-hidden />
            </button>
            <Link
              href={`/qbank?bank=${encodeURIComponent(bankKey)}`}
              aria-label="返回题库"
              className="tap-expand inline-flex size-10 shrink-0 items-center justify-center gap-1 rounded-full border border-line-sheet bg-surface text-xs font-medium text-ink hover:bg-surface-2 sm:h-9 sm:w-auto sm:px-2.5 sm:py-1"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">返回题库</span>
            </Link>
            <div className="hidden min-w-0 sm:block">
              <p
                title={setDisplayTitle}
                className="truncate font-display text-sm font-bold text-ink"
              >
                {setDisplayTitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div
              className={cn(
                "rounded-full border-2 border-line-strong bg-surface-2 p-0.5",
                isMockRunning ? "hidden md:inline-flex" : "inline-flex",
              )}
              role="tablist"
              aria-label="套卷练习模式"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "mock"}
                onClick={() => setMode("mock")}
                className={cn(
                  "tap-control rounded-full px-3 py-1 text-xs font-semibold transition-colors",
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
                  "tap-control rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                  mode === "material"
                    ? "bg-riso-butter text-riso-ink shadow-control"
                    : "text-muted hover:text-ink",
                )}
              >
                {practiceModeLabel}
              </button>
            </div>

            {isMockRunning && activeSession ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <MockHeaderClock
                  store={clockStore}
                  timeLimitSec={activeSession.timeLimitSec}
                />
                <button
                  type="button"
                  onClick={() => setMockPaused((p) => !p)}
                  aria-label={mockPaused ? "继续模考计时" : "暂停模考计时"}
                  className="riso-tool tap-expand inline-flex size-10 shrink-0 items-center justify-center text-ink sm:size-9"
                >
                  {mockPaused ? (
                    <Play className="size-4" aria-hidden />
                  ) : (
                    <Pause className="size-4" aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSubmitOpen(true)}
                  className="riso-pill tap-control inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap bg-accent px-3 py-1.5 text-xs font-bold text-accent-ink hover:bg-accent-strong sm:min-h-9"
                >
                  <Send className="size-3.5" aria-hidden />
                  交卷
                </button>
              </div>
            ) : null}
            <HotkeyHelpButton
              items={
                mode === "mock" ? QBANK_MOCK_HOTKEYS : QBANK_MATERIAL_HOTKEYS
              }
              compact
            />
            <div className="hidden sm:inline-flex">
              <ThemeToggle />
            </div>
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

        {mode === "material" ? (
          isStandalone ? (
            <div className="mx-auto max-w-4xl space-y-3">
              <div className="riso-sheet space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                  <span className="font-medium text-ink">
                    逐题精练答题卡（共{" "}
                    <span className="font-mono font-bold num">
                      {currentMaterial.questions.length}
                    </span>{" "}
                    题）
                  </span>
                  <span className="text-subtle">
                    提交前不显示答案、考点分类与真题出处
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {currentMaterial.questions.map((q, idx) => {
                    const st = snapshot.questions[q.id];
                    const submitted =
                      st?.currentChoice !== null &&
                      st?.currentChoice !== undefined;
                    const ok = submitted && st?.currentCorrect === true;
                    const bad = submitted && st?.currentCorrect === false;
                    const isCur = idx === subCursor;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setSubCursor(idx)}
                        aria-label={`跳至第 ${q.questionNo} 题`}
                        aria-current={isCur ? "step" : undefined}
                        className={cn(
                          "tap-control flex min-h-8 items-center justify-center rounded-[4px] border font-mono text-2xs font-medium num transition-colors",
                          isCur
                            ? "border-line-strong bg-riso-butter font-bold text-riso-ink ring-1 ring-line-strong"
                            : ok
                              ? "border-positive/50 bg-positive-soft text-positive"
                              : bad
                                ? "border-negative/50 bg-negative-soft text-negative"
                                : "border-line bg-surface text-muted hover:text-ink",
                        )}
                      >
                        {q.questionNo}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeSubQuestion ? (() => {
                const qIR = currentMaterialQuestionsIR[subCursor]!;
                const rev = revealedMap[activeSubQuestion.id];
                const inkTargetId = `q:${activeSubQuestion.id}`;
                return (
                  <PracticeQuestionView
                    key={activeSubQuestion.id}
                    question={qIR}
                    indexLabel={`第 ${activeSubQuestion.questionNo} / ${currentMaterial.questions.length} 题`}
                    courseKey={courseKey}
                    attemptSource="practice"
                    sessionAdapter={makeAdapter(activeSubQuestion.id)}
                    showScratchpad={true}
                    scratchpadTargetId={inkTargetId}
                    customScratchpadStorage={getScratchpadStorage(inkTargetId)}
                    hideSharedMaterial={true}
                    globalShortcuts
                    hideSourceBeforeSubmit
                    hideDefaultErrorTagLink
                    hideDefaultAnalysis
                    onNextQuestion={
                      subCursor < currentMaterial.questions.length - 1
                        ? () =>
                            setSubCursor((i) =>
                              Math.min(
                                currentMaterial.questions.length - 1,
                                i + 1,
                              ),
                            )
                        : undefined
                    }
                    submittingServer={
                      submittingQuestionId === activeSubQuestion.id
                    }
                    onServerSubmit={(choice, durationMs) =>
                      handleSingleServerSubmit(
                        activeSubQuestion.id,
                        choice,
                        durationMs,
                      )
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          hasReferenceAccuracy={hasRefAcc}
                          notesHeading={notesHeading}
                        />
                      ) : null
                    }
                  />
                );
              })() : null}

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={subCursor <= 0}
                  onClick={() => setSubCursor((i) => Math.max(0, i - 1))}
                  className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                >
                  <ArrowLeft className="size-3.5" aria-hidden />
                  上一题
                </button>
                {subCursor >= currentMaterial.questions.length - 1 &&
                hasNextSet ? (
                  <Link
                    href={`/qbank/${bankKey}/set/${set.setNo + 1}?mode=material`}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink"
                  >
                    进入第 {padSetNo(set.setNo + 1)} 套逐题精练
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={subCursor >= currentMaterial.questions.length - 1}
                    onClick={() =>
                      setSubCursor((i) =>
                        Math.min(currentMaterial.questions.length - 1, i + 1),
                      )
                    }
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                  >
                    下一题
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          ) : (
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
              <div className="flex flex-wrap items-center gap-1.5">
                {hasCurrentMaterialInk ? (
                  <button
                    type="button"
                    onClick={() => setHideMaterialInk((v) => !v)}
                    aria-pressed={hideMaterialInk}
                    className={cn(
                      "tap-control inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-2xs font-medium transition-colors",
                      hideMaterialInk
                        ? "border-mark bg-mark-soft text-mark"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {hideMaterialInk ? (
                      <>
                        <Eye className="size-3.5" aria-hidden />
                        显示原文圈画
                      </>
                    ) : (
                      <>
                        <EyeOff className="size-3.5" aria-hidden />
                        隐藏原文圈画
                      </>
                    )}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setBlankPadOpen((v) => !v)}
                  aria-pressed={blankPadOpen}
                  className={cn(
                    "tap-control inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-2xs font-semibold transition-colors",
                    blankPadOpen
                      ? "border-line-strong bg-riso-butter text-riso-ink"
                      : "border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2",
                  )}
                >
                  <Pencil className="size-3.5" aria-hidden />
                  空白演草纸 (P)
                </button>
                <span className="hidden text-2xs text-subtle xl:inline">
                  提交前不显示答案、题型与材料定位标注
                </span>
              </div>
            </div>

            {/* 移动端 (390px) & iPad 竖屏 (768px) 单篇精练快切条 */}
            <div className="sticky top-[56px] z-20 -mx-4 flex items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-1.5 lg:hidden">
              <div
                role="tablist"
                aria-label="单篇精练视图切换"
                className="inline-flex rounded-full border border-line-strong bg-surface-2 p-0.5"
              >
                {(
                  [
                    { key: "split", label: "上下双窗" },
                    { key: "material", label: "看材料" },
                    {
                      key: "question",
                      label: `做题 ${subCursor + 1}/${currentMaterial.questions.length}`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={materialMobilePane === tab.key}
                    onClick={() => setMaterialMobilePane(tab.key)}
                    className={cn(
                      "tap-control min-h-9 rounded-full px-3 py-1 text-2xs font-semibold transition-colors",
                      materialMobilePane === tab.key
                        ? "bg-riso-butter text-riso-ink shadow-control"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBlankPadOpen((v) => !v)}
                aria-pressed={blankPadOpen}
                className={cn(
                  "tap-control inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1 text-2xs font-semibold",
                  blankPadOpen
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface text-ink",
                )}
              >
                <Pencil className="size-3.5" aria-hidden />
                演草纸
              </button>
            </div>

            <div
              className={cn(
                materialMobilePane === "split" &&
                  "max-lg:[&_[data-testid=material-set-runner]>aside]:max-h-[38dvh] max-lg:[&_[data-testid=material-set-runner]>aside]:overflow-y-auto md:[&_[data-testid=material-set-runner]>aside]:max-h-[42dvh] md:[&_[data-testid=material-set-runner]>div]:max-h-[48dvh] md:[&_[data-testid=material-set-runner]>div]:overflow-y-auto lg:[&_[data-testid=material-set-runner]>aside]:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:[&_[data-testid=material-set-runner]>div]:max-h-none lg:[&_[data-testid=material-set-runner]>div]:overflow-visible",
                materialMobilePane === "material" &&
                  "max-lg:[&_[data-testid=material-set-runner]>div]:hidden",
                materialMobilePane === "question" &&
                  "max-lg:[&_[data-testid=material-set-runner]>aside]:hidden",
              )}
            >
            <MaterialSetRunner
              key={currentMaterial.id}
              materialGroup={currentMaterialIR}
              questions={currentMaterialQuestionsIR}
              courseKey={courseKey}
              cursor={subCursor}
              onCursorChange={setSubCursor}
              customScratchpadStorage={materialRunnerScratchpadStorage}
              showWideMaterialToggle={currentMaterial.blocks.some(
                (b) => b.type === "table",
              )}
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
                    onNextQuestion={
                      idx < currentMaterial.questions.length - 1
                        ? () => setSubCursor(idx + 1)
                        : undefined
                    }
                    submittingServer={submittingQuestionId === qIR.id}
                    onServerSubmit={(choice, durationMs) =>
                      handleSingleServerSubmit(qIR.id, choice, durationMs)
                    }
                    postSubmitExtra={
                      rev ? (
                        <QbankAnalysisCard
                          bankKey={bankKey}
                          revealed={rev}
                          hasReferenceAccuracy={hasRefAcc}
                          notesHeading={notesHeading}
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
            </div>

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
          )
        ) : null}

        {mode === "mock" && mockStage === "setup" ? (
          <QbankMockSetup
            bankTitle={definition.title}
            setTitle={set.title}
            setNo={set.setNo}
            totalQuestions={totalQuestions}
            recommendedMinutes={set.recommendedMinutes}
            structure={definition.structure}
            benchmark={benchmark}
            selectedLimitSec={selectedLimitSec}
            onSelectLimitSec={setSelectedLimitSec}
            onStartMock={() => void handleStartMock(true)}
            onSwitchToMaterial={handleRequestMaterialMode}
            completedMocks={completedMocks}
            onOpenHistoryReport={(sid) => void handleOpenHistoryReport(sid)}
          />
        ) : null}

        {mode === "mock" && mockStage === "running" && activeSession ? (
          <QbankMockRunner
            bankKey={bankKey}
            courseKey={courseKey}
            set={set}
            totalQuestions={totalQuestions}
            flatEntries={flatEntries}
            activeSession={activeSession}
            mockCursor={mockCursor}
            mockAnswers={mockAnswers}
            mockExcluded={mockExcluded}
            mockAnsweredCount={mockAnsweredCount}
            mockPaused={mockPaused}
            mockSaveHint={mockSaveHint}
            mockScratchpadOpen={mockScratchpadOpen}
            blankPadOpen={blankPadOpen}
            hideMaterialInk={hideMaterialInk}
            wideMaterialPane={wideMaterialPane}
            clockStore={clockStore}
            pauseResumeBtnRef={pauseResumeBtnRef}
            onResumeMock={() => setMockPaused(false)}
            onOpenSubmitModal={() => setConfirmSubmitOpen(true)}
            onToggleScratchpad={() => {
              setHideMaterialInk(false);
              setMockScratchpadOpen((v) => !v);
            }}
            onExitScratchpad={() => setMockScratchpadOpen(false)}
            onToggleBlankPad={() => setBlankPadOpen((v) => !v)}
            onToggleHideMaterialInk={() => setHideMaterialInk((v) => !v)}
            onToggleWideMaterialPane={() => setWideMaterialPane((v) => !v)}
            onJumpCursor={jumpMockCursor}
            onSelectChoice={(qId, choice) => {
              const next = { ...latestMockRef.current.answers };
              if (choice === null) delete next[qId];
              else next[qId] = choice;
              latestMockRef.current.answers = next;
              setMockAnswers(next);
              scheduleMockSave();
            }}
            onToggleExclude={(qId, key, optionCount) => {
              const cur = new Set(latestMockRef.current.excluded[qId] ?? []);
              if (cur.has(key)) cur.delete(key);
              else if (optionCount - cur.size > 1) cur.add(key);
              const nextEx = {
                ...latestMockRef.current.excluded,
                [qId]: [...cur],
              };
              latestMockRef.current.excluded = nextEx;
              setMockExcluded(nextEx);
              scheduleMockSave();
            }}
            makeAdapter={makeAdapter}
            getScratchpadStorage={getScratchpadStorage}
          />
        ) : null}

        {mode === "mock" &&
        mockStage === "report" &&
        reportSession &&
        reportBreakdown ? (
          <QbankMockReport
            bankKey={bankKey}
            setNo={set.setNo}
            hasNextSet={hasNextSet}
            structure={definition.structure}
            speedBudgetSec={speedBudgetSec}
            benchmark={benchmark}
            reportSession={reportSession}
            reportBreakdown={reportBreakdown}
            onReviewWrongOnly={() => {
              setReviewWrongOnly(true);
              setReviewCursor(0);
              setMockStage("review");
            }}
            onReviewAll={() => {
              setReviewWrongOnly(false);
              setReviewCursor(0);
              setMockStage("review");
            }}
            onRestartSetup={() => setMockStage("setup")}
          />
        ) : null}

        {mode === "mock" && mockStage === "review" && reportSession ? (
          <QbankMockReview
            bankKey={bankKey}
            courseKey={courseKey}
            structure={definition.structure}
            speedBudgetSec={speedBudgetSec}
            notesHeading={notesHeading}
            reportSession={reportSession}
            reviewEntries={reviewEntries}
            reviewWrongOnly={reviewWrongOnly}
            reviewCursor={reviewCursor}
            revealedMap={revealedMap}
            locatorHighlights={locatorHighlights}
            wideMaterialPane={wideMaterialPane}
            onToggleWideMaterialPane={() => setWideMaterialPane((v) => !v)}
            onBackToReport={() => setMockStage("report")}
            onToggleWrongOnly={() => {
              setReviewWrongOnly((v) => !v);
              setReviewCursor(0);
            }}
            onChangeCursor={setReviewCursor}
            onToggleLocatorHighlight={(qId) =>
              setLocatorHighlights((prev) => ({ ...prev, [qId]: !prev[qId] }))
            }
            makeAdapter={makeAdapter}
            getScratchpadStorage={getScratchpadStorage}
          />
        ) : null}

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
                为防止重刷态缺解析或首刷态提前漏题，切换至「{practiceModeLabel}」前请先交卷出战报，或放弃本次模考会话（历史已交卷记录不会受影响）。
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
                题，累计用时 <MockElapsedReadout store={clockStore} />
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
        {!isStandalone &&
        (isMockRunning || mode === "material") &&
        blankPadOpen &&
        !(isMockRunning && mockPaused) ? (
          <DynamicBlankScratchpadDrawer
            open={true}
            onClose={() => setBlankPadOpen(false)}
            sheetKey={activeBlankSheetKey}
            sheetLabel={activeBlankSheetLabel}
          />
        ) : null}
      </div>
    </LearningSessionProvider>
  );
}
