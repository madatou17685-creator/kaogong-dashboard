import type {
  RawShenlunEssayCriterion,
  RawShenlunReference,
  RawShenlunRubricPoint,
  ShenlunBankProvince,
  ShenlunMaterial,
  ShenlunWordLimit,
} from "@kg/tutorial";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";

export type ShenlunProvinceFilter = "all" | ShenlunBankProvince;

export type ShenlunTrackFilter =
  | "all"
  | "jiangsu-a"
  | "zhejiang-a"
  | "guangdong"
  | "guangdong-shishi"
  | "guangdong-xianzhen";

export interface ShenlunAuditScaffold {
  scope: string;
  object: string;
  questionType: string;
  form: string;
}

export interface ShenlunEssayOutlineScaffold {
  themeType: string;
  title: string;
  thesis: string;
  points: [string, string, string];
  materialBasis: string;
}

export interface ShenlunSmallGroupDraft {
  id: string;
  label: string;
  noteIds: string[];
  draft: string;
}

export interface ShenlunScaffoldData {
  audit?: ShenlunAuditScaffold;
  essayOutline?: ShenlunEssayOutlineScaffold;
  smallGroups?: ShenlunSmallGroupDraft[];
}

export function resolveEffectiveWordLimit(
  wordLimit: ShenlunWordLimit | null,
  isEssay = false,
): ShenlunWordLimit | null {
  if (!wordLimit) {
    return isEssay ? { min: 900, max: 1100, label: "1000字左右" } : null;
  }
  if (wordLimit.max !== null && wordLimit.max > 0) {
    return wordLimit;
  }
  const label = wordLimit.label ?? "";
  const rangeMatch = /(\d+)\s*[—\-～~至]\s*(\d+)\s*字/u.exec(label);
  if (rangeMatch) {
    const low = Number(rangeMatch[1]);
    const high = Number(rangeMatch[2]);
    return {
      min: wordLimit.min ?? low,
      max: Math.max(low, high),
      label: wordLimit.label,
    };
  }
  const approxMatch = /(?:约\s*(\d+)\s*字|(\d+)\s*字左右)/u.exec(label);
  if (approxMatch) {
    const target = Number(approxMatch[1] ?? approxMatch[2]);
    return {
      min: wordLimit.min ?? Math.round(target * 0.9),
      max: Math.round(target * 1.1),
      label: wordLimit.label,
    };
  }
  const maxOnlyMatch = /(?:不超过\s*(\d+)\s*字|(\d+)\s*字以内)/u.exec(label);
  if (maxOnlyMatch) {
    const limit = Number(maxOnlyMatch[1] ?? maxOnlyMatch[2]);
    return {
      min: wordLimit.min,
      max: limit,
      label: wordLimit.label,
    };
  }
  const singleMatch = /(\d+)\s*字/u.exec(label);
  if (singleMatch) {
    const target = Number(singleMatch[1]);
    return {
      min: wordLimit.min ?? Math.round(target * 0.9),
      max: Math.round(target * 1.1),
      label: wordLimit.label,
    };
  }
  if (isEssay) {
    return {
      min: wordLimit.min ?? 900,
      max: 1100,
      label: wordLimit.label || "1000字左右",
    };
  }
  return wordLimit;
}

export interface ShenlunUnifiedQuestionProjection {
  questionKey: string;
  paperId: string;
  paperTitle: string;
  province: ShenlunBankProvince;
  provinceLabel: string;
  year: number;
  questionId: string;
  ordinal: number;
  questionType: string;
  isEssay: boolean;
  isShortReview: boolean;
  title: string;
  prompt: string;
  requirements: readonly string[];
  wordLimit: ShenlunWordLimit | null;
  maxScore: number | null;
  questionHash: string;
  rubricVersion: string;
  reviewMode: "coverage" | "essay";
  questionMaterialIds: readonly string[];
  paperMaterials: readonly ShenlunMaterial[];
  references: readonly RawShenlunReference[];
  points: readonly RawShenlunRubricPoint[];
  essayCriteria: readonly RawShenlunEssayCriterion[];
  answerNote: string | null;
  sourceLabel: string;
  isRecollection: boolean;
  /** 可选：来自 32 份 method-models 的审题与陷阱句透视资产 */
  methodModel: ShenlunMethodModelArtifact | null;
  /** 可选：来自 11 份大作文拆题的范文结构解剖 */
  essayDrill: ShenlunEssayDrill | null;
  /** 同卷前后题导航 */
  neighbors: {
    previousQuestionId: string | null;
    nextQuestionId: string | null;
    index: number;
    total: number;
  };
  /** 同卷全量小题/大作文索引（用于模考答题卡条） */
  paperQuestions?: ReadonlyArray<{
    questionId: string;
    questionKey: string;
    ordinal: number;
    questionType: string;
    isShortReview: boolean;
  }>;
}

