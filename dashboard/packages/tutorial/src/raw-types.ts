/**
 * 教程原文 JSON 类型
 *
 * 原则（任务书 §4.2 / §6）：
 *  - 原始 JSON 是唯一事实来源，不做有损归一化
 *  - 禁止 any；未知块落到 RawUnknownBlock，由渲染器兜底
 *  - 本文件只描述结构，不读取文件
 */

// ---------------------------------------------------------------------------
// 富文本
// ---------------------------------------------------------------------------

export interface RawRichToken {
  text: string;
  /** strong / highlight / color-* / concept-* / underline-wavy / number-badge … */
  style?: string;
  fraction?: {
    numerator: RawRichToken[];
    denominator: RawRichToken[];
  };
  hintTerms?: string[];
  markerId?: string;
  markerTone?: string;
  hideHintUnderline?: boolean;
  disableHintLink?: boolean;
  annotation?: string;
  media?: RawMedia;
}

/** 一个段落 = 一串 token */
export type RawRichParagraph = RawRichToken[];

/** 多段落 = 段落数组 */
export type RawRichParagraphs = RawRichParagraph[];

// ---------------------------------------------------------------------------
// 媒体 / 表格
// ---------------------------------------------------------------------------

export interface RawMedia {
  src: string;
  alt: string;
  caption?: string | RawRichParagraph;
  maxWidth?: string;
  ratio?: string;
  mediaType?: string;
}

export interface RawTableCellObject {
  content?: string | RawRichToken[];
  colSpan?: number;
  rowSpan?: number;
  noWrap?: boolean;
  hidden?: boolean;
}

export type RawTableCell = string | RawRichToken[] | RawTableCellObject;

export interface RawTableHeaderCell {
  content?: string | RawRichToken[];
  colSpan?: number;
  rowSpan?: number;
  hidden?: boolean;
}

export type RawTableHeader = string | RawRichToken[] | RawTableHeaderCell;

export interface RawTableSection {
  title?: string | RawRichParagraph;
  intro?: string | RawRichParagraphs;
  gridLines?: string;
  columns?: string[];
  columnWidths?: string[];
  centerColumns?: number[];
  noWrapColumns?: number[];
  rows?: RawTableCell[][];
  headerRows?: RawTableHeader[][];
  caption?: string | RawRichParagraph;
  [key: string]: unknown;
}

export interface RawTableData {
  variant?: string;
  title?: string | RawRichParagraph;
  intro?: string | RawRichParagraphs;
  columns?: string[];
  columnWidths?: string[];
  centerColumns?: number[];
  noWrapColumns?: number[];
  rows?: RawTableCell[][];
  headerRows?: RawTableHeader[][];
  sections?: RawTableSection[];
  caption?: string | RawRichParagraph;
  maxWidth?: string;
  imageMaxWidth?: string;
  gridLines?: string;
  revealIntro?: boolean;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// 块
// ---------------------------------------------------------------------------

export interface RawBlockBase {
  id: string;
  type: string;
}

export interface RawProseBlock extends RawBlockBase {
  type: "prose";
  title?: string;
  paragraphs: RawRichParagraph[];
}

export interface RawSectionHeadingBlock extends RawBlockBase {
  type: "section-heading";
  title: string;
  subtitle?: string;
}

export interface RawCalloutBlock extends RawBlockBase {
  type: "callout";
  variant: string;
  title?: string;
  content: RawRichParagraphs;
}

export interface RawTipBlock extends RawBlockBase {
  type: "tip";
  variant: string;
  title?: string;
  content: RawRichParagraphs;
}

export interface RawKeyPointItem {
  /** 上岸啦要点卡的短标签，如「常见载体」「任务一」 */
  label?: string;
  content: RawRichParagraph;
}

export interface RawKeyPointSection {
  title?: string;
  points?: RawKeyPointItem[];
  embeddedMedia?: RawMedia;
  embeddedMediaItems?: RawMedia[];
  /** 上岸啦要点卡内嵌表（如宫格类型对照） */
  embeddedTable?: RawTableData;
  layout?: string;
  [key: string]: unknown;
}

export interface RawKeyPointBlock extends RawBlockBase {
  type: "key-point";
  title: string;
  revealVariant?: string;
  showBullet?: boolean;
  points?: RawKeyPointItem[];
  sections?: RawKeyPointSection[];
}

export interface RawTableBlock extends RawBlockBase, RawTableData {
  type: "table";
}

export interface RawFormulaItem {
  label?: string;
  formula: string;
  note?: RawRichParagraph;
}

export interface RawFormulaBlock extends RawBlockBase {
  type: "formula";
  title?: string;
  items: RawFormulaItem[];
}

export interface RawFlowStep {
  title: string;
  description?: string | RawRichParagraph;
}

export interface RawFlowBlock extends RawBlockBase {
  type: "flow";
  title: string;
  layout?: string;
  steps: RawFlowStep[];
}

export interface RawCompareItem {
  content: RawRichParagraph;
}

export interface RawCompareBlock extends RawBlockBase {
  type: "compare";
  layout?: string;
  title?: string;
  leftTitle: string;
  rightTitle: string;
  keyPointRevealVariant?: string;
  leftItems?: RawCompareItem[];
  rightItems?: RawCompareItem[];
  leftPoints?: RawCompareItem[];
  rightPoints?: RawCompareItem[];
  leftMedia?: RawMedia;
  rightMedia?: RawMedia;
}

export interface RawAccordionSection {
  content?: RawRichParagraphs;
  embeddedTable?: RawTableData;
  embeddedMedia?: RawMedia;
  embeddedMediaItems?: RawMedia[];
  layout?: string;
  [key: string]: unknown;
}

export interface RawAccordionItem {
  id?: string;
  title: string;
  summary?: string;
  content: RawRichParagraphs;
  /** 上岸啦折叠项里的分节（含内嵌表/图） */
  sections?: RawAccordionSection[];
}

export interface RawAccordionBlock extends RawBlockBase {
  type: "accordion";
  title?: string;
  allowMultiple?: boolean;
  items: RawAccordionItem[];
}

/** 上岸啦清单块：只读勾选列表 */
export interface RawChecklistItem {
  id?: string;
  checked?: boolean;
  /** 上岸啦每条清单是一个段落（token 数组），不是多段落 */
  content: RawRichParagraph;
}

export interface RawChecklistBlock extends RawBlockBase {
  type: "checklist";
  title?: string;
  variant?: string;
  items: RawChecklistItem[];
}

/** 上岸啦脑图：root → branches → children，footerFlow 为底部做题顺序 */
export interface RawMindMapNode {
  id?: string;
  title: string;
  subtitle?: RawRichParagraph;
  badge?: string;
  tone?: string;
  compactHidden?: boolean;
  children?: RawMindMapNode[];
  [key: string]: unknown;
}

export interface RawMindMapFlowStep {
  id?: string;
  title: string;
  tone?: string;
}

export interface RawMindMapBlock extends RawBlockBase {
  type: "mind-map";
  title?: string;
  rootTitle: string;
  rootSubtitle?: RawRichParagraph;
  rootTone?: string;
  maxWidth?: string;
  branches: RawMindMapNode[];
  footerFlow?: {
    title?: string;
    steps: RawMindMapFlowStep[];
  };
  modeToggle?: {
    defaultMode?: "compact" | "full";
    compactLabel?: string;
    fullLabel?: string;
  };
}

export interface RawCardGridCard {
  id?: string;
  title: string;
  tone?: string;
  points: RawRichParagraph[];
  media?: RawMedia;
}

export interface RawCardGridBlock extends RawBlockBase {
  type: "card-grid";
  title?: string;
  variant?: string;
  columns?: number;
  cards: RawCardGridCard[];
}

export interface RawMediaBlock extends RawBlockBase, RawMedia {
  type: "media";
  title?: string;
}

export interface RawCtaAction {
  label: string;
  targetPageId?: string;
  targetBlockId?: string;
  href?: string;
}

export interface RawCtaPanelBlock extends RawBlockBase {
  type: "cta-panel";
  title?: string;
  content: RawRichParagraphs;
  actions: RawCtaAction[];
  embeddedMedia?: RawMedia;
  embeddedMediaItems?: RawMedia[];
}

export interface RawMaterialParagraph {
  id: string;
  content: RawRichParagraph;
}

export interface RawMaterialControl {
  id: string;
  label: string;
  tone: string;
  content: RawRichParagraph;
}

export interface RawMaterialHighlightBlock extends RawBlockBase {
  type: "material-highlight";
  title?: string;
  paragraphs: RawMaterialParagraph[];
  controls: RawMaterialControl[];
  footer?: RawRichParagraph;
}

export interface RawWorkedExampleGroupSlotItem {
  label: string;
  status?: "fixed" | "new" | "pair" | "overflow" | "empty";
}

export interface RawWorkedExampleGroupSlotVisual {
  kind: "group-slots";
  caption?: string;
  groups: Array<{
    name: string;
    capacity: string;
    items: RawWorkedExampleGroupSlotItem[];
    overflow?: boolean;
  }>;
  note?: string;
}

export interface RawWorkedExampleCriteriaMatrixVisual {
  kind: "criteria-matrix";
  caption?: string;
  criteria: string[];
  rows: Array<{
    optionKey: string;
    label: string;
    checks: Array<"pass" | "fail" | "na">;
    verdict: string;
    isAnswer?: boolean;
  }>;
}

export interface RawWorkedExampleLogicChainVisual {
  kind: "logic-chain";
  caption?: string;
  nodes: Array<{
    label: string;
    detail?: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }>;
  note?: string;
}

export interface RawWorkedExampleArgumentXrayVisual {
  kind: "argument-xray";
  caption?: string;
  cards: Array<{
    role: string;
    text: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }>;
}

export interface RawWorkedExampleCalcStepsVisual {
  kind: "calc-steps";
  caption?: string;
  items: Array<{
    label: string;
    expr: string;
    note?: string;
    tone?: "default" | "accent" | "positive" | "negative";
  }>;
}

export type RawWorkedExampleVisual =
  | RawWorkedExampleGroupSlotVisual
  | RawWorkedExampleCriteriaMatrixVisual
  | RawWorkedExampleLogicChainVisual
  | RawWorkedExampleArgumentXrayVisual
  | RawWorkedExampleCalcStepsVisual;

export interface RawWorkedExampleStep {
  title: string;
  ruleTag?: string;
  content: RawRichParagraphs;
  visual?: RawWorkedExampleVisual;
}

export interface RawWorkedExampleBlock extends RawBlockBase {
  type: "worked-example";
  title: string;
  sourceQuestionId: string;
  teachingFocus: string;
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
}

/** 原稿扫描页（T10.2）：整页图片 + 只用于搜索/无障碍的 OCR 文本 */
export interface RawPdfPageBlock extends RawBlockBase {
  type: "pdf-page";
  title?: string;
  src: string;
  alt: string;
  /**
   * 原稿页码（正整数，教程内唯一）。
   * 言语/资料分析用页脚印刷页码；形式逻辑用 PDF 顺序页 1–80（页脚按分册重排，会重复）。
   */
  pageNumber: number;
  sourceLabel?: string;
  caption?: string | RawRichParagraph;
  /** 只用于搜索/无障碍，不作为题干/答案来源 */
  ocrText: string;
  width?: number;
  height?: number;
}

export interface RawQuestionOption {
  key: string;
  text?: string | RawRichParagraph;
  media?: RawMedia;
  /** 选项级批注，提交后显示；空字符串不渲染 */
  note?: string | RawRichParagraph;
  noteTone?: "positive" | "negative" | "neutral";
}

export interface RawAnalysisSupplement {
  id?: string;
  insertAfterLine?: number;
  layout?: "media-left" | "media-right" | string;
  title?: string | RawRichParagraph;
  /** 实际站方字段：补充说明按行给出 */
  lines?: RawRichParagraph[];
  content?: RawRichParagraph | RawRichParagraphs;
  media?: RawMedia;
  embeddedMedia?: RawMedia;
  [key: string]: unknown;
}

/** example-reveal 顶层 hintTerms 的实际结构（stem / options） */
export interface RawQuestionHintTerms {
  stem?: string[];
  options?: Array<{ key: string; terms: string[] }>;
  [key: string]: unknown;
}

export interface RawMaterialGroup {
  id: string;
  title: string;
  stem: string | RawRichParagraph;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  questionIndex: number;
  totalInGroup: number;
  targetSeconds?: number;
  layoutHint?: "queue" | "group" | "hybrid";
  slots?: number;
  groupNames?: string[];
}

export interface RawSudokuSpec {
  size: 4 | 5 | 6;
  symbols: string[];
  /** size x size 字符串矩阵（"" 为空格，"①"~"⑤" 为目标格） */
  cells: string[][];
  rowHeaders?: string[];
  colHeaders?: string[];
  diagonals?: boolean;
  /** size x size 整数宫编号矩阵（相邻编号不同则渲染粗线宫界） */
  regions?: number[][];
  variantLabel?: string;
}

export interface RawExampleRevealBlock extends RawBlockBase {
  type: "example-reveal";
  source?: string;
  sourceBadgeVariant?: string;
  title?: string;
  isRealQuestion?: boolean;
  wrongNotebookEligible?: boolean;
  /** 复习题：指向同教程内首次出现的 blockId（TUT-20 用；不改原题） */
  reviewOf?: string;
  /** 同页变体：指向同页原 blockId（精算/定性、不同选项集等） */
  variantOf?: string;
  /** 内容待人工复核；必须同时写 reviewNote 说明原因 */
  needsReview?: boolean;
  /** needsReview 的原因；为空时校验会提示 */
  reviewNote?: string;
  /** 同一材料图被多道非重复题复用；TUT-21 白名单，需逐条写理由 */
  sharedMedia?: boolean;
  /** 共享材料题组（如一拖五） */
  materialGroup?: RawMaterialGroup;
  /** 结构化数独/拉丁方阵数据 */
  sudokuSpec?: RawSudokuSpec;
  /** 题级识别模型键（覆盖课节级映射） */
  recognitionCategoryKey?: string;
  /** 真题专题标签（如 "guangdong"） */
  examTag?: string;
  /** 真题专题展示名（如 "广东真题"） */
  examTagLabel?: string;
  /** 真题年份（如 2026） */
  examYear?: number;
  /** 真题卷别（如 "2023 乡镇卷"） */
  examPaper?: string;
  /** 关联回看方法页 ID（如 "shuliang-c15-p3"） */
  relatedLessonId?: string;
  /** 关联回看方法标题（如 "第十五讲 · 蝴蝶定理"） */
  relatedMethodLabel?: string;
  stem: string | RawRichParagraph;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  stemMediaLayout?: "above" | "below" | string;
  options?: RawQuestionOption[];
  answer: string;
  analysis: RawRichParagraphs;
  analysisSupplements?: RawAnalysisSupplement[];
  hintTerms?: RawQuestionHintTerms;
  showAnalysisToggle?: boolean;
  defaultShowAnalysis?: boolean;
}

/** 结构互动：把短论证/文段拆成 2–8 段，点选每段角色 */
export type ArgumentRole =
  | "background"
  | "premise"
  | "conclusion"
  | "question"
  // 言语“句间结构拆解”专用角色（M44）
  | "topic"
  | "problem"
  | "solution"
  | "example"
  | "explanation"
  | "parallel";

/** 角色集：论证逻辑用 argument；言语句间关系用 passage */
export type ArgumentRoleSet = "argument" | "passage";

export interface RawArgumentStructureSegment {
  id: string;
  text: string | RawRichParagraph;
  role: ArgumentRole;
}

export interface RawArgumentStructureBlock extends RawBlockBase {
  type: "argument-structure";
  title?: string;
  prompt?: string;
  direction?: "cause-to-effect" | "effect-to-cause" | "both";
  /** 缺省为 argument，保持既有论证/形式逻辑内容不变 */
  roleSet?: ArgumentRoleSet;
  segments: RawArgumentStructureSegment[];
  explanation: RawRichParagraphs;
}

export interface RawArgumentSortBucket {
  id: string;
  label: string;
  tone?: "positive" | "negative" | "neutral";
}

export interface RawArgumentSortItem {
  id: string;
  text: string | RawRichParagraph;
  bucket: string;
  note?: string | RawRichParagraph;
}

export interface RawArgumentSortBlock extends RawBlockBase {
  type: "argument-sort";
  title?: string;
  prompt?: string;
  buckets: RawArgumentSortBucket[];
  items: RawArgumentSortItem[];
  explanation: RawRichParagraphs;
}

// ---------------------------------------------------------------------------
// 精读增强（M41）
// ---------------------------------------------------------------------------

/** 来源类型：primary = 本教程主源（薛睿）；secondary = 后续引入的对照来源 */
export type RawSourceKind = "primary" | "secondary";

export interface RawSourceQuote {
  sourceName: string;
  sourceKind: RawSourceKind;
  /** PDF 顺序页，与 pdf-page.pageNumber 同一口径；与 locator 至少写一个 */
  page?: number;
  /** 快照教程的定位文案，如「本页 · 本节重点第 1 条」；与 page 至少写一个 */
  locator?: string;
  /** 短摘录；校验上限 80 字，建议 ≤60 字 */
  text: string | RawRichParagraph;
  /** 这句话在原稿里的作用 / 上下文 */
  note?: string | RawRichParagraph;
}

/** 来源对照：左「原稿怎么说」，右「本站怎么讲」 */
export interface RawSourceCompareBlock extends RawBlockBase {
  type: "source-compare";
  title?: string;
  /** 左栏标题；缺省「原稿怎么说」 */
  leftTitle?: string;
  /** 右栏标题；缺省「本站怎么讲」 */
  rightTitle?: string;
  quotes: RawSourceQuote[];
  ourReading: RawRichParagraphs;
  /** 本站补充、差异或纠错；没有就不写 */
  difference?: RawRichParagraphs;
  /** 指向本页 pdf-page 块，用于「查看原稿」锚点 */
  sourceBlockId?: string;
}

export interface RawStepDrillOption {
  key: string;
  text: string | RawRichParagraph;
  note?: string | RawRichParagraph;
}

export interface RawStepDrillStep {
  id: string;
  prompt: string | RawRichParagraph;
  options: RawStepDrillOption[];
  answer: string;
  explanation: RawRichParagraphs;
}

/** 分步推演：把原稿的多问链条拆成逐步小问，逐步解锁 */
export interface RawStepDrillBlock extends RawBlockBase {
  type: "step-drill";
  /** 设为 true 时保留在「学方法」正文作为交互微练，不被 IR 清洗剔除 */
  preserveInTeach?: boolean;
  title?: string;
  intro?: RawRichParagraphs;
  steps: RawStepDrillStep[];
  summary?: RawRichParagraphs;
}

/**
 * 估算填空（M51-ZLX）：资料分析的数值练习。
 *
 * 用户输入一个数，按绝对容差判分；用于「方法看懂了但算不出来」的环节。
 * `answerValue` 与 `tolerance` 同时决定正确区间；`unit` 只做展示，不参与解析。
 */
export type VisualLabKind =
  | "cube-net"
  | "cross-section"
  | "ortho-views"
  | "decision-tree-3x3"
  | "zlx-fraction-cards"
  | "zlx-split-baozi-lab"
  | "zlx-ratio-scale-lab"
  | "zlx-rounding-lab"
  | "zlx-div-to-mul"
  | "zlx-assume-assign"
  | "zlx-saltwater-lever"
  | "sl-cross-lever"
  | "sl-travel-sandbox"
  | "sl-perm-models"
  | "sl-geo-models"
  | "sl-indef-solver"
  | "sl-venn-builder"
  | "sl-prob-simulator"
  | "yy-passage-xray"
  | "yy-idiom-matrix"
  | "pd-logic-chain"
  | "pd-syllogism-venn"
  | "pd-yituowu-board"
  | "pd-argument-causal"
  | "zlx-ratio-cagr-lab"
  | "zlx-compound-r-lab"
  | "zlx-fraction-compare-lab"
  | "zlx-increment-compare-lab"
  | "tx-stroke-grid-lab"
  | "kt-physics-lab"
  | "kt-circuit-lab"
  | "kt-contour-lab"
  | "st-sequence-lab";

export interface RawVisualLabBlock extends RawBlockBase {
  type: "visual-lab";
  labKind: VisualLabKind;
  title?: string;
  mode?: string;
}

export interface RawCalcInputBlock extends RawBlockBase {
  type: "calc-input";
  title?: string;
  prompt: string | RawRichParagraph;
  /** 展示单位，如「亿元」「万家」「%」；输入框只收数值 */
  unit?: string;
  answerValue: number;
  /** 绝对容差，必须 > 0 */
  tolerance: number;
  /** 提交前可展开的方向提示（不给答案） */
  hint?: string | RawRichParagraph;
  explanation: RawRichParagraphs;
  source?: string;
}

// ---------------------------------------------------------------------------
// 申论（M18.1）
// ---------------------------------------------------------------------------

/** 申论材料段落：paragraphId 全卷唯一、稳定；text 是归一化前的原文 */
export interface RawShenlunParagraph {
  paragraphId: string;
  text: string;
}

export interface RawShenlunMaterialBlock extends RawBlockBase {
  type: "shenlun-material";
  paperId: string;
  materialId: string;
  ordinal: number;
  label: string;
  title: string | null;
  /** 页脚来源文案，由构建器写入 */
  sourceLabel?: string;
  paragraphs: RawShenlunParagraph[];
}

export interface RawShenlunReference {
  referenceId: string;
  organization: string;
  answerText: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceKind: "official" | "institution" | "teacher" | "user" | "unknown";
  independence: "independent" | "same-source" | "unknown";
  referenceGroup: string | null;
  reviewed: true;
  notes: string | null;
}

export interface RawShenlunEvidence {
  materialId: string;
  paragraphId: string;
  /** 归一化后必须是该段落连续原文 */
  quote: string;
  /** 重复 quote 时必填；默认第一次 */
  occurrence: number | null;
}

export interface RawShenlunRubricPoint {
  pointId: string;
  label: string;
  materialEvidence: RawShenlunEvidence[];
  referenceIds: string[];
  note: string | null;
}

/** 篇章维度：用于大作文的审题、结构、论证、语言等人工复盘，不折合计分 */
export interface RawShenlunEssayCriterion {
  criterionId: string;
  label: string;
  description: string;
  prompts: string[];
  referenceIds: string[];
}

/** 作答页的材料快照：只放本题 materialIds 指向的材料 */
export interface RawShenlunMaterialSnapshot {
  materialId: string;
  ordinal: number;
  label: string;
  title: string | null;
  /** 材料页 pageId，用于证据跳回 */
  pageId: string;
  paragraphs: RawShenlunParagraph[];
}

/**
 * 全卷材料页索引（M18.2）
 *
 * 评分点证据不一定落在本题 materialIds 里（如 Q4 的证据取自资料 6），
 * 因此作答页需要一份不带正文的「materialId → 材料页」索引，才能把
 * 证据准确跳回对应段落，而不是错改成关联材料或丢失证据。
 */
export interface RawShenlunMaterialRef {
  materialId: string;
  ordinal: number;
  label: string;
  pageId: string;
}

export interface RawShenlunPracticeBlock extends RawBlockBase {
  type: "shenlun-practice";
  paperId: string;
  paperTitle: string;
  questionId: string;
  ordinal: number;
  questionType: string;
  sourceQuestionType: string;
  title: string;
  prompt: string;
  requirements: string[];
  wordLimit: {
    min: number | null;
    max: number | null;
    label: string;
  } | null;
  maxScore: number | null;
  /** 题干/要求/材料引用/答案/rubric 的规范序列化哈希 */
  questionHash: string;
  materials: RawShenlunMaterialSnapshot[];
  /** 全卷材料页索引；证据可落在关联材料之外 */
  materialIndex: RawShenlunMaterialRef[];
  references: RawShenlunReference[];
  rubric: {
    rubricVersion: string;
    reviewMode: "coverage" | "essay";
    points: RawShenlunRubricPoint[];
    /** reviewMode=essay 时至少 1 项；coverage 题为空数组 */
    essayCriteria: RawShenlunEssayCriterion[];
  };
}

export interface RawShenlunReviewQuestion {
  questionId: string;
  ordinal: number;
  title: string;
  questionHash: string;
  rubricVersion: string;
  reviewMode: "coverage" | "essay";
  referenceCount: number;
  points: Array<{ pointId: string; label: string }>;
  essayCriteria: Array<{ criterionId: string; label: string }>;
}

/** 全卷复盘只放只读元数据；作答/逐点状态从 kg:shenlun:v1 读取 */
export interface RawShenlunReviewBlock extends RawBlockBase {
  type: "shenlun-review";
  paperId: string;
  paperTitle: string;
  materialCount: number;
  questionCount: number;
  referenceCount: number;
  referenceGroups: string[];
  rubricPointCount: number;
  questions: RawShenlunReviewQuestion[];
}

/**
 * 方法导入页（M19.2）
 *
 * 题型 → 方法论页的只读引用。正文块由构建器从 shenlun-fangfa/course.ts
 * 抽取后作为同页内容块投影，不在本块里手写第二份内容。
 */
export interface RawShenlunMethodBridgeBlock extends RawBlockBase {
  type: "shenlun-method-bridge";
  title: string;
  paperId: string;
  questionId: string;
  questionType: string;
  /** 对应方法论页 id，如 "slm-06" */
  methodPageId: string;
  methodPageTitle: string;
  /** 从方法论页抽取的块 id 列表（只读引用） */
  sourceBlockIds: string[];
  /** 去作答页的链接文案 */
  ctaLabel: string;
  /** 本题作答页 id，如 "c2-p1" */
  practicePageId: string;
}

/** 复盘指引页（M19.2）：回方法论 + 错因复盘入口；本卡不实现勾选表单 */
export interface RawShenlunReviewGuideBlock extends RawBlockBase {
  type: "shenlun-review-guide";
  title: string;
  paperId: string;
  questionId: string;
  questionTitle: string;
  /** 本题作答页 id */
  practicePageId: string;
  /** 相关方法论页 id（本题方法页 + 错题库页） */
  relatedMethodPageIds: string[];
  /** pageId → 方法论页标题，构建时从 course.ts 读取 */
  relatedMethodTitles: Record<string, string>;
  /** 错因勾选入口文案 */
  errorChecklistCta: string;
  /** 错题库页 id，固定 slm-16 */
  errorNotebookPageId: string;
}

/**
 * 错题勾选表单（M19.5 / slm-16）
 *
 * 分类与题目元数据来自 shenlun-fangfa/checklists.ts；本块只负责投影，
 * 勾选状态在 kg:shenlun-hub:v1:errors，不写回内容包。
 * H2 只允许出现在 retiredCodes，不可作为 items 独立计数。
 */
export interface RawShenlunErrorChecklistBlock extends RawBlockBase {
  type: "shenlun-error-checklist";
  title: string;
  paperId: string;
  questions: Array<{
    questionId: string;
    ordinal: number;
    label: string;
  }>;
  categories: Array<{
    code: string;
    title: string;
    items: Array<{
      code: string;
      label: string;
    }>;
  }>;
  retiredCodes: Array<{
    code: string;
    mergedInto: string;
    reason: string;
  }>;
}

/** 4 周计划勾选表单（M19.5 / slm-17） */
export interface RawShenlunPlanChecklistBlock extends RawBlockBase {
  type: "shenlun-plan-checklist";
  title: string;
  weeks: Array<{
    week: 1 | 2 | 3 | 4;
    title: string;
    note: string;
    items: Array<{
      itemId: string;
      label: string;
      /** 本教程内目标页；必须存在于当前 outline */
      targetPageId?: string;
      /** 跨教程文字链接；不使用 cta-panel.targetPageId */
      href?: string;
    }>;
  }>;
}

/**
 * 真题分步带做（M23.1）
 *
 * 块里只放稳定引用 `guideId`；题干、材料、答案、证据和 rubric 由
 * 服务端按 `questionKey` 从题库投影，不在 course.ts 复制第二份。
 */
export interface RawShenlunGuidedBlock extends RawBlockBase {
  type: "shenlun-guided";
  /** 对应 shenlun-fangfa/guided-practice.ts 的 guideId */
  guideId: string;
}

/**
 * 小题方法工作台入口（M63）
 *
 * 只放 `questionKey`；工作台自己按 key 读取方法模型与题库投影，
 * 不在教程里复制第二份题干/材料/答案。
 */
export interface RawShenlunWorkbenchBlock extends RawBlockBase {
  type: "shenlun-workbench";
  /** `${paperId}/${questionId}`，如 `jiangsu-a-2025/q1` */
  questionKey: string;
  /** 方法页按当前省份只显示匹配入口；不填则始终显示 */
  province?: "jiangsu-a" | "zhejiang-a" | "guangdong";
  title?: string;
  description?: string;
}

/** 同题型迁移题链接（M63）：只放题库 questionKey，不复制题干。 */
export interface RawShenlunQuestionLink {
  /** `${paperId}/${questionId}` */
  questionKey: string;
  label: string;
  note?: string;
}

export interface RawShenlunQuestionLinksBlock extends RawBlockBase {
  type: "shenlun-question-links";
  title?: string;
  description?: string;
  items: RawShenlunQuestionLink[];
}

/** 未知块：保留原始字段，渲染器用 <details> 兜底 */
export interface RawUnknownBlock extends RawBlockBase {
  [key: string]: unknown;
}

export type RawBlock = RawKnownBlock | RawUnknownBlock;

/** 29 种已知块（不含未知兜底）；申论块在 M18.1 / M19.2 / M19.5 / M23.1 加入，calc-input 在 M51-ZLX 加入 */
export type RawKnownBlock =
  | RawProseBlock
  | RawSectionHeadingBlock
  | RawCalloutBlock
  | RawTipBlock
  | RawKeyPointBlock
  | RawTableBlock
  | RawFormulaBlock
  | RawFlowBlock
  | RawCompareBlock
  | RawAccordionBlock
  | RawChecklistBlock
  | RawMindMapBlock
  | RawCardGridBlock
  | RawMediaBlock
  | RawCtaPanelBlock
  | RawMaterialHighlightBlock
  | RawPdfPageBlock
  | RawExampleRevealBlock
  | RawArgumentStructureBlock
  | RawArgumentSortBlock
  | RawSourceCompareBlock
  | RawStepDrillBlock
  | RawVisualLabBlock
  | RawCalcInputBlock
  | RawWorkedExampleBlock
  | RawShenlunMaterialBlock
  | RawShenlunPracticeBlock
  | RawShenlunReviewBlock
  | RawShenlunMethodBridgeBlock
  | RawShenlunReviewGuideBlock
  | RawShenlunErrorChecklistBlock
  | RawShenlunPlanChecklistBlock
  | RawShenlunGuidedBlock
  | RawShenlunWorkbenchBlock
  | RawShenlunQuestionLinksBlock;

/**
 * 类型守卫：未知块的 type 是 string，会把普通 `block.type === "x"` 的收窄打断，
 * 统一用这个函数收窄，避免在渲染器里写 as。
 */
export function isBlockOfType<T extends RawKnownBlock["type"]>(
  block: RawBlock,
  type: T,
): block is Extract<RawKnownBlock, { type: T }> {
  return block.type === type;
}

// ---------------------------------------------------------------------------
// 目录 / 页面
// ---------------------------------------------------------------------------

export interface RawTutorialMeta {
  id: number;
  tutorialKey: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  coverUrl?: string | null;
  categoryCode?: string;
  accessMode: string;
}

export interface RawOutlinePage {
  id: string;
  nodeId: string;
  title: string;
  accessLevel: string;
  accessible: boolean;
}

export interface RawTocNode {
  id: string;
  title: string;
  level: number;
  pageId?: string;
  accessLevel?: string;
  accessible?: boolean;
  children?: RawTocNode[];
}

export interface RawOutline {
  tutorial: RawTutorialMeta;
  product?: {
    id?: number;
    productCode: string;
    title?: string;
    priceCent: number;
    currency: string;
    entitlementType?: string;
  } | null;
  unlocked: boolean;
  defaultPageId: string;
  toc: RawTocNode[];
  pages: RawOutlinePage[];
}

export interface RawSectionNavItem {
  id: string;
  label: string;
  targetBlockId: string;
}

export interface RawTriggerCard {
  summary: string;
  signals: string[];
  redLines: string[];
}

export interface RawPage {
  id: string;
  nodeId: string;
  title: string;
  subtitle?: string;
  accessLevel?: string;
  accessible?: boolean;
  intro?: RawRichParagraph;
  triggerCard?: RawTriggerCard;
  renderProfile?: {
    maxHighlightTokens?: number;
    maxAccentTokens?: number;
  };
  sectionNav?: {
    title?: string;
    items: RawSectionNavItem[];
  };
  /** 真题专题标签（如 "guangdong"），整节归属专题时设置 */
  examTag?: string;
  /** 真题专题展示名（如 "广东真题"） */
  examTagLabel?: string;
  blocks: RawBlock[];
}

// ---------------------------------------------------------------------------
// Manifest（抓取器产出）
// ---------------------------------------------------------------------------

export interface TutorialCounts {
  pages: number;
  blocks: number;
  /** 旧口径：只统计 example-reveal；申论题不进入此字段 */
  questions: number;
  tables: number;
  stemTables: number;
  formulas: number;
  fractions: number;
  hintTerms: number;
  images: number;
  materialHighlights: number;
  unknownBlocks: number;
  /** 原稿页块数量（旧 manifest 缺失时按 0 处理） */
  pdfPages?: number;
  /** 申论独立计数（旧 manifest 缺失时按 0 处理，不并入 questions） */
  shenlunMaterials?: number;
  shenlunQuestions?: number;
  shenlunReferences?: number;
  shenlunRubricPoints?: number;
  /** 真题带做块数量（旧 manifest 缺失时按 0 处理） */
  shenlunGuides?: number;
}

export interface TutorialMissingAsset {
  pageId: string;
  src: string;
  reason: string;
}

export interface TutorialManifest {
  source: string;
  tutorialKey: string;
  fetchedAt: string;
  outlinePageCount?: number;
  importedPageCount?: number;
  pages?: string[];
  counts: TutorialCounts;
  missingAssets: TutorialMissingAsset[];
  hashes: {
    outline: string;
    pages: string;
    assets: string;
  };
}
