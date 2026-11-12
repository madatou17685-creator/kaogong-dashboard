import "server-only";

import { cache } from "react";
import type { ShenlunBankProvince, ShenlunBankQuestion } from "@kg/tutorial";
import {
  getShenlunBankManifest,
  getShenlunBankQuestion,
} from "./shenlun-bank.ts";
import type {
  ShenlunEssayQuestionView,
  ShenlunEssayTrainQuestionView,
} from "./shenlun-essay-view.ts";

/**
 * 大作文题的 server → client 投影（M29 / M32）
 *
 * - 先按省过滤 manifest 综合写作题，再加载对应单题视图；
 * - 只带题干、字数、分值、采分点标签与（训练页可选的）给定资料；
 * - 不带 references 的完整范文正文，避免写作前泄露；
 * - /shenlun/essay、/shenlun/essay/train、/shenlun/template 共用。
 */

async function loadEssayEntries(province: ShenlunBankProvince): Promise<{
  entries: ShenlunBankQuestion[];
  error: string | null;
}> {
  const manifest = await getShenlunBankManifest();
  if (manifest.data === null) {
    return { entries: [], error: manifest.error ?? "题库未就绪。" };
  }
  const essayQuestions = manifest.data.questions
    .filter(
      (question) =>
        question.province === province &&
        question.questionType === "综合写作",
    )
    .sort((left, right) => right.year - left.year);
  const results = await Promise.all(
    essayQuestions.map(async (question) => {
      const questionId = question.questionKey.split("/")[1] ?? "";
      const result = await getShenlunBankQuestion(question.paperId, questionId);
      return result.data;
    }),
  );
  return {
    entries: results.filter(
      (entry): entry is ShenlunBankQuestion => entry !== null,
    ),
    error: null,
  };
}

function toBaseView(entry: ShenlunBankQuestion): ShenlunEssayQuestionView {
  return {
    paperId: entry.paperId,
    questionId: entry.question.questionId,
    questionKey: entry.questionKey,
    year: entry.year,
    title: entry.question.title,
    prompt: entry.question.prompt,
    requirements: entry.question.requirements,
    wordLimitLabel: entry.question.wordLimit?.label ?? "字数未标注",
    maxScore: entry.question.maxScore ?? 0,
    pointLabels: entry.question.rubric.points.map((point) => point.label),
  };
}

export const loadShenlunEssayQuestionViews = cache(
  async (
    province: ShenlunBankProvince,
  ): Promise<{
    questions: ShenlunEssayQuestionView[];
    error: string | null;
  }> => {
    const { entries, error } = await loadEssayEntries(province);
    return { questions: entries.map(toBaseView), error };
  },
);

export const loadShenlunEssayTrainQuestionViews = cache(
  async (
    province: ShenlunBankProvince,
  ): Promise<{
    questions: ShenlunEssayTrainQuestionView[];
    error: string | null;
  }> => {
    const { entries, error } = await loadEssayEntries(province);
    return {
      questions: entries.map((entry) => ({
        ...toBaseView(entry),
        materials: entry.materials.map((material) => ({
          materialId: material.materialId,
          ordinal: material.ordinal,
          label: material.label,
          title: material.title,
          paragraphs: material.paragraphs.map((paragraph) => ({
            paragraphId: paragraph.paragraphId,
            text: paragraph.text,
          })),
        })),
      })),
      error,
    };
  },
);
