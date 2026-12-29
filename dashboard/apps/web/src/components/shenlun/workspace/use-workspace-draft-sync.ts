"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ShenlunQuestionWorkspaceData } from "@kg/db";
import type {
  ShenlunScaffoldData,
  ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  resolveShenlunWordLimit,
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "@/lib/shenlun-small-checks";
import {
  computePaperPacingPlan,
  computeSingleQuestionBudgetMin,
} from "@/lib/shenlun-pacing";

export function useWorkspaceDraftSync({
  question,
  initialData,
  initialTargetMin,
  inExamMode,
  stage,
  writeMode,
  attempts,
  reviewsByAttempt,
  deferredAnswerText,
  deferredGridCells,
  syncEssayWork,
  syncSmallWork,
}: {
  question: ShenlunUnifiedQuestionProjection;
  initialData: ShenlunQuestionWorkspaceData;
  initialTargetMin: number | null;
  inExamMode: boolean;
  stage: "write" | "review";
  writeMode: "initial" | "revision" | "retest";
  attempts: ShenlunQuestionWorkspaceData["attempts"];
  reviewsByAttempt: ShenlunQuestionWorkspaceData["reviewsByAttempt"];
  deferredAnswerText: string;
  deferredGridCells: number;
  syncEssayWork: (input: { slotsJson?: string }) => Promise<void> | void;
  syncSmallWork: (input: {
    auditJson?: string;
    bucketsJson?: string;
  }) => Promise<void> | void;
}) {
  const initialEssaySlotsJson = initialData.essayWork?.slotsJson ?? null;
  const initialSmallAuditJson = initialData.smallWork?.auditJson ?? null;
  const initialSmallBucketsJson = initialData.smallWork?.bucketsJson ?? null;
  const studioSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (studioSyncTimerRef.current !== null) {
        window.clearTimeout(studioSyncTimerRef.current);
      }
    };
  }, []);

  const resolvedWordLimit = useMemo(
    () =>
      resolveShenlunWordLimit(question.wordLimit, {
        isEssay: question.isEssay,
        province: question.province,
        paperId: question.paperId,
      }),
    [question.isEssay, question.paperId, question.province, question.wordLimit],
  );
  const wordLimitCapacity = resolvedWordLimit.max ?? 1200;

  const pinnedWeakLabels = useMemo(() => {
    if (stage !== "write" || writeMode !== "revision" || !attempts[0]) {
      return [];
    }
    const latestReviews = reviewsByAttempt[attempts[0].id] ?? [];
    const weakIds = new Set(
      latestReviews
        .filter(
          (r) =>
            r.status === "missed" ||
            r.status === "partial" ||
            r.status === "needs-work",
        )
        .map((r) => r.itemId),
    );
    if (weakIds.size === 0) return [];
    if (question.isEssay) {
      return question.essayCriteria
        .filter((c) => weakIds.has(c.criterionId))
        .map((c) => c.label);
    }
    return question.points
      .filter((p) => weakIds.has(p.pointId))
      .map((p) => p.label);
  }, [
    attempts,
    question.essayCriteria,
    question.isEssay,
    question.points,
    reviewsByAttempt,
    stage,
    writeMode,
  ]);

  const allEvidenceParagraphIds = useMemo(
    () =>
      question.points.flatMap((p) =>
        p.materialEvidence.map((e) => e.paragraphId),
      ),
    [question.points],
  );

  const hidePreSubmitEssayHints = inExamMode || attempts.length === 0;

  const materialCorpus = useMemo(() => {
    const idSet = new Set(question.questionMaterialIds);
    const scoped =
      idSet.size > 0
        ? question.paperMaterials.filter((m) => idSet.has(m.materialId))
        : question.paperMaterials;
    const source = scoped.length > 0 ? scoped : question.paperMaterials;
    return source
      .flatMap((m) => m.paragraphs.map((p) => p.text))
      .join("\n");
  }, [question.paperMaterials, question.questionMaterialIds]);

  const liveChecks = useMemo(() => {
    if (inExamMode) return undefined;
    if (question.isEssay) {
      const rawKws = question.essayDrill?.keywords ?? null;
      const filterPromptKw = (kw?: string) => {
        if (!kw) return undefined;
        if (!hidePreSubmitEssayHints) return kw;
        const clean = kw.replace(/（.*?）|\(.*?\)/gu, "").trim();
        const inPrompt = clean
          .split(/[/／、|]/u)
          .some((v) => v.trim().length > 0 && question.prompt.includes(v.trim()));
        return inPrompt ? kw : undefined;
      };
      const safeKeywords = rawKws
        ? {
            a: filterPromptKw(rawKws.a) ?? "",
            b: filterPromptKw(rawKws.b),
            c: filterPromptKw(rawKws.c),
          }
        : null;
      return runShenlunEssayChecks({
        answerText: deferredAnswerText,
        gridCells: deferredGridCells,
        province: question.province,
        paperId: question.paperId,
        wordLimitMin: question.wordLimit?.min ?? null,
        wordLimitMax: question.wordLimit?.max ?? null,
        wordLimitLabel: question.wordLimit?.label ?? null,
        keywords: safeKeywords,
      });
    }
    return runShenlunSmallChecks({
      answerText: deferredAnswerText,
      gridCells: deferredGridCells,
      wordLimitMax: question.wordLimit?.max ?? null,
      wordLimitLabel: question.wordLimit?.label ?? null,
      questionType: question.questionType,
      isShortReview: question.isShortReview,
      prompt: question.prompt,
      requirements: question.requirements,
      checks: question.methodModel?.model.checks ?? null,
      materialCorpus,
    });
  }, [
    deferredAnswerText,
    deferredGridCells,
    hidePreSubmitEssayHints,
    inExamMode,
    materialCorpus,
    question.essayDrill,
    question.isEssay,
    question.isShortReview,
    question.methodModel,
    question.paperId,
    question.prompt,
    question.province,
    question.questionType,
    question.requirements,
    question.wordLimit?.label,
    question.wordLimit?.max,
    question.wordLimit?.min,
  ]);

  const scheduleStudioSync = useCallback(
    (next: ShenlunScaffoldData) => {
      if (studioSyncTimerRef.current !== null) {
        window.clearTimeout(studioSyncTimerRef.current);
      }
      studioSyncTimerRef.current = window.setTimeout(() => {
        if (question.isEssay && next.essayOutline) {
          let prevSlots: Record<string, unknown> = {};
          if (initialEssaySlotsJson) {
            try {
              prevSlots = JSON.parse(initialEssaySlotsJson) as Record<
                string,
                unknown
              >;
            } catch {
              // ignore
            }
          }
          const eo = next.essayOutline;
          void syncEssayWork({
            slotsJson: JSON.stringify({
              ...prevSlots,
              title: eo.title,
              thesis: eo.thesis,
              point1: eo.points[0] ?? "",
              point2: eo.points[1] ?? "",
              point3: eo.points[2] ?? "",
              point4: eo.points[3] ?? "",
              pointCount: eo.points.length >= 4 ? 4 : 3,
            }),
          });
        } else if (!question.isEssay) {
          let prevAudit: Record<string, unknown> = {};
          let prevBuckets: Record<string, unknown> = {};
          try {
            if (initialSmallAuditJson) {
              prevAudit = JSON.parse(initialSmallAuditJson) as Record<
                string,
                unknown
              >;
            }
          } catch {
            // ignore
          }
          try {
            if (initialSmallBucketsJson) {
              prevBuckets = JSON.parse(initialSmallBucketsJson) as Record<
                string,
                unknown
              >;
            }
          } catch {
            // ignore
          }
          const auditJson = next.audit
            ? JSON.stringify({
                ...prevAudit,
                general: {
                  verb: next.audit.questionType,
                  object: next.audit.object,
                  scope: next.audit.scope,
                  form: next.audit.form,
                },
              })
            : undefined;
          const bucketsJson = next.smallGroups
            ? JSON.stringify({
                format: question.isShortReview
                  ? "short-review"
                  : question.questionType === "公文写作"
                    ? "official-doc"
                    : "bullets",
                ...prevBuckets,
                groups: next.smallGroups,
              })
            : undefined;
          if (auditJson !== undefined || bucketsJson !== undefined) {
            void syncSmallWork({ auditJson, bucketsJson });
          }
        }
      }, 900);
    },
    [
      initialEssaySlotsJson,
      initialSmallAuditJson,
      initialSmallBucketsJson,
      question.isEssay,
      question.isShortReview,
      question.questionType,
      syncEssayWork,
      syncSmallWork,
    ],
  );

  const singleBudgetMin = useMemo(
    () =>
      computeSingleQuestionBudgetMin({
        isEssay: question.isEssay,
        isShortReview: question.isShortReview,
        questionType: question.questionType,
        maxScore: question.maxScore,
        targetMinOverride: initialTargetMin,
      }),
    [
      initialTargetMin,
      question.isEssay,
      question.isShortReview,
      question.maxScore,
      question.questionType,
    ],
  );

  return {
    resolvedWordLimit,
    wordLimitCapacity,
    pinnedWeakLabels,
    allEvidenceParagraphIds,
    hidePreSubmitEssayHints,
    materialCorpus,
    liveChecks,
    scheduleStudioSync,
    singleBudgetMin,
  };
}

export function computeWorkspacePacing(
  paperQuestions: ShenlunUnifiedQuestionProjection["paperQuestions"],
  examDurationMin: number,
) {
  return computePaperPacingPlan(
    (paperQuestions ?? []).map((pq) => ({
      questionId: pq.questionId,
      ordinal: pq.ordinal,
      questionType: pq.questionType,
      isShortReview: pq.isShortReview,
      maxScore: pq.maxScore ?? null,
    })),
    examDurationMin,
  );
}
