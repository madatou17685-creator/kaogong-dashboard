import crypto from "node:crypto";
import type {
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

export interface LeibiOptionSpec {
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
  recognitionCategoryKey?: string;
  options: LeibiOptionSpec[];
  answer: "A" | "B" | "C" | "D";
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
    isRealQuestion: spec.isRealQuestion ?? true,
    stem: spec.stem,
    ...(spec.stemMedia ? { stemMedia: spec.stemMedia } : {}),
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

export type RawTableBlockSpec = Partial<RawTableData> & {
  columns: string[];
  rows: RawTableCell[][];
};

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

export interface LeibiSvgAsset {
  id: string;
  fileName: string;
  src: string;
  svgContent: string;
}

function createVennSvgAsset(
  id: string,
  alt: string,
  caption: string,
  svgBody: string,
): { asset: LeibiSvgAsset; media: RawMedia } {
  const svgContent = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" role="img" aria-label="${alt}">`,
    `  <rect width="360" height="190" rx="8" fill="#FAF9F5" stroke="#E6E4DC" stroke-width="1"/>`,
    svgBody,
    `</svg>`,
    "",
  ].join("\n");
  const hash = crypto.createHash("sha256").update(svgContent, "utf8").digest("hex");
  const fileName = `${hash}.svg`;
  const src = `assets/${fileName}`;
  return {
    asset: { id, fileName, src, svgContent },
    media: {
      src,
      alt,
      caption,
      maxWidth: "360px",
      mediaType: "image/svg+xml",
    },
  };
}

/** 2019 江苏事业单位：左圆 a 与右圆 c 相交，小圆 b 在 c 内部且同时与 a 相交 */
const VENN_Q12 = createVennSvgAsset(
  "venn-2019-js",
  "集合文氏图：左圆 a 与右圆 c 相交，小圆 b 完全在 c 内且与 a 相交",
  "提示：先判断相邻圆（a 与 b、b 与 c），小圆 b 完全在 c 内且跨越 a 的边界",
  [
    `  <g font-family="system-ui, -apple-system, 'PingFang SC', sans-serif" font-size="16" font-weight="600" fill="#141413">`,
    `    <circle cx="136" cy="95" r="68" fill="#D97757" fill-opacity="0.06" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="224" cy="95" r="68" fill="#141413" fill-opacity="0.03" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="192" cy="95" r="28" fill="#D97757" fill-opacity="0.14" stroke="#D97757" stroke-width="2"/>`,
    `    <text x="98" y="101" text-anchor="middle">a</text>`,
    `    <text x="192" y="101" text-anchor="middle" fill="#D97757">b</text>`,
    `    <text x="256" y="101" text-anchor="middle">c</text>`,
    `  </g>`,
  ].join("\n"),
);

/** 2020 事业单位联考：左圆 ③ 与右圆 ① 相交，小圆 ② 完全在 ① 内部且与 ③ 相离 */
const VENN_Q13 = createVennSvgAsset(
  "venn-2020-lk",
  "集合文氏图：左圆 ③ 与右圆 ① 相交，小圆 ② 完全在 ① 内且与 ③ 相离",
  "提示：② 完全包含于 ①，且 ② 与 ③ 毫无交集，① 与 ③ 存在交叉",
  [
    `  <g font-family="system-ui, -apple-system, 'PingFang SC', sans-serif" font-size="16" font-weight="600" fill="#141413">`,
    `    <circle cx="130" cy="95" r="66" fill="#141413" fill-opacity="0.03" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="224" cy="95" r="66" fill="#D97757" fill-opacity="0.06" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="256" cy="95" r="24" fill="#D97757" fill-opacity="0.14" stroke="#D97757" stroke-width="2"/>`,
    `    <text x="108" y="101" text-anchor="middle">③</text>`,
    `    <text x="210" y="101" text-anchor="middle">①</text>`,
    `    <text x="256" y="101" text-anchor="middle" fill="#D97757">②</text>`,
    `  </g>`,
  ].join("\n"),
);

/** 2026 国考：左圆 ① 与右圆 ② 相交，小圆 ③ 完全位于 ① 与 ② 的交集区域内 */
const VENN_Q14 = createVennSvgAsset(
  "venn-2026-gk",
  "集合文氏图：左圆 ① 与右圆 ② 相交，小圆 ③ 完全位于 ① 与 ② 的交集内部",
  "提示：① 与 ② 为交叉关系，③ 既是 ① 的子集也是 ② 的子集（即 ③ ⊂ ① ∩ ②）",
  [
    `  <g font-family="system-ui, -apple-system, 'PingFang SC', sans-serif" font-size="16" font-weight="600" fill="#141413">`,
    `    <circle cx="142" cy="95" r="70" fill="#141413" fill-opacity="0.03" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="218" cy="95" r="70" fill="#141413" fill-opacity="0.03" stroke="#141413" stroke-width="2"/>`,
    `    <circle cx="180" cy="95" r="24" fill="#D97757" fill-opacity="0.16" stroke="#D97757" stroke-width="2"/>`,
    `    <text x="108" y="101" text-anchor="middle">①</text>`,
    `    <text x="180" y="101" text-anchor="middle" fill="#D97757">③</text>`,
    `    <text x="252" y="101" text-anchor="middle">②</text>`,
    `  </g>`,
  ].join("\n"),
);

export const LEIBI_VENN_ASSETS: readonly LeibiSvgAsset[] = [
  VENN_Q12.asset,
  VENN_Q13.asset,
  VENN_Q14.asset,
];

export const VENN_MEDIA_MAP = {
  q12: VENN_Q12.media,
  q13: VENN_Q13.media,
  q14: VENN_Q14.media,
} as const;

export interface LeibiLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock };
