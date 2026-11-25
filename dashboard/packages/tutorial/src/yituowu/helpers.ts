import type {
  RawBlock,
  RawChecklistBlock,
  RawCompareBlock,
  RawCtaPanelBlock,
  RawExampleRevealBlock,
  RawFlowBlock,
  RawKeyPointBlock,
  RawMaterialGroup,
  RawMindMapBlock,
  RawMindMapNode,
  RawPage,
  RawRichParagraph,
  RawRichParagraphs,
  RawSudokuSpec,
  RawTableCell,
  RawTableData,
  RawWorkedExampleBlock,
  RawWorkedExampleVisual,
} from "../raw-types.ts";

export function p(text: string): RawRichParagraph {
  return [{ text }];
}

export function ps(...lines: string[]): RawRichParagraphs {
  return lines.map((line) => [{ text: line }]);
}

export interface YituowuOptionSpec {
  key: "A" | "B" | "C" | "D" | "E";
  text: string;
  note: string;
}

export interface QuestionSpec {
  id: string;
  title: string;
  source: string;
  isRealQuestion?: boolean;
  stem: string;
  stemTable?: RawTableData;
  materialGroup?: RawMaterialGroup;
  sudokuSpec?: RawSudokuSpec;
  recognitionCategoryKey?: string;
  options: YituowuOptionSpec[];
  answer: "A" | "B" | "C" | "D" | "E";
  analysis: string | string[];
}

export function q(spec: QuestionSpec): RawExampleRevealBlock {
  const analysisLines = Array.isArray(spec.analysis)
    ? spec.analysis
    : spec.analysis.split(/\n+/).filter((line) => line.trim().length > 0);
  return {
    id: spec.id,
    type: "example-reveal",
    title: spec.title,
    source: spec.source,
    isRealQuestion: spec.isRealQuestion ?? false,
    stem: spec.stem,
    ...(spec.stemTable ? { stemTable: spec.stemTable } : {}),
    ...(spec.materialGroup ? { materialGroup: spec.materialGroup } : {}),
    ...(spec.sudokuSpec ? { sudokuSpec: spec.sudokuSpec } : {}),
    ...(spec.recognitionCategoryKey
      ? { recognitionCategoryKey: spec.recognitionCategoryKey }
      : {}),
    options: spec.options.map((opt) => ({
      key: opt.key,
      text: opt.text,
      note: opt.note,
      noteTone: opt.key === spec.answer ? "positive" : "negative",
    })),
    answer: spec.answer,
    analysis: analysisLines.map((line) => [{ text: line }]),
  };
}

export interface MaterialSetMeta {
  id: string;
  title: string;
  source: string;
  isRealQuestion?: boolean;
  stem: string;
  stemTable?: RawTableData;
  targetSeconds?: number;
  layoutHint?: "queue" | "group" | "hybrid";
  slots?: number;
  groupNames?: string[];
  recognitionCategoryKey?: string;
}

export type MaterialSubQuestionSpec = Omit<
  QuestionSpec,
  "source" | "materialGroup"
> & {
  source?: string;
};

export function materialSet(
  meta: MaterialSetMeta,
  questions: readonly MaterialSubQuestionSpec[],
): RawExampleRevealBlock[] {
  const totalInGroup = questions.length;
  const targetSeconds =
    meta.targetSeconds ?? (totalInGroup >= 5 ? 420 : totalInGroup * 90);
  return questions.map((sub, idx) =>
    q({
      ...sub,
      source: sub.source ?? meta.source,
      isRealQuestion: sub.isRealQuestion ?? meta.isRealQuestion ?? false,
      recognitionCategoryKey:
        sub.recognitionCategoryKey ?? meta.recognitionCategoryKey,
      materialGroup: {
        id: meta.id,
        title: meta.title,
        stem: meta.stem,
        ...(meta.stemTable ? { stemTable: meta.stemTable } : {}),
        questionIndex: idx + 1,
        totalInGroup,
        targetSeconds,
        ...(meta.layoutHint ? { layoutHint: meta.layoutHint } : {}),
        ...(meta.slots !== undefined ? { slots: meta.slots } : {}),
        ...(meta.groupNames ? { groupNames: meta.groupNames } : {}),
      },
    }),
  );
}

export function gridTable(
  columns: string[],
  rows: RawTableCell[][],
  title?: string,
  extra?: Partial<RawTableData>,
): RawTableData {
  return {
    ...(title ? { title } : {}),
    columns,
    rows,
    ...extra,
  };
}

export interface KeyPointItemSpec {
  label?: string;
  text: string;
}

export function keyPointBlock(
  id: string,
  title: string,
  points: readonly KeyPointItemSpec[],
): RawKeyPointBlock {
  return {
    id,
    type: "key-point",
    title,
    points: points.map((pt) => ({
      ...(pt.label ? { label: pt.label } : {}),
      content: p(pt.text),
    })),
  };
}

export function warningBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawBlock {
  return {
    id,
    type: "callout",
    variant: "warning",
    title,
    content: ps(...lines),
  };
}

