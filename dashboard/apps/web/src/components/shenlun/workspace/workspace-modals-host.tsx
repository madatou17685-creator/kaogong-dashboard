"use client";

import dynamic from "next/dynamic";
import type { ShenlunEssayAssetRecord } from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import type { ExamPauseState } from "./workspace-helpers";
import { ExamPauseOverlay } from "./workspace-timer";
import type { useExamSession } from "./use-exam-session";
import {
  ExamExpiredModal,
  ExamFinishConfirmModal,
  ExamSummaryModal,
} from "./workspace-exam-modals";

const DynamicArsenalSideDrawer = dynamic(
  () =>
    import("@/components/shenlun/workspace/arsenal-side-drawer").then(
      (mod) => mod.ArsenalSideDrawer,
    ),
  { ssr: false },
);

export function WorkspaceModalsHost({
  question,
  inExamMode,
  backHref,
  arsenalDrawerOpen,
  personalAssets,
  starredArsenalIds,
  exam,
  examDurationMin,
  livePaperStages,
  onCloseArsenal,
  onInsertArsenalText,
}: {
  question: ShenlunUnifiedQuestionProjection;
  inExamMode: boolean;
  backHref: string;
  arsenalDrawerOpen: boolean;
  personalAssets: readonly ShenlunEssayAssetRecord[];
  starredArsenalIds: readonly string[];
  exam: ReturnType<typeof useExamSession>;
  examDurationMin: number;
  livePaperStages: Readonly<Record<string, "submitted" | "draft" | "none">>;
  onCloseArsenal: () => void;
  onInsertArsenalText: (text: string) => void;
}) {
  const pause: ExamPauseState = exam.examPause;
  return (
    <>
      {!inExamMode && arsenalDrawerOpen && (
        <DynamicArsenalSideDrawer
          open={arsenalDrawerOpen}
          defaultCategory={question.isEssay ? "case-quote" : "phrase-convert"}
          personalAssets={personalAssets}
          starredIds={starredArsenalIds}
          contextHint={`${question.title} ${question.prompt}`}
          materialContext={question.paperMaterials
            .flatMap((m) => m.paragraphs.map((p) => p.text))
            .join("\n")
            .slice(0, 4000)}
          onClose={onCloseArsenal}
          onInsertText={onInsertArsenalText}
        />
      )}

      {exam.isExamPaused && pause.pausedAt !== null && (
        <ExamPauseOverlay
          paperTitle={question.paperTitle}
          pauseCount={pause.pauseCount}
          pausedTotalSec={pause.pausedTotalSec}
          pausedAt={pause.pausedAt}
          onResume={exam.handleResumeExam}
        />
      )}

      {inExamMode && exam.confirmFinishExamOpen && (
        <ExamFinishConfirmModal
          checklist={exam.examFinishChecklist}
          examPause={pause}
          finishingExam={exam.finishingExam}
          onCancel={() => exam.setConfirmFinishExamOpen(false)}
          onConfirm={() => void exam.handleFinishPaperExam()}
        />
      )}

      {exam.examSummaryOpen &&
        question.paperQuestions &&
        question.paperQuestions.length > 0 && (
          <ExamSummaryModal
            question={question}
            backHref={backHref}
            examDurationMin={examDurationMin}
            examReport={exam.examReport}
            completedPauseStats={exam.completedPauseStats}
            livePaperStages={livePaperStages}
            onClose={() => exam.setExamSummaryOpen(false)}
          />
        )}

      {exam.examExpiredDialogOpen && (
        <ExamExpiredModal
          examDurationMin={examDurationMin}
          finishingExam={exam.finishingExam}
          onStay={() => exam.setExamExpiredDialogOpen(false)}
          onFinish={() => void exam.handleFinishPaperExam()}
        />
      )}
    </>
  );
}
