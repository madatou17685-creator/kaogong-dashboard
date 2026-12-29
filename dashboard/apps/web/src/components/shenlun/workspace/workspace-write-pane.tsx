"use client";

import dynamic from "next/dynamic";
import type { RefObject } from "react";
import type {
  ShenlunAnnotationRecord,
  ShenlunInputMedium,
} from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import type { SavedEssayOutlineDraft } from "@/components/shenlun/essay-outline-trainer";
import {
  WritingEditor,
  countNonSpaceChars,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import type { SmallCheckItem } from "@/lib/shenlun-small-checks";

const DynamicBailuSmallBar = dynamic(
  () =>
    import("@/components/shenlun/workspace/bailu-small-bar").then(
      (mod) => mod.BailuSmallBar,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[44px] px-3 py-2 text-2xs text-subtle">
        正在加载小题审题与要点工具栏…
      </div>
    ),
  },
);

const DynamicYuanDongEssayPanel = dynamic(
  () =>
    import("@/components/shenlun/workspace/yuandong-essay-panel").then(
      (mod) => mod.YuanDongEssayPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[44px] px-3 py-2 text-2xs text-subtle">
        正在加载大作文立意与结构工具栏…
      </div>
    ),
  },
);

const DynamicRevisionWorkbenchBar = dynamic(
  () =>
    import("@/components/shenlun/workspace/revision-workbench-bar").then(
      (mod) => mod.RevisionWorkbenchBar,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[40px] px-3 py-2 text-2xs text-subtle">
        正在加载红笔二稿靶向三联工作台…
      </div>
    ),
  },
);

export function WorkspaceWritePane({
  question,
  inExamMode,
  writeMode,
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
  submitting,
  saveState,
  saveError,
  liveChecks,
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
}: {
  question: ShenlunUnifiedQuestionProjection;
  inExamMode: boolean;
  writeMode: "initial" | "revision" | "retest";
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
  baseAttempt?: import("@kg/db").ShenlunAttemptRecord | null;
  baseReviews?: readonly import("@kg/db").ShenlunReviewRecord[];
  baseAiFeedback?: import("@kg/db").ShenlunAiFeedbackRecord | null;
  materialCorpus?: string | null;
  initialImportedOutline: SavedEssayOutlineDraft | null;
  singleBudgetMin: number;
  hidePreSubmitEssayHints: boolean;
  annotations: readonly ShenlunAnnotationRecord[];
  scaffold: ShenlunScaffoldData;
  submitting: boolean;
  saveState: "idle" | "saving" | "saved" | "error";
  saveError: string | null;
  liveChecks: readonly SmallCheckItem[] | undefined;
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
}) {
  return (
    <div className="flex flex-1 flex-col space-y-3">
      {shortSubmitConfirmOpen && (
        <div
          role="alert"
          className="space-y-2 rounded-card border-2 border-warning/60 bg-warning/10 px-3.5 py-2.5 text-2xs"
        >
          <p className="font-bold text-ink">
            当前仅输入 {countNonSpaceChars(answerText)} 字（低于常规
            {question.isEssay ? "大作文" : "小题"}字数门槛{" "}
            {shortSubmitThreshold} 字），确定作为正式答卷提交吗？
          </p>
          <p className="text-muted">
            如果只是想直接看参考答案与材料透视，请点「仅看解析」，不会写入垃圾稿或污染待自批统计。
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onDismissShortSubmit}
              className="riso-tool tap-compact px-2.5 py-1 font-semibold text-ink hover:bg-surface"
            >
              继续完善草稿
            </button>
            <button
              type="button"
              onClick={onPeekReference}
              className="riso-tool tap-compact border-mark/40 px-2.5 py-1 font-semibold text-mark hover:bg-surface"
            >
              仅看解析（不记作答）
            </button>
            <button
              type="button"
              onClick={onForceSubmitShort}
              className="tap-compact rounded-control border border-negative/40 bg-negative/10 px-2.5 py-1 font-semibold text-negative hover:bg-negative/20"
            >
              仍要正式提交
            </button>
          </div>
        </div>
      )}

      {!inExamMode && writeMode === "revision" && baseAttempt ? (
        <DynamicRevisionWorkbenchBar
          question={question}
          baseAttempt={baseAttempt}
          baseReviews={baseReviews}
          baseAiFeedback={baseAiFeedback}
          currentCharCount={countNonSpaceChars(answerText)}
          currentGridCells={currentGridCells}
          wordLimitMax={wordLimitMax}
          onLocateParagraph={onLocateParagraph}
        />
      ) : pinnedWeakLabels.length > 0 ? (
        <div className="rounded-card border border-line-strong bg-riso-butter/40 px-3 py-2 text-2xs">
          <p className="font-bold text-riso-ink">
            二稿精修目标（优先补齐上一稿未达标项）：
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink">
            {pinnedWeakLabels.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {!inExamMode && !question.isEssay && (
        <DynamicBailuSmallBar
          questionType={question.questionType}
          isShortReview={question.isShortReview}
          prompt={question.prompt}
          requirements={question.requirements}
          wordLimit={question.wordLimit}
          annotations={annotations}
          scaffold={scaffold}
          onChangeScaffold={onChangeScaffold}
          onInsertText={(text, mode) => onInsertText(text, mode ?? "cursor")}
          onOpenArsenal={onOpenArsenal}
        />
      )}

      {!inExamMode &&
        question.isEssay &&
        initialImportedOutline &&
        (initialImportedOutline.title || initialImportedOutline.thesis) && (
          <div className="rounded-control border border-positive/35 bg-positive/8 px-3 py-2 text-2xs text-ink">
            <strong className="text-positive">
              ✓ 已带入 10 分钟立意提纲（{singleBudgetMin} 分钟限时成文已启动）：
            </strong>
            <span className="text-muted">
              点下方「提纲脚手架」可查看或一键汇入标题《
              {initialImportedOutline.title || "待拟"}》与 3 条分论点。
            </span>
          </div>
        )}

      {!inExamMode && question.isEssay && (
        <DynamicYuanDongEssayPanel
          answerText={deferredAnswerText}
          gridCells={deferredGridCells}
          wordLimit={question.wordLimit}
          essayDrill={question.essayDrill}
          prompt={question.prompt}
          hidePreSubmitHints={hidePreSubmitEssayHints}
          province={question.province}
          paperId={question.paperId}
          scaffold={scaffold}
          onChangeScaffold={onChangeScaffold}
          onInsertText={onInsertText}
          onOpenArsenal={onOpenArsenal}
        />
      )}

      <WritingEditor
        editorRef={editorRef}
        answerText={answerText}
        inputMedium={inputMedium}
        wordLimitMax={wordLimitMax}
        wordLimitLabel={question.wordLimit?.label ?? null}
        printTitle={`${question.year} ${question.provinceLabel} · 第 ${question.ordinal} 题 · ${question.isShortReview ? "新闻短评" : question.questionType}`}
        viewMode={editorViewMode}
        onChangeViewMode={onChangeViewMode}
        placeholder={
          question.isEssay
            ? "结合左侧给定资料与立意提纲，直接起笔成文…"
            : "紧扣题干与左侧材料划词要点，直接精炼作答…"
        }
        submitLabel={
          inExamMode
            ? "保存本题答卷"
            : writeMode === "revision"
              ? "提交二稿并查看 Diff"
              : "提交并进入对照复盘"
        }
        submitting={submitting}
        saveState={saveState}
        saveError={saveError}
        liveChecks={liveChecks}
        materialCorpus={materialCorpus}
        customWaterWords={question.methodModel?.model.checks.waterWords}
        onChangeText={onChangeText}
        onChangeMedium={onChangeMedium}
        onSubmit={onSubmit}
      />
    </div>
  );
}
