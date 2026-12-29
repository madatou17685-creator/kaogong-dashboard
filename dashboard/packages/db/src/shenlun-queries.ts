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
  hasShenlunAiFeedbackTable,
  hasShenlunEssayTables,
  hasShenlunSmallWorkTables,
  hasShenlunTables,
  isWeakReviewStatus,
  mapAiFeedbackRow,
  mapAnnotationRow,
  mapAttemptRow,
  mapEssayWorkRow,
  mapReviewRow,
  mapSessionRow,
  mapSmallWorkRow,
  parseErrorCauses,
  type ShenlunAiFeedbackRecord,
  type ShenlunAnnotationRecord,
  type ShenlunErrorArchiveItem,
  type ShenlunEssayWorkRecord,
  type ShenlunMicroDrillSkillKind,
  type ShenlunOverviewSnapshot,
  type ShenlunPaperSessionReport,
  type ShenlunPaperSessionReportItem,
  type ShenlunQuestionProgressSummary,
  type ShenlunQuestionStage,
  type ShenlunQuestionWorkspaceData,
  type ShenlunReviewRecord,
  type ShenlunRevisionGrowthSummary,
  type ShenlunSmallWorkRecord,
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

/** 汇总单场整卷模考的成绩单明细（每题用时、字数与整卷实际耗时） */
export function getShenlunPaperSessionReport(
  db: DatabaseSync,
  sessionId: string,
): ShenlunPaperSessionReport | null {
  if (!hasShenlunTables(db)) return null;
  const sessionRow = db
    .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
    .get(sessionId) as Record<string, unknown> | undefined;
  if (!sessionRow) return null;
  const session = mapSessionRow(sessionRow);

  const attemptRows = db
    .prepare(
      `SELECT id, question_key, input_medium, char_count, grid_cells, elapsed_sec, updated_at
       FROM shenlun_attempts
       WHERE paper_session_id = ? AND mode != 'draft'
       ORDER BY updated_at DESC`,
    )
    .all(sessionId) as Array<{
    id: string;
    question_key: string;
    input_medium: string;
    char_count: number;
    grid_cells: number;
    elapsed_sec: number;
  }>;

  const seen = new Set<string>();
  const items: ShenlunPaperSessionReportItem[] = [];
  let totalChars = 0;
  let totalQuestionElapsedSec = 0;

  for (const row of attemptRows) {
    if (seen.has(row.question_key)) continue;
    seen.add(row.question_key);
    const charCount = Number(row.char_count ?? 0);
    const elapsedSec = Number(row.elapsed_sec ?? 0);
    totalChars += charCount;
    totalQuestionElapsedSec += elapsedSec;
    items.push({
      questionKey: row.question_key,
      attemptId: row.id,
      charCount,
      gridCells: Number(row.grid_cells ?? 0),
      elapsedSec,
      inputMedium: row.input_medium === "paper" ? "paper" : "keyboard",
    });
  }

  const endMs = session.completedAt ?? session.abandonedAt ?? Date.now();
  const wallElapsedSec = Math.max(0, Math.round((endMs - session.startedAt) / 1000));

  return {
    sessionId: session.id,
    paperId: session.paperId,
    durationLimitSec: session.durationLimitSec,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    wallElapsedSec,
    totalChars,
    totalQuestionElapsedSec,
    items,
  };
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
       ORDER BY COALESCE(submitted_at, updated_at) DESC, updated_at DESC`,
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
    const latestReviewedSubmitted =
      submitted.find(
        (item) => (reviewsByAttempt.get(item.id)?.length ?? 0) > 0,
      ) ?? latestSubmitted;
    const revisionCount = submitted.filter(
      (item) => item.mode === "revision" || item.mode === "retest",
    ).length;

    const latestReviews = latestSubmitted
      ? (reviewsByAttempt.get(latestSubmitted.id) ?? [])
      : [];
    const errorSourceReviews = latestReviewedSubmitted
      ? (reviewsByAttempt.get(latestReviewedSubmitted.id) ?? [])
      : [];
    const weakReviews = latestReviews.filter((r) =>
      isWeakReviewStatus(r.status),
    );
    const errorWeakReviews = errorSourceReviews.filter((r) =>
      isWeakReviewStatus(r.status),
    );
    const questionCauseSet = new Set<ShenlunUnifiedErrorCause>();
    const questionCauseCounts = emptyShenlunErrorCauseCounts();
    let hasQuestionCause = false;
    for (const review of errorWeakReviews) {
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
    } else if (
      typeof expectedCount === "number" &&
      expectedCount > 0 &&
      latestReviews.length < expectedCount
    ) {
      stage = "reviewing";
    } else if (weakReviews.length > 0) {
      stage = "needs-revision";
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
      weakItemCount: errorWeakReviews.length,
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

  const studioSmallKeys: string[] = [];
  if (hasShenlunSmallWorkTables(db)) {
    const swRows = db
      .prepare(`SELECT question_key FROM shenlun_small_work`)
      .all() as Array<{ question_key: string }>;
    for (const row of swRows) {
      studioSmallKeys.push(row.question_key);
    }
  }
  const studioEssayKeys: string[] = [];
  if (hasShenlunEssayTables(db)) {
    const ewRows = db
      .prepare(`SELECT question_key FROM shenlun_essay_work`)
      .all() as Array<{ question_key: string }>;
    for (const row of ewRows) {
      studioEssayKeys.push(row.question_key);
    }
  }

  return {
    questions,
    sessions,
    errorCauseCounts,
    errorCauseCountsByQuestion,
    starredAnnotationsCount,
    starredAnnotationsByQuestion,
    pendingReviewQuestionKeys,
    microDrillsSummary,
    studioWorkKeys: {
      small: studioSmallKeys,
      essay: studioEssayKeys,
    },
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
      aiFeedbackByAttempt: {},
      annotations: [],
      paperAnnotations: [],
      smallWork: null,
      essayWork: null,
      activePaperSession: null,
    };
  }

  const attemptRows = db
    .prepare(
      `SELECT * FROM shenlun_attempts
       WHERE question_key = ?
       ORDER BY COALESCE(submitted_at, updated_at) DESC, updated_at DESC`,
    )
    .all(questionKey) as Record<string, unknown>[];
  const allAttempts = attemptRows.map(mapAttemptRow);
  const activeSessionRow = db
    .prepare(
      `SELECT * FROM shenlun_paper_sessions
       WHERE paper_id = ? AND completed_at IS NULL AND abandoned_at IS NULL
       ORDER BY started_at DESC LIMIT 1`,
    )
    .get(paperId) as Record<string, unknown> | undefined;
  const activePaperSession = activeSessionRow
    ? mapSessionRow(activeSessionRow)
    : null;
  const activeExamSessionId = activePaperSession?.examMode
    ? activePaperSession.id
    : null;

  const drafts = allAttempts.filter((item) => item.mode === "draft");
  const draft = activeExamSessionId
    ? (drafts.find((item) => item.paperSessionId === activeExamSessionId) ??
      null)
    : (drafts.find((item) => item.paperSessionId === null) ??
      drafts[0] ??
      null);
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

  const aiFeedbackByAttempt: Record<string, ShenlunAiFeedbackRecord> = {};
  if (hasShenlunAiFeedbackTable(db)) {
    const aiRows = db
      .prepare(
        `SELECT * FROM shenlun_ai_feedback
         WHERE question_key = ?
         ORDER BY updated_at DESC`,
      )
      .all(questionKey) as Record<string, unknown>[];
    for (const row of aiRows) {
      const rec = mapAiFeedbackRow(row);
      aiFeedbackByAttempt[rec.attemptId] = rec;
    }
  }

  const paperAnnRows = db
    .prepare(
      `SELECT * FROM shenlun_annotations
       WHERE paper_id = ?
       ORDER BY created_at ASC`,
    )
    .all(paperId) as Record<string, unknown>[];
  const paperAnnotations = paperAnnRows.map(mapAnnotationRow);
  const annotations = paperAnnotations.filter(
    (ann) => ann.questionKey === questionKey,
  );

  let smallWork: ShenlunSmallWorkRecord | null = null;
  if (hasShenlunSmallWorkTables(db)) {
    const swRow = db
      .prepare(`SELECT * FROM shenlun_small_work WHERE question_key = ?`)
      .get(questionKey) as Record<string, unknown> | undefined;
    if (swRow) smallWork = mapSmallWorkRow(swRow);
  }

  let essayWork: ShenlunEssayWorkRecord | null = null;
  if (hasShenlunEssayTables(db)) {
    const ewRow = db
      .prepare(`SELECT * FROM shenlun_essay_work WHERE question_key = ?`)
      .get(questionKey) as Record<string, unknown> | undefined;
    if (ewRow) essayWork = mapEssayWorkRow(ewRow);
  }

  return {
    questionKey,
    draft,
    attempts,
    reviewsByAttempt,
    aiFeedbackByAttempt,
    annotations,
    paperAnnotations,
    smallWork,
    essayWork,
    activePaperSession,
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
       ORDER BY COALESCE(submitted_at, updated_at) DESC, updated_at DESC`,
    )
    .all() as Array<{
    id: string;
    question_key: string;
    paper_id: string;
    updated_at: number;
  }>;

  const reviewedAttemptIds = new Set(
    (
      db
        .prepare(`SELECT DISTINCT attempt_id FROM shenlun_reviews`)
        .all() as Array<{ attempt_id: string }>
    ).map((r) => r.attempt_id),
  );

  // 优先定位每题最新一份「已存在自评记录」的提交稿，避免二稿刚提交尚未自评时清空旧错因档案
  const latestByQuestion = new Map<string, { id: string; paperId: string }>();
  for (const row of attemptRows) {
    if (!reviewedAttemptIds.has(row.id)) continue;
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
          OR (status = 'adequate' AND error_causes_json IS NOT NULL AND error_causes_json != '[]')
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

/** 汇总每题首稿 → 最新稿的字数、命中覆盖率与 AI 估分/定档成长变化 */
export function listShenlunRevisionGrowthMap(
  db: DatabaseSync,
): Record<string, ShenlunRevisionGrowthSummary> {
  if (!hasShenlunTables(db)) return {};

  const attemptRows = db
    .prepare(
      `SELECT id, question_key, char_count, COALESCE(submitted_at, updated_at) AS ts
       FROM shenlun_attempts
       WHERE mode != 'draft'
       ORDER BY ts ASC, updated_at ASC`,
    )
    .all() as Array<{
    id: string;
    question_key: string;
    char_count: number;
    ts: number;
  }>;

  if (attemptRows.length === 0) return {};

  const reviewRows = db
    .prepare(`SELECT attempt_id, status FROM shenlun_reviews`)
    .all() as Array<{ attempt_id: string; status: string }>;
  const reviewStatsByAttempt = new Map<
    string,
    { reviewed: number; covered: number }
  >();
  for (const row of reviewRows) {
    const cur = reviewStatsByAttempt.get(row.attempt_id) ?? {
      reviewed: 0,
      covered: 0,
    };
    cur.reviewed += 1;
    if (row.status === "covered" || row.status === "strong") {
      cur.covered += 1;
    }
    reviewStatsByAttempt.set(row.attempt_id, cur);
  }

  const aiByAttempt = new Map<
    string,
    { score: number | null; tier: string | null }
  >();
  if (hasShenlunAiFeedbackTable(db)) {
    const aiRows = db
      .prepare(
        `SELECT attempt_id, estimated_score, tier FROM shenlun_ai_feedback`,
      )
      .all() as Array<{
      attempt_id: string;
      estimated_score: number | null;
      tier: string | null;
    }>;
    for (const row of aiRows) {
      aiByAttempt.set(row.attempt_id, {
        score:
          typeof row.estimated_score === "number" ? row.estimated_score : null,
        tier: typeof row.tier === "string" && row.tier ? row.tier : null,
      });
    }
  }

  const attemptsByQuestion = new Map<string, typeof attemptRows>();
  for (const row of attemptRows) {
    const list = attemptsByQuestion.get(row.question_key) ?? [];
    list.push(row);
    attemptsByQuestion.set(row.question_key, list);
  }

  const out: Record<string, ShenlunRevisionGrowthSummary> = {};
  for (const [questionKey, list] of attemptsByQuestion.entries()) {
    const first = list[0]!;
    const latest = list[list.length - 1]!;
    const firstRev = reviewStatsByAttempt.get(first.id) ?? {
      reviewed: 0,
      covered: 0,
    };
    const latestRev = reviewStatsByAttempt.get(latest.id) ?? {
      reviewed: 0,
      covered: 0,
    };
    const firstAi = aiByAttempt.get(first.id);
    const latestAi = aiByAttempt.get(latest.id);
    const latestChar = Number(latest.char_count ?? 0);
    const firstChar = Number(first.char_count ?? 0);

    out[questionKey] = {
      questionKey,
      firstCharCount: firstChar,
      latestCharCount: latestChar,
      charDelta: latestChar - firstChar,
      firstCoveredCount: firstRev.covered,
      firstReviewedCount: firstRev.reviewed,
      latestCoveredCount: latestRev.covered,
      latestReviewedCount: latestRev.reviewed,
      firstAiScore: firstAi?.score ?? null,
      latestAiScore: latestAi?.score ?? null,
      latestAiTier: latestAi?.tier ?? firstAi?.tier ?? null,
    };
  }
  return out;
}

/** 提取每题最新一份二稿（无二稿则回退最新已提交稿）的正文，供复盘中心「一键收金句入卡」 */
export function listShenlunLatestRevisionTexts(
  db: DatabaseSync,
): Record<
  string,
  {
    attemptId: string;
    mode: string;
    answerText: string;
    submittedAt: number;
  }
> {
  if (!hasShenlunTables(db)) return {};
  const rows = db
    .prepare(
      `SELECT id, question_key, mode, answer_text, COALESCE(submitted_at, updated_at) AS ts
       FROM shenlun_attempts
       WHERE mode != 'draft' AND TRIM(COALESCE(answer_text, '')) != ''
       ORDER BY
         CASE WHEN mode = 'revision' THEN 0 ELSE 1 END ASC,
         ts DESC,
         updated_at DESC`,
    )
    .all() as Array<{
    id: string;
    question_key: string;
    mode: string;
    answer_text: string;
    ts: number;
  }>;

  const out: Record<
    string,
    {
      attemptId: string;
      mode: string;
      answerText: string;
      submittedAt: number;
    }
  > = {};
  for (const row of rows) {
    if (out[row.question_key]) continue;
    out[row.question_key] = {
      attemptId: row.id,
      mode: row.mode,
      answerText: row.answer_text,
      submittedAt: Number(row.ts ?? 0),
    };
  }
  return out;
}

export function getShenlunPref(db: DatabaseSync, key: string): unknown {
  if (!hasShenlunTables(db)) return undefined;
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