import type {
  ShenlunAnnotationTag,
  ShenlunUnifiedErrorCause,
} from "@kg/db";

export const SHENLUN_UNIFIED_ERROR_CAUSES: readonly ShenlunUnifiedErrorCause[] =
  [
    "audit-drift",
    "material-miss",
    "process-as-result",
    "grouping-weak",
    "word-overflow",
    "format-defect",
  ] as const;

export const SHENLUN_ERROR_CAUSE_META: Record<
  ShenlunUnifiedErrorCause,
  { label: string; shortLabel: string; hint: string }
> = {
  "audit-drift": {
    label: "审题偏差",
    shortLabel: "审题偏差",
    hint: "作答对象、材料范围、文体或限定要求抓偏",
  },
  "material-miss": {
    label: "材料漏读",
    shortLabel: "材料漏读",
    hint: "遗漏关键段落或藏在事例背后的隐含采分点",
  },
  "process-as-result": {
    label: "要素混淆",
    shortLabel: "要素混淆",
    hint: "把做法/流程/背景当成效，或把现象当原因",
  },
  "grouping-weak": {
    label: "归并失序",
    shortLabel: "归并失序",
    hint: "分类维度混乱、总括词不准或要点重复堆砌",
  },
  "word-overflow": {
    label: "表达冗余",
    shortLabel: "表达冗余",
    hint: "超字数红线、大白话照抄或语言不够精炼规范",
  },
  "format-defect": {
    label: "格式/结构缺漏",
    shortLabel: "格式结构",
    hint: "公文缺标题/称谓/落款，或大作文论点结构失衡",
  },
};

export const SHENLUN_ANNOTATION_TAGS: readonly ShenlunAnnotationTag[] = [
  "problem",
  "cause",
  "measure",
  "effect",
  "quote",
] as const;

export const SHENLUN_ANNOTATION_TAG_META: Record<
  ShenlunAnnotationTag,
  { label: string; shortcut: string }
> = {
  problem: { label: "问题/短板", shortcut: "1" },
  cause: { label: "原因/背景", shortcut: "2" },
  measure: { label: "做法/对策", shortcut: "3" },
  effect: { label: "成效/意义", shortcut: "4" },
  quote: { label: "观点/金句", shortcut: "5" },
};

export function isShenlunShortReviewTitle(title: string): boolean {
  return /短评|微评论/u.test(title);
}

export function isShenlunBankProvince(
  value: unknown,
): value is ShenlunBankProvince {
  return (
    value === "jiangsu-a" || value === "zhejiang-a" || value === "guangdong"
  );
}

export function isShenlunTrackFilter(
  value: unknown,
): value is ShenlunTrackFilter {
  return (
    value === "all" ||
    value === "jiangsu-a" ||
    value === "zhejiang-a" ||
    value === "guangdong" ||
    value === "guangdong-shishi" ||
    value === "guangdong-xianzhen"
  );
}

export function matchesShenlunTrackFilter(
  item: { province: ShenlunBankProvince; paperId: string },
  filter: ShenlunTrackFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "guangdong-shishi") {
    return item.province === "guangdong" && item.paperId.includes("shishi");
  }
  if (filter === "guangdong-xianzhen") {
    return item.province === "guangdong" && item.paperId.includes("xianzhen");
  }
  return item.province === filter;
}

export function shenlunProvinceShortLabel(
  province: ShenlunBankProvince,
): string {
  if (province === "zhejiang-a") return "浙江 A";
  if (province === "guangdong") return "广东";
  return "江苏 A";
}

export function shenlunPaperShortBadge(
  province: ShenlunBankProvince,
  paperId?: string,
): string {
  if (province === "zhejiang-a") return "浙";
  if (province === "guangdong") {
    if (paperId?.includes("shishi")) return "粤·市";
    if (paperId?.includes("xianzhen")) return "粤·镇";
    return "粤";
  }
  return "苏";
}

export function shenlunPaperProvinceDisplay(
  province: ShenlunBankProvince,
  paperId?: string,
): string {
  if (province === "zhejiang-a") return "浙江 A";
  if (province === "guangdong") {
    if (paperId?.includes("shishi")) return "广东·省市卷";
    if (paperId?.includes("xianzhen")) return "广东·县镇卷";
    return "广东";
  }
  return "江苏 A";
}
