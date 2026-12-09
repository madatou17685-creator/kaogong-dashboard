import {
  SUANSUAN_TYPES,
  suansuanAssignmentLabel,
  type SuansuanConfig,
  type SuansuanDraft,
  type SuansuanGradeResult,
  type SuansuanQuestion,
  type SuansuanSection,
  type SuansuanSession,
  type SuansuanSessionItemStats,
  type SuansuanType,
} from "@kg/suansuan";
import type { SuansuanItemResult } from "@/components/suansuan/suansuan-summary";

export type Phase = "gate" | "answering" | "feedback" | "paused" | "finished";

export const SECTION_ORDER: readonly SuansuanSection[] = [
  "basic",
  "divide",
  "compare",
  "assume",
];

export interface FeedbackState {
  grade: SuansuanGradeResult;
  skipped: boolean;
}

export interface SuansuanDrillProps {
  config: SuansuanConfig;
  questions: readonly SuansuanQuestion[];
  droppedUnknown: number;
}

export function createSeed(): string {
  return `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function createDraft(question: SuansuanQuestion): SuansuanDraft {
  if (question.type === "compare") return { kind: "compare", value: null };
  if (question.type === "assume") return { kind: "pair", a: "", x: "" };
  return { kind: "number", value: "" };
}

export function emptyItemStats(): SuansuanSessionItemStats {
  return { count: 0, answered: 0, correct: 0, activeMs: 0 };
}

export function buildSession(
  config: SuansuanConfig,
  questions: readonly SuansuanQuestion[],
  results: readonly SuansuanItemResult[],
  activeMs: number,
  id: string,
): SuansuanSession {
  const perType = {} as Record<SuansuanType, SuansuanSessionItemStats>;
  for (const type of SUANSUAN_TYPES) perType[type] = emptyItemStats();
  const perSection = {} as Record<SuansuanSection, SuansuanSessionItemStats>;
  for (const section of SECTION_ORDER) perSection[section] = emptyItemStats();

  const byId = new Map(results.map((item) => [item.questionId, item]));
  let answered = 0;
  let correct = 0;
  let skipped = 0;

  for (const question of questions) {
    const result = byId.get(question.id);
    const elapsed = result?.elapsedMs ?? 0;
    perType[question.type].count += 1;
    perType[question.type].activeMs += elapsed;
    perSection[question.section].count += 1;
    perSection[question.section].activeMs += elapsed;
    if (result === undefined || result.status === "skipped") {
      skipped += 1;
      continue;
    }
    answered += 1;
    perType[question.type].answered += 1;
    perSection[question.section].answered += 1;
    if (result.status === "correct") {
      correct += 1;
      perType[question.type].correct += 1;
      perSection[question.section].correct += 1;
    }
  }

  return {
    id,
    at: Date.now(),
    mode: config.mode,
    practiceMode: config.practiceMode,
    cohort: config.cohort,
    assignment: config.assignment,
    type: config.type,
    itemCount: questions.length,
    answeredCount: answered,
    correctCount: correct,
    skippedCount: skipped,
    activeMs,
    perType,
    perSection,
  };
}

export function questionSourceText(question: SuansuanQuestion): string {
  return `${question.cohort}期${suansuanAssignmentLabel(question.assignment)} · 印刷 p${question.source.workbookPrintedPage}`;
}
