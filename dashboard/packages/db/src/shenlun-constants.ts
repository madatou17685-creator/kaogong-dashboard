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
  "thesis-drift",
  "hollow-argument",
  "logic-overlap",
  "material-copy",
  "word-shortfall",
  "tone-mismatch",
] as const;

export type ShenlunUnifiedErrorCause =
  (typeof SHENLUN_UNIFIED_ERROR_CAUSES)[number];

export type ShenlunErrorCauseScope = "small" | "essay" | "both";

export const SHENLUN_ERROR_CAUSE_META: Record<
  ShenlunUnifiedErrorCause,
  {
    label: string;
    shortLabel: string;
    hint: string;
    scope: ShenlunErrorCauseScope;
  }
> = {
  "audit-drift": {
    label: "审题偏差",
    shortLabel: "审题偏差",
    hint: "作答对象、材料范围、文体或限定要求抓偏",
    scope: "both",
  },
  "material-miss": {
    label: "材料漏读",
    shortLabel: "材料漏读",
    hint: "遗漏关键段落或藏在事例背后的隐含采分点",
    scope: "small",
  },
  "process-as-result": {
    label: "要素混淆",
    shortLabel: "要素混淆",
    hint: "把做法/流程/背景当成效，或把现象当原因",
    scope: "small",
  },
  "grouping-weak": {
    label: "归并失序",
    shortLabel: "归并失序",
    hint: "分类维度混乱、总括词不准或要点重复堆砌",
    scope: "small",
  },
  "word-overflow": {
    label: "表达冗余/超字",
    shortLabel: "表达冗余",
    hint: "超字数红线、大白话照抄或语言不够精炼规范",
    scope: "both",
  },
  "format-defect": {
    label: "格式/结构缺漏",
    shortLabel: "格式结构",
    hint: "公文缺标题/称谓/落款，或局部公文误加头尾、段落失衡",
    scope: "both",
  },
  "thesis-drift": {
    label: "立意偏差",
    shortLabel: "立意偏差",
    hint: "总论点偏离题干核心关系、双主题漏一端或开篇无明确观点",
    scope: "essay",
  },
  "hollow-argument": {
    label: "论证空泛",
    shortLabel: "论证空泛",
    hint: "以例代议、口号排比堆砌、通篇纯对策罗列或缺少因果机理剖析",
    scope: "essay",
  },
  "logic-overlap": {
    label: "分论点交叉",
    shortLabel: "论点交叉",
    hint: "分论点维度重叠、层级错位、与总论点断层或段尾未回扣",
    scope: "essay",
  },
  "material-copy": {
    label: "过度照抄材料",
    shortLabel: "照抄材料",
    hint: "大段照搬给定资料原句或流水账复述，缺少概括转化与拓展",
    scope: "both",
  },
  "word-shortfall": {
    label: "字数不足",
    shortLabel: "字数不足",
    hint: "正文明显低于下限（如 1000 字题少于 800 字），触发硬扣分或降档",
    scope: "essay",
  },
  "tone-mismatch": {
    label: "文体/语境失当",
    shortLabel: "文体失当",
    hint: "身份口吻不符、短评写成普通概括，或公文/策论/议论文体错位",
    scope: "both",
  },
};

export function getShenlunErrorCausesForScope(
  isEssay: boolean,
): readonly ShenlunUnifiedErrorCause[] {
  const target: ShenlunErrorCauseScope = isEssay ? "essay" : "small";
  return SHENLUN_UNIFIED_ERROR_CAUSES.filter((cause) => {
    const scope = SHENLUN_ERROR_CAUSE_META[cause].scope;
    return scope === "both" || scope === target;
  });
}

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
