import crypto from "node:crypto";
import type {
  RawAccordionBlock,
  RawAccordionItem,
  RawBlock,
  RawCalcInputBlock,
  RawCalloutBlock,
  RawCardGridBlock,
  RawChecklistBlock,
  RawCompareBlock,
  RawCtaPanelBlock,
  RawExampleRevealBlock,
  RawFlowBlock,
  RawFormulaBlock,
  RawKeyPointBlock,
  RawMaterialGroup,
  RawMedia,
  RawMediaBlock,
  RawMindMapBlock,
  RawMindMapNode,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawSectionHeadingBlock,
  RawStepDrillBlock,
  RawStepDrillStep,
  RawTableBlock,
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

export interface ZlxOptionSpec {
  key: "A" | "B" | "C" | "D";
  text?: string;
  media?: RawMedia;
  note: string;
}

export interface QuestionSpec {
  id: string;
  title: string;
  source: string;
  isRealQuestion?: boolean;
  stem: string;
  stemTable?: RawTableData;
  stemMedia?: RawMedia;
  materialGroup?: RawMaterialGroup;
  recognitionCategoryKey?: string;
  options: ZlxOptionSpec[];
  answer: "A" | "B" | "C" | "D";
  analysis: string | string[];
}

function extractYear(source: string): number | undefined {
  const m = /(\d{4})/u.exec(source);
  return m ? Number(m[1]) : undefined;
}

export function q(spec: QuestionSpec): RawExampleRevealBlock {
  const analysisLines = Array.isArray(spec.analysis)
    ? spec.analysis
    : spec.analysis.split(/\n+/).filter((line) => line.trim().length > 0);
  const examYear = extractYear(spec.source);
  return {
    id: spec.id,
    type: "example-reveal",
    title: spec.title,
    source: spec.source,
    isRealQuestion: spec.isRealQuestion ?? true,
    ...(examYear !== undefined ? { examYear } : {}),
    stem: spec.stem,
    ...(spec.stemTable ? { stemTable: spec.stemTable } : {}),
    ...(spec.stemMedia ? { stemMedia: spec.stemMedia } : {}),
    ...(spec.materialGroup ? { materialGroup: spec.materialGroup } : {}),
    ...(spec.recognitionCategoryKey
      ? { recognitionCategoryKey: spec.recognitionCategoryKey }
      : {}),
    options: spec.options.map((opt) => ({
      key: opt.key,
      ...(opt.text !== undefined ? { text: opt.text } : {}),
      ...(opt.media ? { media: opt.media } : {}),
      note: opt.note,
      noteTone: opt.key === spec.answer ? "positive" : "negative",
    })),
    answer: spec.answer,
    analysis: analysisLines.map((line) => [{ text: line }]),
  };
}

export function headingBlock(
  id: string,
  title: string,
  subtitle?: string,
): RawSectionHeadingBlock {
  return {
    id,
    type: "section-heading",
    title,
    ...(subtitle ? { subtitle } : {}),
  };
}

export function proseBlock(
  id: string,
  lines: readonly string[],
  title?: string,
): RawProseBlock {
  return {
    id,
    type: "prose",
    ...(title ? { title } : {}),
    paragraphs: ps(...lines),
  };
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

export function tableBlock(
  id: string,
  columns: string[],
  rows: RawTableCell[][],
  title?: string,
  extra?: Partial<RawTableData>,
): RawTableBlock {
  return {
    id,
    type: "table",
    ...(title ? { title } : {}),
    columns,
    rows,
    ...extra,
  };
}

export function mediaBlock(
  id: string,
  media: RawMedia,
  title?: string,
): RawMediaBlock {
  return {
    id,
    type: "media",
    ...(title ? { title } : {}),
    ...media,
  };
}

export interface FormulaItemSpec {
  label?: string;
  formula: string;
  note?: string;
}

export function formulaBlock(
  id: string,
  title: string,
  items: readonly FormulaItemSpec[],
): RawFormulaBlock {
  return {
    id,
    type: "formula",
    title,
    items: items.map((item) => ({
      ...(item.label ? { label: item.label } : {}),
      formula: item.formula,
      ...(item.note ? { note: p(item.note) } : {}),
    })),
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

export function tipBlock(
  id: string,
  title: string,
  lines: readonly string[],
): RawCalloutBlock {
  return {
    id,
    type: "callout",
    variant: "tip",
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

/** 小P 场景化外挂折叠卡片（默认收起，带明确触发条件） */
export function accordionBlock(
  id: string,
  title: string,
  items: ReadonlyArray<{
    title: string;
    summary?: string;
    lines: readonly string[];
  }>,
  allowMultiple = true,
): RawAccordionBlock {
  const mapped: RawAccordionItem[] = items.map((item, idx) => ({
    id: `${id}-item-${idx + 1}`,
    title: item.title,
    ...(item.summary ? { summary: item.summary } : {}),
    content: ps(...item.lines),
  }));
  return {
    id,
    type: "accordion",
    title,
    allowMultiple,
    items: mapped,
  };
}

export function cardGridBlock(
  id: string,
  title: string,
  cards: ReadonlyArray<{
    title: string;
    tone?: string;
    points: readonly string[];
  }>,
  columns = 2,
): RawCardGridBlock {
  return {
    id,
    type: "card-grid",
    title,
    columns,
    cards: cards.map((card, idx) => ({
      id: `${id}-card-${idx + 1}`,
      title: card.title,
      ...(card.tone ? { tone: card.tone } : {}),
      points: card.points.map((pt) => p(pt)),
    })),
  };
}

export function calcInputBlock(
  id: string,
  spec: {
    title?: string;
    prompt: string;
    unit?: string;
    answerValue: number;
    tolerance: number;
    hint?: string;
    explanation: readonly string[];
    source?: string;
  },
): RawCalcInputBlock {
  return {
    id,
    type: "calc-input",
    ...(spec.title ? { title: spec.title } : {}),
    prompt: spec.prompt,
    ...(spec.unit ? { unit: spec.unit } : {}),
    answerValue: spec.answerValue,
    tolerance: spec.tolerance,
    ...(spec.hint ? { hint: spec.hint } : {}),
    explanation: ps(...spec.explanation),
    ...(spec.source ? { source: spec.source } : {}),
  };
}

export function stepDrillBlock(
  id: string,
  spec: {
    title: string;
    intro?: readonly string[];
    steps: ReadonlyArray<{
      id?: string;
      prompt: string;
      options: ReadonlyArray<{ key: string; text: string; note?: string }>;
      answer: string;
      explanation: readonly string[];
    }>;
    summary?: readonly string[];
  },
): RawStepDrillBlock {
  const mappedSteps: RawStepDrillStep[] = spec.steps.map((s, idx) => ({
    id: s.id ?? `${id}-s${idx + 1}`,
    prompt: s.prompt,
    options: s.options.map((o) => ({
      key: o.key,
      text: o.text,
      ...(o.note ? { note: o.note } : {}),
    })),
    answer: s.answer,
    explanation: ps(...s.explanation),
  }));
  return {
    id,
    type: "step-drill",
    preserveInTeach: true,
    title: spec.title,
    ...(spec.intro ? { intro: ps(...spec.intro) } : {}),
    steps: mappedSteps,
    ...(spec.summary ? { summary: ps(...spec.summary) } : {}),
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
  actions: ReadonlyArray<{ label: string; targetPageId?: string; href?: string }>,
): RawCtaPanelBlock {
  return {
    id,
    type: "cta-panel",
    title,
    content: [p(description)],
    actions: [...actions],
  };
}

export type SuansuanDrillType =
  | "sum"
  | "subtract"
  | "multiply"
  | "divide"
  | "compare"
  | "assume";

export function suansuanCtaBlock(
  id: string,
  title: string,
  description: string,
  drills: ReadonlyArray<{
    label: string;
    type?: SuansuanDrillType;
    practiceMode?: "practice" | "timed";
    count?: number;
    href?: string;
  }>,
): RawCtaPanelBlock {
  return {
    id,
    type: "cta-panel",
    title,
    content: [p(description)],
    actions: drills.map((d) => {
      if (d.href) {
        return { label: d.label, href: d.href };
      }
      const params = new URLSearchParams({
        mode: "type",
        practice: d.practiceMode ?? "practice",
        cohort: "mixed",
        type: d.type ?? "assume",
        count: String(d.count ?? 10),
        seed: "zlx",
      });
      return {
        label: d.label,
        href: `/suansuan/drill?${params.toString()}`,
      };
    }),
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

export interface ZlxSvgAsset {
  id: string;
  fileName: string;
  src: string;
  svgContent: string;
}

export function createSvgAsset(
  id: string,
  alt: string,
  caption: string,
  viewBox: string,
  svgBody: string,
  maxWidth = "560px",
): { asset: ZlxSvgAsset; media: RawMedia } {
  const parts = viewBox.trim().split(/\s+/);
  const w = parts[2] ?? "560";
  const h = parts[3] ?? "240";
  const svgContent = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${alt}">`,
    `  <rect width="${w}" height="${h}" rx="8" fill="#FAF9F5" stroke="#E6E4DC" stroke-width="1"/>`,
    svgBody,
    `</svg>`,
    "",
  ].join("\n");
  const hash = crypto
    .createHash("sha256")
    .update(svgContent, "utf8")
    .digest("hex");
  const fileName = `${hash}.svg`;
  const src = `assets/${fileName}`;
  return {
    asset: { id, fileName, src, svgContent },
    media: {
      src,
      alt,
      caption,
      maxWidth,
      mediaType: "image/svg+xml",
    },
  };
}

export interface ZlxLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock, RawMaterialGroup, RawMedia, RawPage, RawTableData };
