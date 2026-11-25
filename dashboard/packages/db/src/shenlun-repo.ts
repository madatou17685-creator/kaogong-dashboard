import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";

export type ShenlunAttemptMode = "draft" | "initial" | "revision" | "retest";
export type ShenlunInputMedium = "keyboard" | "paper";
export type ShenlunReviewItemKind = "point" | "essay_criterion";
export type ShenlunReviewStatus =
  | "covered"
  | "partial"
  | "missed"
  | "strong"
  | "adequate"
  | "needs-work";

export const SHENLUN_UNIFIED_ERROR_CAUSES = [
  "audit-drift",
  "material-miss",
  "process-as-result",
  "grouping-weak",
  "word-overflow",
  "format-defect",
] as const;

export type ShenlunUnifiedErrorCause =
  (typeof SHENLUN_UNIFIED_ERROR_CAUSES)[number];

export const SHENLUN_ERROR_CAUSE_META: Record<
  ShenlunUnifiedErrorCause,
  { label: string; shortLabel: string; hint: string }
> = {
  "audit-drift": {
    label: "审题偏差",
    shortLabel: "审题偏差",
    hint: "作答对象、材料范围、文体或限定要求抓偏",
  },
  "material-miss": {
    label: "材料漏读",
    shortLabel: "材料漏读",
    hint: "遗漏关键段落或藏在事例背后的隐含采分点",
  },
  "process-as-result": {
    label: "要素混淆",
    shortLabel: "要素混淆",
    hint: "把做法/流程/背景当成效，或把现象当原因",
  },
  "grouping-weak": {
    label: "归并失序",
    shortLabel: "归并失序",
    hint: "分类维度混乱、总括词不准或要点重复堆砌",
  },
  "word-overflow": {
    label: "表达冗余",
    shortLabel: "表达冗余",
    hint: "超字数红线、大白话照抄或语言不够精炼规范",
  },
  "format-defect": {
    label: "格式/结构缺漏",
    shortLabel: "格式结构",
    hint: "公文缺标题/称谓/落款，或大作文论点结构失衡",
  },
};

export const SHENLUN_ANNOTATION_TAGS = [
  "problem",
  "cause",
  "measure",
  "effect",
  "quote",
] as const;

export type ShenlunAnnotationTag = (typeof SHENLUN_ANNOTATION_TAGS)[number];

export const SHENLUN_ANNOTATION_TAG_META: Record<
  ShenlunAnnotationTag,
  { label: string; shortcut: string }
> = {
  problem: { label: "问题/短板", shortcut: "1" },
  cause: { label: "原因/背景", shortcut: "2" },
  measure: { label: "做法/对策", shortcut: "3" },
  effect: { label: "成效/意义", shortcut: "4" },
  quote: { label: "观点/金句", shortcut: "5" },
};

const ERROR_CAUSE_SET = new Set<string>(SHENLUN_UNIFIED_ERROR_CAUSES);
const ANNOTATION_TAG_SET = new Set<string>(SHENLUN_ANNOTATION_TAGS);
const REVIEW_STATUS_SET = new Set<string>([
  "covered",
  "partial",
  "missed",
  "strong",
  "adequate",
  "needs-work",
]);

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

export interface ShenlunOverviewSnapshot {
  questions: Record<string, ShenlunQuestionProgressSummary>;
  sessions: ShenlunPaperSessionRecord[];
  errorCauseCounts: Record<ShenlunUnifiedErrorCause, number>;
  starredAnnotationsCount: number;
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

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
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

export function emptyShenlunOverviewSnapshot(): ShenlunOverviewSnapshot {
  return {
    questions: {},
    sessions: [],
    errorCauseCounts: emptyShenlunErrorCauseCounts(),
    starredAnnotationsCount: 0,
    prefs: {},
    migratedKeys: [],
  };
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
      `SELECT * FROM shenlun_attempts ORDER BY updated_at DESC, created_at DESC`,
    )
    .all() as Record<string, unknown>[];
  const attempts = attemptRows.map(mapAttemptRow);

