import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  ANNOTATION_TAG_SET,
  ERROR_CAUSE_SET,
  REVIEW_STATUS_SET,
  SHENLUN_ANNOTATION_TAGS,
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  makeId,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunInputMedium,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
  type ShenlunUnifiedErrorCause,
} from "./shenlun-common.ts";
import {
  migrateLegacyShenlunLocalStorage,
  type LegacyShenlunMigrationResult,
} from "./shenlun-legacy.ts";

export {
  SHENLUN_ANNOTATION_TAGS,
  SHENLUN_ANNOTATION_TAG_META,
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  migrateLegacyShenlunLocalStorage,
  type LegacyShenlunMigrationResult,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunInputMedium,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
  type ShenlunUnifiedErrorCause,
};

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
  prefs: Record<string, unknown>;
  migratedKeys: string[];
}

export interface ShenlunQuestionWorkspaceData {
  questionKey: string;
  draft: ShenlunAttemptRecord | null;
  attempts: ShenlunAttemptRecord[];
  reviewsByAttempt: Record<string, ShenlunReviewRecord[]>;
  annotations: ShenlunAnnotationRecord[];
  activePaperSession: ShenlunPaperSessionRecord | null;
}

export function hasShenlunTables(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'shenlun_attempts'`,
    )
    .get() as { name?: string } | undefined;
  return row?.name === "shenlun_attempts";
}

function parseErrorCauses(raw: string | null): ShenlunUnifiedErrorCause[] {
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

function normalizeErrorCauses(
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

function mapAttemptRow(row: Record<string, unknown>): ShenlunAttemptRecord {
  return {
    id: String(row.id),
    questionKey: String(row.question_key),
    paperId: String(row.paper_id),
    paperSessionId:
      typeof row.paper_session_id === "string" ? row.paper_session_id : null,
    mode: row.mode as ShenlunAttemptMode,
    inputMedium:
      row.input_medium === "paper" ? "paper" : "keyboard",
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

function mapReviewRow(row: Record<string, unknown>): ShenlunReviewRecord {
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

function mapAnnotationRow(row: Record<string, unknown>): ShenlunAnnotationRecord {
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

function mapSessionRow(row: Record<string, unknown>): ShenlunPaperSessionRecord {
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

function isWeakReviewStatus(status: ShenlunReviewStatus): boolean {
  return (
    status === "partial" || status === "missed" || status === "needs-work"
  );
}

export function emptyShenlunErrorCauseCounts(): Record<
  ShenlunUnifiedErrorCause,
  number
> {
  return {
    "audit-drift": 0,
    "material-miss": 0,
    "process-as-result": 0,
    "grouping-weak": 0,
    "word-overflow": 0,
    "format-defect": 0,
  };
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
    prefs: {},
    migratedKeys: [],
  };
}

export function listShenlunSubmittedQuestionKeys(db: DatabaseSync): string[] {
  if (!hasShenlunTables(db)) return [];
  const rows = db
    .prepare(
      `SELECT DISTINCT question_key FROM shenlun_attempts WHERE mode != 'draft'`,
    )
    .all() as Array<{ question_key: string }>;
  return rows.map((row) => row.question_key);
}

export function getShenlunPaperQuestionStages(
  db: DatabaseSync,
  paperId: string,
  options?: { paperSessionId?: string | null },
): Record<string, "submitted" | "draft"> {
  if (!hasShenlunTables(db)) return {};
  const sessionId = options?.paperSessionId ?? null;
  const rows = (
    sessionId
      ? db
          .prepare(
            `SELECT question_key, mode FROM shenlun_attempts WHERE paper_id = ? AND paper_session_id = ?`,
          )
          .all(paperId, sessionId)
      : db
          .prepare(
            `SELECT question_key, mode FROM shenlun_attempts WHERE paper_id = ?`,
          )
          .all(paperId)
  ) as Array<{ question_key: string; mode: string }>;
  const stages: Record<string, "submitted" | "draft"> = {};
  for (const row of rows) {
    if (row.mode !== "draft") {
      stages[row.question_key] = "submitted";
    } else if (!stages[row.question_key]) {
      stages[row.question_key] = "draft";
    }
  }
  return stages;
}

export function getShenlunOverviewSnapshot(
  db: DatabaseSync,
  options?: { expectedItemCounts?: Readonly<Record<string, number>> },
): ShenlunOverviewSnapshot {
  if (!hasShenlunTables(db)) {
    return emptyShenlunOverviewSnapshot();
  }

  const attemptRows = db
    .prepare(
      `SELECT id, question_key, paper_id, mode, input_medium, char_count,
              elapsed_sec, created_at, updated_at, submitted_at
       FROM shenlun_attempts
       ORDER BY updated_at DESC, created_at DESC`,
    )
    .all() as Array<{
    id: string;
    question_key: string;
    paper_id: string;
    mode: ShenlunAttemptMode;
    input_medium: ShenlunInputMedium;
    char_count: number;
    elapsed_sec: number;
    created_at: number;
    updated_at: number;
    submitted_at: number | null;
  }>;

  const reviewRows = db
    .prepare(
      `SELECT attempt_id, status, error_causes_json
       FROM shenlun_reviews
       ORDER BY updated_at DESC`,
    )
    .all() as Array<{
    attempt_id: string;
    status: string;
    error_causes_json: string | null;
  }>;
  const reviewsByAttempt = new Map<
    string,
    Array<{
      status: ShenlunReviewStatus;
      errorCauses: ShenlunUnifiedErrorCause[];
    }>
  >();
  for (const row of reviewRows) {
    const status = REVIEW_STATUS_SET.has(row.status)
      ? (row.status as ShenlunReviewStatus)
      : "missed";
    const list = reviewsByAttempt.get(row.attempt_id) ?? [];
    list.push({
      status,
      errorCauses: parseErrorCauses(row.error_causes_json),
    });
    reviewsByAttempt.set(row.attempt_id, list);
  }

  const byQuestion = new Map<string, typeof attemptRows>();
  for (const attempt of attemptRows) {
    const list = byQuestion.get(attempt.question_key) ?? [];
    list.push(attempt);
    byQuestion.set(attempt.question_key, list);
  }

  const questions: Record<string, ShenlunQuestionProgressSummary> = {};
  const errorCauseCounts = emptyShenlunErrorCauseCounts();
  const errorCauseCountsByQuestion: Record<
    string,
    Record<ShenlunUnifiedErrorCause, number>
  > = {};
  const pendingReviewQuestionKeys: string[] = [];

  for (const [questionKey, list] of byQuestion.entries()) {
    const draft = list.find((item) => item.mode === "draft") ?? null;
    const submitted = list.filter((item) => item.mode !== "draft");
    const latestSubmitted = submitted[0] ?? null;
    const revisionCount = submitted.filter(
      (item) => item.mode === "revision" || item.mode === "retest",
    ).length;

    const latestReviews = latestSubmitted
      ? (reviewsByAttempt.get(latestSubmitted.id) ?? [])
      : [];
    const weakReviews = latestReviews.filter((r) =>
      isWeakReviewStatus(r.status),
    );
    const questionCauseSet = new Set<ShenlunUnifiedErrorCause>();
    const questionCauseCounts = emptyShenlunErrorCauseCounts();
    let hasQuestionCause = false;
    for (const review of weakReviews) {
      for (const cause of review.errorCauses) {
        questionCauseSet.add(cause);
        errorCauseCounts[cause] += 1;
        questionCauseCounts[cause] += 1;
        hasQuestionCause = true;
      }
    }
    if (hasQuestionCause) {
      errorCauseCountsByQuestion[questionKey] = questionCauseCounts;
    }

    const expectedCount = options?.expectedItemCounts?.[questionKey];
    let stage: ShenlunQuestionStage = "not-started";
    if (!latestSubmitted) {
      stage = draft ? "drafting" : "not-started";
    } else if (latestReviews.length === 0) {
      stage = "reviewing";
    } else if (weakReviews.length > 0) {
      stage = "needs-revision";
    } else if (
      typeof expectedCount === "number" &&
      expectedCount > 0 &&
      latestReviews.length < expectedCount
    ) {
      stage = "reviewing";
    } else if (revisionCount > 0) {
      stage = "revised";
    } else {
      stage = "reviewed";
    }

    if (stage === "reviewing") {
      pendingReviewQuestionKeys.push(questionKey);
    }

    const latestAny = list[0]!;
    questions[questionKey] = {
      questionKey,
      paperId: latestAny.paper_id,
      stage,
      hasDraft: draft !== null,
      submittedCount: submitted.length,
      revisionCount,
      latestAttemptId: latestSubmitted?.id ?? null,
      latestMode: latestSubmitted?.mode ?? (draft ? "draft" : null),
      latestInputMedium:
        latestSubmitted?.input_medium ?? draft?.input_medium ?? null,
      latestUpdatedAt: Number(latestAny.updated_at ?? 0),
      latestSubmittedAt:
        typeof latestSubmitted?.submitted_at === "number"
          ? latestSubmitted.submitted_at
          : null,
      latestElapsedSec: Number(
        latestSubmitted?.elapsed_sec ?? draft?.elapsed_sec ?? 0,
      ),
      latestCharCount: Number(
        latestSubmitted?.char_count ?? draft?.char_count ?? 0,
      ),
      reviewedItemCount: latestReviews.length,
      weakItemCount: weakReviews.length,
      errorCauses: [...questionCauseSet],
    };
  }

  const sessionRows = db
    .prepare(`SELECT * FROM shenlun_paper_sessions ORDER BY started_at DESC`)
    .all() as Record<string, unknown>[];
  const sessions = sessionRows.map(mapSessionRow);

  const starredRows = db
    .prepare(
      `SELECT question_key, COUNT(*) AS cnt
       FROM shenlun_annotations
       WHERE starred = 1
       GROUP BY question_key`,
    )
    .all() as Array<{ question_key: string; cnt: number }>;
  const starredAnnotationsByQuestion: Record<string, number> = {};
  let starredAnnotationsCount = 0;
  for (const row of starredRows) {
    const cnt = Number(row.cnt ?? 0);
    starredAnnotationsByQuestion[row.question_key] = cnt;
    starredAnnotationsCount += cnt;
  }

  const microDrillsSummary = emptyShenlunMicroDrillsSummary();
  if (hasShenlunSmallWorkTables(db)) {
    const mdRows = db
      .prepare(
        `SELECT skill_kind, COUNT(*) AS runs, COALESCE(SUM(total_count), 0) AS items, COALESCE(SUM(correct_count), 0) AS correct
         FROM shenlun_micro_drills
         GROUP BY skill_kind`,
      )
      .all() as Array<{
      skill_kind: string;
      runs: number;
      items: number;
      correct: number;
    }>;
    for (const row of mdRows) {
      const skill: ShenlunMicroDrillSkillKind = MICRO_SKILL_SET.has(row.skill_kind)
        ? (row.skill_kind as ShenlunMicroDrillSkillKind)
        : "trap-hunt";
      const runs = Number(row.runs ?? 0);
      const items = Number(row.items ?? 0);
      const correct = Number(row.correct ?? 0);
      microDrillsSummary.totalRuns += runs;
      microDrillsSummary.totalItems += items;
      microDrillsSummary.totalCorrect += correct;
      microDrillsSummary.bySkill[skill] = { runs, items, correct };
    }
  }

  const prefRows = db
    .prepare(`SELECT key, value_json FROM shenlun_prefs`)
    .all() as Array<{ key: string; value_json: string }>;
  const prefs: Record<string, unknown> = {};
  for (const row of prefRows) {
    try {
      prefs[row.key] = JSON.parse(row.value_json);
    } catch {
      prefs[row.key] = row.value_json;
    }
  }

  const migratedRows = db
    .prepare(`SELECT storage_key FROM migration_log`)
    .all() as Array<{ storage_key: string }>;

  return {
    questions,
    sessions,
    errorCauseCounts,
    errorCauseCountsByQuestion,
    starredAnnotationsCount,
    starredAnnotationsByQuestion,
    pendingReviewQuestionKeys,
    microDrillsSummary,
    prefs,
    migratedKeys: migratedRows.map((row) => row.storage_key),
  };
}

export function getShenlunQuestionWorkspaceData(
  db: DatabaseSync,
  questionKey: string,
  paperId: string,
): ShenlunQuestionWorkspaceData {
  if (!hasShenlunTables(db)) {
    return {
      questionKey,
      draft: null,
      attempts: [],
      reviewsByAttempt: {},
      annotations: [],
      activePaperSession: null,
    };
  }

  const attemptRows = db
    .prepare(
      `SELECT * FROM shenlun_attempts
       WHERE question_key = ?
       ORDER BY updated_at DESC, created_at DESC`,
    )
    .all(questionKey) as Record<string, unknown>[];
  const allAttempts = attemptRows.map(mapAttemptRow);
  const draft = allAttempts.find((item) => item.mode === "draft") ?? null;
  const attempts = allAttempts.filter((item) => item.mode !== "draft");

  const reviewRows = db
    .prepare(
      `SELECT * FROM shenlun_reviews
       WHERE question_key = ?
       ORDER BY updated_at DESC`,
    )
    .all(questionKey) as Record<string, unknown>[];
  const reviewsByAttempt: Record<string, ShenlunReviewRecord[]> = {};
  for (const row of reviewRows) {
    const record = mapReviewRow(row);
    const list = reviewsByAttempt[record.attemptId] ?? [];
    list.push(record);
    reviewsByAttempt[record.attemptId] = list;
  }

  const annRows = db
    .prepare(
      `SELECT * FROM shenlun_annotations
       WHERE question_key = ?
       ORDER BY created_at ASC`,
    )
    .all(questionKey) as Record<string, unknown>[];
  const annotations = annRows.map(mapAnnotationRow);

  const activeSessionRow = db
    .prepare(
      `SELECT * FROM shenlun_paper_sessions
       WHERE paper_id = ? AND completed_at IS NULL AND abandoned_at IS NULL
       ORDER BY started_at DESC LIMIT 1`,
    )
    .get(paperId) as Record<string, unknown> | undefined;

  return {
    questionKey,
    draft,
    attempts,
    reviewsByAttempt,
    annotations,
    activePaperSession: activeSessionRow
      ? mapSessionRow(activeSessionRow)
      : null,
  };
}

export function listShenlunAnnotations(
  db: DatabaseSync,
  options?: { questionKey?: string; starredOnly?: boolean },
): ShenlunAnnotationRecord[] {
  if (!hasShenlunTables(db)) return [];
  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (options?.questionKey) {
    clauses.push("question_key = ?");
    params.push(options.questionKey);
  }
  if (options?.starredOnly) {
    clauses.push("starred = 1");
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db
    .prepare(
      `SELECT * FROM shenlun_annotations ${where} ORDER BY updated_at DESC, created_at DESC`,
    )
    .all(...params) as Record<string, unknown>[];
  return rows.map(mapAnnotationRow);
}

export function listShenlunErrorArchive(
  db: DatabaseSync,
): ShenlunErrorArchiveItem[] {
  if (!hasShenlunTables(db)) return [];
  const attemptRows = db
    .prepare(
      `SELECT id, question_key, paper_id, updated_at
       FROM shenlun_attempts
       WHERE mode != 'draft'
       ORDER BY submitted_at DESC, updated_at DESC`,
    )
    .all() as Array<{
    id: string;
    question_key: string;
    paper_id: string;
    updated_at: number;
  }>;

  const latestByQuestion = new Map<
    string,
    { id: string; paperId: string }
  >();
  for (const row of attemptRows) {
    if (!latestByQuestion.has(row.question_key)) {
      latestByQuestion.set(row.question_key, {
        id: row.id,
        paperId: row.paper_id,
      });
    }
  }
  if (latestByQuestion.size === 0) return [];

  const reviewRows = db
    .prepare(
      `SELECT * FROM shenlun_reviews
       WHERE status IN ('partial', 'missed', 'needs-work')
       ORDER BY updated_at DESC`,
    )
    .all() as Record<string, unknown>[];

  const items: ShenlunErrorArchiveItem[] = [];
  for (const row of reviewRows) {
    const rec = mapReviewRow(row);
    const latest = latestByQuestion.get(rec.questionKey);
    if (!latest || latest.id !== rec.attemptId) continue;
    items.push({
      attemptId: rec.attemptId,
      questionKey: rec.questionKey,
      paperId: latest.paperId,
      itemKind: rec.itemKind,
      itemId: rec.itemId,
      status: rec.status,
      errorCauses: rec.errorCauses,
      matchedQuote: rec.matchedQuote,
      note: rec.note,
      updatedAt: rec.updatedAt,
    });
  }
  return items;
}

export function saveShenlunDraft(
  db: DatabaseSync,
  input: {
    questionKey: string;
    paperId: string;
    paperSessionId?: string | null;
    inputMedium?: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson?: string | null;
    questionHash?: string | null;
    rubricVersion?: string | null;
    now?: number;
  },
): ShenlunAttemptRecord {
  const now = input.now ?? Date.now();
  const medium: ShenlunInputMedium =
    input.inputMedium === "paper" ? "paper" : "keyboard";
  return withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT * FROM shenlun_attempts
         WHERE question_key = ? AND mode = 'draft'
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .get(input.questionKey) as Record<string, unknown> | undefined;

    if (existing) {
      const id = String(existing.id);
      db.prepare(
        `UPDATE shenlun_attempts
         SET paper_session_id = ?, input_medium = ?, answer_text = ?,
             char_count = ?, grid_cells = ?, elapsed_sec = ?,
             scaffold_json = ?, question_hash = ?, rubric_version = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(
        input.paperSessionId ?? null,
        medium,
        input.answerText,
        Math.max(0, Math.round(input.charCount)),
        Math.max(0, Math.round(input.gridCells)),
        Math.max(0, Math.round(input.elapsedSec)),
        input.scaffoldJson ?? null,
        input.questionHash ?? null,
        input.rubricVersion ?? null,
        now,
        id,
      );
      const updated = db
        .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      return mapAttemptRow(updated);
    }

    const id = makeId("sldraft");
    db.prepare(
      `INSERT INTO shenlun_attempts (
         id, question_key, paper_id, paper_session_id, mode, input_medium,
         answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
         question_hash, rubric_version, created_at, updated_at, submitted_at
       ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.paperSessionId ?? null,
      medium,
      input.answerText,
      Math.max(0, Math.round(input.charCount)),
      Math.max(0, Math.round(input.gridCells)),
      Math.max(0, Math.round(input.elapsedSec)),
      input.scaffoldJson ?? null,
      input.questionHash ?? null,
      input.rubricVersion ?? null,
      now,
      now,
    );
    const created = db
      .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAttemptRow(created);
  });
}

export function submitShenlunAttempt(
  db: DatabaseSync,
  input: {
    questionKey: string;
    paperId: string;
    paperSessionId?: string | null;
    mode: Exclude<ShenlunAttemptMode, "draft">;
    inputMedium?: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson?: string | null;
    questionHash?: string | null;
    rubricVersion?: string | null;
    now?: number;
  },
): ShenlunAttemptRecord {
  const now = input.now ?? Date.now();
  const medium: ShenlunInputMedium =
    input.inputMedium === "paper" ? "paper" : "keyboard";
  return withTransaction(db, () => {
    const id = makeId("slatt");
    db.prepare(
      `INSERT INTO shenlun_attempts (
         id, question_key, paper_id, paper_session_id, mode, input_medium,
         answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
         question_hash, rubric_version, created_at, updated_at, submitted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.paperSessionId ?? null,
      input.mode,
      medium,
      input.answerText,
      Math.max(0, Math.round(input.charCount)),
      Math.max(0, Math.round(input.gridCells)),
      Math.max(0, Math.round(input.elapsedSec)),
      input.scaffoldJson ?? null,
      input.questionHash ?? null,
      input.rubricVersion ?? null,
      now,
      now,
      now,
    );

    // 清除当前题草稿，避免提交后还残留旧草稿
    db.prepare(
      `DELETE FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft'`,
    ).run(input.questionKey);

    const row = db
      .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAttemptRow(row);
  });
}

