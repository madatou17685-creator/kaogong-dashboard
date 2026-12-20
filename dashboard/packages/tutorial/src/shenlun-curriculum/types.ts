import type {
  MethodCalloutBlock,
  MethodCompareBlock,
  MethodDraftDiffBlock,
  MethodEssayAnatomyBlock,
  MethodGongwenMatrixBlock,
  MethodMaterialAnatomyBlock,
  MethodProseBlock,
  MethodRuleCardsBlock,
  MethodStepsBlock,
  MethodTableBlock,
  ShenlunCheatsheetTab,
  ShenlunMethodErrorCause,
} from "../shenlun-method/types.ts";

export type ShenlunTrackId =
  | "foundation"
  | "summary"
  | "countermeasure"
  | "analysis"
  | "gongwen"
  | "essay"
  | "exam";

export type ShenlunExamBlueprint =
  | "guokao"
  | "jiangsu-a"
  | "zhejiang-a"
  | "guangdong";

export type ShenlunDrillTabKey =
  | "audit-speed"
  | "point-hunt"
  | "compress"
  | "gongwen-format"
  | "essay-outline"
  | "bad-essay";

export interface ShenlunTrack {
  id: ShenlunTrackId;
  ordinal: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  practiceTypeFilter:
    | "all"
    | "归纳概括"
    | "提出对策"
    | "综合分析"
    | "公文写作"
    | "浙江短评"
    | "综合写作";
  drillTab: ShenlunDrillTabKey;
  cheatsheetTabId: ShenlunCheatsheetTab["id"];
}

/** 30 秒题型识别卡（与行测 TriggerCard 对齐） */
export interface ShenlunTriggerCard {
  summary: string;
  signals: readonly string[];
  redLines: readonly string[];
}

export type ShenlunTeachBlock =
  | MethodProseBlock
  | MethodRuleCardsBlock
  | MethodStepsBlock
  | MethodCompareBlock
  | MethodTableBlock
  | MethodCalloutBlock
  | MethodMaterialAnatomyBlock
  | MethodDraftDiffBlock
  | MethodGongwenMatrixBlock
  | MethodEssayAnatomyBlock;

export type ShenlunEssayFocusSection =
  | "thesis"
  | "opening"
  | "subpoints"
  | "argument"
  | "ending"
  | "revision";

/**
 * Tab 2「2 · 例题带练」配置：
 * 每讲绑定 1 道最具代表性的完整真题（依托 44 份小题句级透视模型或 17 份大作文拆题模型）
 */
export interface ShenlunGuidedExampleConfig {
  /** 完整真题唯一 key（如 "jiangsu-a-2026/q1"） */
  questionKey: string;
  kind: "small" | "essay";
  /** 本讲带练要重点观察的动作提示 */
  focusNote: string;
  /** 第 4 步「轮到你亲手写」标题 */
  writeTaskTitle: string;
  /** 第 4 步具体写作指引 */
  writeTaskPrompt: string;
  /** 建议目标字数上限 */
  writeTargetChars: number;
  /** 写作区占位提示 */
  writePlaceholder: string;
  /** 大作文 6 讲专用：聚焦示范与对照的核心段落 */
  essayFocusSection?: ShenlunEssayFocusSection;
  /** 第 21 讲病文诊改专用：待升格的典型病段 */
  flawedDraftForRevision?: string;
}

export type ShenlunCurriculumErrorCause =
  | ShenlunMethodErrorCause
  | "thesis-drift"
  | "hollow-argument"
  | "logic-overlap"
  | "material-copy"
  | "word-shortfall"
  | "tone-mismatch";

export interface ShenlunLesson {
  slug: string;
  order: number;
  code: string;
  trackId: ShenlunTrackId;
  title: string;
  shortTitle: string;
  subtitle: string;
  durationMin: number;
  mantra: string;
  triggerCard: ShenlunTriggerCard;
  /** Tab 1「1 · 学方法」：3–5 分钟纯方法干货积木 */
  teachBlocks: readonly ShenlunTeachBlock[];
  /** Tab 2「2 · 例题带练」：1 道真实完整真题左右双栏 4 步手把手带写 */
  guidedExample: ShenlunGuidedExampleConfig;
  /** Tab 3「3 · 真题实战」：其余 2–4 道同题型真题（与 Tab 2 主例题完全错开） */
  practiceKeys: readonly string[];
  practiceCta?: {
    label: string;
    href: string;
    note: string;
  };
  linkedArsenalIds: readonly string[];
  cheatsheetTabId: ShenlunCheatsheetTab["id"];
  /** 哪些考区属于高频必考（其余在对应蓝图下轻标「拓展」） */
  highFreqFor: readonly ShenlunExamBlueprint[];
  errorCauses: readonly ShenlunCurriculumErrorCause[];
  /** 页底低调出处说明 */
  sourceNote: string;
}
