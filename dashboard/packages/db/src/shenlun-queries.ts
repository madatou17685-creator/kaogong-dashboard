import type { DatabaseSync } from "node:sqlite";
import {
  REVIEW_STATUS_SET,
  type ShenlunAttemptMode,
  type ShenlunInputMedium,
  type ShenlunReviewStatus,
  type ShenlunUnifiedErrorCause,
} from "./shenlun-common.ts";
import {
  MICRO_SKILL_SET,
  emptyShenlunErrorCauseCounts,
  emptyShenlunMicroDrillsSummary,
  emptyShenlunOverviewSnapshot,
  hasShenlunSmallWorkTables,
  hasShenlunTables,
  isWeakReviewStatus,
  mapAnnotationRow,
  mapAttemptRow,
  mapReviewRow,
  mapSessionRow,
  parseErrorCauses,
  type ShenlunAnnotationRecord,
  type ShenlunErrorArchiveItem,
  type ShenlunMicroDrillSkillKind,
  type ShenlunOverviewSnapshot,
  type ShenlunQuestionProgressSummary,
  type ShenlunQuestionStage,
  type ShenlunQuestionWorkspaceData,
  type ShenlunReviewRecord,
} from "./shenlun-types.ts";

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
      const skill: ShenlunMicroDrillSkillKind = MICRO_SKILL_SET.has(
        row.skill_kind,
      )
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

  const latestByQuestion = new Map<string, { id: string; paperId: string }>();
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

export function getShenlunPref(db: DatabaseSync, key: string): unknown {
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
