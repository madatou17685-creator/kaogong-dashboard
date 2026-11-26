import crypto from "node:crypto";

export type ShenlunAttemptMode = "draft" | "initial" | "revision" | "retest";
export type ShenlunInputMedium = "keyboard" | "paper";
export type ShenlunReviewItemKind = "point" | "essay_criterion";
export type ShenlunReviewStatus =
  | "covered"
  | "partial"
  | "missed"
  | "strong"
  | "adequate"
  | "needs-work";

export const SHENLUN_UNIFIED_ERROR_CAUSES = [
  "audit-drift",
  "material-miss",
  "process-as-result",
  "grouping-weak",
  "word-overflow",
  "format-defect",
] as const;

export type ShenlunUnifiedErrorCause =
  (typeof SHENLUN_UNIFIED_ERROR_CAUSES)[number];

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

export const SHENLUN_ANNOTATION_TAGS = [
  "problem",
  "cause",
  "measure",
  "effect",
  "quote",
] as const;

export type ShenlunAnnotationTag = (typeof SHENLUN_ANNOTATION_TAGS)[number];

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

export const ERROR_CAUSE_SET = new Set<string>(SHENLUN_UNIFIED_ERROR_CAUSES);
export const ANNOTATION_TAG_SET = new Set<string>(SHENLUN_ANNOTATION_TAGS);
export const REVIEW_STATUS_SET = new Set<string>([
  "covered",
  "partial",
  "missed",
  "strong",
  "adequate",
  "needs-work",
]);

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}
