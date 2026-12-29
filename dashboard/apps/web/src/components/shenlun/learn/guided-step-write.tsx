"use client";

import dynamic from "next/dynamic";
import type { RefObject } from "react";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";
import type { ShenlunInputMedium } from "@kg/db";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import { ShenlunGuidedSpecializedDrills } from "@/components/shenlun/learn/shenlun-guided-specialized-drills";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import {
  WritingEditor,
  type WritingEditorHandle,
} from "@/components/shenlun/workspace/writing-editor";
import type { UserMaterialHighlight } from "@/lib/shenlun-highlight-match";
import type { SmallCheckItem } from "@/lib/shenlun-small-checks";
import type {
  GuidedBlindGateDecision,
  GuidedPassGateResult,
} from "@/lib/shenlun-guided-pass";
import type { EssayYuanDongDiagnosis } from "@/lib/shenlun-yuandong-engine";
import { GuidedFeedbackLayers } from "./guided-feedback-layers";

const DynamicGongwenGridSpecimenCard = dynamic(
  () =>
    import("@/components/shenlun/gongwen-grid-specimen-card").then(
      (mod) => mod.GongwenGridSpecimenCard,
    ),
  { ssr: false },
);

export function GuidedStepWrite({
  lessonSlug,
  config,
  data,
  editorRef,
  draftText,
  inputMedium,
  charCount,
  gridCells,
  targetMax,
  minPassChars,
  smallGridRedLine,
  isSmallOverRedLine,
  effectiveSubmittedChars,
  userHighlights,
  outlineSummary,
  essayTitle,
  essayThesis,
  essayPts,
  saveState,
  liveChecks,
  compareOpen,
  firstAttemptBlocked,
  checkedPoints,
  totalCheckItems,
  passGate,
  blindGate,
  essayDiagnosis,
  refIdx,
  completed,
  archiving,
  archivedToBank,
  autoArchiveOnPass,
  onBackStep,
  onChangeText,
  onChangeMedium,
  onSubmitGuided,
  onAbandonBlindAndReveal,
  onSelectRefIdx,
  onToggleCheckedPoint,
  onToggleAutoArchive,
  onLocateParagraph,
  onConfirmPass,
  onArchiveToReviewCenter,
  onGoToBank,
}: {
  lessonSlug: string;
  config: ShenlunGuidedExampleConfig;
  data: GuidedExampleData;
  editorRef: RefObject<WritingEditorHandle | null>;
  draftText: string;
  inputMedium: ShenlunInputMedium;
  charCount: number;
  gridCells: number;
  targetMax: number;
  minPassChars: number;
  smallGridRedLine: number | null;
  isSmallOverRedLine: boolean;
  effectiveSubmittedChars: number;
  userHighlights: readonly UserMaterialHighlight[];
  outlineSummary: string | null;
  essayTitle: string;
  essayThesis: string;
  essayPts: readonly [string, string, string];
  saveState: "idle" | "saving" | "saved" | "error";
  liveChecks: readonly SmallCheckItem[];
  compareOpen: boolean;
  firstAttemptBlocked: boolean;
  checkedPoints: readonly string[];
  totalCheckItems: number;
  passGate: GuidedPassGateResult;
  blindGate: GuidedBlindGateDecision;
  essayDiagnosis: EssayYuanDongDiagnosis | null;
  refIdx: number;
  completed: boolean;
  archiving: boolean;
  archivedToBank: boolean;
  autoArchiveOnPass: boolean;
  onBackStep: () => void;
  onChangeText: (nextText: string) => void;
  onChangeMedium: (nextMedium: ShenlunInputMedium) => void;
  onSubmitGuided: (paperEstimatedChars?: number) => void;
  onAbandonBlindAndReveal: () => void;
  onSelectRefIdx: (idx: number) => void;
  onToggleCheckedPoint: (id: string) => void;
  onToggleAutoArchive: (checked: boolean) => void;
  onLocateParagraph: (paragraphId: string, materialId?: string) => void;
  onConfirmPass: () => void;
  onArchiveToReviewCenter: () => void;
  onGoToBank: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-block rounded-full border border-line-strong/30 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {data.kind === "small"
              ? "第 3 步 · 25 格/纸笔成稿与三层反馈"
              : "第 2 步 · 完整 25 格作答纸写稿与反馈"}
          </span>
          <h3 className="font-display text-base font-bold text-ink">
            {config.writeTaskTitle}
          </h3>
          <p className="text-xs leading-5 text-muted">
            {config.writeTaskPrompt}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackStep}
          className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs text-muted hover:text-ink"
        >
          <ArrowLeft className="size-3" />
          返回上一步
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-mark/30 bg-mark/6 px-3 py-2 text-2xs text-ink">
        <span>
          {data.kind === "essay"
            ? `过关门槛：写满 ≥${minPassChars} 字（纸笔模式据实填写估算字数）并完成自查打钩后可标记「已过关」；同一张 ${targetMax} 字格纸支持续写全篇。`
            : `过关门槛：成稿 ≥${minPassChars} 字（纸笔模式按估算字数校验）、物理占格不超 ${smallGridRedLine ?? targetMax} 格红线，并完成下方逐点自查后标记「已过关」。`}
        </span>
        <span className="num font-mono font-bold text-mark">
          当前 {charCount} 字 · {gridCells} 格
        </span>
      </div>

      {config.drillMode && config.drillMode !== "standard" ? (
        <ShenlunGuidedSpecializedDrills
          lessonSlug={lessonSlug}
          config={config}
          currentChars={charCount}
          currentCells={gridCells}
          targetMax={targetMax}
          userHighlights={userHighlights}
          onLoadIntoEditor={(snippet, mode = "replace") =>
            editorRef.current?.insertAtCursor(snippet, mode)
          }
        />
      ) : null}

      {config.flawedDraftForRevision &&
      config.drillMode !== "compression" &&
      config.drillMode !== "gongwen-tier" ? (
        <div className="space-y-1.5 rounded-control border border-negative/35 bg-negative/5 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-negative">
              {config.flawedDraftLabel ??
                "待诊改病段原稿（先找空话/无材料病根，再在下方重写升格）"}
            </span>
            <button
              type="button"
              onClick={() =>
                editorRef.current?.insertAtCursor(
                  config.flawedDraftForRevision!,
                  "replace",
                )
              }
              className="riso-tool tap-compact px-2 py-0.5 text-2xs text-ink"
            >
              载入编辑器直接改
            </button>
          </div>
          <p className="leading-6 text-muted">
            {config.flawedDraftForRevision}
          </p>
        </div>
      ) : null}

      {userHighlights.length > 0 ? (
        <details className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
          <summary className="cursor-pointer select-none text-2xs font-bold text-mark">
            我在原文划出的 {userHighlights.length} 条线索（点击可直接插入编辑框）
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {userHighlights.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() =>
                  editorRef.current?.insertAtCursor(h.quote, "cursor")
                }
                className="inline-flex max-w-full items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-left text-2xs text-ink hover:border-line-strong hover:bg-riso-butter/30"
              >
                <Plus className="size-3 shrink-0 text-mark" />
                <span className="truncate">{h.quote}</span>
              </button>
            ))}
          </div>
        </details>
      ) : null}

      {data.kind === "essay" && outlineSummary ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/50 px-3 py-2 text-2xs">
          <span className="line-clamp-1 text-muted">
            已列提纲：{outlineSummary.replace(/\n/g, " · ")}
          </span>
          <button
            type="button"
            onClick={() =>
              editorRef.current?.insertAtCursor(
                [essayTitle, essayThesis, ...essayPts]
                  .filter((s) => s.trim().length > 0)
                  .join("\n"),
                "append",
              )
            }
            className="riso-tool tap-compact shrink-0 px-2 py-0.5 font-semibold text-mark"
          >
            将提纲带入编辑器
          </button>
        </div>
      ) : null}

      {data.kind === "small" ? (
        <div className="space-y-2">
          <details className="rounded-control border border-line bg-surface-2/40 p-2.5 text-xs">
            <summary className="cursor-pointer select-none text-2xs font-semibold text-muted hover:text-ink">
              卡壳了？展开查看本题参考归并桶提示（建议先独立成稿）
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-2xs leading-5 text-ink">
              {data.model.buckets.map((b) => (
                <li key={b.bucketId}>
                  <strong>{b.label}：</strong>
                  <span className="text-muted">{b.rationale}</span>
                </li>
              ))}
            </ol>
          </details>

          {config.gongwenTierId && config.drillMode !== "gongwen-tier" ? (
            <details className="rounded-control border border-mark/30 bg-surface-2/40 p-2.5 text-xs">
              <summary className="cursor-pointer select-none text-2xs font-bold text-mark">
                展开速查：本题对应公文 25 格占格骨架
              </summary>
              <div className="mt-2">
                <DynamicGongwenGridSpecimenCard
                  defaultTierId={config.gongwenTierId}
                  lockTier
                  compact
                />
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      <WritingEditor
        editorRef={editorRef}
        answerText={draftText}
        inputMedium={inputMedium}
        wordLimitMax={targetMax}
        wordLimitLabel={data.wordLimit?.label ?? `${targetMax}字`}
        printTitle={`${data.title}（${data.questionKey}）`}
        placeholder={config.writePlaceholder}
        submitLabel={
          compareOpen ? "刷新对照与三层反馈" : "提交成稿 · 解锁三层反馈与自查"
        }
        submitting={false}
        saveState={saveState}
        liveChecks={liveChecks}
        onChangeText={onChangeText}
        onChangeMedium={onChangeMedium}
        onSubmit={onSubmitGuided}
      />

      {firstAttemptBlocked && !compareOpen ? (
        <div
          role="alert"
          data-guided-first-attempt-blocked
          className="space-y-2.5 rounded-card border-2 border-negative/60 bg-negative/8 p-3.5 text-xs"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-negative"
              aria-hidden
            />
            <div className="space-y-1">
              <p className="font-bold text-ink">
                首答尚未命中核心要点或疑似水字，参考答案暂未解锁
              </p>
              <p className="text-2xs leading-5 text-muted">
                {blindGate.reason}。请先回看左侧给定资料独立补写后再点提交（独立补写命中要点后即可正常解锁并一次过关）。
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-negative/25 pt-2">
            <span className="text-2xs text-subtle">
              若确实写不下去，可主动选择对照学习（不发放虚假过关）：
            </span>
            <button
              type="button"
              data-abandon-blind-reveal-btn
              onClick={onAbandonBlindAndReveal}
              className="riso-tool tap-control px-3 py-1.5 text-2xs font-semibold text-negative hover:bg-negative/10"
            >
              放弃盲测，直接看示范复盘
            </button>
          </div>
        </div>
      ) : null}

      {compareOpen ? (
        <GuidedFeedbackLayers
          data={data}
          draftText={draftText}
          inputMedium={inputMedium}
          charCount={charCount}
          gridCells={gridCells}
          targetMax={targetMax}
          minPassChars={minPassChars}
          smallGridRedLine={smallGridRedLine}
          isSmallOverRedLine={isSmallOverRedLine}
          effectiveSubmittedChars={effectiveSubmittedChars}
          checkedPoints={checkedPoints}
          totalCheckItems={totalCheckItems}
          passGate={passGate}
          blindGate={blindGate}
          essayDiagnosis={essayDiagnosis}
          outlineSummary={outlineSummary}
          refIdx={refIdx}
          completed={completed}
          archiving={archiving}
          archivedToBank={archivedToBank}
          autoArchiveOnPass={autoArchiveOnPass}
          onSelectRefIdx={onSelectRefIdx}
          onToggleCheckedPoint={onToggleCheckedPoint}
          onToggleAutoArchive={onToggleAutoArchive}
          onLocateParagraph={onLocateParagraph}
          onConfirmPass={onConfirmPass}
          onArchiveToReviewCenter={onArchiveToReviewCenter}
          onGoToBank={onGoToBank}
        />
      ) : null}
    </div>
  );
}
