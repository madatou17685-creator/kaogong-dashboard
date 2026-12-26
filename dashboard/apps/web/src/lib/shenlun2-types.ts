import type {
  RawShenlunEssayCriterion,
  RawShenlunReference,
  RawShenlunRubricPoint,
  ShenlunBankManifest,
  ShenlunBankProvince,
  ShenlunMaterial,
  ShenlunWordLimit,
} from "@kg/tutorial";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunMethodModelArtifact } from "@kg/tutorial/shenlun-method-model";
import type { YuanDongPolishStyle } from "./shenlun-yuandong-engine.ts";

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
  points: [string, string, string] | [string, string, string, string];
  materialBasis: string;
  genre?: "议论文" | "策论文" | "政论文";
  structureMode?: "yd-5" | "yd-6" | "bl-two-point" | "bl-vertical";
  polishStyle?: YuanDongPolishStyle;
  openingCue?: string;
  theoryIds?: string[];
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
  matchedProblemIds?: string[];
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
  /** 可选：来自 44 份 method-models 的审题与陷阱句透视资产 */
  methodModel: ShenlunMethodModelArtifact | null;
  /** 可选：来自 17 份大作文拆题的范文结构解剖 */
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
    maxScore?: number | null;
  }>;
  /** 迁移推荐题标题映射（用于DiagnosisPanel可读标题显示） */
  nextQuestionTitles?: Readonly<Record<string, string>>;
  /** 服务端匹配的主方法课入口（避免客户端打包全本课纲） */
  matchedLesson?: { slug: string; title: string } | null;
}

export {
  SHENLUN_UNIFIED_ERROR_CAUSES,
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_ANNOTATION_TAGS,
  SHENLUN_ANNOTATION_TAG_META,
  getShenlunErrorCausesForScope,
  type ShenlunAnnotationTag,
  type ShenlunErrorCauseScope,
  type ShenlunUnifiedErrorCause,
} from "@kg/db/shenlun-constants";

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

export function inferShenlunProvince(paperId: string): ShenlunBankProvince {
  if (paperId.startsWith("zhejiang")) return "zhejiang-a";
  if (paperId.startsWith("guangdong")) return "guangdong";
  return "jiangsu-a";
}

export function buildShenlunExpectedItemCounts(
  manifest: Pick<ShenlunBankManifest, "questions">,
): Record<string, number> {
  const expectedItemCounts: Record<string, number> = {};
  for (const q of manifest.questions) {
    expectedItemCounts[q.questionKey] =
      q.questionType === "综合写作"
        ? Math.max(5, q.criterionIds.length)
        : q.pointIds.length;
  }
  return expectedItemCounts;
}

export function formatShenlunDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  if (safe < 60) return `${safe}秒`;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return m > 0 ? `${h}小时${m}分` : `${h}小时`;
  }
  return s > 0 ? `${m}分${s}秒` : `${m}分`;
}
