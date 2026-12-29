import "server-only";

import {
  computeShenlunBankQuestionHash,
  resolveShenlunPaperProvenance,
  type ShenlunBankManifest,
} from "@kg/tutorial";
import {
  getShenlunCompactDemo,
  toCompactDemoReference,
} from "@kg/tutorial/shenlun-compact-demos";
import { findShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import { getPrimaryLessonForQuestionType } from "@kg/tutorial/shenlun-curriculum";
import { readShenlunMethodModel } from "@kg/tutorial/shenlun-method-model-io";
import {
  getShenlunBankManifest,
  getShenlunBankNeighbors,
  getShenlunBankPaper,
  getShenlunBankQuestion,
} from "@/lib/shenlun-bank";
import {
  isShenlunShortReviewTitle,
  resolveEffectiveWordLimit,
  shenlunPaperProvinceDisplay,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";

export async function loadShenlunUnifiedQuestion(
  paperId: string,
  questionId: string,
): Promise<{ data: ShenlunUnifiedQuestionProjection | null; error: string | null }> {
  const [entryResult, paperResult, manifestResult] = await Promise.all([
    getShenlunBankQuestion(paperId, questionId),
    getShenlunBankPaper(paperId),
    getShenlunBankManifest(),
  ]);

  if (!entryResult.data || !paperResult.data) {
    return {
      data: null,
      error: entryResult.error ?? paperResult.error ?? "题目不存在或题库未构建",
    };
  }

  const entry = entryResult.data;
  const paper = paperResult.data;
  const q = entry.question;
  const questionKey = entry.questionKey;
  const isEssay =
    q.rubric.reviewMode === "essay" || q.questionType === "综合写作";

  const methodModelResult = readShenlunMethodModel(paperId, questionId);
  const essayDrill = isEssay ? findShenlunEssayDrill(questionKey) : null;
  const neighbors = getShenlunBankNeighbors(paper, q.questionId);
  const provenance = manifestResult.data
    ? resolveShenlunPaperProvenance(manifestResult.data, paperId, entry.province)
    : null;
  const isRecollection = provenance?.sourceKind === "fenbi-recollection";

  const sourceParts = [
    provenance?.displayName ?? entry.source.volume,
    isRecollection ? "回忆版整理" : null,
  ].filter((part): part is string => Boolean(part));

  const isShortReview = isShenlunShortReviewTitle(q.title);
  const primaryLesson = getPrimaryLessonForQuestionType(
    q.questionType,
    isShortReview,
  );
  const matchedLesson = {
    slug: primaryLesson.slug,
    title: primaryLesson.shortTitle,
  };

  return {
    data: {
      questionKey,
      paperId: entry.paperId,
      paperTitle: paper.title,
      province: entry.province,
      provinceLabel: shenlunPaperProvinceDisplay(entry.province, entry.paperId),
      year: entry.year,
      questionId: q.questionId,
      ordinal: q.ordinal,
      questionType: q.questionType,
      isEssay,
      isShortReview,
      title: q.title,
      prompt: q.prompt,
      requirements: q.requirements,
      wordLimit: resolveEffectiveWordLimit(q.wordLimit, isEssay),
      maxScore: q.maxScore,
      questionHash: computeShenlunBankQuestionHash(entry),
      rubricVersion: q.rubric.rubricVersion,
      reviewMode: q.rubric.reviewMode,
      questionMaterialIds: entry.materials.map((m) => m.materialId),
      paperMaterials: paper.materials,
      references: (() => {
        const compactDemo = isEssay ? null : getShenlunCompactDemo(questionKey);
        return compactDemo
          ? [...q.references, toCompactDemoReference(compactDemo)]
          : q.references;
      })(),
      points: q.rubric.points,
      essayCriteria: q.rubric.essayCriteria,
      answerNote: entry.answerNote,
      sourceLabel: sourceParts.join(" · "),
      isRecollection,
      methodModel: methodModelResult.data,
      essayDrill,
      neighbors,
      paperQuestions: manifestResult.data
        ? manifestResult.data.questions
            .filter((mq) => mq.paperId === entry.paperId)
            .sort((a, b) => a.ordinal - b.ordinal)
            .map((mq) => ({
              questionId: mq.questionKey.split("/")[1] ?? "q1",
              questionKey: mq.questionKey,
              ordinal: mq.ordinal,
              questionType: mq.questionType,
              isShortReview: isShenlunShortReviewTitle(mq.title),
              maxScore: mq.maxScore ?? null,
            }))
        : undefined,
      nextQuestionTitles: (() => {
        const keys = methodModelResult.data?.model.nextQuestions ?? [];
        if (!manifestResult.data || keys.length === 0) return undefined;
        const map: Record<string, string> = {};
        for (const k of keys) {
          const found = manifestResult.data.questions.find(
            (mq) => mq.questionKey === k,
          );
          if (found) {
            map[k] = `${found.year} ${shenlunPaperProvinceDisplay(found.province, found.paperId)} · ${found.title}`;
          }
        }
        return map;
      })(),
      matchedLesson,
    },
    error: null,
  };
}

export async function loadShenlunManifest(): Promise<{
  manifest: ShenlunBankManifest | null;
  error: string | null;
}> {
  const res = await getShenlunBankManifest();
  return { manifest: res.data, error: res.error };
}
