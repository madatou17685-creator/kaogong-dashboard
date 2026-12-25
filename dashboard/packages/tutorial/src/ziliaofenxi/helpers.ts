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
  RawMaterialHighlightBlock,
  RawMedia,
  RawMediaBlock,
  RawMindMapBlock,
  RawMindMapNode,
  RawPage,
  RawProseBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawRichToken,
  RawSectionHeadingBlock,
  RawStepDrillBlock,
  RawStepDrillStep,
  RawTableBlock,
  RawTableCell,
  RawTableData,
  RawVisualLabBlock,
  RawWorkedExampleBlock,
  RawWorkedExampleVisual,
  VisualLabKind,
} from "../raw-types.ts";

const RICH_INLINE_RE =
  /(【[^】]{1,20}】|「[^」]{1,24}」|^(?:第[一二三四五六七八九十\d]+步|结论|核心|口诀|避坑|红线|提示|速算|思路|判断|计算|验证|判型|拆解|定位|对照)[：:])/gu;

function styleForInlineSegment(seg: string): string | undefined {
  if (seg.startsWith("【") && seg.endsWith("】")) {
    if (/红线|坑|陷阱|误区|易错|注意|严禁|禁止|雷区/u.test(seg)) {
      return "concept-rose";
    }
    if (/口诀|核心|公式|定理|速算|结论|原则|秒杀|真谛/u.test(seg)) {
      return "concept-blue";
    }
    if (/技巧|策略|提速|检验|验证|适用|触发|实战/u.test(seg)) {
      return "concept-green";
    }
    return "strong";
  }
  if (seg.startsWith("「") && seg.endsWith("」")) {
    return "strong";
  }
  if (/^(?:避坑|红线)[：:]/u.test(seg)) {
    return "highlight-rose";
  }
  return "strong";
}

export function p(text: string): RawRichParagraph {
  if (!text) return [{ text: "" }];
  const tokens: RawRichToken[] = [];
  let lastIndex = 0;
  RICH_INLINE_RE.lastIndex = 0;
  for (const match of text.matchAll(RICH_INLINE_RE)) {
    const start = match.index ?? 0;
    const seg = match[0];
    if (start > lastIndex) {
      tokens.push({ text: text.slice(lastIndex, start) });
    }
    const style = styleForInlineSegment(seg);
    tokens.push(style ? { text: seg, style } : { text: seg });
    lastIndex = start + seg.length;
  }
  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex) });
  }
  return tokens.length > 0 ? tokens : [{ text }];
}

export function ps(...lines: string[]): RawRichParagraphs {
  return lines.map((line) => p(line));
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
  stemHints?: readonly string[];
  recognitionCategoryKey?: string;
  options: ZlxOptionSpec[];
  answer: "A" | "B" | "C" | "D";
  analysis: string | string[];
}

const DOMAIN_HINT_TERMS: readonly string[] = [
  "同比增长",
  "同比下降",
  "同比增加",
  "同比减少",
  "环比增长",
  "环比下降",
  "环比",
  "百分点",
  "降幅收窄",
  "降幅扩大",
  "增幅扩大",
  "增幅回落",
  "比重",
  "占比",
  "平均每",
  "平均值",
  "平均数",
  "贸易顺差",
  "贸易逆差",
  "顺差",
  "逆差",
  "产销率",
  "利润率",
  "贡献率",
  "拉动",
  "年均增长",
  "年均增速",
  "翻两番",
  "翻一番",
  "日均",
  "累计",
  "当月",
  "不能推出",
  "能够推出",
  "正确的是",
  "错误的是",
  "不正确",
  "多几倍",
  "增长了几倍",
  "超过",
  "不低于",
];

const NUM_DATE_HINT_RE =
  /-?\d+(?:\.\d+)?%|\d{4}\s*年(?:\s*\d{1,2}\s*[—–\-~]\s*\d{1,2}\s*月|\s*[第前]?[一二三四1-4]季度|\s*\d{1,2}\s*月)?|\d+\.\d+|\d{3,}/gu;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function isNumericHint(term: string): boolean {
  return /^[\d.-]/u.test(term);
}

