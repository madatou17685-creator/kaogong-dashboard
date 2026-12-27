/**
 * 通用多模块题库 TypeScript Schema（浏览器安全，零 Node 依赖）
 *
 * 设计支持后续扩展：资料分析 / 言语理解 / 判断推理 / 图形推理 / 数量关系
 */
import type { RawTableData } from "@kg/tutorial";

export type QbankSubject =
  | "ziliaofenxi"
  | "yanyu"
  | "panduan"
  | "tuxing"
  | "shuliang";

export type QbankOptionKey = "A" | "B" | "C" | "D";

export interface QbankMedia {
  /** JSON 内统一存相对路径 `assets/{sha256}.{ext}`，经 `toQbankAssetUrl` 映射为本地路由 */
  src: string;
  /** 提交前可见，必须保持中性无剧透（如「材料统计图」「选项 A 统计图」） */
  alt: string;
  caption?: string;
  maxWidth?: string;
  width?: number;
  height?: number;
  mediaType?: string;
}

export type QbankMaterialBlock =
  | { type: "paragraph"; text: string }
  | { type: "table"; table: RawTableData }
  | { type: "figure"; media: QbankMedia }
  | { type: "note"; text: string };

export interface QbankMaterialLocator {
  questionNo: number;
  optionKey?: QbankOptionKey;
  paragraphIndex?: number;
  quote: string;
  label: string;
}

export interface QbankPeanutNote {
  ref: string;
  title: string;
  body: string;
  /** 等宽结构化算式 / 假设分配树（浅深主题自适应、无障碍可读） */
  diagramText?: string;
  /** 可选原页裁切图示（极端复杂图示时补充） */
  diagramMedia?: QbankMedia;
}

export interface QbankOption {
  key: QbankOptionKey;
  text?: string;
  /** 图表选项（如 03 套起的四张统计图选项题） */
  media?: QbankMedia;
}

export interface QbankCrossCheck {
  questionPdfPage: number;
  answerPdfPage: number;
  stemMatches: boolean;
  optionsMatch: boolean;
  optionCount: number;
  notes?: string;
}

export interface QbankQuestion {
  id: string;
  bankKey: string;
  setNo: number;
  materialNo: number;
  /** 套内题号（1..20） */
  questionNo: number;
  /** 全书累计题号（1..600 / 1..700） */
  globalNo: number;
  stem: string;
  stemMedia?: QbankMedia;
  options: QbankOption[];
  // 以下为提交后揭晓的防剧透字段
  /** 单题级真题出处（仅提交后揭晓，如「26 广东事业」） */
  sourceExam?: string;
  answer: QbankOptionKey;
  /** 参考正确率 0..100 整数（hasReferenceAccuracy === false 时禁止编造，不传） */
  referenceAccuracy?: number;
  /** 显式难题 / 重点题标记（提交前剥离） */
  isPitfall?: boolean;
  /** 原文【题型分类】 */
  questionType: string;
  /** 归一化主分类 */
  category: string;
  tags: string[];
  /** 【实战解析】分段文本 */
  analysis: string[];
  peanutNotes: QbankPeanutNote[];
  /** 按题关联的材料定位说明 */
  materialHints: string[];
  crossCheck: QbankCrossCheck;
}

export interface QbankMaterial {
  id: string;
  materialNo: number;
  title: string;
  questionRange: [number, number];
  /** 提交后揭晓的真题出处 */
  sourceExam: string;
  /** 原文【全篇答案】5 字母校对串 */
  fullAnswerKey: string;
  blocks: QbankMaterialBlock[];
  locators: QbankMaterialLocator[];
  questions: QbankQuestion[];
}

export interface QbankBenchmark {
  peanutAvgCorrect: number;
  peanutAvgWrong: number;
}

export interface QbankStructureSpec {
  /** material-sets: 资料分析/一拖五等成篇材料题；standalone-sets: 言语/判断/图推/数量等单题套卷 */
  kind: "material-sets" | "standalone-sets";
  materialsPerSet?: number;
  questionsPerMaterial?: number;
  questionsPerSet: number;
  hasBenchmark: boolean;
  /** 是否提供真实百分比参考正确率（默认 true；false 时禁止编造百分比，改用显式 isPitfall） */
  hasReferenceAccuracy?: boolean;
}

export interface QbankSetData {
  bankKey: string;
  setNo: number;
  title: string;
  status: "ready";
  recommendedMinutes: number;
  benchmark: QbankBenchmark | null;
  sourcePages: {
    questionPdf: [number, number];
    answerPdf: [number, number];
  };
  materials: QbankMaterial[];
}

// ============================================================
// 数据层防剧透脱敏类型（RSC 初始 props / GET /api/qbank 强制使用）
// ============================================================

export type QbankPublicQuestion = Omit<
  QbankQuestion,
  | "sourceExam"
  | "answer"
  | "referenceAccuracy"
  | "isPitfall"
  | "questionType"
  | "category"
  | "tags"
  | "analysis"
  | "peanutNotes"
  | "materialHints"
  | "crossCheck"
>;

export interface QbankRevealedQuestion {
  questionId: string;
  answer: QbankOptionKey;
  referenceAccuracy?: number;
  isPitfall?: boolean;
  questionType: string;
  category: string;
  tags: string[];
  analysis: string[];
  peanutNotes: QbankPeanutNote[];
  materialHints: string[];
  materialLocators: QbankMaterialLocator[];
  sourceExam?: string;
}

export interface QbankPublicMaterial {
  id: string;
  materialNo: number;
  title: string;
  questionRange: [number, number];
  blocks: QbankMaterialBlock[];
  questions: QbankPublicQuestion[];
}

export interface QbankPublicSetData {
  bankKey: string;
  setNo: number;
  title: string;
  status: "ready";
  recommendedMinutes: number;
  benchmark: QbankBenchmark | null;
  materials: QbankPublicMaterial[];
}

export interface QbankSetSummary {
  setNo: number;
  title: string;
  status: "ready" | "pending";
  questionCount: number;
  materialCount: number;
  recommendedMinutes: number;
  benchmark: QbankBenchmark | null;
  sourcePages: {
    questionPdf?: [number, number];
    answerPdf: [number, number];
  };
  categories: string[];
  pitfallCount: number;
}

export interface QbankManifest {
  schemaVersion: 1;
  bankKey: string;
  courseKey: string;
  title: string;
  subtitle: string;
  subject: QbankSubject;
  totalPlannedSets: number;
  totalPlannedQuestions: number;
  readySetCount: number;
  readyQuestionCount: number;
  pitfallThreshold: number;
  structure?: QbankStructureSpec;
  sets: QbankSetSummary[];
  categoryCounts: Array<{ category: string; count: number }>;
  pitfallQuestionIds: string[];
  updatedAt: string;
}

export interface QbankSubjectMeta {
  subject: QbankSubject;
  label: string;
  description: string;
}

export interface QbankBankDefinition {
  bankKey: string;
  courseKey: string;
  subject: QbankSubject;
  subjectLabel: string;
  title: string;
  subtitle: string;
  contentSubdir: string;
  status: "active" | "coming-soon";
  totalPlannedSets: number;
  totalPlannedQuestions: number;
  structure?: QbankStructureSpec;
}

export interface QbankValidationIssue {
  level: "error" | "warning";
  code: string;
  scope: string;
  message: string;
}

export interface QbankValidationReport {
  bankKey: string;
  ok: boolean;
  readySets: number;
  readyMaterials: number;
  readyQuestions: number;
  assetCount: number;
  peanutNoteCount: number;
  issues: QbankValidationIssue[];
}
