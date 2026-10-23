/**
 * 资料分析（小P）原始 JSON 类型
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
  content: RawRichParagraph;
}

export interface RawKeyPointSection {
  title?: string;
  points?: RawKeyPointItem[];
  embeddedMedia?: RawMedia;
  embeddedMediaItems?: RawMedia[];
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

export interface RawAccordionItem {
  title: string;
  summary?: string;
  content: RawRichParagraphs;
}

export interface RawAccordionBlock extends RawBlockBase {
  type: "accordion";
  title?: string;
  items: RawAccordionItem[];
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
  targetPageId: string;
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

export interface RawExampleRevealBlock extends RawBlockBase {
  type: "example-reveal";
  source?: string;
  sourceBadgeVariant?: string;
  title?: string;
  isRealQuestion?: boolean;
  wrongNotebookEligible?: boolean;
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

/** 论证结构互动：把短论证拆成 2–8 段，点选每段角色 */
export type ArgumentRole =
  | "background"
  | "premise"
  | "conclusion"
  | "question";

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

/** 未知块：保留原始字段，渲染器用 <details> 兜底 */
export interface RawUnknownBlock extends RawBlockBase {
  [key: string]: unknown;
}

export type RawBlock = RawKnownBlock | RawUnknownBlock;

/** 18 种已知块（不含未知兜底） */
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
  | RawCardGridBlock
  | RawMediaBlock
  | RawCtaPanelBlock
  | RawMaterialHighlightBlock
  | RawPdfPageBlock
  | RawExampleRevealBlock
  | RawArgumentStructureBlock
  | RawArgumentSortBlock;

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

export interface RawPage {
  id: string;
  nodeId: string;
  title: string;
  subtitle?: string;
  accessLevel?: string;
  accessible?: boolean;
  intro?: RawRichParagraph;
  renderProfile?: {
    maxHighlightTokens?: number;
    maxAccentTokens?: number;
  };
  sectionNav?: {
    title?: string;
    items: RawSectionNavItem[];
  };
  blocks: RawBlock[];
}

// ---------------------------------------------------------------------------
// Manifest（抓取器产出）
// ---------------------------------------------------------------------------

export interface TutorialCounts {
  pages: number;
  blocks: number;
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