export function upsertShenlunReview(
  db: DatabaseSync,
  input: {
    attemptId: string;
    questionKey: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: readonly string[];
    matchedQuote?: string | null;
    note?: string | null;
    now?: number;
  },
): ShenlunReviewRecord {
  const now = input.now ?? Date.now();
  const causes = normalizeErrorCauses(input.errorCauses);
  const status: ShenlunReviewStatus = REVIEW_STATUS_SET.has(input.status)
    ? input.status
    : "partial";
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_reviews (
         attempt_id, question_key, item_kind, item_id, status,
         error_causes_json, matched_quote, note, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(attempt_id, item_kind, item_id) DO UPDATE SET
         status = excluded.status,
         error_causes_json = excluded.error_causes_json,
         matched_quote = excluded.matched_quote,
         note = excluded.note,
         updated_at = excluded.updated_at`,
    ).run(
      input.attemptId,
      input.questionKey,
      input.itemKind,
      input.itemId,
      status,
      causes.length > 0 ? JSON.stringify(causes) : null,
      input.matchedQuote ?? null,
      input.note ?? null,
      now,
    );

    const row = db
      .prepare(
        `SELECT * FROM shenlun_reviews
         WHERE attempt_id = ? AND item_kind = ? AND item_id = ?`,
      )
      .get(input.attemptId, input.itemKind, input.itemId) as Record<
      string,
      unknown
    >;
    return mapReviewRow(row);
  });
}

export function upsertShenlunAnnotation(
  db: DatabaseSync,
  input: {
    id?: string;
    questionKey: string;
    paperId: string;
    materialId: string;
    paragraphId: string;
    startOffset: number;
    endOffset: number;
    quote: string;
    tag: ShenlunAnnotationTag;
    refinedPhrase?: string | null;
    starred?: boolean;
    now?: number;
  },
): ShenlunAnnotationRecord {
  const now = input.now ?? Date.now();
  const id = input.id && input.id.trim().length > 0 ? input.id.trim() : makeId("slann");
  const tag: ShenlunAnnotationTag = ANNOTATION_TAG_SET.has(input.tag)
    ? input.tag
    : "quote";
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_annotations (
         id, question_key, paper_id, material_id, paragraph_id,
         start_offset, end_offset, quote, tag, refined_phrase,
         starred, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         tag = excluded.tag,
         refined_phrase = excluded.refined_phrase,
         starred = excluded.starred,
         updated_at = excluded.updated_at`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.materialId,
      input.paragraphId,
      Math.max(0, Math.round(input.startOffset)),
      Math.max(0, Math.round(input.endOffset)),
      input.quote,
      tag,
      input.refinedPhrase ?? null,
      input.starred ? 1 : 0,
      now,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_annotations WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAnnotationRow(row);
  });
}

export function deleteShenlunAnnotation(db: DatabaseSync, id: string): boolean {
  const res = db
    .prepare(`DELETE FROM shenlun_annotations WHERE id = ?`)
    .run(id);
  return Number(res.changes ?? 0) > 0;
}

export function startShenlunPaperSession(
  db: DatabaseSync,
  input: {
    paperId: string;
    province: string;
    examMode?: boolean;
    durationLimitSec?: number;
    now?: number;
  },
): ShenlunPaperSessionRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    // 若同卷已有未结束会话，先标为放弃再开新会话
    db.prepare(
      `UPDATE shenlun_paper_sessions
       SET abandoned_at = ?
       WHERE paper_id = ? AND completed_at IS NULL AND abandoned_at IS NULL`,
    ).run(now, input.paperId);

    const id = makeId("slses");
    db.prepare(
      `INSERT INTO shenlun_paper_sessions (
         id, paper_id, province, exam_mode, duration_limit_sec,
         started_at, completed_at, abandoned_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      id,
      input.paperId,
      input.province,
      input.examMode === false ? 0 : 1,
      Math.max(600, Math.round(input.durationLimitSec ?? 9000)),
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapSessionRow(row);
  });
}

export function finishShenlunPaperSession(
  db: DatabaseSync,
  sessionId: string,
  outcome: "complete" | "abandon",
  now: number = Date.now(),
): ShenlunPaperSessionRecord | null {
  return withTransaction(db, () => {
    const col = outcome === "complete" ? "completed_at" : "abandoned_at";
    db.prepare(
      `UPDATE shenlun_paper_sessions SET ${col} = ? WHERE id = ? AND completed_at IS NULL AND abandoned_at IS NULL`,
    ).run(now, sessionId);
    const row = db
      .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
      .get(sessionId) as Record<string, unknown> | undefined;
    return row ? mapSessionRow(row) : null;
  });
}

export function getShenlunPref(
  db: DatabaseSync,
  key: string,
): unknown {
  const row = db
    .prepare(`SELECT value_json FROM shenlun_prefs WHERE key = ?`)
    .get(key) as { value_json: string } | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return row.value_json;
  }
}

export function setShenlunPref(
  db: DatabaseSync,
  key: string,
  value: unknown,
  now: number = Date.now(),
): void {
  db.prepare(
    `INSERT INTO shenlun_prefs (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(value), now);
}

