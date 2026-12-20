import type { DatabaseSync } from "node:sqlite";
import {
  ANNOTATION_TAG_SET,
  ERROR_CAUSE_SET,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunInputMedium,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
  type ShenlunUnifiedErrorCause,
} from "./shenlun-common.ts";

export interface ShenlunAttemptRecord {
  id: string;
  questionKey: string;
  paperId: string;
  paperSessionId: string | null;
  mode: ShenlunAttemptMode;
  inputMedium: ShenlunInputMedium;
  answerText: string;
  charCount: number;
  gridCells: number;
  elapsedSec: number;
  scaffoldJson: string | null;
  questionHash: string | null;
  rubricVersion: string | null;
  createdAt: number;
  updatedAt: number;
  submittedAt: number | null;
}

export interface ShenlunReviewRecord {
  attemptId: string;
  questionKey: string;
  itemKind: ShenlunReviewItemKind;
  itemId: string;
  status: ShenlunReviewStatus;
  errorCauses: ShenlunUnifiedErrorCause[];
  matchedQuote: string | null;
  note: string | null;
  updatedAt: number;
}

export interface ShenlunAnnotationRecord {
  id: string;
  questionKey: string;
  paperId: string;
  materialId: string;
  paragraphId: string;
  startOffset: number;
  endOffset: number;
  quote: string;
  tag: ShenlunAnnotationTag;
  refinedPhrase: string | null;
  starred: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ShenlunPaperSessionRecord {
  id: string;
  paperId: string;
  province: string;
  examMode: boolean;
  durationLimitSec: number;
  startedAt: number;
  completedAt: number | null;
  abandonedAt: number | null;
}

export interface ShenlunPaperSessionReportItem {
  questionKey: string;
  attemptId: string;
  charCount: number;
  gridCells: number;
  elapsedSec: number;
  inputMedium: ShenlunInputMedium;
}

export interface ShenlunPaperSessionReport {
  sessionId: string;
  paperId: string;
  durationLimitSec: number;
  startedAt: number;
  completedAt: number | null;
  wallElapsedSec: number;
  totalChars: number;
  totalQuestionElapsedSec: number;
  items: ShenlunPaperSessionReportItem[];
}

export type ShenlunQuestionStage =
  | "not-started"
  | "drafting"
  | "reviewing"
  | "needs-revision"
  | "reviewed"
  | "revised";

export interface ShenlunQuestionProgressSummary {
  questionKey: string;
  paperId: string;
  stage: ShenlunQuestionStage;
  hasDraft: boolean;
  submittedCount: number;
  revisionCount: number;
  latestAttemptId: string | null;
  latestMode: ShenlunAttemptMode | null;
  latestInputMedium: ShenlunInputMedium | null;
  latestUpdatedAt: number;
  latestSubmittedAt: number | null;
  latestElapsedSec: number;
  latestCharCount: number;
  reviewedItemCount: number;
  weakItemCount: number;
  errorCauses: ShenlunUnifiedErrorCause[];
}

export interface ShenlunRevisionGrowthSummary {
  questionKey: string;
  firstCharCount: number;
  latestCharCount: number;
  charDelta: number;
  firstCoveredCount: number;
  firstReviewedCount: number;
  latestCoveredCount: number;
  latestReviewedCount: number;
  firstAiScore: number | null;
  latestAiScore: number | null;
  latestAiTier: string | null;
}

export interface ShenlunErrorArchiveItem {
  attemptId: string;
  questionKey: string;
  paperId: string;
  itemKind: ShenlunReviewItemKind;
  itemId: string;
  status: ShenlunReviewStatus;
  errorCauses: ShenlunUnifiedErrorCause[];
  matchedQuote: string | null;
  note: string | null;
  updatedAt: number;
}

export interface ShenlunMicroDrillSkillSummary {
  runs: number;
  items: number;
  correct: number;
}

export interface ShenlunMicroDrillsSummary {
  totalRuns: number;
  totalItems: number;
  totalCorrect: number;
  bySkill: Record<ShenlunMicroDrillSkillKind, ShenlunMicroDrillSkillSummary>;
}

export type ShenlunAiFeedbackStyle = "standard" | "upgrade";

export interface ShenlunAiFeedbackRecord {
  attemptId: string;
  questionKey: string;
  style: ShenlunAiFeedbackStyle;
  rawText: string;
  estimatedScore: number | null;
  tier: string | null;
  summary: string | null;
  topActions: string[];
  parsedJson: string | null;
  updatedAt: number;
}

export interface ShenlunOverviewSnapshot {
  questions: Record<string, ShenlunQuestionProgressSummary>;
  sessions: ShenlunPaperSessionRecord[];
  errorCauseCounts: Record<ShenlunUnifiedErrorCause, number>;
  errorCauseCountsByQuestion: Record<
    string,
    Record<ShenlunUnifiedErrorCause, number>
  >;
  starredAnnotationsCount: number;
  starredAnnotationsByQuestion: Record<string, number>;
  pendingReviewQuestionKeys: string[];
  microDrillsSummary: ShenlunMicroDrillsSummary;
  studioWorkKeys: {
    small: string[];
    essay: string[];
  };
  prefs: Record<string, unknown>;
  migratedKeys: string[];
}

export interface ShenlunQuestionWorkspaceData {
  questionKey: string;
  draft: ShenlunAttemptRecord | null;
  attempts: ShenlunAttemptRecord[];
  reviewsByAttempt: Record<string, ShenlunReviewRecord[]>;
  aiFeedbackByAttempt: Record<string, ShenlunAiFeedbackRecord>;
  annotations: ShenlunAnnotationRecord[];
  paperAnnotations: ShenlunAnnotationRecord[];
  smallWork: ShenlunSmallWorkRecord | null;
  essayWork: ShenlunEssayWorkRecord | null;
  activePaperSession: ShenlunPaperSessionRecord | null;
}

export type ShenlunEssayAssetKind = "saved_template" | "custom_material";

export interface ShenlunEssayWorkRecord {
  questionKey: string;
  drillJson: string | null;
  templateId: string | null;
  genre: string | null;
  slotsJson: string | null;
  updatedAt: number;
}

export interface ShenlunEssayAssetRecord {
  id: string;
  kind: ShenlunEssayAssetKind;
  title: string;
  theme: string | null;
  payloadJson: string;
  createdAt: number;
  updatedAt: number;
}

export interface ShenlunEssayStudioSnapshot {
  workByQuestion: Record<string, ShenlunEssayWorkRecord>;
  assets: ShenlunEssayAssetRecord[];
  starredAnnotations: ShenlunAnnotationRecord[];
}

export type ShenlunMicroDrillSkillKind =
  | "trap-hunt"
  | "compress"
  | "grouping"
  | "gongwen-format";

export interface ShenlunSmallWorkRecord {
  questionKey: string;
  auditJson: string | null;
  findJson: string | null;
  bucketsJson: string | null;
  updatedAt: number;
}

export interface ShenlunMicroDrillRecord {
  id: string;
  skillKind: ShenlunMicroDrillSkillKind;
  totalCount: number;
  correctCount: number;
  payloadJson: string | null;
  createdAt: number;
}

export interface ShenlunSmallStudioSnapshot {
  workByQuestion: Record<string, ShenlunSmallWorkRecord>;
  microDrills: ShenlunMicroDrillRecord[];
  starredAnnotations: ShenlunAnnotationRecord[];
}

export const MICRO_SKILL_SET = new Set<string>([
  "trap-hunt",
  "compress",
  "grouping",
  "gongwen-format",
]);

function tableExists(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(tableName) as { name?: string } | undefined;
  return row?.name === tableName;
}

export function hasShenlunTables(db: DatabaseSync): boolean {
  return tableExists(db, "shenlun_attempts");
}

export function hasShenlunEssayTables(db: DatabaseSync): boolean {
  return tableExists(db, "shenlun_essay_work");
}

export function hasShenlunSmallWorkTables(db: DatabaseSync): boolean {
  return tableExists(db, "shenlun_small_work");
}

export function hasShenlunAiFeedbackTable(db: DatabaseSync): boolean {
  return tableExists(db, "shenlun_ai_feedback");
}

export function mapAiFeedbackRow(
  row: Record<string, unknown>,
): ShenlunAiFeedbackRecord {
  let topActions: string[] = [];
  if (typeof row.top_actions_json === "string") {
    try {
      const parsed: unknown = JSON.parse(row.top_actions_json);
      if (Array.isArray(parsed)) {
        topActions = parsed.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0,
        );
      }
    } catch {
      topActions = [];
    }
  }
  return {
    attemptId: String(row.attempt_id),
    questionKey: String(row.question_key),
    style: row.style === "upgrade" ? "upgrade" : "standard",
    rawText: typeof row.raw_text === "string" ? row.raw_text : "",
    estimatedScore:
      typeof row.estimated_score === "number" && Number.isFinite(row.estimated_score)
        ? row.estimated_score
        : null,
    tier: typeof row.tier === "string" ? row.tier : null,
    summary: typeof row.summary === "string" ? row.summary : null,
    topActions,
    parsedJson: typeof row.parsed_json === "string" ? row.parsed_json : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function parseErrorCauses(
  raw: string | null,
): ShenlunUnifiedErrorCause[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<ShenlunUnifiedErrorCause>();
    for (const item of parsed) {
      if (typeof item === "string" && ERROR_CAUSE_SET.has(item)) {
        unique.add(item as ShenlunUnifiedErrorCause);
      }
    }
    return [...unique];
  } catch {
    return [];
  }
}

export function normalizeErrorCauses(
  causes: readonly string[] | undefined,
): ShenlunUnifiedErrorCause[] {
  if (!causes || causes.length === 0) return [];
  const unique = new Set<ShenlunUnifiedErrorCause>();
  for (const item of causes) {
    if (ERROR_CAUSE_SET.has(item)) {
      unique.add(item as ShenlunUnifiedErrorCause);
    }
  }
  return [...unique];
}

export function mapAttemptRow(
  row: Record<string, unknown>,
): ShenlunAttemptRecord {
  return {
    id: String(row.id),
    questionKey: String(row.question_key),
    paperId: String(row.paper_id),
    paperSessionId:
      typeof row.paper_session_id === "string" ? row.paper_session_id : null,
    mode: row.mode as ShenlunAttemptMode,
    inputMedium: row.input_medium === "paper" ? "paper" : "keyboard",
    answerText: typeof row.answer_text === "string" ? row.answer_text : "",
    charCount: Number(row.char_count ?? 0),
    gridCells: Number(row.grid_cells ?? 0),
    elapsedSec: Number(row.elapsed_sec ?? 0),
    scaffoldJson:
      typeof row.scaffold_json === "string" ? row.scaffold_json : null,
    questionHash:
      typeof row.question_hash === "string" ? row.question_hash : null,
    rubricVersion:
      typeof row.rubric_version === "string" ? row.rubric_version : null,
    createdAt: Number(row.created_at ?? 0),
    updatedAt: Number(row.updated_at ?? 0),
    submittedAt:
      typeof row.submitted_at === "number" ? row.submitted_at : null,
  };
}

export function mapReviewRow(row: Record<string, unknown>): ShenlunReviewRecord {
  return {
    attemptId: String(row.attempt_id),
    questionKey: String(row.question_key),
    itemKind:
      row.item_kind === "essay_criterion" ? "essay_criterion" : "point",
    itemId: String(row.item_id),
    status: row.status as ShenlunReviewStatus,
    errorCauses: parseErrorCauses(
      typeof row.error_causes_json === "string" ? row.error_causes_json : null,
    ),
    matchedQuote:
      typeof row.matched_quote === "string" ? row.matched_quote : null,
    note: typeof row.note === "string" ? row.note : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function mapAnnotationRow(
  row: Record<string, unknown>,
): ShenlunAnnotationRecord {
  const rawTag = String(row.tag ?? "quote");
  const tag: ShenlunAnnotationTag = ANNOTATION_TAG_SET.has(rawTag)
    ? (rawTag as ShenlunAnnotationTag)
    : "quote";
  return {
    id: String(row.id),
    questionKey: String(row.question_key),
    paperId: String(row.paper_id),
    materialId: String(row.material_id),
    paragraphId: String(row.paragraph_id),
    startOffset: Number(row.start_offset ?? 0),
    endOffset: Number(row.end_offset ?? 0),
    quote: String(row.quote ?? ""),
    tag,
    refinedPhrase:
      typeof row.refined_phrase === "string" ? row.refined_phrase : null,
    starred: Number(row.starred ?? 0) === 1,
    createdAt: Number(row.created_at ?? 0),
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function mapSessionRow(
  row: Record<string, unknown>,
): ShenlunPaperSessionRecord {
  return {
    id: String(row.id),
    paperId: String(row.paper_id),
    province: String(row.province),
    examMode: Number(row.exam_mode ?? 1) === 1,
    durationLimitSec: Number(row.duration_limit_sec ?? 9000),
    startedAt: Number(row.started_at ?? 0),
    completedAt:
      typeof row.completed_at === "number" ? row.completed_at : null,
    abandonedAt:
      typeof row.abandoned_at === "number" ? row.abandoned_at : null,
  };
}

export function mapEssayWorkRow(
  row: Record<string, unknown>,
): ShenlunEssayWorkRecord {
  return {
    questionKey: String(row.question_key),
    drillJson: typeof row.drill_json === "string" ? row.drill_json : null,
    templateId: typeof row.template_id === "string" ? row.template_id : null,
    genre: typeof row.genre === "string" ? row.genre : null,
    slotsJson: typeof row.slots_json === "string" ? row.slots_json : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function mapEssayAssetRow(
  row: Record<string, unknown>,
): ShenlunEssayAssetRecord {
  return {
    id: String(row.id),
    kind:
      row.kind === "custom_material" ? "custom_material" : "saved_template",
    title: String(row.title ?? ""),
    theme: typeof row.theme === "string" ? row.theme : null,
    payloadJson: String(row.payload_json ?? "{}"),
    createdAt: Number(row.created_at ?? 0),
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function mapSmallWorkRow(
  row: Record<string, unknown>,
): ShenlunSmallWorkRecord {
  return {
    questionKey: String(row.question_key),
    auditJson: typeof row.audit_json === "string" ? row.audit_json : null,
    findJson: typeof row.find_json === "string" ? row.find_json : null,
    bucketsJson: typeof row.buckets_json === "string" ? row.buckets_json : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

export function mapMicroDrillRow(
  row: Record<string, unknown>,
): ShenlunMicroDrillRecord {
  const rawSkill = String(row.skill_kind ?? "trap-hunt");
  const skillKind: ShenlunMicroDrillSkillKind = MICRO_SKILL_SET.has(rawSkill)
    ? (rawSkill as ShenlunMicroDrillSkillKind)
    : "trap-hunt";
  return {
    id: String(row.id),
    skillKind,
    totalCount: Number(row.total_count ?? 0),
    correctCount: Number(row.correct_count ?? 0),
    payloadJson: typeof row.payload_json === "string" ? row.payload_json : null,
    createdAt: Number(row.created_at ?? 0),
  };
}

export function isWeakReviewStatus(status: ShenlunReviewStatus): boolean {
  return (
    status === "partial" || status === "missed" || status === "needs-work"
  );
}

export function emptyShenlunErrorCauseCounts(): Record<
  ShenlunUnifiedErrorCause,
  number
> {
  const counts = {} as Record<ShenlunUnifiedErrorCause, number>;
  for (const cause of SHENLUN_UNIFIED_ERROR_CAUSES) {
    counts[cause] = 0;
  }
  return counts;
}

export function emptyShenlunMicroDrillsSummary(): ShenlunMicroDrillsSummary {
  return {
    totalRuns: 0,
    totalItems: 0,
    totalCorrect: 0,
    bySkill: {
      "trap-hunt": { runs: 0, items: 0, correct: 0 },
      compress: { runs: 0, items: 0, correct: 0 },
      grouping: { runs: 0, items: 0, correct: 0 },
      "gongwen-format": { runs: 0, items: 0, correct: 0 },
    },
  };
}

export function emptyShenlunOverviewSnapshot(): ShenlunOverviewSnapshot {
  return {
    questions: {},
    sessions: [],
    errorCauseCounts: emptyShenlunErrorCauseCounts(),
    errorCauseCountsByQuestion: {},
    starredAnnotationsCount: 0,
    starredAnnotationsByQuestion: {},
    pendingReviewQuestionKeys: [],
    microDrillsSummary: emptyShenlunMicroDrillsSummary(),
    studioWorkKeys: { small: [], essay: [] },
    prefs: {},
    migratedKeys: [],
  };
}

export function emptyShenlunEssayStudioSnapshot(): ShenlunEssayStudioSnapshot {
  return {
    workByQuestion: {},
    assets: [],
    starredAnnotations: [],
  };
}

export function emptyShenlunSmallStudioSnapshot(): ShenlunSmallStudioSnapshot {
  return {
    workByQuestion: {},
    microDrills: [],
    starredAnnotations: [],
  };
}
