import "server-only";

import { cache } from "react";
import type { ShenlunMaterial } from "@kg/tutorial";
import {
  computeShenlunBankQuestionHash,
  type ShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank";
import {
  readShenlunBankPaper,
  readShenlunBankQuestion,
} from "@kg/tutorial/shenlun-bank-io";
import {
  validateShenlunMethodModel,
  type ShenlunMethodModel,
} from "@kg/tutorial/shenlun-method-model";
import { readShenlunMethodModelForQuestion } from "@kg/tutorial/shenlun-method-model-io";
import { getShenlunBankManifest } from "./shenlun-bank.ts";
import { formatShenlunWorkbenchQuestionLabel } from "./shenlun-workbench-catalog.ts";

type ShenlunEvidence =
  ShenlunBankQuestion["question"]["rubric"]["points"][number]["materialEvidence"][number];

function normalizedLength(value: string): number {
  return value.replace(/\s+/gu, "").length;
}

/**
 * 小题方法工作台 · 服务端投影（M63）
 *
 * 把题库单题、卷材料、参考答案与方法模型合成一份客户端可渲染的数据。
 * 模型与题库版本不一致时返回中文错误，不拿旧模型硬教。
 */

export interface ShenlunWorkbenchEvidence {
  materialId: string;
  materialLabel: string;
  paragraphId: string;
  paragraphIndex: number;
  quote: string;
}

export interface ShenlunWorkbenchPoint {
  pointId: string;
  label: string;
  note: string | null;
  evidence: ShenlunWorkbenchEvidence[];
}

export interface ShenlunWorkbenchReference {
  referenceId: string;
  label: string;
  organization: string;
  answerText: string;
  wordCount: number;
  sourceName: string;
}

export interface ShenlunWorkbenchQuestion {
  questionKey: string;
  paperId: string;
  paperTitle: string;
  year: number;
  questionId: string;
  ordinal: number;
  questionType: string;
  title: string;
  prompt: string;
  requirements: string[];
  wordLimit: { min: number | null; max: number | null; label: string } | null;
  maxScore: number | null;
  materials: ShenlunMaterial[];
  references: ShenlunWorkbenchReference[];
  points: ShenlunWorkbenchPoint[];
  rubricVersion: string;
  answerNote: string | null;
  source: {
    volume: string;
    sourceQuestionLabel: string;
    answerOrigin: "fenbi" | "public-analysis";
    answerOriginNote: string | null;
  };
  rightsNote: string;
}

export interface ShenlunWorkbenchNextQuestionLink {
  questionKey: string;
  label: string;
  href: string;
}

export interface ShenlunWorkbenchProjection {
  question: ShenlunWorkbenchQuestion;
  model: ShenlunMethodModel;
  methodVersion: string;
  methodBuiltAt: string;
  questionHash: string;
  rubricVersion: string;
  /** 模型登记的同类题；已 join 题库标题，客户端不再显示裸 questionKey */
  nextQuestionLinks: ShenlunWorkbenchNextQuestionLink[];
}

export interface ShenlunWorkbenchPageData {
  projection: ShenlunWorkbenchProjection | null;
  error: string | null;
}

function evidenceLabel(
  evidence: ShenlunEvidence,
  materials: readonly ShenlunMaterial[],
): ShenlunWorkbenchEvidence {
  const material = materials.find(
    (entry) => entry.materialId === evidence.materialId,
  );
  const paragraphIndex =
    material?.paragraphs.findIndex(
      (paragraph) => paragraph.paragraphId === evidence.paragraphId,
    ) ?? -1;
  return {
    materialId: evidence.materialId,
    materialLabel: material?.label ?? evidence.materialId,
    paragraphId: evidence.paragraphId,
    paragraphIndex: paragraphIndex >= 0 ? paragraphIndex + 1 : 0,
    quote: evidence.quote,
  };
}

function referenceLabel(
  organization: string,
  index: number,
): string {
  if (organization.includes("小马哥")) return "小马哥版";
  if (organization.includes("白鹭")) return "白鹭版";
  if (organization.includes("粉笔")) return "粉笔参考答案";
  return `参考答案 ${index + 1}`;
}

function buildProjection(
  question: ShenlunBankQuestion,
  paperTitle: string,
  paperYear: number,
  model: ShenlunMethodModel,
  methodBuiltAt: string,
  nextQuestionLinks: ShenlunWorkbenchNextQuestionLink[],
): ShenlunWorkbenchProjection {
  const materials = question.materials;
  const points = question.question.rubric.points.map((point) => ({
    pointId: point.pointId,
    label: point.label,
    note: point.note,
    evidence: point.materialEvidence.map((evidence) =>
      evidenceLabel(evidence, materials),
    ),
  }));
  const references = question.question.references.map((reference, index) => ({
    referenceId: reference.referenceId,
    label: referenceLabel(reference.organization, index),
    organization: reference.organization,
    answerText: reference.answerText,
    wordCount: normalizedLength(reference.answerText),
    sourceName: reference.sourceName,
  }));

  return {
    question: {
      questionKey: question.questionKey,
      paperId: question.paperId,
      paperTitle,
      year: paperYear,
      questionId: question.question.questionId,
      ordinal: question.question.ordinal,
      questionType: question.question.questionType,
      title: question.question.title,
      prompt: question.question.prompt,
      requirements: question.question.requirements,
      wordLimit: question.question.wordLimit,
      maxScore: question.question.maxScore,
      materials,
      references,
      points,
      rubricVersion: question.question.rubric.rubricVersion,
      answerNote: question.answerNote,
      source: question.source,
      rightsNote: question.rightsNote,
    },
    model,
    methodVersion: model.methodVersion,
    methodBuiltAt,
    questionHash: computeShenlunBankQuestionHash(question),
    rubricVersion: question.question.rubric.rubricVersion,
    nextQuestionLinks,
  };
}

export const getShenlunWorkbenchPageData = cache(
  async (
    paperId: string,
    questionId: string,
  ): Promise<ShenlunWorkbenchPageData> => {
    const [questionResult, paperResult] = await Promise.all([
      readShenlunBankQuestion(paperId, questionId),
      readShenlunBankPaper(paperId),
    ]);
    if (questionResult.data === null) {
      return { projection: null, error: questionResult.error };
    }
    if (paperResult.data === null) {
      return { projection: null, error: paperResult.error };
    }

    const modelResult = readShenlunMethodModelForQuestion(
      questionResult.data.questionKey,
    );
    if (modelResult.data === null) {
      return { projection: null, error: modelResult.error };
    }

    const currentHash = computeShenlunBankQuestionHash(questionResult.data);
    if (modelResult.data.questionHash !== currentHash) {
      return {
        projection: null,
        error:
          "方法模型与当前题库版本不一致，旧模型已停用。请先运行 npm run shenlun:method:build，再刷新本页。",
      };
    }

    const validation = validateShenlunMethodModel(modelResult.data.model, {
      question: questionResult.data,
      paper: paperResult.data,
    });
    if (!validation.ok || validation.model === null) {
      return {
        projection: null,
        error: `方法模型校验失败：${validation.errors.join("；")}`,
      };
    }

    const bankManifest = await getShenlunBankManifest();
    const questionsByKey = new Map(
      (bankManifest.data?.questions ?? []).map((entry) => [
        entry.questionKey,
        entry,
      ]),
    );
    const nextQuestionLinks = validation.model.nextQuestions.map((questionKey) => {
      const entry = questionsByKey.get(questionKey);
      return {
        questionKey,
        label: entry
          ? formatShenlunWorkbenchQuestionLabel({
              year: entry.year,
              province: entry.province,
              ordinal: entry.ordinal,
              questionType: entry.questionType,
            })
          : questionKey,
        href: `/shenlun/q/${questionKey}`,
      };
    });

    return {
      projection: buildProjection(
        questionResult.data,
        paperResult.data.title,
        paperResult.data.year,
        validation.model,
        modelResult.data.builtAt,
        nextQuestionLinks,
      ),
      error: null,
    };
  },
);
