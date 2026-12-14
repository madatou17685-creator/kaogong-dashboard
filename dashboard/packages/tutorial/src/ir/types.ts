import type {
  RawAccordionItem,
  RawAnalysisSupplement,
  RawArgumentSortBlock,
  RawArgumentStructureBlock,
  RawCardGridCard,
  RawChecklistItem,
  RawCompareItem,
  RawCtaPanelBlock,
  RawFlowStep,
  RawFormulaItem,
  RawKeyPointItem,
  RawKeyPointSection,
  RawMaterialGroup,
  RawMaterialHighlightBlock,
  RawMedia,
  RawMindMapFlowStep,
  RawMindMapNode,
  RawQuestionHintTerms,
  RawRichParagraph,
  RawRichParagraphs,
  RawStepDrillBlock,
  RawSudokuSpec,
  RawTableData,
  RawWorkedExampleStep,
  VisualLabKind,
} from "../raw-types.ts";

export const IR_SCHEMA_VERSION = 1;

export type TeachBlockTypeIR =
  | "heading"
  | "prose"
  | "callout"
  | "formula"
  | "table"
  | "compare"
  | "diagram"
  | "media"
  | "interactive-drill"
  | "worked-example";

export interface TeachBlockBaseIR {
  id: string;
  type: TeachBlockTypeIR;
  title?: string;
}

export interface TeachHeadingBlockIR extends TeachBlockBaseIR {
  type: "heading";
  title: string;
  subtitle?: string;
}

export interface TeachProseBlockIR extends TeachBlockBaseIR {
  type: "prose";
  paragraphs: RawRichParagraphs;
}

export interface TeachCalloutBlockIR extends TeachBlockBaseIR {
  type: "callout";
  tone: "tip" | "warning" | "note" | "checklist" | "key-point" | string;
  content?: RawRichParagraphs;
  points?: RawKeyPointItem[];
  sections?: RawKeyPointSection[];
  checklistItems?: RawChecklistItem[];
  revealVariant?: string;
  showBullet?: boolean;
}

export interface TeachFormulaBlockIR extends TeachBlockBaseIR {
  type: "formula";
  items: RawFormulaItem[];
}

export interface TeachTableBlockIR extends TeachBlockBaseIR {
  type: "table";
  table: RawTableData;
}

export interface TeachCompareBlockIR extends TeachBlockBaseIR {
  type: "compare";
  layout?: string;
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

export interface TeachDiagramBlockIR extends TeachBlockBaseIR {
  type: "diagram";
  diagramKind: "mind-map" | "flow" | "card-grid" | "accordion";
  layout?: string;
  steps?: RawFlowStep[];
  rootTitle?: string;
  rootSubtitle?: RawRichParagraph;
  rootTone?: string;
  maxWidth?: string;
  branches?: RawMindMapNode[];
  footerFlow?: { title?: string; steps: RawMindMapFlowStep[] };
  modeToggle?: {
    defaultMode?: "compact" | "full";
    compactLabel?: string;
    fullLabel?: string;
  };
  columns?: number;
  cards?: RawCardGridCard[];
  allowMultiple?: boolean;
  items?: RawAccordionItem[];
}

export interface TeachMediaBlockIR extends TeachBlockBaseIR {
  type: "media";
  src: string;
  alt: string;
  caption?: string | RawRichParagraph;
  maxWidth?: string;
  ratio?: string;
  mediaType?: string;
}

export interface VisualLabPayloadIR {
  id: string;
  type: "visual-lab";
  labKind: VisualLabKind;
  title?: string;
}

export type TeachInteractivePayloadIR =
  | RawArgumentStructureBlock
  | RawArgumentSortBlock
  | RawMaterialHighlightBlock
  | RawStepDrillBlock
  | RawCtaPanelBlock
  | VisualLabPayloadIR;

export interface TeachInteractiveDrillBlockIR extends TeachBlockBaseIR {
  type: "interactive-drill";
  drillKind:
    | "argument-structure"
    | "argument-sort"
    | "material-highlight"
    | "step-drill"
    | "cta-panel"
    | "visual-lab";
  payload: TeachInteractivePayloadIR;
}

export interface WorkedExampleQuestionSnapshotIR {
  id: string;
  sourceLabel: string;
  materialTitle?: string;
  materialStem?: string | RawRichParagraph;
  materialStemTable?: RawTableData;
  materialStemMedia?: RawMedia;
  stem: string | RawRichParagraph;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  sudokuSpec?: SudokuSpecIR;
  options: PracticeOptionIR[];
  answer: string;
  analysisSupplements?: RawAnalysisSupplement[];
}

export interface TeachWorkedExampleBlockIR extends TeachBlockBaseIR {
  type: "worked-example";
  title: string;
  sourceQuestionId: string;
  teachingFocus: string;
  entryPoint?: string;
  steps: RawWorkedExampleStep[];
  takeaway: string;
  question: WorkedExampleQuestionSnapshotIR;
}

export type TeachBlockIR =
  | TeachHeadingBlockIR
  | TeachProseBlockIR
  | TeachCalloutBlockIR
  | TeachFormulaBlockIR
  | TeachTableBlockIR
  | TeachCompareBlockIR
  | TeachDiagramBlockIR
  | TeachMediaBlockIR
  | TeachInteractiveDrillBlockIR
  | TeachWorkedExampleBlockIR;

export interface TriggerCardIR {
  summary: string;
  signals: string[];
  redLines: string[];
}

export type PracticeSourceTier = "real-exam" | "handout-drill" | "gmat-ext";

export interface PracticeOptionIR {
  key: string;
  text?: string | RawRichParagraph;
  media?: RawMedia;
  note?: string | RawRichParagraph;
  noteTone?: "positive" | "negative" | "neutral";
}

export interface PracticeEstimateSpecIR {
  answerValue: number;
  tolerance: number;
  unit?: string;
  hint?: string | RawRichParagraph;
}

export type MaterialGroupIR = RawMaterialGroup;
export type SudokuSpecIR = RawSudokuSpec;

export interface PracticeQuestionIR {
  id: string;
  courseKey: string;
  lessonId: string;
  kind: "choice" | "numeric-estimate";
  /** 原 block.title 中的考点/解法提示，盲测默认隐藏，提交后揭示 */
  methodHintTitle: string | null;
  sourceLabel: string;
  sourceTier: PracticeSourceTier;
  isRealQuestion: boolean;
  isFiveOption: boolean;
  sourcePageNumbers: number[];
  keypoints: string[];
  stem: string | RawRichParagraph;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  stemMediaLayout?: string;
  options: PracticeOptionIR[];
  answer: string;
  estimateSpec?: PracticeEstimateSpecIR;
  analysis: RawRichParagraphs;
  analysisSupplements?: RawAnalysisSupplement[];
  hintTerms?: RawQuestionHintTerms;
  reviewOf?: string;
  variantOf?: string;
  sharedMedia?: boolean;
  materialGroup?: MaterialGroupIR;
  sudokuSpec?: SudokuSpecIR;
  recognitionCategoryKey?: string;
  examTag?: string;
  examTagLabel?: string;
  examYear?: number;
  examPaper?: string;
  relatedLessonId?: string;
  relatedMethodLabel?: string;
}

export interface PracticeGroupIR {
  id: string;
  title: string;
  kind: "core" | "extended";
  questionIds: string[];
  materialGroupId?: string;
  targetSeconds?: number;
}

export interface SourcePageRefIR {
  id: string;
  pageNumber: number;
  title?: string;
  sourceLabel?: string;
  src: string;
  alt: string;
  caption?: string | RawRichParagraph;
  ocrText: string;
  width?: number;
  height?: number;
}

export interface LessonCleaningStats {
  originalBlockCount: number;
  teachBlockCount: number;
  practiceQuestionCount: number;
  removedSourceCompare: number;
  removedStepDrill: number;
  removedDuplicateArgStructure: number;
  removedDuplicateCalcInput: number;
  convertedCalcInput: number;
  extractedPdfPages: number;
  restoredOptionNotes: number;
  normalizedSourceLabels: number;
  markedGmatOrFiveOption: number;
  splitPracticeGroups: number;
}

export interface LessonSectionNavItemIR {
  id: string;
  label: string;
  targetBlockId: string;
}

export interface LessonIR {
  irVersion: number;
  courseKey: string;
  lessonId: string;
  title: string;
  subtitle: string | null;
  chapterTitle: string | null;
  groupTitle: string | null;
  order: number;
  keypoints: string[];
  intro: RawRichParagraph | null;
  triggerCard: TriggerCardIR | null;
  sectionNav?: LessonSectionNavItemIR[];
  teachBlocks: TeachBlockIR[];
  practiceQuestions: PracticeQuestionIR[];
  practiceGroups: PracticeGroupIR[];
  sourcePages: SourcePageRefIR[];
  examTag?: string;
  examTagLabel?: string;
  cleaning: LessonCleaningStats;
}

export interface CourseLessonSummaryIR {
  lessonId: string;
  title: string;
  chapterTitle: string | null;
  groupTitle: string | null;
  order: number;
  keypoints: string[];
  teachBlockCount: number;
  questionCount: number;
  practiceGroupCount: number;
  sourcePageCount: number;
  examTag?: string;
  examTagLabel?: string;
  /** 本课节按考区标签统计的真题题数（如 { guangdong: 7, liankao: 4 }） */
  examTagQuestionCounts?: Record<string, number>;
}

export interface CourseCapabilitiesIR {
  hasPdfSources: boolean;
  hasVisualOptions: boolean;
  supportsCalcEstimate: boolean;
  hasFiveOptionExt: boolean;
  externalDrillHref: string | null;
  externalDrillLabel: string | null;
}

export interface CourseManifestIR {
  irVersion: number;
  generatedAt: string;
  courseKey: string;
  title: string;
  subtitle: string | null;
  moduleName: string;
  basePath: string;
  sourceLabel: string;
  sourceNote?: string;
  capabilities: CourseCapabilitiesIR;
  lessons: CourseLessonSummaryIR[];
  examTagCounts?: Record<
    string,
    {
      label: string;
      lessons: number;
      questions: number;
      years: number[];
      yearCounts?: Record<number, number>;
    }
  >;
  totals: {
    lessons: number;
    teachBlocks: number;
    practiceQuestions: number;
    realExamQuestions: number;
    handoutDrillQuestions: number;
    gmatExtQuestions: number;
    fiveOptionQuestions: number;
    sourcePages: number;
    removedSourceCompare: number;
    removedStepDrill: number;
    removedDuplicateArgStructure: number;
    removedDuplicateCalcInput: number;
    convertedCalcInput: number;
    restoredOptionNotes: number;
    normalizedSourceLabels: number;
    splitPagesCount: number;
  };
}
