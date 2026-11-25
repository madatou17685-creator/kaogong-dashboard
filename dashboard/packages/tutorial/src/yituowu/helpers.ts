import type {
  RawBlock,
  RawExampleRevealBlock,
  RawMaterialGroup,
  RawPage,
  RawRichParagraph,
  RawRichParagraphs,
  RawSudokuSpec,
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

export interface YituowuLessonPlan {
  id: string;
  chapterTitle: string;
  title: string;
  subtitle: string;
  page: RawPage;
}

export type { RawBlock };
