export type ShenlunCourseStageId =
  | "stage-1-summary"
  | "stage-2-variants"
  | "stage-3-essay"
  | "stage-4-exam";

export type ShenlunCourseMaster = "白鹭" | "袁东" | "双师融合";

export interface ShenlunCourseStage {
  id: ShenlunCourseStageId;
  ordinal: string;
  title: string;
  subtitle: string;
  master: ShenlunCourseMaster;
  daySpan: string;
}

export interface MindsetRuleCard {
  title: string;
  formula: string;
  bullets: readonly string[];
  pitfall?: string;
}

export interface PdfCaseHighlight {
  quote: string;
  tag: string;
  tone: "key" | "problem" | "measure" | "effect" | "warning";
  note: string;
}

export interface PdfClassicCase {
  id: string;
  sourceLabel: string;
  examType: "国考" | "联考" | "省考" | "病文诊断";
  questionType: "归纳概括" | "提出对策" | "综合分析" | "公文写作" | "大作文";
  title: string;
  prompt: string;
  wordLimitLabel: string;
  /** 白鹭句数/结构预判或袁东主题判型 */
  quickVerdict: string;
  /** 节选给定资料或示范段 */
  materialParagraphs: readonly string[];
  /** 交互式名师批注高亮 */
  highlights: readonly PdfCaseHighlight[];
  /** 名师拆解步骤 */
  walkthrough: readonly string[];
  /** 最终示范成稿 / 高分改写 */
  modelAnswer: string;
  /** 课内小练手引导语（可直接在课程页试写并一键对照示范） */
  tryItPrompt: string;
}

export interface ShenlunCourseLesson {
  slug: string;
  order: number;
  stageId: ShenlunCourseStageId;
  master: ShenlunCourseMaster;
  sourceRef: string;
  title: string;
  subtitle: string;
  durationMin: number;
  mantra: string;
  /** 第一步：3分钟核心心法图解 */
  mindsetCards: readonly MindsetRuleCard[];
  /** 第二步：PDF经典真题交互拆解（支持试写+对照） */
  classicCases: readonly PdfClassicCase[];
  /** 第三步：直达 61 题主库对应实战真题 */
  practiceKeys: readonly string[];
  /** 关联武器库卡片 ID */
  linkedArsenalIds: readonly string[];
}