export function checklistBlock(
  id: string,
  title: string,
  items: readonly string[],
): RawChecklistBlock {
  return {
    id,
    type: "checklist",
    title,
    items: items.map((text, idx) => ({
      id: `${id}-item-${idx + 1}`,
      checked: true,
      content: p(text),
    })),
  };
}

export function flowBlock(
  id: string,
  title: string,
  steps: ReadonlyArray<{ title: string; desc: string }>,
  layout: "horizontal" | "vertical" = "horizontal",
): RawFlowBlock {
  return {
    id,
    type: "flow",
    title,
    layout,
    steps: steps.map((s) => ({
      title: s.title,
      description: p(s.desc),
    })),
  };
}

export function compareBlock(
  id: string,
  spec: {
    title: string;
    leftTitle: string;
    rightTitle: string;
    leftItems: readonly string[];
    rightItems: readonly string[];
  },
): RawCompareBlock {
  return {
    id,
    type: "compare",
    title: spec.title,
    leftTitle: spec.leftTitle,
    rightTitle: spec.rightTitle,
    leftItems: spec.leftItems.map((text) => ({ content: p(text) })),
    rightItems: spec.rightItems.map((text) => ({ content: p(text) })),
  };
}

export interface MindMapChildSpec {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: string;
  compactHidden?: boolean;
}

export interface MindMapBranchSpec {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: string;
  compactHidden?: boolean;
  children?: readonly MindMapChildSpec[];
}

export function mindMapBlock(
  id: string,
  spec: {
    title: string;
    rootTitle: string;
    rootSubtitle?: string;
    rootTone?: string;
    branches: readonly MindMapBranchSpec[];
    footerFlow?: {
      title?: string;
      steps: ReadonlyArray<{ title: string; tone?: string }>;
    };
    withToggle?: boolean;
  },
): RawMindMapBlock {
  const branches: RawMindMapNode[] = spec.branches.map((b, bIdx) => ({
    id: b.id ?? `${id}-b${bIdx + 1}`,
    title: b.title,
    ...(b.subtitle ? { subtitle: p(b.subtitle) } : {}),
    ...(b.badge ? { badge: b.badge } : {}),
    ...(b.tone ? { tone: b.tone } : {}),
    ...(b.compactHidden ? { compactHidden: true } : {}),
    ...(b.children
      ? {
          children: b.children.map((c, cIdx) => ({
            id: c.id ?? `${id}-b${bIdx + 1}-c${cIdx + 1}`,
            title: c.title,
            ...(c.subtitle ? { subtitle: p(c.subtitle) } : {}),
            ...(c.badge ? { badge: c.badge } : {}),
            ...(c.tone ? { tone: c.tone } : {}),
            ...(c.compactHidden ? { compactHidden: true } : {}),
          })),
        }
      : {}),
  }));

  const hasCompactHidden = spec.branches.some(
    (b) => b.compactHidden || b.children?.some((c) => c.compactHidden),
  );

  return {
    id,
    type: "mind-map",
    title: spec.title,
    rootTitle: spec.rootTitle,
    ...(spec.rootSubtitle ? { rootSubtitle: p(spec.rootSubtitle) } : {}),
    rootTone: spec.rootTone ?? "orange",
    branches,
    ...(spec.footerFlow
      ? {
          footerFlow: {
            ...(spec.footerFlow.title ? { title: spec.footerFlow.title } : {}),
            steps: [...spec.footerFlow.steps],
          },
        }
      : {}),
    ...(spec.withToggle || hasCompactHidden
      ? {
          modeToggle: {
            defaultMode: "compact",
            compactLabel: "精简口诀",
            fullLabel: "完整细节",
          },
        }
      : {}),
  };
}

export function ctaNextLesson(
  id: string,
  title: string,
  description: string,
  actions: ReadonlyArray<{ label: string; targetPageId: string }>,
): RawCtaPanelBlock {
  return {
    id,
    type: "cta-panel",
    title,
    content: [p(description)],
    actions: [...actions],
  };
}

export interface WorkedExampleStepSpec {
  title: string;
  ruleTag?: string;
  lines: readonly string[];
  visual?: RawWorkedExampleVisual;
}

export function workedExampleBlock(
  id: string,
  spec: {
    title: string;
    sourceQuestionId: string;
    teachingFocus: string;
    entryPoint?: string;
    steps: readonly WorkedExampleStepSpec[];
    takeaway: string;
  },
): RawWorkedExampleBlock {
  return {
    id,
    type: "worked-example",
    title: spec.title,
    sourceQuestionId: spec.sourceQuestionId,
    teachingFocus: spec.teachingFocus,
    ...(spec.entryPoint ? { entryPoint: spec.entryPoint } : {}),
    steps: spec.steps.map((s) => ({
      title: s.title,
      ...(s.ruleTag ? { ruleTag: s.ruleTag } : {}),
      content: ps(...s.lines),
      ...(s.visual ? { visual: s.visual } : {}),
    })),
    takeaway: spec.takeaway,
  };
}

export interface YituowuLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock };
