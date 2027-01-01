"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from "lucide-react";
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
import { cn } from "@/lib/cn";

const DynamicBailuSmallBar = dynamic(
  () =>
    import("@/components/shenlun/workspace/bailu-small-bar").then(
      (mod) => mod.BailuSmallBar,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="riso-sheet min-h-[44px] px-3 py-2 text-2xs text-subtle">
        正在加载审题助手与要点工具…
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
        正在加载大作文立意与结构助手…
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
        正在加载二稿靶向精修面板…
      </div>
    ),
  },
);

type ActiveToolDrawer =
  | null
  | "assistant"
  | "revision"
  | "checks"
  | "coach";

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
  // 全部辅助工具统一收敛到单抽屉互斥态：默认全部折叠，释放 ≥65% 视口给写稿输入框
  const [activeDrawer, setActiveDrawer] = useState<ActiveToolDrawer>(null);
  const [promptCollapsed, setPromptCollapsed] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const toggleDrawer = (target: Exclude<ActiveToolDrawer, null>) => {
    setActiveDrawer((cur) => (cur === target ? null : target));
  };

  // 将同级上方 WorkspaceRightPane 的独立题干卡折叠/展开，避免在不能改父文件时仍占满视口
  useEffect(() => {
    const parent = rootRef.current?.parentElement;
    if (!parent) return;
    const promptSection = parent.querySelector<HTMLElement>(":scope > section.riso-sheet");
    if (!promptSection) return;

    if (promptCollapsed) {
      promptSection.style.display = "none";
    } else {
      promptSection.style.display = "";
    }
    return () => {
      promptSection.style.display = "";
    };
  }, [promptCollapsed]);

  // 清洗动态加载的小题工具栏中的机构黑话（「白鹭审题」→「审题助手」）
  useEffect(() => {
    if (activeDrawer !== "assistant" || question.isEssay) return;
    const container = rootRef.current;
    if (!container) return;
    const replaceLabel = () => {
      const badges = container.querySelectorAll("span");
      for (const span of badges) {
        if (span.textContent?.trim() === "白鹭审题") {
          span.textContent = "审题助手";
        }
      }
    };
    replaceLabel();
    const timer = window.setTimeout(replaceLabel, 120);
    return () => window.clearTimeout(timer);
  }, [activeDrawer, question.isEssay]);

  const hasRevisionData =
    !inExamMode &&
    ((writeMode === "revision" && baseAttempt !== null) ||
      pinnedWeakLabels.length > 0);
  const hasImportedOutline =
    !inExamMode &&
    question.isEssay &&
    Boolean(
      initialImportedOutline &&
        (initialImportedOutline.title || initialImportedOutline.thesis),
    );
  const auditFilledCount = [
    scaffold.audit?.questionType,
    scaffold.audit?.object,
    scaffold.audit?.scope,
    scaffold.audit?.form,
  ].filter((v) => Boolean(v && v.trim().length > 0)).length;

  const toolbarExtra = !inExamMode ? (
    <>
      <button
        type="button"
        data-shenlun-prompt-collapse
        aria-expanded={!promptCollapsed}
        onClick={() => setPromptCollapsed((v) => !v)}
        title={promptCollapsed ? "展开完整题干与作答要求" : "折叠题干为单行摘要，释放更多写稿空间"}
        className={cn(
          "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 transition-colors motion-reduce:transition-none",
          promptCollapsed
            ? "border-mark/40 bg-mark/10 font-medium text-mark"
            : "border-line bg-surface text-muted hover:text-ink",
        )}
      >
        {promptCollapsed ? (
          <ChevronRight className="size-3 shrink-0" aria-hidden />
        ) : (
          <ChevronDown className="size-3 shrink-0" aria-hidden />
        )}
        {promptCollapsed ? "展开题干" : "收起题干"}
      </button>

      <button
        type="button"
        data-shenlun-assistant-toggle
        aria-expanded={activeDrawer === "assistant"}
        onClick={() => toggleDrawer("assistant")}
        className={cn(
          "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
          activeDrawer === "assistant"
            ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
            : auditFilledCount > 0 || annotations.length > 0 || hasImportedOutline
              ? "border-mark/40 bg-mark/10 text-mark hover:bg-mark/15"
              : "border-line bg-surface text-muted hover:text-ink",
        )}
      >
        <SlidersHorizontal className="size-3 shrink-0" aria-hidden />
        {question.isEssay ? "写作助手" : "审题助手"}
        {!question.isEssay && annotations.length > 0
          ? `(${annotations.length})`
          : hasImportedOutline
            ? "(已带提纲)"
            : ""}
      </button>

      {hasRevisionData ? (
        <button
          type="button"
          data-shenlun-revision-toggle
          aria-expanded={activeDrawer === "revision"}
          onClick={() => toggleDrawer("revision")}
          className={cn(
            "tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border px-2 py-1 font-medium transition-colors motion-reduce:transition-none",
            activeDrawer === "revision"
              ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
              : "border-warning/45 bg-warning/10 text-warning hover:bg-warning/15",
          )}
        >
          <Target className="size-3 shrink-0" aria-hidden />
          二稿参考
          {pinnedWeakLabels.length > 0 ? `(${pinnedWeakLabels.length})` : ""}
        </button>
      ) : null}

      <button
        type="button"
        data-shenlun-arsenal-btn
        onClick={onOpenArsenal}
        className="tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-muted hover:border-line-strong hover:text-ink"
      >
        <Sparkles className="size-3 shrink-0 text-mark" aria-hidden />
        {question.isEssay ? "素材库" : "口诀词库"}
      </button>
    </>
  ) : (
    <button
      type="button"
      data-shenlun-prompt-collapse
      aria-expanded={!promptCollapsed}
      onClick={() => setPromptCollapsed((v) => !v)}
      className="tap-control inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-muted hover:text-ink"
    >
      {promptCollapsed ? (
        <ChevronRight className="size-3 shrink-0" aria-hidden />
      ) : (
        <ChevronDown className="size-3 shrink-0" aria-hidden />
      )}
      {promptCollapsed ? "展开题干" : "收起题干"}
    </button>
  );

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col gap-2">
      {/* 题干折叠时的单行摘要条 */}
      {promptCollapsed && (
        <div
          data-shenlun-prompt-summary
          className="flex shrink-0 items-center justify-between gap-2 rounded-control border border-line bg-surface-2 px-3 py-1.5 text-2xs"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <BookOpen className="size-3.5 shrink-0 text-subtle" aria-hidden />
            <span className="truncate font-medium text-ink">
              {question.prompt}
            </span>
            {question.wordLimit ? (
              <span className="shrink-0 text-subtle">
                · {question.wordLimit.label}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setPromptCollapsed(false)}
            className="tap-control shrink-0 font-semibold text-mark hover:underline"
          >
            展开题干
          </button>
        </div>
      )}

      {shortSubmitConfirmOpen && (
        <div
          role="alert"
          className="shrink-0 space-y-2 rounded-card border-2 border-warning/60 bg-warning/10 px-3.5 py-2.5 text-2xs"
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
              className="riso-tool tap-control px-2.5 py-1 font-semibold text-ink hover:bg-surface"
            >
              继续完善草稿
            </button>
            <button
              type="button"
              onClick={onPeekReference}
              className="riso-tool tap-control border-mark/40 px-2.5 py-1 font-semibold text-mark hover:bg-surface"
            >
              仅看解析（不记作答）
            </button>
            <button
              type="button"
              onClick={onForceSubmitShort}
              className="tap-control rounded-control border border-negative/40 bg-negative/10 px-2.5 py-1 font-semibold text-negative hover:bg-negative/20"
            >
              仍要正式提交
            </button>
          </div>
        </div>
      )}

      {/* 唯一辅助工具抽屉（一次仅展开一个，绝不叠罗汉压扁输入框） */}
      {!inExamMode && activeDrawer === "revision" && (
        <div
          data-shenlun-tool-drawer="revision"
          className="shrink-0 space-y-1.5"
        >
          <div className="flex items-center justify-between text-2xs text-subtle">
            <span className="font-semibold text-ink">
              二稿靶向精修参考（展开查看，收起即可全屏改稿）
            </span>
            <button
              type="button"
              aria-label="收起二稿参考面板"
              onClick={() => setActiveDrawer(null)}
              className="riso-tool tap-control inline-flex items-center gap-0.5 px-2 py-0.5 text-2xs text-muted hover:text-ink"
            >
              <X className="size-3" aria-hidden />
              收起
            </button>
          </div>
          {writeMode === "revision" && baseAttempt ? (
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
        </div>
      )}

      {!inExamMode && activeDrawer === "assistant" && (
        <div
          data-shenlun-tool-drawer="assistant"
          className="max-h-[42vh] shrink-0 space-y-2 overflow-y-auto rounded-card border border-line bg-surface-2/60 p-2"
        >
          <div className="flex items-center justify-between px-1 text-2xs">
            <span className="font-semibold text-ink">
              {question.isEssay
                ? "写作助手（提纲脚手架 · 段落配重 · 防跑题）"
                : "审题助手（审题四要素 · 要点篮 · 题型口诀）"}
            </span>
            <button
              type="button"
              aria-label="收起写作助手面板"
              onClick={() => setActiveDrawer(null)}
              className="riso-tool tap-control inline-flex items-center gap-0.5 px-2 py-0.5 text-2xs text-muted hover:text-ink"
            >
              <X className="size-3" aria-hidden />
              收起
            </button>
          </div>

          {!question.isEssay ? (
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
          ) : (
            <>
              {hasImportedOutline && initialImportedOutline && (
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
            </>
          )}
        </div>
      )}

      <WritingEditor
        editorRef={editorRef}
        answerText={answerText}
        inputMedium={inputMedium}
        wordLimitMax={wordLimitMax}
        wordLimitLabel={question.wordLimit?.label ?? null}
        printTitle={`${question.year} ${question.provinceLabel} · 第 ${question.ordinal} 题 · ${question.isShortReview ? "新闻短评" : question.questionType}`}
        isEssay={question.isEssay}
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
        toolbarExtra={toolbarExtra}
        checksOpen={activeDrawer === "checks"}
        onToggleChecksOpen={(next) => setActiveDrawer(next ? "checks" : null)}
        coachOpen={activeDrawer === "coach"}
        onToggleCoachOpen={(next) => setActiveDrawer(next ? "coach" : null)}
        onChangeText={onChangeText}
        onChangeMedium={onChangeMedium}
        onSubmit={onSubmit}
      />
    </div>
  );
}
