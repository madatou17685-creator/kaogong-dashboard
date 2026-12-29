import type { GongwenFormatTierId } from "../shenlun-gongwen-specimens.ts";

export type ShenlunMethodErrorCause =
  | "audit-drift"
  | "material-miss"
  | "process-as-result"
  | "grouping-weak"
  | "word-overflow"
  | "format-defect";

export interface MethodRuleItem {
  label: string;
  title: string;
  detail: string;
  example?: string;
}

export interface MethodRuleCardsBlock {
  id: string;
  type: "rule-cards";
  title: string;
  subtitle?: string;
  columns?: 2 | 3;
  items: readonly MethodRuleItem[];
}

export interface MethodStepItem {
  title: string;
  action: string;
  tip?: string;
}

export interface MethodStepsBlock {
  id: string;
  type: "steps";
  title: string;
  subtitle?: string;
  steps: readonly MethodStepItem[];
}

export interface MethodCompareBlock {
  id: string;
  type: "compare";
  title: string;
  subtitle?: string;
  leftTitle: string;
  rightTitle: string;
  leftTone?: "positive" | "negative" | "neutral";
  rightTone?: "positive" | "negative" | "neutral";
  pairs: readonly {
    label?: string;
    left: string;
    right: string;
    why?: string;
  }[];
}

export interface MethodTableBlock {
  id: string;
  type: "table";
  title: string;
  caption?: string;
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface MethodCalloutBlock {
  id: string;
  type: "callout";
  tone: "rule" | "warning" | "tip";
  title: string;
  points: readonly string[];
}

export interface MethodDraftDiffBlock {
  id: string;
  type: "draft-diff";
  title: string;
  subtitle?: string;
  wordLimitNote: string;
  beforeLabel: string;
  afterLabel: string;
  beforeText: string;
  afterText: string;
  cuts: readonly {
    step: string;
    detail: string;
  }[];
}

export type EssayAnatomyDimension =
  | "thesis"
  | "opening"
  | "subpoints"
  | "evidence"
  | "ending";

export interface EssayAnatomyParagraph {
  id: string;
  roleLabel: string;
  sentences: readonly {
    text: string;
    dimension?: EssayAnatomyDimension;
    note?: string;
  }[];
}

export interface MethodEssayAnatomyBlock {
  id: string;
  type: "essay-anatomy";
  title: string;
  sourceLabel: string;
  essayTitle: string;
  themeTypeLabel: string;
  paragraphs: readonly EssayAnatomyParagraph[];
  dimensionSummaries: Record<EssayAnatomyDimension, string>;
}

export interface ShenlunCheatsheetSection {
  title: string;
  rows: readonly {
    left: string;
    right: string;
  }[];
}

export interface ShenlunCheatsheetTab {
  id: "audit-reading" | "gongwen-format" | "compress-expr" | "essay-skeleton" | "exam-pace";
  label: string;
  shortLabel: string;
  description: string;
  sections: readonly ShenlunCheatsheetSection[];
}

export type ShenlunTrackId =
  | "foundation"
  | "summary"
  | "countermeasure"
  | "analysis"
  | "gongwen"
  | "essay";

/** 当前题库实有三大考区（江苏 A / 浙江 A / 广东），移除无真题支撑的国考空壳 */
export type ShenlunExamBlueprint = "jiangsu-a" | "zhejiang-a" | "guangdong";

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
  cheatsheetTabId: ShenlunCheatsheetTab["id"];
}

/** 页顶极简动作条（≤3 行，取代旧版臃肿的「30 秒题型识别卡」与「痛点剖析」说教） */
export interface ShenlunActionStrip {
  /** 1 句本讲核心原则 */
  principle: string;
  /** 3–4 个考场连续动作胶囊 */
  steps: readonly string[];
  /** 1 条最容易丢分的硬红线 */
  redLine: string;
}

export type ShenlunReferenceBlock =
  | MethodRuleCardsBlock
  | MethodStepsBlock
  | MethodCompareBlock
  | MethodTableBlock
  | MethodCalloutBlock
  | MethodEssayAnatomyBlock;

export type ShenlunEssayFocusSection =
  | "thesis"
  | "opening"
  | "subpoints"
  | "argument"
  | "ending"
  | "revision";

/** 强绑定到具体真题的红笔改写对照积木（编译期与单测双门禁杜绝串题） */
export interface ShenlunEmbeddedDiffBlock extends MethodDraftDiffBlock {
  questionKey: string;
}

