"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, FileDown } from "lucide-react";
import type {
  ShenlunAttemptRecord,
  ShenlunInputMedium,
  ShenlunQuestionWorkspaceData,
} from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import { useShenlunWorkspace } from "@/components/shenlun/workspace/use-shenlun-workspace";
import {
  WritingEditor,
  countNonSpaceChars,
  layoutShenlunText,
} from "@/components/shenlun/workspace/writing-editor";
import { DiagnosisPanel } from "@/components/shenlun/workspace/diagnosis-panel";
import { cn } from "@/lib/cn";

export function EssayStepWrite({
  question,
  initialWorkspace,
  assembledFromTemplate,
  outlineScaffoldJson,
  externalInsertText,
  onConsumedAssembled,
  onConsumedInsert,
  onSubmitted,
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialWorkspace: ShenlunQuestionWorkspaceData;
  assembledFromTemplate: string | null;
  outlineScaffoldJson?: string | null;
  externalInsertText: { seq: number; text: string } | null;
  onConsumedAssembled?: () => void;
  onConsumedInsert: () => void;
  onSubmitted?: (attempt: ShenlunAttemptRecord) => void;
}) {
  const effectiveScaffoldJson =
    outlineScaffoldJson ?? initialWorkspace.draft?.scaffoldJson ?? null;
  const ws = useShenlunWorkspace({
    questionKey: question.questionKey,
    paperId: question.paperId,
    questionHash: question.questionHash,
    rubricVersion: question.rubricVersion,
    initial: initialWorkspace,
  });

  const [stage, setStage] = useState<"write" | "review">(
    ws.attempts.length > 0 && !ws.draft && !assembledFromTemplate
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
    if (assembledFromTemplate && assembledFromTemplate.trim().length > 0) {
      return assembledFromTemplate;
    }
    return ws.draft?.answerText ?? "";
  });
  const [inputMedium, setInputMedium] = useState<ShenlunInputMedium>(
    ws.draft?.inputMedium ?? "keyboard",
  );
  const [elapsedSec, setElapsedSec] = useState<number>(
    ws.draft?.elapsedSec ?? 0,
  );
  const [submitting, setSubmitting] = useState(false);
  const [showMaterials, setShowMaterials] = useState(false);

  useEffect(() => {
    if (stage !== "write") return;
    const id = window.setInterval(() => setElapsedSec((v) => v + 1), 1000);
    return () => window.clearInterval(id);
  }, [stage]);

  const wordLimitCapacity = question.wordLimit?.max ?? 1200;

  // 承接从第 2 步一键拼装过来的底稿
  useEffect(() => {
    if (!assembledFromTemplate || assembledFromTemplate.trim().length === 0) {
      return;
    }
    setAnswerText(assembledFromTemplate);
    setStage("write");
    const c = countNonSpaceChars(assembledFromTemplate);
    const g = layoutShenlunText(
      assembledFromTemplate,
      wordLimitCapacity,
    ).occupiedCellCount;
    ws.scheduleDraftSave({
      answerText: assembledFromTemplate,
      charCount: c,
      gridCells: g,
      elapsedSec,
      inputMedium,
      scaffoldJson: effectiveScaffoldJson,
    });
    onConsumedAssembled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assembledFromTemplate]);

  // 承接右侧素材库抽屉一键插入
  useEffect(() => {
    if (!externalInsertText) return;
    setAnswerText((prev) => {
      const sep = prev.trim().length > 0 ? "\n" : "";
      const next = `${prev}${sep}${externalInsertText.text}`;
      const c = countNonSpaceChars(next);
      const g = layoutShenlunText(next, wordLimitCapacity).occupiedCellCount;
      ws.scheduleDraftSave({
        answerText: next,
        charCount: c,
        gridCells: g,
        elapsedSec,
        inputMedium,
        scaffoldJson: effectiveScaffoldJson,
      });
      return next;
    });
    onConsumedInsert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalInsertText?.seq]);

  const selectedAttempt =
    ws.attempts.find((a) => a.id === selectedAttemptId) ??
    ws.attempts[0] ??
    null;

  const handleSubmit = async (paperChars?: number) => {
    setSubmitting(true);
    const chars =
      inputMedium === "paper"
        ? (paperChars ?? countNonSpaceChars(answerText))
        : countNonSpaceChars(answerText);
    const gridCells =
      inputMedium === "paper"
        ? answerText.trim().length > 0
          ? layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount
          : chars
        : layoutShenlunText(answerText, wordLimitCapacity).occupiedCellCount;
    const created = await ws.submitAttempt({
      mode: writeMode,
      inputMedium,
      answerText,
      charCount: chars,
      gridCells,
      elapsedSec,
      scaffoldJson: effectiveScaffoldJson,
    });
    setSubmitting(false);
    if (created) {
      setSelectedAttemptId(created.id);
      setStage("review");
      onSubmitted?.(created);
    }
  };

  return (
    <div data-shenlun-essay-step="write" className="space-y-4">
      {/* 顶栏：状态切换 + 查看材料 + 进双栏全屏工作台 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface px-3.5 py-2.5 text-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink">
            {question.year} {question.provinceLabel} · {question.wordLimit?.label ?? "1000字"}
          </span>
          {ws.attempts.length > 0 && (
            <div className="inline-flex rounded-control border border-line bg-surface-2 p-0.5">
              <button
                type="button"
                onClick={() => setStage("write")}
                className={cn(
                  "rounded-[4px] px-2 py-0.5 font-medium",
                  stage === "write" ? "bg-surface text-ink" : "text-muted",
                )}
              >
                成文编辑
              </button>
              <button
                type="button"
                onClick={() => setStage("review")}
                className={cn(
                  "rounded-[4px] px-2 py-0.5 font-medium",
                  stage === "review" ? "bg-surface text-ink" : "text-muted",
                )}
              >
                范文对照与精批 ({ws.attempts.length})
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMaterials((v) => !v)}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-1 text-muted hover:text-ink"
          >
            <BookOpen className="size-3" />
            {showMaterials ? "收起材料" : "查看本卷材料"}
          </button>
          <Link
            href={`/shenlun/q/${question.paperId}/${question.questionId}`}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-1 text-accent hover:underline"
          >
            <ExternalLink className="size-3" />
            双栏全屏精练
          </Link>
        </div>
      </div>

      {showMaterials && (
        <div className="max-h-64 space-y-3 overflow-y-auto rounded-card border border-line bg-surface p-4 text-xs">
          {question.paperMaterials.map((m) => (
            <div key={m.materialId} className="space-y-1">
              <p className="font-serif font-semibold text-ink">
                {m.label}
                {m.title ? ` · ${m.title}` : ""}
              </p>
              {m.paragraphs.map((p) => (
                <p key={p.paragraphId} className="leading-6 text-muted">
                  {p.text}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}

      {stage === "write" ? (
        <div className="rounded-card border border-line bg-surface p-4">
          {assembledFromTemplate && answerText.trim().length === 0 && (
            <button
              type="button"
              onClick={() => setAnswerText(assembledFromTemplate)}
              className="mb-3 inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2.5 py-1 text-2xs text-accent"
            >
              <FileDown className="size-3" />
              载入第 2 步拼装底稿
            </button>
          )}
          <WritingEditor
            answerText={answerText}
            inputMedium={inputMedium}
            wordLimitMax={question.wordLimit?.max ?? 1200}
            wordLimitLabel={question.wordLimit?.label ?? "1000-1200字"}
            placeholder="可以直接扩写第 2 步拼装的五段底稿，或点击右侧「素材库」一键插入经典案例与金句…"
            submitLabel={
              writeMode === "revision"
                ? "提交二稿并查看 Diff / AI 精批"
                : "提交成文并进入范文对照与 AI 精批"
            }
            submitting={submitting}
            onChangeText={(text, charCount, gridCells) => {
              setAnswerText(text);
              ws.scheduleDraftSave({
                answerText: text,
                charCount,
                gridCells,
                elapsedSec,
                inputMedium,
                scaffoldJson: effectiveScaffoldJson,
              });
            }}
            onChangeMedium={setInputMedium}
            onSubmit={(chars) => void handleSubmit(chars)}
          />
        </div>
      ) : (
        selectedAttempt && (
          <DiagnosisPanel
            question={question}
            attempts={ws.attempts}
            selectedAttempt={selectedAttempt}
            reviews={ws.reviewsByAttempt[selectedAttempt.id] ?? []}
            onSelectAttempt={setSelectedAttemptId}
            onUpsertReview={ws.upsertReview}
            onLocateParagraph={() => setShowMaterials(true)}
            onStartRevision={(mode) => {
              setWriteMode(mode);
              setAnswerText(
                mode === "revision" ? selectedAttempt.answerText : "",
              );
              setElapsedSec(0);
              setStage("write");
            }}
          />
        )
      )}
    </div>
  );
}
