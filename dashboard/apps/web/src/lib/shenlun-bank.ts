import "server-only";

import { cache } from "react";
import {
  computeShenlunBankQuestionHash,
  type RawShenlunPracticeBlock,
  type RawShenlunReference,
  type RawShenlunRubricPoint,
  type ShenlunBankManifest,
  type ShenlunBankPaper,
  type ShenlunBankQuestion,
} from "@kg/tutorial";
import {
  readShenlunBankManifest,
  readShenlunBankPaper,
  readShenlunBankPaperQuestions,
  readShenlunBankQuestion,
  type ShenlunBankReadResult,
} from "@kg/tutorial/shenlun-bank-io";

export { SHENLUN_BANK_BUILD_COMMAND } from "./shenlun-bank-command.ts";

/**
 * 申论题库读取（M22.2，server-only）
 *
 * - 只读 `content/shenlun/bank/**`，不写库、不请求粉笔；
 * - 任何缺失/损坏都返回中文错误，页面渲染空态 + 构建命令；
 * - `./shenlun-bank-io` 含 node:fs，禁止从 client 组件引用。
 */

export const getShenlunBankManifest = cache(
  async (): Promise<ShenlunBankReadResult<ShenlunBankManifest>> =>
    readShenlunBankManifest(),
);

export const getShenlunBankPaper = cache(
  async (paperId: string): Promise<ShenlunBankReadResult<ShenlunBankPaper>> =>
    readShenlunBankPaper(paperId),
);

export const getShenlunBankQuestion = cache(
  async (
    paperId: string,
    questionId: string,
  ): Promise<ShenlunBankReadResult<ShenlunBankQuestion>> =>
    readShenlunBankQuestion(paperId, questionId),
);

export const getShenlunBankPaperQuestions = cache(
  async (paperId: string): Promise<ShenlunBankReadResult<ShenlunBankQuestion[]>> =>
    readShenlunBankPaperQuestions(paperId),
);

/** 合成作答卡需要的播放结构；pageId 为空，由外层材料栏负责锚点 */
export function buildShenlunBankPracticeBlock(
  entry: ShenlunBankQuestion,
  paper: ShenlunBankPaper,
): RawShenlunPracticeBlock {
  const question = entry.question;
  return {
    id: `shenlun-bank-${entry.paperId}-${question.questionId}`,
    type: "shenlun-practice",
    paperId: entry.paperId,
    paperTitle: paper.title,
    questionId: question.questionId,
    ordinal: question.ordinal,
    questionType: question.questionType,
    sourceQuestionType: question.sourceQuestionType,
    title: question.title,
    prompt: question.prompt,
    requirements: question.requirements,
    wordLimit: question.wordLimit,
    maxScore: question.maxScore,
    questionHash: computeShenlunBankQuestionHash(entry),
    materials: entry.materials.map((material) => ({
      materialId: material.materialId,
      ordinal: material.ordinal,
      label: material.label,
      title: material.title,
      pageId: "",
      paragraphs: material.paragraphs,
    })),
    materialIndex: paper.materials.map((material) => ({
      materialId: material.materialId,
      ordinal: material.ordinal,
      label: material.label,
      pageId: "",
    })),
    references: question.references.map(
      (reference): RawShenlunReference => ({
        referenceId: reference.referenceId,
        organization: reference.organization,
        answerText: reference.answerText,
        sourceName: reference.sourceName,
        sourceUrl: reference.sourceUrl,
        sourceKind: reference.sourceKind,
        independence: reference.independence,
        referenceGroup: reference.referenceGroup,
        reviewed: reference.reviewed,
        notes: reference.notes,
      }),
    ),
    rubric: {
      rubricVersion: question.rubric.rubricVersion,
      reviewMode: question.rubric.reviewMode,
      points: question.rubric.points.map(
        (point): RawShenlunRubricPoint => ({
          pointId: point.pointId,
          label: point.label,
          materialEvidence: point.materialEvidence.map((evidence) => ({
            materialId: evidence.materialId,
            paragraphId: evidence.paragraphId,
            quote: evidence.quote,
            occurrence: evidence.occurrence,
          })),
          referenceIds: point.referenceIds,
          note: point.note,
        }),
      ),
      essayCriteria: question.rubric.essayCriteria.map((criterion) => ({
        criterionId: criterion.criterionId,
        label: criterion.label,
        description: criterion.description,
        prompts: criterion.prompts,
        referenceIds: criterion.referenceIds,
      })),
    },
  };
}

export interface ShenlunBankNeighbors {
  previousQuestionId: string | null;
  nextQuestionId: string | null;
  index: number;
  total: number;
}

/** 按卷题序取上一题/下一题；跨卷不跳 */
export function getShenlunBankNeighbors(
  paper: ShenlunBankPaper,
  questionId: string,
): ShenlunBankNeighbors {
  const ids = paper.questionKeys.map((key) => key.split("/")[1] ?? "");
  const index = ids.indexOf(questionId);
  return {
    previousQuestionId: index > 0 ? (ids[index - 1] ?? null) : null,
    nextQuestionId:
      index >= 0 && index < ids.length - 1 ? (ids[index + 1] ?? null) : null,
    index: index >= 0 ? index + 1 : 0,
    total: ids.length,
  };
}