function buildHintMatchRegex(term: string, global = false): RegExp {
  const escaped = escapeRegex(term);
  const flags = global ? "gu" : "u";
  if (isNumericHint(term)) {
    const tailGuard = term.endsWith("%") ? "" : "(?![\\d.%])";
    return new RegExp(`(?<![\\d.-])${escaped}${tailGuard}`, flags);
  }
  return new RegExp(escaped, flags);
}

function flattenTableText(table?: RawTableData): string {
  if (!table) return "";
  const parts: string[] = [];
  if (table.title) {
    parts.push(flattenRichOrString(table.title));
  }
  if (typeof table.note === "string") {
    parts.push(table.note);
  }
  if (Array.isArray(table.columns)) {
    parts.push(...table.columns);
  }
  if (Array.isArray(table.rows)) {
    for (const row of table.rows) {
      for (const cell of row) {
        if (typeof cell === "string") {
          parts.push(cell);
        } else if (cell && typeof cell === "object" && "text" in cell) {
          parts.push(String(cell.text ?? ""));
        }
      }
    }
  }
  return parts.join(" ");
}

function flattenRichOrString(val?: string | RawRichParagraph): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  return val.map((t) => t.text).join("");
}

function extractAutoHintTerms(
  spec: QuestionSpec,
  analysisLines: readonly string[],
): string[] {
  const sourceText = [
    spec.stem,
    flattenTableText(spec.stemTable),
    flattenRichOrString(spec.materialGroup?.stem),
    flattenTableText(spec.materialGroup?.stemTable),
  ]
    .filter(Boolean)
    .join("\n");
  const analysisText = analysisLines.join("\n");

  const explicit = (spec.stemHints ?? [])
    .map((h) => h.trim())
    .filter((h) => h.length > 0);

  const numericCandidates = new Set<string>();
  for (const m of sourceText.matchAll(NUM_DATE_HINT_RE)) {
    const tok = m[0].trim();
    if (tok.length < 3) continue;
    // Skip bare 4-digit years like "2024" unless followed by 年 or paired; avoid over-highlighting years alone if we have richer numbers
    if (/^\d{4}$/u.test(tok) && sourceText.includes(`${tok} 年`)) continue;
    if (buildHintMatchRegex(tok).test(analysisText)) {
      numericCandidates.add(tok);
    }
  }

  const domainCandidates: string[] = [];
  for (const term of DOMAIN_HINT_TERMS) {
    if (sourceText.includes(term) && analysisText.includes(term)) {
      domainCandidates.push(term);
    }
  }

  // Prefer percentages & decimals & longer specific tokens first
  const sortedNumeric = [...numericCandidates].sort((a, b) => {
    const score = (s: string) =>
      (s.includes("%") ? 4 : 0) +
      (s.includes(".") ? 3 : 0) +
      (s.includes("年") ? 1 : 2) +
      s.length * 0.1;
    return score(b) - score(a);
  });

  // Remove terms that are strict substrings of an already-chosen term
  const selected: string[] = [];
  const tryAdd = (term: string, limit: number) => {
    if (selected.length >= limit) return;
    if (selected.some((existing) => existing === term || existing.includes(term))) {
      return;
    }
    // If new term strictly contains an existing numeric term, replace it
    const idx = selected.findIndex((existing) => term.includes(existing));
    if (idx !== -1) {
      selected[idx] = term;
      return;
    }
    selected.push(term);
  };

  for (const term of explicit) tryAdd(term, 8);
  for (const term of sortedNumeric) tryAdd(term, 5);
  for (const term of domainCandidates) tryAdd(term, 6);

  return selected;
}

