"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ComponentProps, RefObject } from "react";
import { ChevronRight } from "lucide-react";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAnnotationRecord,
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunReviewRecord,
} from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import type { WritingEditorHandle } from "@/components/shenlun/workspace/writing-editor";
import type { SmallCheckItem } from "@/lib/shenlun-small-checks";
import { WorkspacePeekPanel } from "./workspace-peek-panel";
import { WorkspaceWritePane } from "./workspace-write-pane";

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

export function WorkspaceRightPane({
  question,
  inExamMode,
  stage,
  writeMode,
  peekReference,
  examSavedFeedback,
  finishingExam,
  saveError,
  saveState,
  submitting,
  editorRef,
  answerText,
  deferredAnswerText,
  deferredGridCells,
  currentGridCells,
  inputMedium,
  wordLimitMax,
  editorViewMode,
  shortSubmitConfirmOpen,
  shortSubmitThreshold,
  pinnedWeakLabels,
  baseAttempt = null,
  baseReviews = [],
  baseAiFeedback = null,
  materialCorpus = null,
  initialImportedOutline,
  singleBudgetMin,
  hidePreSubmitEssayHints,
  annotations,
  scaffold,
  liveChecks,
  peekRefTabLabels,
  attempts,
  selectedAttempt,
  reviewsByAttempt = {},
  aiFeedbackByAttempt = {},
  currentReviews,
  currentAiFeedback,
  autoOpenDiff,
  buildQuestionHref,
  onOpenFinishConfirm,
  onExitPeek,
  onLocateParagraph,
  onChangeViewMode,
  onDismissShortSubmit,
  onPeekReference,
  onForceSubmitShort,
  onChangeScaffold,
  onInsertText,
  onOpenArsenal,
  onChangeText,
  onChangeMedium,
  onSubmit,
  onSelectAttempt,
  onUpsertReview,
  onBatchUpsertReviews,
  onSaveAiFeedback,
  onDeleteAiFeedback,
  onStartRevision,
  onDeleteAttempt,
}: {
  question: ShenlunUnifiedQuestionProjection;
  inExamMode: boolean;
  stage: "write" | "review";
  writeMode: "initial" | "revision" | "retest";
  peekReference: boolean;
  examSavedFeedback: boolean;
  finishingExam: boolean;
  saveError: string | null;
  saveState: "idle" | "saving" | "saved" | "error";
  submitting: boolean;
  editorRef: RefObject<WritingEditorHandle | null>;
  answerText: string;
  deferredAnswerText: string;
  deferredGridCells: number;
  currentGridCells: number;
  inputMedium: ShenlunInputMedium;
  wordLimitMax: number | null;
  editorViewMode: "text" | "grid";
  shortSubmitConfirmOpen: boolean;
  shortSubmitThreshold: number;
  pinnedWeakLabels: readonly string[];
  baseAttempt?: ShenlunAttemptRecord | null;
  baseReviews?: readonly ShenlunReviewRecord[];
  baseAiFeedback?: ShenlunAiFeedbackRecord | null;
  materialCorpus?: string | null;
  initialImportedOutline: SavedEssayOutlineDraft | null;
  singleBudgetMin: number;
  hidePreSubmitEssayHints: boolean;
  annotations: readonly ShenlunAnnotationRecord[];
  scaffold: ShenlunScaffoldData;
  liveChecks: readonly SmallCheckItem[] | undefined;
  peekRefTabLabels: readonly string[];
  attempts: readonly ShenlunAttemptRecord[];
  selectedAttempt: ShenlunAttemptRecord | null;
  reviewsByAttempt?: Readonly<Record<string, readonly ShenlunReviewRecord[]>>;
  aiFeedbackByAttempt?: Readonly<Record<string, ShenlunAiFeedbackRecord>>;
  currentReviews: readonly ShenlunReviewRecord[];
  currentAiFeedback: ShenlunAiFeedbackRecord | null;
  autoOpenDiff: boolean;
  buildQuestionHref: (targetQuestionId: string) => string;
  onOpenFinishConfirm: () => void;
  onExitPeek: () => void;
  onLocateParagraph: (pid: string) => void;
  onChangeViewMode: (mode: "text" | "grid") => void;
  onDismissShortSubmit: () => void;
  onPeekReference: () => void;
  onForceSubmitShort: () => void;
  onChangeScaffold: (next: ShenlunScaffoldData) => void;
  onInsertText: (text: string, mode?: "cursor" | "append" | "replace") => void;
  onOpenArsenal: () => void;
  onChangeText: (nextText: string, charCount: number, gridCells: number) => void;
  onChangeMedium: (nextMedium: ShenlunInputMedium) => void;
  onSubmit: (chars?: number) => void;
  onSelectAttempt: (id: string) => void;
  onUpsertReview: ComponentProps<typeof DynamicDiagnosisPanel>["onUpsertReview"];
  onBatchUpsertReviews: ComponentProps<typeof DynamicDiagnosisPanel>["onBatchUpsertReviews"];
  onSaveAiFeedback: ComponentProps<typeof DynamicDiagnosisPanel>["onSaveAiFeedback"];
  onDeleteAiFeedback: ComponentProps<typeof DynamicDiagnosisPanel>["onDeleteAiFeedback"];
  onStartRevision: (mode: "revision" | "retest") => void;
  onDeleteAttempt: (attemptId: string) => Promise<boolean>;
}) {
  return (
    <>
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

      {saveError && (
        <p className="mb-3 rounded-control border border-negative/40 bg-negative/10 px-3 py-1.5 text-2xs text-negative">
          {saveError}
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
              onClick={onOpenFinishConfirm}
              className="inline-flex items-center gap-1 rounded-control bg-accent px-2.5 py-1 text-2xs font-medium text-accent-ink hover:bg-accent-strong"
            >
              已完成最后一题，核对并交卷
            </button>
          )}
        </div>
      )}

      {stage === "write" && peekReference && !inExamMode ? (
        <WorkspacePeekPanel
          question={question}
          refTabLabels={peekRefTabLabels}
          onExitPeek={onExitPeek}
          onLocateParagraph={onLocateParagraph}
        />
      ) : stage === "write" ? (
        <WorkspaceWritePane
          question={question}
          inExamMode={inExamMode}
          writeMode={writeMode}
          editorRef={editorRef}
          answerText={answerText}
          deferredAnswerText={deferredAnswerText}
          deferredGridCells={deferredGridCells}
          currentGridCells={currentGridCells}
          inputMedium={inputMedium}
          wordLimitMax={wordLimitMax}
          editorViewMode={editorViewMode}
          shortSubmitConfirmOpen={shortSubmitConfirmOpen}
          shortSubmitThreshold={shortSubmitThreshold}
          pinnedWeakLabels={pinnedWeakLabels}
          baseAttempt={baseAttempt}
          baseReviews={baseReviews}
          baseAiFeedback={baseAiFeedback}
          materialCorpus={materialCorpus}
          initialImportedOutline={initialImportedOutline}
          singleBudgetMin={singleBudgetMin}
          hidePreSubmitEssayHints={hidePreSubmitEssayHints}
          annotations={annotations}
          scaffold={scaffold}
          submitting={submitting}
          saveState={saveState}
          saveError={saveError}
          liveChecks={liveChecks}
          onLocateParagraph={onLocateParagraph}
          onChangeViewMode={onChangeViewMode}
          onDismissShortSubmit={onDismissShortSubmit}
          onPeekReference={onPeekReference}
          onForceSubmitShort={onForceSubmitShort}
          onChangeScaffold={onChangeScaffold}
          onInsertText={onInsertText}
          onOpenArsenal={onOpenArsenal}
          onChangeText={onChangeText}
          onChangeMedium={onChangeMedium}
          onSubmit={onSubmit}
        />
      ) : (
        selectedAttempt && (
          <DynamicDiagnosisPanel
            question={question}
            attempts={attempts}
            selectedAttempt={selectedAttempt}
            reviews={currentReviews}
            reviewsByAttempt={reviewsByAttempt}
            aiFeedback={currentAiFeedback}
            aiFeedbackByAttempt={aiFeedbackByAttempt}
            initialShowDiff={autoOpenDiff}
            onSelectAttempt={onSelectAttempt}
            onUpsertReview={onUpsertReview}
            onBatchUpsertReviews={onBatchUpsertReviews}
            onSaveAiFeedback={onSaveAiFeedback}
            onDeleteAiFeedback={onDeleteAiFeedback}
            onLocateParagraph={onLocateParagraph}
            onStartRevision={onStartRevision}
            onDeleteAttempt={onDeleteAttempt}
          />
        )
      )}
    </>
  );
}
