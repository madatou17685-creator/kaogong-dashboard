import {
  shenlunPaperProvinceDisplay,
  type ShenlunUnifiedQuestionProjection,
} from "./shenlun2-types.ts";
import type { GuidedExampleData } from "../components/shenlun/learn/shenlun-guided-types.ts";

/**
 * 纯函数：从已下发的 GuidedExampleData 零网络拼装 AI 精批所需的投影结构，
 * 彻底消除 /shenlun/learn/[slug] 页中 guidedUnifiedQuestion 的双份 RSC 序列化。
 * 放在纯 .ts 模块中，便于 Node.js 24 原生 --test 直接覆盖。
 */
export function buildUnifiedQuestionFromGuidedData(
  data: GuidedExampleData,
): ShenlunUnifiedQuestionProjection {
  const isEssay = data.kind === "essay";
  const paperMaterials = data.materials.map((m, idx) => ({
    materialId: m.materialId,
    ordinal: idx + 1,
    label: m.label,
    title: m.title,
    paragraphs: m.paragraphs.map((p) => ({
      paragraphId: p.paragraphId,
      text: p.text,
    })),
  }));
  const references = data.references.map((r) => ({
    referenceId: r.referenceId,
    organization: r.organization ?? r.label,
    answerText: r.answerText,
    sourceName: r.label,
    sourceUrl: null,
    sourceKind: "institution" as const,
    independence: "independent" as const,
    referenceGroup: null,
    reviewed: true as const,
    notes: null,
  }));

  return {
    questionKey: data.questionKey,
    paperId: data.paperId,
    paperTitle: data.paperTitle,
    province: data.province,
    provinceLabel: shenlunPaperProvinceDisplay(data.province, data.paperId),
    year: data.year,
    questionId: data.questionId,
    ordinal: Number(data.questionId.replace(/\D/gu, "")) || 1,
    questionType: isEssay ? "综合写作" : data.questionType,
    isEssay,
    isShortReview: isEssay ? false : data.isShortReview,
    title: data.title,
    prompt: data.prompt,
    requirements: [...data.requirements],
    wordLimit: data.wordLimit,
    maxScore: data.maxScore,
    questionHash: "",
    rubricVersion: "guided-v1",
    reviewMode: isEssay ? "essay" : "coverage",
    questionMaterialIds:
      !isEssay && data.model.audit.expected.scopeMaterialIds.length > 0
        ? [...data.model.audit.expected.scopeMaterialIds]
        : data.materials.map((m) => m.materialId),
    paperMaterials,
    references,
    points: isEssay
      ? []
      : data.points.map((pt) => ({
          pointId: pt.pointId,
          label: pt.label,
          referenceIds: [],
          materialEvidence: pt.materialEvidence.map((ev) => ({
            materialId: ev.materialId ?? "",
            paragraphId: ev.paragraphId,
            quote: ev.quote,
            occurrence: null,
          })),
          note: null,
        })),
    essayCriteria: isEssay
      ? data.essayCriteria.map((c) => ({
          criterionId: c.criterionId,
          label: c.label,
          description: c.description,
          prompts: [],
          referenceIds: [],
        }))
      : [],
    answerNote: null,
    sourceLabel: `${data.year} ${data.provinceDisplay}`,
    isRecollection: false,
    methodModel: null,
    essayDrill: isEssay ? data.drill : null,
    neighbors: {
      previousQuestionId: null,
      nextQuestionId: null,
      index: 1,
      total: 1,
    },
  };
}