  const reviewRows = db
    .prepare(`SELECT * FROM shenlun_reviews ORDER BY updated_at DESC`)
    .all() as Record<string, unknown>[];
  const reviewsByAttempt = new Map<string, ShenlunReviewRecord[]>();
  for (const row of reviewRows) {
    const record = mapReviewRow(row);
    const list = reviewsByAttempt.get(record.attemptId) ?? [];
    list.push(record);
    reviewsByAttempt.set(record.attemptId, list);
  }

  const byQuestion = new Map<string, ShenlunAttemptRecord[]>();
  for (const attempt of attempts) {
    const list = byQuestion.get(attempt.questionKey) ?? [];
    list.push(attempt);
    byQuestion.set(attempt.questionKey, list);
  }

  const questions: Record<string, ShenlunQuestionProgressSummary> = {};
  const errorCauseCounts = emptyShenlunErrorCauseCounts();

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
    for (const review of weakReviews) {
      for (const cause of review.errorCauses) {
        questionCauseSet.add(cause);
        errorCauseCounts[cause] += 1;
      }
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

    const latestAny = list[0]!;
    questions[questionKey] = {
      questionKey,
      paperId: latestAny.paperId,
      stage,
      hasDraft: draft !== null,
      submittedCount: submitted.length,
      revisionCount,
      latestAttemptId: latestSubmitted?.id ?? null,
      latestMode: latestSubmitted?.mode ?? (draft ? "draft" : null),
      latestInputMedium:
        latestSubmitted?.inputMedium ?? draft?.inputMedium ?? null,
      latestUpdatedAt: latestAny.updatedAt,
      latestSubmittedAt: latestSubmitted?.submittedAt ?? null,
      latestElapsedSec: latestSubmitted?.elapsedSec ?? draft?.elapsedSec ?? 0,
      latestCharCount: latestSubmitted?.charCount ?? draft?.charCount ?? 0,
      reviewedItemCount: latestReviews.length,
      weakItemCount: weakReviews.length,
      errorCauses: [...questionCauseSet],
    };
  }

  const sessionRows = db
    .prepare(`SELECT * FROM shenlun_paper_sessions ORDER BY started_at DESC`)
    .all() as Record<string, unknown>[];
  const sessions = sessionRows.map(mapSessionRow);

  const starredRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM shenlun_annotations WHERE starred = 1`,
    )
    .get() as { cnt?: number } | undefined;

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
    starredAnnotationsCount: Number(starredRow?.cnt ?? 0),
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
// 旧 15 个 localStorage key → learning.db 幂等无损迁移器
// ============================================================

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mapLegacyCause(cause: unknown): ShenlunUnifiedErrorCause | null {
  if (typeof cause !== "string") return null;
  switch (cause) {
    case "material-reading":
    case "missing-point":
      return "material-miss";
    case "method":
      return "audit-drift";
    case "structure":
      return "grouping-weak";
    case "expression":
      return "word-overflow";
    case "time":
      return "word-overflow";
    default:
      return null;
  }
}

function mapLegacyTag(kind: unknown): ShenlunAnnotationTag {
  if (typeof kind !== "string") return "quote";
  if (kind === "problem" || kind === "issue") return "problem";
  if (kind === "cause" || kind === "reason") return "cause";
  if (kind === "measure" || kind === "action") return "measure";
  if (kind === "effect" || kind === "result") return "effect";
  return "quote";
}

export interface LegacyShenlunMigrationResult {
  migratedKeys: string[];
  importedAttempts: number;
  importedReviews: number;
  importedAnnotations: number;
  importedSessions: number;
  importedMethodLessons: number;
}

export function migrateLegacyShenlunLocalStorage(
  db: DatabaseSync,
  stores: Record<string, string>,
  now: number = Date.now(),
): LegacyShenlunMigrationResult {
  const result: LegacyShenlunMigrationResult = {
    migratedKeys: [],
    importedAttempts: 0,
    importedReviews: 0,
    importedAnnotations: 0,
    importedSessions: 0,
    importedMethodLessons: 0,
  };

  return withTransaction(db, () => {
    const existingKeys = new Set(
      (
        db
          .prepare(`SELECT storage_key FROM migration_log`)
          .all() as Array<{ storage_key: string }>
      ).map((r) => r.storage_key),
    );

    const markMigrated = (key: string, count: number): void => {
      db.prepare(
        `INSERT OR IGNORE INTO migration_log (storage_key, migrated_at, item_count) VALUES (?, ?, ?)`,
      ).run(key, now, count);
      result.migratedKeys.push(key);
    };

    // 1. kg:shenlun:v1 (草稿 + 历史 attempts + 逐点/大作文自评)
    const mainKey = "kg:shenlun:v1";
    if (stores[mainKey] && !existingKeys.has(mainKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[mainKey]);
        if (isObj(parsed) && isObj(parsed.questions)) {
          for (const [questionKey, qVal] of Object.entries(parsed.questions)) {
            if (!isObj(qVal)) continue;
            const paperId = questionKey.split("/")[0] ?? "unknown";

            if (isObj(qVal.draft) && typeof qVal.draft.text === "string" && qVal.draft.text.trim().length > 0) {
              const updatedAt = Number(qVal.draft.updatedAt ?? now);
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_attempts (
                   id, question_key, paper_id, paper_session_id, mode, input_medium,
                   answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                   question_hash, rubric_version, created_at, updated_at, submitted_at
                 ) VALUES (?, ?, ?, NULL, 'draft', 'keyboard', ?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL)`,
              ).run(
                `legacy_draft_${questionKey}`,
                questionKey,
                paperId,
                qVal.draft.text,
                qVal.draft.text.replace(/\s+/g, "").length,
                Number(qVal.draft.occupiedCells ?? 0),
                Number(qVal.draft.elapsedSeconds ?? 0),
                typeof qVal.draft.questionHash === "string" ? qVal.draft.questionHash : null,
                typeof qVal.draft.rubricVersion === "string" ? qVal.draft.rubricVersion : null,
                updatedAt,
                updatedAt,
              );
              result.importedAttempts += 1;
              count += 1;
            }

            if (Array.isArray(qVal.attempts)) {
              for (const rawAttempt of qVal.attempts) {
                if (!isObj(rawAttempt) || typeof rawAttempt.id !== "string") continue;
                const mode: ShenlunAttemptMode =
                  rawAttempt.mode === "revision" || rawAttempt.mode === "retest"
                    ? rawAttempt.mode
                    : "initial";
                const text = typeof rawAttempt.text === "string" ? rawAttempt.text : "";
                const submittedAt = Number(rawAttempt.submittedAt ?? now);
                db.prepare(
                  `INSERT OR IGNORE INTO shenlun_attempts (
                     id, question_key, paper_id, paper_session_id, mode, input_medium,
                     answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                     question_hash, rubric_version, created_at, updated_at, submitted_at
                   ) VALUES (?, ?, ?, NULL, ?, 'keyboard', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
                ).run(
                  rawAttempt.id,
                  questionKey,
                  paperId,
                  mode,
                  text,
                  text.replace(/\s+/g, "").length,
                  Number(rawAttempt.occupiedCells ?? 0),
                  Number(rawAttempt.elapsedSeconds ?? 0),
                  typeof rawAttempt.questionHash === "string" ? rawAttempt.questionHash : null,
                  typeof rawAttempt.rubricVersion === "string" ? rawAttempt.rubricVersion : null,
                  submittedAt,
                  submittedAt,
                  submittedAt,
                );
                result.importedAttempts += 1;
                count += 1;

                if (isObj(rawAttempt.pointReviews)) {
                  for (const [pointId, rawPr] of Object.entries(rawAttempt.pointReviews)) {
                    if (!isObj(rawPr) || !REVIEW_STATUS_SET.has(String(rawPr.status))) continue;
                    const mappedCause = mapLegacyCause(rawPr.cause);
                    db.prepare(
                      `INSERT OR IGNORE INTO shenlun_reviews (
                         attempt_id, question_key, item_kind, item_id, status,
                         error_causes_json, matched_quote, note, updated_at
                       ) VALUES (?, ?, 'point', ?, ?, ?, ?, ?, ?)`,
                    ).run(
                      rawAttempt.id,
                      questionKey,
                      pointId,
                      String(rawPr.status),
                      mappedCause ? JSON.stringify([mappedCause]) : null,
                      typeof rawPr.quote === "string" ? rawPr.quote : null,
                      typeof rawPr.note === "string" ? rawPr.note : null,
                      Number(rawPr.updatedAt ?? submittedAt),
                    );
                    result.importedReviews += 1;
                  }
                }

                if (isObj(rawAttempt.essayReviews)) {
                  for (const [criterionId, rawEr] of Object.entries(rawAttempt.essayReviews)) {
                    if (!isObj(rawEr) || !REVIEW_STATUS_SET.has(String(rawEr.rating))) continue;
                    db.prepare(
                      `INSERT OR IGNORE INTO shenlun_reviews (
                         attempt_id, question_key, item_kind, item_id, status,
                         error_causes_json, matched_quote, note, updated_at
                       ) VALUES (?, ?, 'essay_criterion', ?, ?, NULL, NULL, ?, ?)`,
                    ).run(
                      rawAttempt.id,
                      questionKey,
                      criterionId,
                      String(rawEr.rating),
                      typeof rawEr.note === "string" ? rawEr.note : null,
                      Number(rawEr.updatedAt ?? submittedAt),
                    );
                    result.importedReviews += 1;
                  }
                }
              }
            }
          }
        }
      } catch {
        // 坏 JSON 忽略，不阻断其它 key
      }
      markMigrated(mainKey, count);
    }

    // 2. kg:shenlun-paper:v1 (整卷会话)
    const paperKey = "kg:shenlun-paper:v1";
    if (stores[paperKey] && !existingKeys.has(paperKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[paperKey]);
        if (isObj(parsed)) {
          const insertSession = (raw: unknown, completed: boolean): void => {
            if (!isObj(raw) || typeof raw.paperId !== "string") return;
            const id =
              typeof raw.sessionId === "string"
                ? raw.sessionId
                : makeId("slses_leg");
            const province = raw.paperId.startsWith("zhejiang")
              ? "zhejiang-a"
              : "jiangsu-a";
            db.prepare(
              `INSERT OR IGNORE INTO shenlun_paper_sessions (
                 id, paper_id, province, exam_mode, duration_limit_sec,
                 started_at, completed_at, abandoned_at
               ) VALUES (?, ?, ?, 1, 9000, ?, ?, NULL)`,
            ).run(
              id,
              raw.paperId,
              province,
              Number(raw.startedAt ?? now),
              completed ? Number(raw.completedAt ?? now) : null,
            );
            result.importedSessions += 1;
            count += 1;
          };
          if (isObj(parsed.active)) {
            for (const s of Object.values(parsed.active)) insertSession(s, false);
          }
          if (isObj(parsed.completed)) {
            for (const s of Object.values(parsed.completed)) insertSession(s, true);
          }
        }
      } catch {
        // ignore
      }
      markMigrated(paperKey, count);
    }

    // 3. kg:shenlun-annotation:v1 (材料批注)
    const annKey = "kg:shenlun-annotation:v1";
    if (stores[annKey] && !existingKeys.has(annKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[annKey]);
        if (isObj(parsed) && isObj(parsed.byScope)) {
          for (const [scopeKey, list] of Object.entries(parsed.byScope)) {
            if (!Array.isArray(list)) continue;
            const paperId = scopeKey.split("/")[0] ?? "unknown";
            for (const item of list) {
              if (!isObj(item) || typeof item.id !== "string") continue;
              const quote = typeof item.quote === "string" ? item.quote : "";
              if (!quote) continue;
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_annotations (
                   id, question_key, paper_id, material_id, paragraph_id,
                   start_offset, end_offset, quote, tag, refined_phrase,
                   starred, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
              ).run(
                item.id,
                scopeKey,
                paperId,
                typeof item.materialId === "string" ? item.materialId : "m1",
                typeof item.paragraphId === "string" ? item.paragraphId : "m1-p1",
                Number(item.start ?? 0),
                Number(item.end ?? quote.length),
                quote,
                mapLegacyTag(item.tag ?? item.kind),
                typeof item.note === "string" && item.note.trim().length > 0
                  ? item.note.trim()
                  : null,
                Number(item.createdAt ?? now),
                Number(item.updatedAt ?? now),
              );
              result.importedAnnotations += 1;
              count += 1;
            }
          }
        }
      } catch {
        // ignore
      }
      markMigrated(annKey, count);
    }

    // 4. kg:shenlun-essay-outline:v1 (大作文提纲合并入草稿 scaffold_json)
    const outlineKey = "kg:shenlun-essay-outline:v1";
    if (stores[outlineKey] && !existingKeys.has(outlineKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[outlineKey]);
        if (isObj(parsed) && isObj(parsed.outlines)) {
          for (const [questionKey, outline] of Object.entries(parsed.outlines)) {
            if (!isObj(outline)) continue;
            const paperId = questionKey.split("/")[0] ?? "unknown";
            const scaffold = JSON.stringify({ essayOutline: outline });
            const existingDraft = db
              .prepare(
                `SELECT id FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft' LIMIT 1`,
              )
              .get(questionKey) as { id?: string } | undefined;
            if (existingDraft?.id) {
              db.prepare(
                `UPDATE shenlun_attempts SET scaffold_json = COALESCE(scaffold_json, ?), updated_at = ? WHERE id = ?`,
              ).run(scaffold, now, existingDraft.id);
            } else {
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_attempts (
                   id, question_key, paper_id, paper_session_id, mode, input_medium,
                   answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                   question_hash, rubric_version, created_at, updated_at, submitted_at
                 ) VALUES (?, ?, ?, NULL, 'draft', 'keyboard', '', 0, 0, 0, ?, NULL, NULL, ?, ?, NULL)`,
              ).run(
                `legacy_outline_${questionKey}`,
                questionKey,
                paperId,
                scaffold,
                Number(outline.updatedAt ?? now),
                Number(outline.updatedAt ?? now),
              );
            }
            count += 1;
          }
        }
      } catch {
        // ignore
      }
      markMigrated(outlineKey, count);
    }

    // 5. kg:tutorial:v1:shenlun-fangfa (方法论阅读进度 → lesson_progress)
    const methodKey = "kg:tutorial:v1:shenlun-fangfa";
    if (stores[methodKey] && !existingKeys.has(methodKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[methodKey]);
        if (isObj(parsed) && isObj(parsed.pages)) {
          for (const [lessonId, pageState] of Object.entries(parsed.pages)) {
            if (!isObj(pageState)) continue;
            const read = pageState.read === true || Number(pageState.readPercent ?? 0) >= 85;
            const pct = Math.min(100, Math.max(0, Math.round(Number(pageState.readPercent ?? (read ? 100 : 0)))));
            const ts = Number(pageState.lastVisitedAt ?? now);
            db.prepare(
              `INSERT OR IGNORE INTO lesson_progress (
                 course_key, lesson_id, status, read_percent, bookmarked,
                 last_visited_at, methods_read_at, mastered_at
               ) VALUES ('shenlun-fangfa', ?, ?, ?, ?, ?, ?, NULL)`,
            ).run(
              lessonId,
              read ? "methods_read" : "unstarted",
              pct,
              pageState.bookmarked === true ? 1 : 0,
              ts,
              read ? ts : null,
            );
            result.importedMethodLessons += 1;
            count += 1;
          }
        }
      } catch {
        // ignore
      }
      markMigrated(methodKey, count);
    }

    // 其余已弃用旧 key 直接标记已迁移（避免反复检测）
    for (const retiredKey of [
      "kg:shenlun-hub:v1:errors",
      "kg:shenlun-hub:v1:plan",
      "kg:shenlun-hub:v1:target",
      "kg:shenlun-template:v1",
      "kg:shenlun-essay-train:v1",
      "kg:shenlun-method-workbench:v1",
      "kg:shenlun-method-guide:v1",
      "kg:shenlun-queue:v1",
      "kg:shenlun-material-view:v1",
      "kg:shenlun-draft-handoff:v1",
    ]) {
      if (stores[retiredKey] && !existingKeys.has(retiredKey)) {
        markMigrated(retiredKey, 0);
      }
    }

    return result;
  });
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

