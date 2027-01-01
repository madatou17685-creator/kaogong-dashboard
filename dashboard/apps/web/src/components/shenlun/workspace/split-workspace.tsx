"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAppShell } from "@/components/app-shell-context";
import type {
  ShenlunAnnotationRecord,
  ShenlunAnnotationTag,
  ShenlunEssayAssetRecord,
  ShenlunInputMedium,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import { useShenlunWorkspace } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { MaterialAnnotator } from "@/components/shenlun/workspace/material-annotator";
import {
  layoutShenlunText,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import { buildReferenceTabLabels } from "@/components/shenlun/workspace/diagnosis-panel-meta";
import { cn } from "@/lib/cn";
import {
  hydrateInitialScaffold,
  type ExamPauseState,
} from "./workspace-helpers";
import { useExamSession } from "./use-exam-session";
import {
  computeWorkspacePacing,
  useWorkspaceDraftSync,
} from "./use-workspace-draft-sync";
import { useWorkspaceHandlers } from "./use-workspace-handlers";
import { WorkspaceHeader } from "./workspace-header";
import { WorkspacePaneDivider } from "./workspace-pane-divider";
import { WorkspaceRightPane } from "./workspace-right-pane";
import { WorkspaceModalsHost } from "./workspace-modals-host";

export type { ExamPauseState };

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
  const lastSubmittedTextRef = useRef<string | null>(
    activeSessionAttempt?.answerText ?? ws.attempts[0]?.answerText ?? null,
  );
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<WritingEditorHandle | null>(null);
  const [currentGridCells, setCurrentGridCells] = useState<number>(
    () => layoutShenlunText(answerText, question.wordLimit?.max ?? 1200).physicalCellCount,
  );
  const { openMobileNav, zenSidebarExpanded, toggleZenSidebar } = useAppShell();
  const [tabletStacked, setTabletStacked] = useState(false);
  const [arsenalDrawerOpen, setArsenalDrawerOpen] = useState(false);

  // 低风险编辑态隔离（决策 6）：用 useDeferredValue 延后实时硬伤正则体检与大作文结构分析
  const deferredAnswerText = useDeferredValue(answerText);
  const deferredGridCells = useDeferredValue(currentGridCells);

  const sync = useWorkspaceDraftSync({
    question,
    initialData,
    initialTargetMin,
    inExamMode,
    stage,
    writeMode,
    attempts: ws.attempts,
    reviewsByAttempt: ws.reviewsByAttempt,
    deferredAnswerText,
    deferredGridCells,
    syncEssayWork: ws.syncEssayWork,
    syncSmallWork: ws.syncSmallWork,
  });

  const exam = useExamSession({
    question,
    inExamMode,
    activePaperSession: ws.activePaperSession,
    activeSessionAttempt,
    attempts: ws.attempts,
    draftCharCount: ws.draft?.charCount ?? 0,
    stage,
    writeMode,
    answerText,
    inputMedium,
    scaffold,
    wordLimitCapacity: sync.wordLimitCapacity,
    elapsedSecRef,
    livePaperStages,
    initialExamPause,
    lastSubmittedTextRef,
    submitAttempt: ws.submitAttempt,
    finishPaperSession: ws.finishPaperSession,
    onAfterFinish: ({
      submittedAttemptId,
      paperQuestionStages: nextStages,
      shouldSwitchToReview,
    }) => {
      if (submittedAttemptId) {
        setSelectedAttemptId(submittedAttemptId);
        setLocalStageOverrides((prev) => ({
          ...prev,
          [question.questionKey]: "submitted",
        }));
      }
      if (nextStages) {
        setLocalStageOverrides((prev) => ({ ...prev, ...nextStages }));
      }
      if (shouldSwitchToReview) setStage("review");
    },
  });

  const examDurationMin = Math.round(
    (ws.activePaperSession?.durationLimitSec ??
      exam.examReport?.durationLimitSec ??
      9000) / 60,
  );
  const paperPacing = useMemo(
    () => computeWorkspacePacing(question.paperQuestions, examDurationMin),
    [examDurationMin, question.paperQuestions],
  );
  const pacingByQuestionId = useMemo(
    () => new Map(paperPacing.items.map((item) => [item.questionId, item])),
    [paperPacing.items],
  );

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

  const handlers = useWorkspaceHandlers({
    question,
    inExamMode,
    stage,
    writeMode,
    answerText,
    currentGridCells,
    inputMedium,
    scaffold,
    wordLimitCapacity: sync.wordLimitCapacity,
    shortSubmitConfirmOpen,
    examSavedFeedback: exam.examSavedFeedback,
    livePaperStages,
    attempts: ws.attempts,
    selectedAttempt,
    selectedAttemptId,
    editorRef,
    elapsedSecRef,
    lastSubmittedTextRef,
    scheduleDraftSave: ws.scheduleDraftSave,
    scheduleStudioSync: sync.scheduleStudioSync,
    submitAttempt: ws.submitAttempt,
    deleteAttempt: ws.deleteAttempt,
    setAnswerText,
    setCurrentGridCells,
    setInputMedium,
    setScaffold,
    setShortSubmitConfirmOpen,
    setExamSavedFeedback: exam.setExamSavedFeedback,
    setLocalStageOverrides,
    setSubmitting,
    setSelectedAttemptId,
    setPeekReference,
    setAutoOpenDiff,
    setStage,
    setWriteMode,
    setTimerResetToken,
  });

  // 稳定传给 MaterialAnnotator 的回调引用，避免每次按键导致左侧材料树重渲染
  const insertTextLatestRef = useRef(handlers.handleInsertText);
  useEffect(() => {
    insertTextLatestRef.current = handlers.handleInsertText;
  });

  const upsertAnnotation = ws.upsertAnnotation;
  const handleUpdateAnnotation = useCallback(
    async (
      ann: ShenlunAnnotationRecord,
      patch: { tag?: ShenlunAnnotationTag; refinedPhrase?: string | null; starred?: boolean },
    ) => {
      await upsertAnnotation({
        id: ann.id,
        materialId: ann.materialId,
        paragraphId: ann.paragraphId,
        startOffset: ann.startOffset,
        endOffset: ann.endOffset,
        quote: ann.quote,
        tag: patch.tag ?? ann.tag,
        refinedPhrase: patch.refinedPhrase !== undefined ? patch.refinedPhrase : ann.refinedPhrase,
        starred: patch.starred !== undefined ? patch.starred : ann.starred,
      });
    },
    [upsertAnnotation],
  );

  const handleInsertPhraseStable = useCallback((phrase: string) => {
    insertTextLatestRef.current(phrase, "cursor");
  }, []);

  const visibleAnnotations = useMemo(() => {
    if (!inExamMode || !ws.activePaperSession) return ws.annotations;
    const startedAt = ws.activePaperSession.startedAt;
    return ws.annotations.filter((ann) => ann.createdAt >= startedAt);
  }, [inExamMode, ws.activePaperSession, ws.annotations]);

  const visiblePaperAnnotations = useMemo(
    () => (inExamMode ? [] : initialData.paperAnnotations),
    [inExamMode, initialData.paperAnnotations],
  );

  const allowReveal = stage === "review" && !inExamMode && selectedAttempt !== null;
  const allowXRay = allowReveal || (peekReference && !inExamMode);
  const peekRefTabLabels = useMemo(
    () => buildReferenceTabLabels(question.references, question.paperId),
    [question.paperId, question.references],
  );

  const buildQuestionHref = useCallback(
    (targetQuestionId: string) => {
      const sp = new URLSearchParams();
      if (inExamMode && ws.activePaperSession) {
        sp.set("mode", "exam");
        sp.set("session", ws.activePaperSession.id);
      }
      if (backHref && backHref !== "/shenlun/practice") {
        sp.set("returnTo", backHref);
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

  const locateParagraph = (pid: string) => {
    setFocusedParagraphState((prev) => ({
      id: pid,
      seq: (prev?.seq ?? 0) + 1,
    }));
    setMobilePane("material");
  };

  return (
    <div
      data-shenlun-workspace={question.questionKey}
      className="flex h-[100dvh] min-h-[480px] flex-col overflow-hidden"
    >
      <WorkspaceHeader
        question={question}
        backHref={backHref}
        backLabel={backLabel}
        inExamMode={inExamMode}
        stage={stage}
        attemptsCount={ws.attempts.length}
        peekReference={peekReference}
        tabletStacked={tabletStacked}
        zenSidebarExpanded={zenSidebarExpanded}
        activePaperSession={ws.activePaperSession}
        initialTimerElapsedSec={
          ws.draft?.elapsedSec ?? activeSessionAttempt?.elapsedSec ?? 0
        }
        timerResetToken={timerResetToken}
        isExamPaused={exam.isExamPaused}
        examPause={exam.examPause}
        singleBudgetMin={sync.singleBudgetMin}
        initialTargetMin={initialTargetMin}
        essaySwitchRemainingSec={paperPacing.essaySwitchRemainingSec}
        essayBudgetMin={paperPacing.essayBudgetMin}
        examDurationMin={examDurationMin}
        examEssayPacingWarn={exam.examEssayPacingWarn}
        examNearExpiry={exam.examNearExpiry}
        finishingExam={exam.finishingExam}
        confirmAbandonExam={exam.confirmAbandonExam}
        livePaperStages={livePaperStages}
        pacingByQuestionId={pacingByQuestionId}
        elapsedSecRef={elapsedSecRef}
        buildQuestionHref={buildQuestionHref}
        onOpenMobileNav={openMobileNav}
        onToggleZenSidebar={toggleZenSidebar}
        onToggleTabletStacked={() => setTabletStacked((v) => !v)}
        onTogglePeekReference={() => setPeekReference((v) => !v)}
        onChangeStage={setStage}
        onWarnEssayPacing={exam.setExamEssayPacingWarn}
        onWarn15Min={exam.setExamNearExpiry}
        onExpired={() => exam.setExamExpiredDialogOpen(true)}
        onPauseExam={exam.handlePauseExam}
        onSetConfirmAbandonExam={exam.setConfirmAbandonExam}
        onAbandonExam={() => {
          void (async () => {
            await ws.finishPaperSession("abandon");
            exam.setConfirmAbandonExam(false);
            router.push(backHref || "/shenlun/practice");
            router.refresh();
          })();
        }}
        onOpenFinishConfirm={() => exam.setConfirmFinishExamOpen(true)}
      />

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
            "min-h-10 py-2 font-medium",
            mobilePane === "material" ? "border-b-2 border-mark text-mark" : "text-muted",
          )}
        >
          {visibleAnnotations.length > 0
            ? `给定资料 · ${visibleAnnotations.length} 批注`
            : question.paperMaterials.length > 0
              ? `给定资料（共 ${question.paperMaterials.length} 份）`
              : "给定资料"}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("work")}
          className={cn(
            "min-h-10 py-2 font-medium",
            mobilePane === "work" ? "border-b-2 border-mark text-mark" : "text-muted",
          )}
        >
          {stage === "review" ? "对照与复盘" : "审题与作答"}
        </button>
      </div>

      <div
        ref={containerRef}
        className={cn(
          "flex min-h-0 flex-1 overflow-hidden",
          tabletStacked ? "md:flex-col lg:flex-row" : "flex-row",
        )}
      >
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
            evidenceParagraphIds={sync.allEvidenceParagraphIds}
            methodModel={question.methodModel}
            onCreateAnnotation={ws.upsertAnnotation}
            onUpdateAnnotation={handleUpdateAnnotation}
            onDeleteAnnotation={ws.removeAnnotation}
            onInsertPhrase={stage === "write" ? handleInsertPhraseStable : undefined}
          />
        </div>

        <WorkspacePaneDivider
          containerRef={containerRef}
          splitPct={splitPct}
          onChangeSplitPct={setSplitPct}
        />

        <div
          style={{ width: `${100 - splitPct}%` }}
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-y-auto bg-canvas px-4 py-3 lg:px-5 lg:py-4 max-lg:!w-full",
            tabletStacked
              ? mobilePane === "work" ? "flex md:flex-1" : "hidden md:flex md:flex-1"
              : mobilePane === "work" ? "flex" : "hidden lg:flex",
          )}
        >
          <WorkspaceRightPane
            question={question}
            inExamMode={inExamMode}
            stage={stage}
            writeMode={writeMode}
            peekReference={peekReference}
            examSavedFeedback={exam.examSavedFeedback}
            finishingExam={exam.finishingExam}
            saveError={ws.saveError}
            saveState={ws.saveState}
            submitting={submitting}
            editorRef={editorRef}
            answerText={answerText}
            deferredAnswerText={deferredAnswerText}
            deferredGridCells={deferredGridCells}
            currentGridCells={currentGridCells}
            inputMedium={inputMedium}
            wordLimitMax={sync.resolvedWordLimit.max}
            editorViewMode={editorViewMode}
            shortSubmitConfirmOpen={shortSubmitConfirmOpen}
            shortSubmitThreshold={handlers.shortSubmitThreshold}
            pinnedWeakLabels={sync.pinnedWeakLabels}
            baseAttempt={ws.attempts[0] ?? null}
            baseReviews={
              ws.attempts[0]
                ? (ws.reviewsByAttempt[ws.attempts[0].id] ?? [])
                : []
            }
            baseAiFeedback={
              ws.attempts[0]
                ? (ws.aiFeedbackByAttempt[ws.attempts[0].id] ?? null)
                : null
            }
            materialCorpus={sync.materialCorpus}
            initialImportedOutline={initialImportedOutline}
            singleBudgetMin={sync.singleBudgetMin}
            hidePreSubmitEssayHints={sync.hidePreSubmitEssayHints}
            annotations={ws.annotations}
            scaffold={scaffold}
            liveChecks={sync.liveChecks}
            peekRefTabLabels={peekRefTabLabels}
            attempts={ws.attempts}
            selectedAttempt={selectedAttempt}
            reviewsByAttempt={ws.reviewsByAttempt}
            aiFeedbackByAttempt={ws.aiFeedbackByAttempt}
            currentReviews={currentReviews}
            currentAiFeedback={currentAiFeedback}
            autoOpenDiff={autoOpenDiff}
            buildQuestionHref={buildQuestionHref}
            onOpenFinishConfirm={() => exam.setConfirmFinishExamOpen(true)}
            onExitPeek={() => setPeekReference(false)}
            onLocateParagraph={locateParagraph}
            onChangeViewMode={setEditorViewMode}
            onDismissShortSubmit={() => setShortSubmitConfirmOpen(false)}
            onPeekReference={() => {
              setShortSubmitConfirmOpen(false);
              setPeekReference(true);
            }}
            onForceSubmitShort={() =>
              void handlers.handleSubmit(undefined, { forceShort: true })
            }
            onChangeScaffold={handlers.handleChangeScaffold}
            onInsertText={handlers.handleInsertText}
            onOpenArsenal={() => setArsenalDrawerOpen(true)}
            onChangeText={handlers.handleChangeText}
            onChangeMedium={handlers.handleChangeMedium}
            onSubmit={(chars) => void handlers.handleSubmit(chars)}
            onSelectAttempt={setSelectedAttemptId}
            onUpsertReview={ws.upsertReview}
            onBatchUpsertReviews={ws.batchUpsertReviews}
            onSaveAiFeedback={ws.saveAiFeedback}
            onDeleteAiFeedback={ws.deleteAiFeedback}
            onStartRevision={handlers.handleStartRevision}
            onDeleteAttempt={handlers.handleDeleteAttempt}
          />
        </div>
      </div>

      <WorkspaceModalsHost
        question={question}
        inExamMode={inExamMode}
        backHref={backHref}
        arsenalDrawerOpen={arsenalDrawerOpen}
        personalAssets={personalAssets}
        starredArsenalIds={starredArsenalIds}
        exam={exam}
        examDurationMin={examDurationMin}
        livePaperStages={livePaperStages}
        onCloseArsenal={() => setArsenalDrawerOpen(false)}
        onInsertArsenalText={(text) => {
          handlers.handleInsertText(text, "cursor");
          setArsenalDrawerOpen(false);
        }}
      />
    </div>
  );
}