// ============================================================
// 申论 2.0 大作文冲刺兜底工坊（Schema v3）
// ============================================================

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

export function hasShenlunEssayTables(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'shenlun_essay_work'`,
    )
    .get() as { name?: string } | undefined;
  return row?.name === "shenlun_essay_work";
}

function mapEssayWorkRow(row: Record<string, unknown>): ShenlunEssayWorkRecord {
  return {
    questionKey: String(row.question_key),
    drillJson: typeof row.drill_json === "string" ? row.drill_json : null,
    templateId: typeof row.template_id === "string" ? row.template_id : null,
    genre: typeof row.genre === "string" ? row.genre : null,
    slotsJson: typeof row.slots_json === "string" ? row.slots_json : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

function mapEssayAssetRow(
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

export function emptyShenlunEssayStudioSnapshot(): ShenlunEssayStudioSnapshot {
  return {
    workByQuestion: {},
    assets: [],
    starredAnnotations: [],
  };
}

export function listAllShenlunEssayAssets(
  db: DatabaseSync,
): ShenlunEssayAssetRecord[] {
  if (!hasShenlunEssayTables(db)) return [];
  const assetRows = db
    .prepare(`SELECT * FROM shenlun_essay_assets ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  return assetRows.map(mapEssayAssetRow);
}

