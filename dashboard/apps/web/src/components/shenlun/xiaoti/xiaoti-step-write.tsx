"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ExternalLink, FileDown } from "lucide-react";
import type {
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { runShenlunSmallChecks } from "@/lib/shenlun-small-checks";
import { useShenlunWorkspace } from "@/components/shenlun/workspace/use-shenlun-workspace";
import { ShenlunElapsedTimer } from "@/components/shenlun/shenlun-elapsed-timer";
import { scrollIntoViewSafe } from "@/lib/motion";
import {
  WritingEditor,
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import { DiagnosisPanel } from "@/components/shenlun/workspace/diagnosis-panel";
import { cn } from "@/lib/cn";

export function XiaotiStepWrite({
  question,
  initialWorkspace,
  assembledFromGroup,
  bucketsScaffoldJson,
  externalInsertText,
  onConsumedAssembled,
  onConsumedInsert,
  onSubmitted,
  onWorkspaceSync,
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialWorkspace: ShenlunQuestionWorkspaceData;
  assembledFromGroup: string | null;
  bucketsScaffoldJson?: string | null;
  externalInsertText: { seq: number; text: string } | null;
  onConsumedAssembled?: () => void;
  onConsumedInsert: () => void;
  onSubmitted?: (attempt: ShenlunAttemptRecord) => void;
  onWorkspaceSync?: (workspace: ShenlunQuestionWorkspaceData) => void;
}) {
  const effectiveScaffoldJson =
    bucketsScaffoldJson ?? initialWorkspace.draft?.scaffoldJson ?? null;
  const ws = useShenlunWorkspace({
    questionKey: question.questionKey,
    paperId: question.paperId,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    initial: initialWorkspace,
  });

  const [stage, setStage] = useState<"write" | "review">(
    ws.attempts.length > 0 && !ws.draft && !assembledFromGroup
      ? "review"
      : "write",
  );
  const [writeMode, setWriteMode] = useState<"initial" | "revision" | "retest">(
    ws.attempts.length > 0 ? "revision" : "initial",
  );
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(
    ws.attempts[0]?.id ?? null,
  );
  const [answerText, setAnswerText] = useState<string>(() => {
    if (assembledFromGroup && assembledFromGroup.trim().length > 0) {
      return assembledFromGroup;
    }
    return ws.draft?.answerText ?? "";
  });
  const [inputMedium, setInputMedium] = useState<ShenlunInputMedium>(
    ws.draft?.inputMedium ?? "keyboard",
  );
  const elapsedSecRef = useRef<number>(ws.draft?.elapsedSec ?? 0);
  const [timerResetToken, setTimerResetToken] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showMaterials, setShowMaterials] = useState(false);
  const [focusedParagraphId, setFocusedParagraphId] = useState<string | null>(
    null,
  );

  // 将子步骤最新的 draft / attempts / reviewsByAttempt 同步回 XiaotiStudio 缓存，避免切步重挂丢改动
  useEffect(() => {
    onWorkspaceSync?.({
      ...initialWorkspace,
      draft: ws.draft,
      attempts: ws.attempts,
      reviewsByAttempt: ws.reviewsByAttempt,
      annotations: ws.annotations,
      activePaperSession: ws.activePaperSession,
    });
  }, [
    initialWorkspace,
    onWorkspaceSync,
    ws.activePaperSession,
    ws.annotations,
    ws.attempts,
    ws.draft,
    ws.reviewsByAttempt,
  ]);

  useEffect(() => {
    if (!showMaterials || !focusedParagraphId) return;
    const el = document.getElementById(`xiaoti-para-${focusedParagraphId}`);
    if (el) {
      scrollIntoViewSafe(el, { block: "center" });
    }
  }, [focusedParagraphId, showMaterials]);

  const wordLimitCapacity = question.wordLimit?.max ?? 500;

  const [prevAssembled, setPrevAssembled] = useState<string | null | undefined>(
    assembledFromGroup,
  );
  if (
    assembledFromGroup !== prevAssembled &&
    assembledFromGroup &&
    assembledFromGroup.trim().length > 0
  ) {
    setPrevAssembled(assembledFromGroup);
    setAnswerText(assembledFromGroup);
    setStage("write");
  } else if (assembledFromGroup !== prevAssembled) {
    setPrevAssembled(assembledFromGroup);
  }

  const [prevInsertSeq, setPrevInsertSeq] = useState<number | undefined>(
    externalInsertText?.seq,
  );
  if (externalInsertText && externalInsertText.seq !== prevInsertSeq) {
    setPrevInsertSeq(externalInsertText.seq);
    const next =
      answerText.trim().length > 0
        ? `${answerText.replace(/\s+$/u, "")}${externalInsertText.text}`
        : externalInsertText.text;
    setAnswerText(next);
    setStage("write");
  } else if (!externalInsertText && prevInsertSeq !== undefined) {
    setPrevInsertSeq(undefined);
  }

  // 承接从第 3 步拼装过来的底稿（仅消费一次，防切换步骤覆盖后续手改稿）
  useEffect(() => {
    if (!assembledFromGroup || assembledFromGroup.trim().length === 0) {
      return;
    }
    const c = countNonSpaceChars(assembledFromGroup);
    const g = layoutShenlunText(
      assembledFromGroup,
      wordLimitCapacity,
    ).occupiedCellCount;
    ws.scheduleDraftSave({
      answerText: assembledFromGroup,
      charCount: c,
      gridCells: g,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: effectiveScaffoldJson,
    });
    onConsumedAssembled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assembledFromGroup]);

  // 承接右侧规范词库「插入光标/末尾」动作
  useEffect(() => {
    if (!externalInsertText) return;
    const c = countNonSpaceChars(answerText);
    const g = layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount;
    ws.scheduleDraftSave({
      answerText,
      charCount: c,
      gridCells: g,
      elapsedSec: elapsedSecRef.current,
      inputMedium,
      scaffoldJson: effectiveScaffoldJson,
    });
    onConsumedInsert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalInsertText?.seq]);

  const gridCells = useMemo(
    () => layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount,
    [answerText, wordLimitCapacity],
  );

  const liveChecks = useMemo(
    () =>
      runShenlunSmallChecks({
        answerText,
        gridCells,
        wordLimitMax: question.wordLimit?.max ?? null,
        questionType: question.questionType,
        isShortReview: question.isShortReview,
        prompt: question.prompt,
        requirements: question.requirements,
        checks: question.methodModel?.model.checks ?? null,
      }),
    [
      answerText,
      gridCells,
      question.isShortReview,
      question.methodModel,
      question.prompt,
      question.questionType,
      question.requirements,
      question.wordLimit,
    ],
  );

  const selectedAttempt =
    ws.attempts.find((a) => a.id === selectedAttemptId) ??
    ws.attempts[0] ??
    null;

  const handleSubmit = async (paperEstimatedChars?: number) => {
    setSubmitting(true);
    try {
      const charCount =
        inputMedium === "paper" && paperEstimatedChars
          ? paperEstimatedChars
          : countNonSpaceChars(answerText);
      const cells = layoutShenlunText(
        answerText,
        wordLimitCapacity,
      ).occupiedCellCount;
      const attempt = await ws.submitAttempt({
        answerText,
        charCount,
        gridCells: cells,
        elapsedSec: elapsedSecRef.current,
        inputMedium,
        mode: writeMode,
        scaffoldJson: effectiveScaffoldJson,
      });
      if (attempt) {
        setSelectedAttemptId(attempt.id);
        setStage("review");
        onSubmitted?.(attempt);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-shenlun-xiaoti-step="write" className="space-y-4">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStage("write")}
            className={cn(
              "rounded-control px-2.5 py-1 font-medium transition-colors",
              stage === "write"
                ? "bg-accent text-accent-ink"
                : "bg-surface-2 text-muted hover:text-ink",
            )}
          >
            成文草拟与压字
          </button>
          <button
            type="button"
            onClick={() => setStage("review")}
            disabled={ws.attempts.length === 0}
            className={cn(
              "rounded-control px-2.5 py-1 font-medium transition-colors disabled:opacity-40",
              stage === "review"
                ? "bg-accent text-accent-ink"
                : "bg-surface-2 text-muted hover:text-ink",
            )}
          >
            参考答案与精批 ({ws.attempts.length})
          </button>
          <button
            type="button"
            onClick={() => setShowMaterials((v) => !v)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-muted hover:text-ink"
          >
            <BookOpen className="size-3.5" />
            {showMaterials ? "收起材料原文" : "对照给定材料"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
          <ShenlunElapsedTimer
            initialSec={ws.draft?.elapsedSec ?? 0}
            running={stage === "write"}
            resetToken={timerResetToken}
            elapsedSecRef={elapsedSecRef}
          />
          <span>
            {ws.saveState === "saving"
              ? "保存草稿中…"
              : ws.saveState === "saved"
                ? "草稿已落库"
                : ""}
          </span>
          <Link
            href={`/shenlun/q/${question.paperId}/${question.questionId}?returnTo=${encodeURIComponent(`/shenlun/xiaoti?question=${question.questionKey}`)}`}
            prefetch={false}
            className="inline-flex items-center gap-1 text-accent hover:underline"
          >
            切到双栏完整考场台
            <ExternalLink className="size-3" />
          </Link>
        </div>
      </div>

      {showMaterials && (
        <section className="max-h-72 space-y-2 overflow-y-auto rounded-card border border-line bg-surface p-4 text-xs">
          <div className="text-2xs font-medium text-subtle">
            给定材料原文（绿色标为本题指定范围）
          </div>
          {question.paperMaterials.map((m) => {
            const inScope = question.questionMaterialIds.includes(m.materialId);
            return (
              <div
                key={m.materialId}
                className={cn(
                  "space-y-1 border-b border-line pb-2 last:border-b-0 last:pb-0",
                  !inScope && "opacity-70",
                )}
              >
                <div className="flex items-center gap-2 font-medium text-ink">
                  <span>{m.label}</span>
                  {inScope && (
                    <span className="rounded bg-positive/15 px-1.5 py-0.5 text-2xs text-positive">
                      指定材料
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {m.paragraphs.map((p) => {
                    const isFocused = focusedParagraphId === p.paragraphId;
                    return (
                      <p
                        key={p.paragraphId}
                        id={`xiaoti-para-${p.paragraphId}`}
                        className={cn(
                          "rounded px-1.5 py-0.5 leading-6 transition-colors",
                          isFocused
                            ? "bg-mark/15 text-ink ring-1 ring-mark/60"
                            : "text-muted",
                        )}
                      >
                        {p.text}
                      </p>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {stage === "write" ? (
        <div className="space-y-3">
          {ws.attempts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-2xs">
              <span className="text-muted">
                本题已提交 {ws.attempts.length} 版作答。
              </span>
              <button
                type="button"
                onClick={() => {
                  const latest = ws.attempts[0];
                  if (latest) {
                    setAnswerText(latest.answerText);
                    setWriteMode("revision");
                  }
                }}
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                <FileDown className="size-3" />
                载入上一版作答进行精修
              </button>
            </div>
          )}

          <div className="h-[580px]">
            <WritingEditor
              answerText={answerText}
              inputMedium={inputMedium}
              wordLimitMax={question.wordLimit?.max ?? null}
              wordLimitLabel={question.wordLimit?.label ?? null}
              placeholder={`作答「${question.title}」——写完可对照实时体检条去水词、压字数，提交后立即逐点对照参考答案与解析。`}
              submitLabel={
                writeMode === "revision" ? "提交精修版并复盘" : "提交作答并复盘"
              }
              submitting={submitting}
              liveChecks={liveChecks}
              onChangeText={(nextText, chars, cells) => {
                setAnswerText(nextText);
                ws.scheduleDraftSave({
                  answerText: nextText,
                  charCount: chars,
                  gridCells: cells,
                  elapsedSec: elapsedSecRef.current,
                  inputMedium,
                  scaffoldJson: effectiveScaffoldJson,
                });
              }}
              onChangeMedium={(medium) => {
                setInputMedium(medium);
                const c = countNonSpaceChars(answerText);
                const g = layoutShenlunText(
                  answerText,
                  wordLimitCapacity,
                ).occupiedCellCount;
                ws.scheduleDraftSave({
                  answerText,
                  charCount: c,
                  gridCells: g,
                  elapsedSec: elapsedSecRef.current,
                  inputMedium: medium,
                  scaffoldJson: effectiveScaffoldJson,
                });
              }}
              onSubmit={handleSubmit}
            />
          </div>
        </div>
      ) : (
        <div className="rounded-card border border-line bg-surface p-4">
          {selectedAttempt ? (
            <DiagnosisPanel
              question={question}
              attempts={ws.attempts}
              selectedAttempt={selectedAttempt}
              reviews={ws.reviewsByAttempt[selectedAttempt.id] ?? []}
              onSelectAttempt={(id) => setSelectedAttemptId(id)}
              onUpsertReview={ws.upsertReview}
              onLocateParagraph={(pid) => {
                setFocusedParagraphId(pid);
                setShowMaterials(true);
              }}
              onStartRevision={(nextMode) => {
                setAnswerText(
                  nextMode === "revision" && selectedAttempt
                    ? selectedAttempt.answerText
                    : "",
                );
                setWriteMode(nextMode);
                elapsedSecRef.current = 0;
                setTimerResetToken((t) => t + 1);
                setStage("write");
              }}
            />
          ) : (
            <p className="py-6 text-center text-xs text-muted">
              暂无已提交作答，请先完成并提交一版作答后再进行对照复盘。
            </p>
          )}
        </div>
      )}
    </div>
  );
}