/** Tab 2 专项带练模式（让 02/05/09 讲真正拥有针对本讲技能的差异化实操） */
export type ShenlunGuidedDrillMode =
  | "standard"
  | "compression"
  | "countermeasure-match"
  | "gongwen-tier";

/**
 * Tab 1「1 · 学方法」真题逐刀演示剧场配置：
 * 每讲用 1–2 道完整真题手把手演示「审题定界 → 读材留点砍噪 → 加工/红笔升格 → 25格成品逐句溯源」
 */
export interface ShenlunWorkedExampleConfig {
  questionKey: string;
  kind: "small" | "essay";
  /** 切换例题时的短标签（如「例 1 · 600字新闻短评」「例 2 · 200字微评论」） */
  label: string;
  /** 本例核心适配考区（按用户主考省份自动置顶默认展开） */
  provinceHint: ShenlunExamBlueprint;
  /** 一句话说明看这道示范题最该盯住什么动作 */
  focusNote: string;
  /** 第 3 步直嵌的红笔升格改写对照（必须与 questionKey 同题） */
  embeddedDiff?: ShenlunEmbeddedDiffBlock;
  /** 公文题专用：在第 4 步 25 格成品上叠加对应档位的格式占格标尺 */
  gongwenTierId?: GongwenFormatTierId;
  /** 大作文专用：聚焦剖析的范文维度 */
  essayFocusSection?: ShenlunEssayFocusSection;
}

/**
 * Tab 2「2 · 例题带练」配置：
 * 必须使用一道与 Tab 1 示范题完全不同的全新官方真题，
 * 小题走「审题确认 → 纯白原文自由划线找点 → 25格/纸笔成稿与三层反馈」，
 * 大作文走「立意提纲校验 → 完整 1000 字 25 格/纸笔自由篇幅写稿（本讲核心段达标即过关）」。
 */
export interface ShenlunGuidedExampleConfig {
  questionKey: string;
  kind: "small" | "essay";
  /** 专项带练交互模式（默认 standard） */
  drillMode?: ShenlunGuidedDrillMode;
  focusNote: string;
  writeTaskTitle: string;
  writeTaskPrompt: string;
  /** 编辑器字数红线（大作文给完整 1000/1200 字格纸，由 minPassChars 控制本讲过关门槛） */
  writeTargetChars: number;
  /** 本讲带练最低过关字数（未填时按 writeTargetChars * 0.45 兜底） */
  minPassChars?: number;
  writePlaceholder: string;
  gongwenTierId?: GongwenFormatTierId;
  essayFocusSection?: ShenlunEssayFocusSection;
  /** 病段诊改或超限初稿压字原文（15 讲病段升格 / 02 讲四刀压字 / 09 讲视角改写） */
  flawedDraftForRevision?: string;
  /** 病段/超限稿标题提示 */
  flawedDraftLabel?: string;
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
  /** Tab 1 页顶 3 行极简动作条 */
  actionStrip: ShenlunActionStrip;
  /** Tab 1 主体：1–2 道完整真题双栏逐刀演示剧场 */
  workedExamples: readonly ShenlunWorkedExampleConfig[];
  /** Tab 1 页底可选折叠速查规格表（严禁塞入痛点长文或选择题） */
  referenceBlocks?: readonly ShenlunReferenceBlock[];
  /** 公文课节启用 5 档 25 格视觉格式图鉴，指定默认展开档位 */
  gongwenSpecimensDefaultTier?: GongwenFormatTierId;
  /** 大作文第 1 讲内嵌「10 分钟真题手写提纲」快练开关 */
  embedEssayOutlineTool?: boolean;
  /** Tab 2「2 · 例题带练」：1 道全新官方真题半脱手仿练 */
  guidedExample: ShenlunGuidedExampleConfig;
  /** Tab 3「3 · 真题实战」：其余同题型真题（与 Tab 1 示范题、Tab 2 带练题完全错开） */
  practiceKeys: readonly string[];
  linkedArsenalIds: readonly string[];
  cheatsheetTabId: ShenlunCheatsheetTab["id"];
  /** 哪些考区属于高频必考 */
  highFreqFor: readonly ShenlunExamBlueprint[];
  errorCauses: readonly ShenlunCurriculumErrorCause[];
  sourceNote: string;
}
