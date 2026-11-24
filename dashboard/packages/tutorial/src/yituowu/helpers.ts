import type {
  RawBlock,
  RawExampleRevealBlock,
  RawPage,
  RawRichParagraph,
  RawRichParagraphs,
  RawTableCell,
  RawTableData,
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
): RawTableData {
  return {
    ...(title ? { title } : {}),
    columns,
    rows,
    ...extra,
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
