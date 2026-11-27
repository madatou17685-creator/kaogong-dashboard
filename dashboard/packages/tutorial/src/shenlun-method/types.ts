/**
 * 申论方法手册 2.0 · 专属领域模型（专攻江苏 A + 浙江 A）
 *
 * 彻底脱离行测通用 RawBlock AST，以申论真实教学交互为核心：
 *  - material-anatomy : 真实材料原文解剖（纯原文 / 信号词 / 采分点 vs 流程陷阱）
 *  - draft-diff       : 一稿 → 二稿红笔压缩演练（复用逐字 Diff 引擎）
 *  - gongwen-matrix   : 交互式公文版式线框速查器
 *  - essay-anatomy    : 大作文五维交互透视卡
 *  - micro-practice   : 真实材料微判别题（单选 / 多选）
 */

export type ShenlunMethodErrorCause =
  | "audit-drift"
  | "material-miss"
  | "process-as-result"
  | "grouping-weak"
  | "word-overflow"
  | "format-defect";

export type ShenlunMethodProvinceFocus =
  | "both"
  | "jiangsu-a"
  | "zhejiang-a"
  | "guangdong";

export type ShenlunMethodPartId =
  | "foundation"
  | "questions"
  | "essay"
  | "exam";

export interface MethodProseBlock {
  id: string;
  type: "prose";
  title: string;
  lead?: string;
  paragraphs: readonly string[];
}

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

export type MaterialSegmentRole = "plain" | "signal" | "point" | "trap";

export interface MaterialAnatomySegment {
  text: string;
  role: MaterialSegmentRole;
  tag?: string;
  note?: string;
}

export interface MethodMaterialAnatomyBlock {
  id: string;
  type: "material-anatomy";
  title: string;
  sourceLabel: string;
  promptSummary: string;
  questionKey?: string;
  segments: readonly MaterialAnatomySegment[];
  takeaway: string;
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

export interface GongwenGenreSpec {
  id: string;
  name: string;
  category: "简报汇总" | "发言点评" | "倡议献策" | "宣传评论";
  frequencyNote: string;
  format: {
    title: "required" | "optional" | "none";
    salutation: "required" | "optional" | "none";
    signature: "required" | "optional" | "none";
    date: "required" | "optional" | "none";
  };
  tone: string;
  structure: readonly string[];
  exampleQuestionKey?: string;
  exampleTitle: string;
  pitfall: string;
}

export interface MethodGongwenMatrixBlock {
  id: string;
  type: "gongwen-matrix";
  title: string;
  subtitle?: string;
  genres: readonly GongwenGenreSpec[];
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

export interface MicroPracticeOption {
  key: string;
  text: string;
  explanation: string;
}

export interface MethodMicroPracticeBlock {
  id: string;
  type: "micro-practice";
  mode: "single" | "multiple";
  badge: string;
  title: string;
  context?: string;
  stem: string;
  options: readonly MicroPracticeOption[];
  answers: readonly string[];
  takeaway: string;
}

export type ShenlunMethodBlock =
  | MethodProseBlock
  | MethodRuleCardsBlock
  | MethodStepsBlock
  | MethodCompareBlock
  | MethodTableBlock
  | MethodCalloutBlock
  | MethodMaterialAnatomyBlock
  | MethodDraftDiffBlock
  | MethodGongwenMatrixBlock
  | MethodEssayAnatomyBlock
  | MethodMicroPracticeBlock;

export interface ShenlunMethodQuestionLink {
  questionKey: string;
  label: string;
  focus: string;
}

export interface ShenlunMethodLesson {
  /** 稳定路由 slug，如 "01-audit-and-scoring" */
  slug: string;
  /** 显示序号，如 "01" */
  code: string;
  partId: ShenlunMethodPartId;
  title: string;
  shortTitle: string;
  /** 一句话说明学完解决什么问题 */
  summary: string;
  /** 预计精读 + 微练耗时（分钟） */
  estimatedMinutes: number;
  provinceFocus: ShenlunMethodProvinceFocus;
  /** 对应的 6 类统一错因，用于反向诊断推荐 */
  errorCauses: readonly ShenlunMethodErrorCause[];
  /** 顶部速览：本节 3 条硬核心法 */
  keyTakeaways: readonly string[];
  blocks: readonly ShenlunMethodBlock[];
  /** 每节必连的真实题库真题 */
  relatedQuestions: readonly ShenlunMethodQuestionLink[];
  /** 可选：关联的大作文工坊入口 */
  essayStudioHref?: string;
}

export interface ShenlunMethodPart {
  id: ShenlunMethodPartId;
  ordinal: string;
  title: string;
  subtitle: string;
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