export function getShenlunEssayStudioSnapshot(
  db: DatabaseSync,
): ShenlunEssayStudioSnapshot {
  const starredAnnotations = listShenlunAnnotations(db, { starredOnly: true });
  if (!hasShenlunEssayTables(db)) {
    return {
      workByQuestion: {},
      assets: [],
      starredAnnotations,
    };
  }

  const workRows = db
    .prepare(`SELECT * FROM shenlun_essay_work ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const workByQuestion: Record<string, ShenlunEssayWorkRecord> = {};
  for (const row of workRows) {
    const rec = mapEssayWorkRow(row);
    workByQuestion[rec.questionKey] = rec;
  }

  const assetRows = db
    .prepare(`SELECT * FROM shenlun_essay_assets ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const assets = assetRows.map(mapEssayAssetRow);

  return {
    workByQuestion,
    assets,
    starredAnnotations,
  };
}

export function saveShenlunEssayWork(
  db: DatabaseSync,
  input: {
    questionKey: string;
    drillJson?: string | null;
    templateId?: string | null;
    genre?: string | null;
    slotsJson?: string | null;
    now?: number;
  },
): ShenlunEssayWorkRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    const existing = db
      .prepare(`SELECT * FROM shenlun_essay_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown> | undefined;
    const prev = existing ? mapEssayWorkRow(existing) : null;

    const drillJson =
      input.drillJson !== undefined ? input.drillJson : (prev?.drillJson ?? null);
    const templateId =
      input.templateId !== undefined
        ? input.templateId
        : (prev?.templateId ?? null);
    const genre =
      input.genre !== undefined ? input.genre : (prev?.genre ?? null);
    const slotsJson =
      input.slotsJson !== undefined ? input.slotsJson : (prev?.slotsJson ?? null);

    db.prepare(
      `INSERT INTO shenlun_essay_work (
         question_key, drill_json, template_id, genre, slots_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(question_key) DO UPDATE SET
         drill_json = excluded.drill_json,
         template_id = excluded.template_id,
         genre = excluded.genre,
         slots_json = excluded.slots_json,
         updated_at = excluded.updated_at`,
    ).run(input.questionKey, drillJson, templateId, genre, slotsJson, now);

    const row = db
      .prepare(`SELECT * FROM shenlun_essay_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown>;
    return mapEssayWorkRow(row);
  });
}

export function upsertShenlunEssayAsset(
  db: DatabaseSync,
  input: {
    id?: string;
    kind: ShenlunEssayAssetKind;
    title: string;
    theme?: string | null;
    payloadJson: string;
    now?: number;
  },
): ShenlunEssayAssetRecord {
  const now = input.now ?? Date.now();
  const id =
    input.id && input.id.trim().length > 0
      ? input.id.trim()
      : makeId(input.kind === "saved_template" ? "sltpl" : "slmat");
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_essay_assets (
         id, kind, title, theme, payload_json, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         theme = excluded.theme,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
    ).run(
      id,
      input.kind,
      input.title.trim(),
      input.theme ?? null,
      input.payloadJson,
      now,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_essay_assets WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapEssayAssetRow(row);
  });
}

export function deleteShenlunEssayAsset(
  db: DatabaseSync,
  id: string,
): boolean {
  const res = db
    .prepare(`DELETE FROM shenlun_essay_assets WHERE id = ?`)
    .run(id);
  return Number(res.changes ?? 0) > 0;
}

// ============================================================
// 申论 2.0 小题专项工坊（Schema v5）
// ============================================================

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

const MICRO_SKILL_SET = new Set<string>([
  "trap-hunt",
  "compress",
  "grouping",
  "gongwen-format",
]);

export function hasShenlunSmallWorkTables(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'shenlun_small_work'`,
    )
    .get() as { name?: string } | undefined;
  return row?.name === "shenlun_small_work";
}

function mapSmallWorkRow(row: Record<string, unknown>): ShenlunSmallWorkRecord {
  return {
    questionKey: String(row.question_key),
    auditJson: typeof row.audit_json === "string" ? row.audit_json : null,
    findJson: typeof row.find_json === "string" ? row.find_json : null,
    bucketsJson: typeof row.buckets_json === "string" ? row.buckets_json : null,
    updatedAt: Number(row.updated_at ?? 0),
  };
}

function mapMicroDrillRow(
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

export function emptyShenlunSmallStudioSnapshot(): ShenlunSmallStudioSnapshot {
  return {
    workByQuestion: {},
    microDrills: [],
    starredAnnotations: [],
  };
}

export function getShenlunSmallStudioSnapshot(
  db: DatabaseSync,
): ShenlunSmallStudioSnapshot {
  const starredAnnotations = listShenlunAnnotations(db, { starredOnly: true });
  if (!hasShenlunSmallWorkTables(db)) {
    return {
      workByQuestion: {},
      microDrills: [],
      starredAnnotations,
    };
  }

  const workRows = db
    .prepare(`SELECT * FROM shenlun_small_work ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const workByQuestion: Record<string, ShenlunSmallWorkRecord> = {};
  for (const row of workRows) {
    const rec = mapSmallWorkRow(row);
    workByQuestion[rec.questionKey] = rec;
  }

  const drillRows = db
    .prepare(
      `SELECT * FROM shenlun_micro_drills ORDER BY created_at DESC LIMIT 60`,
    )
    .all() as Record<string, unknown>[];
  const microDrills = drillRows.map(mapMicroDrillRow);

  return {
    workByQuestion,
    microDrills,
    starredAnnotations,
  };
}

export function saveShenlunSmallWork(
  db: DatabaseSync,
  input: {
    questionKey: string;
    auditJson?: string | null;
    findJson?: string | null;
    bucketsJson?: string | null;
    now?: number;
  },
): ShenlunSmallWorkRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    const existing = db
      .prepare(`SELECT * FROM shenlun_small_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown> | undefined;
    const prev = existing ? mapSmallWorkRow(existing) : null;

    const auditJson =
      input.auditJson !== undefined ? input.auditJson : (prev?.auditJson ?? null);
    const findJson =
      input.findJson !== undefined ? input.findJson : (prev?.findJson ?? null);
    const bucketsJson =
      input.bucketsJson !== undefined
        ? input.bucketsJson
        : (prev?.bucketsJson ?? null);

    db.prepare(
      `INSERT INTO shenlun_small_work (
         question_key, audit_json, find_json, buckets_json, updated_at
       ) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(question_key) DO UPDATE SET
         audit_json = excluded.audit_json,
         find_json = excluded.find_json,
         buckets_json = excluded.buckets_json,
         updated_at = excluded.updated_at`,
    ).run(input.questionKey, auditJson, findJson, bucketsJson, now);

    const row = db
      .prepare(`SELECT * FROM shenlun_small_work WHERE question_key = ?`)
      .get(input.questionKey) as Record<string, unknown>;
    return mapSmallWorkRow(row);
  });
}

export function recordShenlunMicroDrill(
  db: DatabaseSync,
  input: {
    skillKind: ShenlunMicroDrillSkillKind;
    totalCount: number;
    correctCount: number;
    payloadJson?: string | null;
    now?: number;
  },
): ShenlunMicroDrillRecord {
  const now = input.now ?? Date.now();
  const id = makeId("slmd");
  const skillKind: ShenlunMicroDrillSkillKind = MICRO_SKILL_SET.has(
    input.skillKind,
  )
    ? input.skillKind
    : "trap-hunt";
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_micro_drills (
         id, skill_kind, total_count, correct_count, payload_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      skillKind,
      Math.max(0, Math.round(input.totalCount)),
      Math.max(0, Math.round(input.correctCount)),
      input.payloadJson ?? null,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_micro_drills WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapMicroDrillRow(row);
  });
}