function tokenizeAnalysisLineWithHints(
  line: string,
  hints: readonly string[],
): RawRichParagraph {
  if (hints.length === 0) return p(line);
  const sorted = [...hints].sort((a, b) => b.length - a.length);
  // Find all non-overlapping matches with numeric boundary safety
  const matches: Array<{ start: number; end: number; term: string }> = [];
  for (const term of sorted) {
    const re = buildHintMatchRegex(term, true);
    for (const m of line.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (
        !matches.some(
          (existing) => !(end <= existing.start || start >= existing.end),
        )
      ) {
        matches.push({ start, end, term: m[0] });
      }
    }
  }
  if (matches.length === 0) return p(line);
  matches.sort((a, b) => a.start - b.start);

  const tokens: RawRichToken[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      tokens.push(...p(line.slice(cursor, m.start)));
    }
    tokens.push({ text: m.term, style: "highlight", hintTerms: [m.term] });
    cursor = m.end;
  }
  if (cursor < line.length) {
    tokens.push(...p(line.slice(cursor)));
  }
  return tokens.length > 0 ? tokens : p(line);
}

function extractYear(source: string): number | undefined {
  const m = /(\d{4})/u.exec(source);
  return m ? Number(m[1]) : undefined;
}

function normalizeSourceSpacing(source: string): string {
  return source.replace(/(\d{4})年/gu, "$1 年");
}

function deriveExamTag(
  source: string,
  isRealQuestion: boolean,
): { examTag: string; examTagLabel: string } | null {
  if (!isRealQuestion) return null;
  if (/国考/u.test(source)) {
    return { examTag: "guokao", examTagLabel: "国考真题" };
  }
  if (/联考/u.test(source)) {
    return { examTag: "liankao", examTagLabel: "联考真题" };
  }
  if (/江苏/u.test(source)) {
    return { examTag: "jiangsu", examTagLabel: "江苏真题" };
  }
  if (/广东|深圳|广州/u.test(source)) {
    return { examTag: "guangdong", examTagLabel: "广东真题" };
  }
  return null;
}

export function q(spec: QuestionSpec): RawExampleRevealBlock {
  const analysisLines = Array.isArray(spec.analysis)
    ? spec.analysis
    : spec.analysis.split(/\n+/).filter((line) => line.trim().length > 0);
  const source = normalizeSourceSpacing(spec.source);
  const isRealQuestion = spec.isRealQuestion ?? true;
  const examYear = extractYear(source);
  const derivedTag = deriveExamTag(source, isRealQuestion);
  const hints = extractAutoHintTerms(spec, analysisLines);
  return {
    id: spec.id,
    type: "example-reveal",
    title: spec.title,
    source,
    isRealQuestion,
    ...(derivedTag ?? {}),
    ...(examYear !== undefined ? { examYear } : {}),
    stem: hints.length > 0 ? [{ text: spec.stem }] : spec.stem,
    ...(spec.stemTable ? { stemTable: spec.stemTable } : {}),
    ...(spec.stemMedia ? { stemMedia: spec.stemMedia } : {}),
    ...(spec.materialGroup ? { materialGroup: spec.materialGroup } : {}),
    ...(hints.length > 0 ? { hintTerms: { stem: hints } } : {}),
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
    analysis: analysisLines.map((line) =>
      tokenizeAnalysisLineWithHints(line, hints),
    ),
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
        seed: "random",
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

export function visualLabBlock(
  id: string,
  labKind: VisualLabKind,
  title?: string,
  mode?: string,
): RawVisualLabBlock {
  return {
    id,
    type: "visual-lab",
    labKind,
    ...(title ? { title } : {}),
    ...(mode ? { mode } : {}),
  };
}

export function materialHighlightBlock(
  id: string,
  spec: {
    title: string;
    paragraphs: ReadonlyArray<{ id: string; content: RawRichToken[] }>;
    controls: ReadonlyArray<{
      id: string;
      label: string;
      tone: "blue" | "green" | "amber" | "rose";
      text: string;
    }>;
    footer?: string;
  },
): RawMaterialHighlightBlock {
  return {
    id,
    type: "material-highlight",
    title: spec.title,
    paragraphs: spec.paragraphs.map((para) => ({
      id: para.id,
      content: para.content,
    })),
    controls: spec.controls.map((ctrl) => ({
      id: ctrl.id,
      label: ctrl.label,
      tone: ctrl.tone,
      content: p(ctrl.text),
    })),
    ...(spec.footer ? { footer: p(spec.footer) } : {}),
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
