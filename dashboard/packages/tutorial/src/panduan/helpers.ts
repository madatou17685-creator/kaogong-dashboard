import type {
  ArgumentRole,
  RawAnalysisSupplement,
  RawArgumentSortBlock,
  RawArgumentSortBucket,
  RawArgumentSortItem,
  RawArgumentStructureBlock,
  RawBlock,
  RawCalloutBlock,
  RawChecklistBlock,
  RawCompareBlock,
  RawCtaPanelBlock,
  RawExampleRevealBlock,
  RawFlowBlock,
  RawKeyPointBlock,
  RawMedia,
  RawMindMapBlock,
  RawMindMapNode,
  RawPage,
  RawRichParagraph,
  RawRichParagraphs,
  RawRichToken,
  RawStepDrillBlock,
  RawStepDrillStep,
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

export interface PanduanOptionSpec {
  key: "A" | "B" | "C" | "D";
  text: string;
  note: string;
}

export interface QuestionSpec {
  id: string;
  title: string;
  source: string;
  isRealQuestion?: boolean;
  stem: string;
  stemMedia?: RawMedia;
  stemTable?: RawTableData;
  sudokuSpec?: RawSudokuSpec;
  stemHints?: readonly string[];
  analysisSupplements?: readonly RawAnalysisSupplement[];
  recognitionCategoryKey?: string;
  reviewOf?: string;
  options: PanduanOptionSpec[];
  answer: "A" | "B" | "C" | "D";
  analysis: string | string[];
}

function tokenizeLineWithHints(
  line: string,
  hints: readonly string[],
): RawRichParagraph {
  const unique = [...new Set(hints.map((h) => h.trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (unique.length === 0) return [{ text: line }];
  const escaped = unique.map((t) =>
    t.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"),
  );
  const re = new RegExp(`(${escaped.join("|")})`, "gu");
  const parts = line.split(re).filter((s) => s.length > 0);
  const tokens: RawRichToken[] = parts.map((seg) =>
    unique.includes(seg)
      ? { text: seg, style: "highlight", hintTerms: [seg] }
      : { text: seg },
  );
  return tokens.length > 0 ? tokens : [{ text: line }];
}

export function analysisSupplement(
  id: string,
  title: string,
  lines: readonly string[],
  extra?: { media?: RawMedia; layout?: "media-left" | "media-right" | "float-right" },
): RawAnalysisSupplement {
  return {
    id,
    title,
    lines: lines.map((line) => [{ text: line }]),
    ...(extra?.media ? { media: extra.media } : {}),
    ...(extra?.layout ? { layout: extra.layout } : {}),
  };
}

function extractYear(source: string): number | undefined {
  const m = /(?:19|20)\d{2}/u.exec(source);
  return m ? Number(m[0]) : undefined;
}

export function q(spec: QuestionSpec): RawExampleRevealBlock {
  const analysisLines = Array.isArray(spec.analysis)
    ? spec.analysis
    : spec.analysis.split(/\n+/).filter((line) => line.trim().length > 0);
  const hints = spec.stemHints?.filter((h) => h.trim().length > 0) ?? [];
  const examYear = extractYear(spec.source);
  const isGuangdong = /广东|深圳|广州/u.test(spec.source);
  return {
    id: spec.id,
    type: "example-reveal",
    title: spec.title,
    source: spec.source,
    isRealQuestion: spec.isRealQuestion ?? true,
    ...(isGuangdong
      ? { examTag: "guangdong", examTagLabel: "广东真题" }
      : {}),
    ...(examYear !== undefined ? { examYear } : {}),
    stem: hints.length > 0 ? [{ text: spec.stem }] : spec.stem,
    ...(spec.stemMedia ? { stemMedia: spec.stemMedia } : {}),
    ...(spec.stemTable ? { stemTable: spec.stemTable } : {}),
    ...(spec.sudokuSpec ? { sudokuSpec: spec.sudokuSpec } : {}),
    ...(hints.length > 0 ? { hintTerms: { stem: [...hints] } } : {}),
    ...(spec.analysisSupplements && spec.analysisSupplements.length > 0
      ? { analysisSupplements: [...spec.analysisSupplements] }
      : {}),
    ...(spec.recognitionCategoryKey
      ? { recognitionCategoryKey: spec.recognitionCategoryKey }
      : {}),
    ...(spec.reviewOf ? { reviewOf: spec.reviewOf } : {}),
    options: spec.options.map((opt) => ({
      key: opt.key,
      text: opt.text,
      note: opt.note,
      noteTone: opt.key === spec.answer ? "positive" : "negative",
    })),
    answer: spec.answer,
    analysis: analysisLines.map((line) =>
      hints.length > 0 ? tokenizeLineWithHints(line, hints) : [{ text: line }],
    ),
  };
}

export type RawTableBlockSpec = Partial<RawTableData> & {
  columns: string[];
  rows: RawTableCell[][];
};

export function gridTable(
  columns: string[],
  rows: RawTableCell[][],
  title?: string,
  extra?: Partial<RawTableData>,
): RawTableBlockSpec {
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
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "warning",
    title,
    content: ps(...lines),
  };
}

export function noteBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "note",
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

export interface StepDrillStepSpec {
  id: string;
  prompt: string;
  options: ReadonlyArray<{ key: string; text: string; note?: string }>;
  answer: string;
  explanation: string | readonly string[];
}

export function stepDrillBlock(
  id: string,
  spec: {
    title: string;
    intro?: string | readonly string[];
    steps: readonly StepDrillStepSpec[];
    summary?: string | readonly string[];
  },
): RawStepDrillBlock {
  const steps: RawStepDrillStep[] = spec.steps.map((s) => ({
    id: s.id,
    prompt: s.prompt,
    options: s.options.map((o) => ({
      key: o.key,
      text: o.text,
      ...(o.note ? { note: o.note } : {}),
    })),
    answer: s.answer,
    explanation: Array.isArray(s.explanation)
      ? ps(...s.explanation)
      : [p(s.explanation as string)],
  }));
  return {
    id,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    ...(spec.intro
      ? {
          intro: Array.isArray(spec.intro)
            ? ps(...spec.intro)
            : [p(spec.intro as string)],
        }
      : {}),
    steps,
    ...(spec.summary
      ? {
          summary: Array.isArray(spec.summary)
            ? ps(...spec.summary)
            : [p(spec.summary as string)],
        }
      : {}),
  };
}

export function argumentStructureBlock(
  id: string,
  spec: {
    title: string;
    prompt?: string;
    direction?: "cause-to-effect" | "effect-to-cause" | "both";
    segments: ReadonlyArray<{ id: string; text: string; role: ArgumentRole }>;
    explanation: string | readonly string[];
  },
): RawArgumentStructureBlock {
  return {
    id,
    type: "argument-structure",
    title: spec.title,
    ...(spec.prompt ? { prompt: spec.prompt } : {}),
    ...(spec.direction ? { direction: spec.direction } : {}),
    roleSet: "argument",
    segments: spec.segments.map((s) => ({
      id: s.id,
      text: s.text,
      role: s.role,
    })),
    explanation: Array.isArray(spec.explanation)
      ? ps(...spec.explanation)
      : [p(spec.explanation as string)],
  };
}

export function argumentSortBlock(
  id: string,
  spec: {
    title: string;
    prompt?: string;
    buckets: readonly RawArgumentSortBucket[];
    items: ReadonlyArray<{
      id: string;
      text: string;
      bucket: string;
      note?: string;
    }>;
    explanation: string | readonly string[];
  },
): RawArgumentSortBlock {
  const items: RawArgumentSortItem[] = spec.items.map((it) => ({
    id: it.id,
    text: it.text,
    bucket: it.bucket,
    ...(it.note ? { note: it.note } : {}),
  }));
  return {
    id,
    type: "argument-sort",
    title: spec.title,
    ...(spec.prompt ? { prompt: spec.prompt } : {}),
    buckets: [...spec.buckets],
    items,
    explanation: Array.isArray(spec.explanation)
      ? ps(...spec.explanation)
      : [p(spec.explanation as string)],
  };
}

export interface PanduanLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock };
