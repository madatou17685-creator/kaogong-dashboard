"use client";

import { useMemo } from "react";
import type { ShenlunInputMedium } from "@kg/db";
import type { ShenlunGuidedExampleConfig } from "@kg/tutorial/shenlun-curriculum";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import {
  matchUserHighlightsToModel,
  type HighlightMatchResult,
  type UserMaterialHighlight,
} from "@/lib/shenlun-highlight-match";
import {
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "@/lib/shenlun-small-checks";
import { hasEssayCliche } from "@/lib/shenlun-cliche-rules";
import {
  evaluateGuidedBlindGate,
  evaluateGuidedPassGate,
} from "@/lib/shenlun-guided-pass";
import { analyzeEssayDraftYuanDong } from "@/lib/shenlun-yuandong-engine";

export function useGuidedChecks({
  config,
  data,
  inputMedium,
  draftText,
  charCount,
  gridCells,
  targetMax,
  minPassChars,
  isSmallOverRedLine,
  effectiveSubmittedChars,
  checkedPointsCount,
  totalCheckItems,
  blindAbandonedDate,
  practicedBankCount,
  userHighlights,
  highlightGraded,
  essayTitle,
  essayThesis,
  essayPts,
}: {
  config: ShenlunGuidedExampleConfig;
  data: GuidedExampleData;
  inputMedium: ShenlunInputMedium;
  draftText: string;
  charCount: number;
  gridCells: number;
  targetMax: number;
  minPassChars: number;
  isSmallOverRedLine: boolean;
  effectiveSubmittedChars: number;
  checkedPointsCount: number;
  totalCheckItems: number;
  blindAbandonedDate: string | null;
  practicedBankCount: number;
  userHighlights: readonly UserMaterialHighlight[];
  highlightGraded: boolean;
  essayTitle: string;
  essayThesis: string;
  essayPts: readonly [string, string, string];
}) {
  const passGate = useMemo(
    () =>
      evaluateGuidedPassGate({
        kind: data.kind,
        inputMedium,
        draftText,
        effectiveSubmittedChars,
        minPassChars,
        isSmallOverRedLine,
        checkedCount: checkedPointsCount,
        totalCheckItems,
        points:
          data.kind === "small"
            ? data.points.map((pt) => ({
                label: pt.label,
                anchorQuotes: pt.materialEvidence.map((e) => e.quote),
              }))
            : undefined,
        coverageContext:
          data.kind === "small"
            ? { questionType: data.questionType, prompt: data.prompt }
            : undefined,
        essayKeywords:
          data.kind === "essay"
            ? [
                data.drill.keywords.a,
                data.drill.keywords.b,
                data.drill.keywords.c,
              ].filter((k): k is string => Boolean(k))
            : undefined,
      }),
    [
      checkedPointsCount,
      data,
      draftText,
      effectiveSubmittedChars,
      inputMedium,
      isSmallOverRedLine,
      minPassChars,
      totalCheckItems,
    ],
  );

  const blindGate = useMemo(
    () =>
      evaluateGuidedBlindGate({
        passGate,
        blindAbandonedDate,
        practicedBankCount,
      }),
    [blindAbandonedDate, passGate, practicedBankCount],
  );

  const guidedMaterialCorpus = useMemo(
    () =>
      data.materials
        .flatMap((m) => m.paragraphs.map((p) => p.text))
        .join("\n"),
    [data.materials],
  );

  const gradedResult: HighlightMatchResult | null = useMemo(() => {
    if (data.kind !== "small" || !highlightGraded) return null;
    return matchUserHighlightsToModel(
      [...userHighlights],
      data.materials,
      data.model.candidates,
    );
  }, [data, highlightGraded, userHighlights]);

  const liveChecks = useMemo(() => {
    if (charCount < 12) return [];
    if (data.kind === "small") {
      return runShenlunSmallChecks({
        answerText: draftText,
        gridCells,
        wordLimitMax: data.wordLimit?.max ?? targetMax,
        questionType: data.questionType,
        isShortReview: data.isShortReview,
        prompt: data.prompt,
        requirements: data.requirements,
        checks: data.model.checks,
        materialCorpus: guidedMaterialCorpus,
      });
    }
    return runShenlunEssayChecks({
      answerText: draftText,
      gridCells,
      province: data.drill.province,
      paperId: data.paperId,
      wordLimitMin: data.wordLimit?.min ?? Math.round(targetMax * 0.85),
      wordLimitMax: data.wordLimit?.max ?? targetMax,
      wordLimitLabel: data.wordLimit?.label ?? `${targetMax}字`,
      keywords: data.drill.keywords,
      scope: config.essayFocusSection ?? "full",
      minPassChars,
    });
  }, [
    charCount,
    config.essayFocusSection,
    data,
    draftText,
    gridCells,
    guidedMaterialCorpus,
    minPassChars,
    targetMax,
  ]);

  const essayDiagnosis = useMemo(() => {
    if (data.kind !== "essay" || charCount < 40) return null;
    const kws = [
      data.drill.keywords.a,
      data.drill.keywords.b,
      data.drill.keywords.c,
    ].filter((k): k is string => Boolean(k));
    return analyzeEssayDraftYuanDong({
      answerText: draftText,
      gridCells,
      wordLimit: data.wordLimit,
      keywords: kws,
      genre: data.drill.genre,
      province: data.drill.province,
      paperId: data.paperId,
      scope: config.essayFocusSection ?? "full",
      minPassChars,
    });
  }, [charCount, config.essayFocusSection, data, draftText, gridCells, minPassChars]);

  const essayOutlineLiveCheck = useMemo(() => {
    if (data.kind !== "essay") return null;
    const reqKeywords = [
      data.drill.keywords.a,
      data.drill.keywords.b,
      data.drill.keywords.c,
    ].filter((k): k is string => Boolean(k && k.trim().length > 0));
    const head = `${essayTitle} ${essayThesis}`;
    const covered = reqKeywords.filter(
      (kw) =>
        head.includes(kw) || (kw.length >= 4 && head.includes(kw.slice(0, 2))),
    );
    const missing = reqKeywords.filter((kw) => !covered.includes(kw));
    const full = `${essayTitle} ${essayThesis} ${essayPts.join(" ")}`;
    return {
      covered,
      missing,
      allCovered: reqKeywords.length > 0 && missing.length === 0,
      hasCliche: hasEssayCliche(full),
      filledPts: essayPts.filter((p) => p.trim().length >= 4).length,
      hasInput:
        essayTitle.trim().length >= 3 ||
        essayThesis.trim().length >= 6 ||
        essayPts.some((p) => p.trim().length >= 4),
    };
  }, [data, essayPts, essayThesis, essayTitle]);

  const outlineSummary = useMemo(() => {
    if (data.kind !== "essay") return null;
    const parts: string[] = [];
    if (essayTitle.trim()) parts.push(`标题：${essayTitle.trim()}`);
    if (essayThesis.trim()) parts.push(`总论点：${essayThesis.trim()}`);
    const filled = essayPts.filter((p) => p.trim().length > 0);
    if (filled.length > 0) parts.push(`分论点：${filled.join(" ｜ ")}`);
    return parts.length > 0 ? parts.join("\n") : null;
  }, [data.kind, essayPts, essayThesis, essayTitle]);

  return {
    passGate,
    blindGate,
    canConfirmPass: passGate.canPass && blindGate.canMarkMastered,
    gradedResult,
    liveChecks,
    essayDiagnosis,
    essayOutlineLiveCheck,
    outlineSummary,
  };
}
