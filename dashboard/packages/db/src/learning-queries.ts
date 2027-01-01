import type { DatabaseSync } from "node:sqlite";
import { extractXingceStabilityDays } from "./fsrs.ts";
import {
  hasColumn,
  hasTable,
  normalizeErrorTags,
  type LessonStatus,
} from "./learning-common.ts";
import {
  parseJsonStringArray,
  type CourseLearningSnapshot,
  type CourseLearningSummary,
  type CourseQueryFilterOptions,
  type DueReviewItem,
  type InteractiveBlockState,
  type LearningAnnotationRecord,
  type LearningLessonState,
  type LearningNoteRecord,
  type LearningQuestionState,
  type NotebookSnapshot,
  type PracticeLedgerSnapshot,
  type PracticeQuestionLedgerItem,
} from "./learning-types.ts";

export interface ActiveQbankMockInfo {
  activeSetKeys: Set<string>;
  activeQuestionKeys: Set<string>;
  activeBanks: Set<string>;
}

function parseQbankSetNo(
  lessonId: string | null,
  questionId: string,
): number | null {
  if (lessonId) {
    const m = /^set-(\d+)$/.exec(lessonId);
    if (m) {
      const n = Number(m[1]);
      if (Number.isInteger(n) && n > 0) return n;
    }
  }
  const m2 = /-s(\d+)-q\d+$/i.exec(questionId);
  if (m2) {
    const n = Number(m2[1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

/**
 * 读取当前存在 `status = 'in_progress'` 的题库模考会话（防剧透红线）：
 * 正在进行中的套题题目绝不能提前出现在统一到期复习队列或跨模块错题池中。
 */
export function getActiveQbankMockInfo(db: DatabaseSync): ActiveQbankMockInfo {
  const activeSetKeys = new Set<string>();
  const activeQuestionKeys = new Set<string>();
  const activeBanks = new Set<string>();

  if (!hasTable(db, "qbank_sessions")) {
    return { activeSetKeys, activeQuestionKeys, activeBanks };
  }

  const rows = db
    .prepare(
      `SELECT bank_key, set_no, answers_json
       FROM qbank_sessions
       WHERE mode = 'mock' AND status = 'in_progress'`,
    )
    .all() as Array<{
    bank_key: string;
    set_no: number;
    answers_json: string | null;
  }>;

  for (const row of rows) {
    activeBanks.add(row.bank_key);
    if (Number.isInteger(row.set_no) && row.set_no > 0) {
      activeSetKeys.add(`${row.bank_key}::${row.set_no}`);
    }
    if (row.answers_json) {
      try {
        const parsed: unknown = JSON.parse(row.answers_json);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          for (const qId of Object.keys(parsed as Record<string, unknown>)) {
            activeQuestionKeys.add(`${row.bank_key}::${qId}`);
          }
        }
      } catch {
        // 忽略损坏 JSON，仍按 set_no 拦截整套
      }
    }
  }

  return { activeSetKeys, activeQuestionKeys, activeBanks };
}

export function isBlockedByActiveQbankMock(
  courseKey: string,
  questionId: string,
  lessonId: string | null,
  mockInfo: ActiveQbankMockInfo,
): boolean {
  if (!courseKey.startsWith("qbank:")) return false;
  const bankKey = courseKey.slice("qbank:".length);
  if (!mockInfo.activeBanks.has(bankKey)) return false;
  if (mockInfo.activeQuestionKeys.has(`${bankKey}::${questionId}`)) return true;
  const setNo = parseQbankSetNo(lessonId, questionId);
  if (setNo === null) return true;
  return mockInfo.activeSetKeys.has(`${bankKey}::${setNo}`);
}

function isExcludedCourse(
  courseKey: string,
  excluded: ReadonlySet<string>,
  excludedPrefixes: readonly string[],
): boolean {
  if (excluded.has(courseKey)) return true;
  return excludedPrefixes.some((prefix) => courseKey.startsWith(prefix));
}

function isAllowedQuestion(
  courseKey: string,
  questionId: string,
  validByCourse?: ReadonlyMap<string, ReadonlySet<string>>,
): boolean {
  if (!validByCourse) return true;
  const set = validByCourse.get(courseKey);
  return set ? set.has(questionId) : false;
}

export function getCourseLearningSnapshot(
  db: DatabaseSync,
  courseKey: string,
  options?: { annotationTargetIds?: readonly string[] },
): CourseLearningSnapshot {
  const meta = db
    .prepare(
      `SELECT last_lesson_id, last_visited_at FROM course_meta WHERE course_key = ?`,
    )
    .get(courseKey) as
    | { last_lesson_id: string | null; last_visited_at: number | null }
    | undefined;

  const lessons: Record<string, LearningLessonState> = {};
  const lessonRows = db
    .prepare(
      `SELECT course_key, lesson_id, status, read_percent, bookmarked, last_visited_at, methods_read_at, mastered_at
       FROM lesson_progress WHERE course_key = ?`,
    )
    .all(courseKey) as Array<{
    course_key: string;
    lesson_id: string;
    status: LessonStatus;
    read_percent: number;
    bookmarked: number;
    last_visited_at: number | null;
    methods_read_at: number | null;
    mastered_at: number | null;
  }>;
  for (const row of lessonRows) {
    lessons[row.lesson_id] = {
      courseKey: row.course_key,
      lessonId: row.lesson_id,
      status: row.status,
      readPercent: row.read_percent,
      bookmarked: row.bookmarked === 1,
      lastVisitedAt: row.last_visited_at,
      methodsReadAt: row.methods_read_at,
      masteredAt: row.mastered_at,
    };
  }

  const attemptStats = new Map<
    string,
    {
      count: number;
      firstCorrect: boolean | null;
      latestCorrect: boolean | null;
      latestAt: number | null;
    }
  >();
  const attemptRows = db
    .prepare(
      `SELECT question_id, correct, at
       FROM question_attempts
       WHERE course_key = ?
       ORDER BY at ASC, id ASC`,
    )
    .all(courseKey) as Array<{
    question_id: string;
    correct: number;
    at: number;
  }>;
  for (const row of attemptRows) {
    const existing = attemptStats.get(row.question_id);
    if (!existing) {
      attemptStats.set(row.question_id, {
        count: 1,
        firstCorrect: row.correct === 1,
        latestCorrect: row.correct === 1,
        latestAt: row.at,
      });
    } else {
      existing.count += 1;
      existing.latestCorrect = row.correct === 1;
      existing.latestAt = row.at;
    }
  }

  const questions: Record<string, LearningQuestionState> = {};
  const qRows = db
    .prepare(`SELECT * FROM question_states WHERE course_key = ?`)
    .all(courseKey) as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    current_choice: string | null;
    current_correct: number | null;
    current_at: number | null;
    draft_choice: string | null;
    draft_excluded_json: string | null;
    draft_payload: string | null;
    favorite: number;
    error_tags_json: string | null;
    due_at: number | null;
    streak: number;
    first_attempt_untraceable: number;
    fsrs_state_json?: string | null;
    lapses?: number;
    leech?: number;
  }>;
  for (const row of qRows) {
    const stats = attemptStats.get(row.question_id);
    const lapses = typeof row.lapses === "number" ? row.lapses : 0;
    const fsrsMeta = extractXingceStabilityDays({
      fsrsStateJson: row.fsrs_state_json ?? null,
      dueAt: row.due_at,
      streak: row.streak,
      lastReviewAt: stats?.latestAt ?? row.current_at ?? null,
      lapses,
    });
    questions[row.question_id] = {
      courseKey: row.course_key,
      questionId: row.question_id,
      lessonId: row.lesson_id,
      currentChoice: row.current_choice,
      currentCorrect:
        row.current_correct === null ? null : row.current_correct === 1,
      currentAt: row.current_at,
      draftChoice: row.draft_choice,
      draftExcludedKeys: parseJsonStringArray(row.draft_excluded_json),
      draftPayload: row.draft_payload,
      favorite: row.favorite === 1,
      errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
      dueAt: row.due_at,
      streak: row.streak,
      firstAttemptUntraceable: row.first_attempt_untraceable === 1,
      lapses,
      leech: row.leech === 1,
      fsrsStabilityDays: fsrsMeta.stabilityDays,
      fsrsDifficulty: fsrsMeta.difficulty,
      fsrsState: fsrsMeta.state,
      attemptCount: stats?.count ?? 0,
      firstAttemptCorrect:
        row.first_attempt_untraceable === 1
          ? null
          : (stats?.firstCorrect ?? null),
      latestAttemptCorrect: stats?.latestCorrect ?? null,
      latestAttemptAt: stats?.latestAt ?? null,
    };
  }

  const notes: Record<string, LearningNoteRecord> = {};
  const noteRows = db
    .prepare(`SELECT * FROM user_notes WHERE course_key = ?`)
    .all(courseKey) as Array<{
    course_key: string;
    target_id: string;
    lesson_id: string | null;
    note_text: string;
    updated_at: number;
  }>;
  for (const row of noteRows) {
    notes[row.target_id] = {
      courseKey: row.course_key,
      targetId: row.target_id,
      lessonId: row.lesson_id,
      noteText: row.note_text,
      updatedAt: row.updated_at,
    };
  }

  const annotations: Record<string, LearningAnnotationRecord> = {};
  const targetFilter = options?.annotationTargetIds
    ? [...new Set(options.annotationTargetIds.filter((id) => id.length > 0))]
    : null;
  if (targetFilter === null || targetFilter.length > 0) {
    const annSql =
      targetFilter === null
        ? `SELECT course_key, target_id, strokes_json, aspect, updated_at
           FROM user_annotations WHERE course_key = ?`
        : `SELECT course_key, target_id, strokes_json, aspect, updated_at
           FROM user_annotations WHERE course_key = ? AND target_id IN (${targetFilter.map(() => "?").join(", ")})`;
    const annRows = (
      targetFilter === null
        ? db.prepare(annSql).all(courseKey)
        : db.prepare(annSql).all(courseKey, ...targetFilter)
    ) as Array<{
      course_key: string;
      target_id: string;
      strokes_json: string;
      aspect: number | null;
      updated_at: number;
    }>;
    for (const row of annRows) {
      annotations[row.target_id] = {
        courseKey: row.course_key,
        targetId: row.target_id,
        strokesJson: row.strokes_json,
        aspect: row.aspect,
        updatedAt: row.updated_at,
      };
    }
  }

  const drillRows = db
    .prepare(
      `SELECT id, course_key, kind, chapter, size, correct, duration_ms, at
       FROM drill_runs WHERE course_key = ? ORDER BY at DESC LIMIT 50`,
    )
    .all(courseKey) as Array<{
    id: string;
    course_key: string;
    kind: string;
    chapter: number | null;
    size: number;
    correct: number;
    duration_ms: number;
    at: number;
  }>;

  const interactiveBlocks: Record<string, InteractiveBlockState> = {};
  if (hasTable(db, "interactive_block_states")) {
    const blockRows = db
      .prepare(
        `SELECT course_key, block_id, lesson_id, choice, correct, payload_json, updated_at
         FROM interactive_block_states WHERE course_key = ?`,
      )
      .all(courseKey) as Array<{
      course_key: string;
      block_id: string;
      lesson_id: string | null;
      choice: string;
      correct: number;
      payload_json: string | null;
      updated_at: number;
    }>;
    for (const row of blockRows) {
      interactiveBlocks[row.block_id] = {
        courseKey: row.course_key,
        blockId: row.block_id,
        lessonId: row.lesson_id,
        choice: row.choice,
        correct: row.correct === 1,
        payloadJson: row.payload_json,
        updatedAt: row.updated_at,
      };
    }
  }

  return {
    courseKey,
    lastLessonId: meta?.last_lesson_id ?? null,
    lastVisitedAt: meta?.last_visited_at ?? null,
    lessons,
    questions,
    notes,
    annotations,
    drillRuns: drillRows.map((row) => ({
      id: row.id,
      courseKey: row.course_key,
      kind: row.kind,
      chapter: row.chapter,
      size: row.size,
      correct: row.correct,
      durationMs: row.duration_ms,
      at: row.at,
    })),
    interactiveBlocks,
  };
}

/**
 * 单题点查（避免 submit-question / reveal-attempted 扫描整门课程 600 题状态与笔迹）。
 */
export function getQuestionLearningState(
  db: DatabaseSync,
  courseKey: string,
  questionId: string,
): LearningQuestionState | null {
  if (!hasTable(db, "question_states")) return null;
  const row = db
    .prepare(
      `SELECT * FROM question_states WHERE course_key = ? AND question_id = ?`,
    )
    .get(courseKey, questionId) as
    | {
        course_key: string;
        question_id: string;
        lesson_id: string | null;
        current_choice: string | null;
        current_correct: number | null;
        current_at: number | null;
        draft_choice: string | null;
        draft_excluded_json: string | null;
        draft_payload: string | null;
        favorite: number;
        error_tags_json: string | null;
        due_at: number | null;
        streak: number;
        first_attempt_untraceable: number;
        fsrs_state_json?: string | null;
        lapses?: number;
        leech?: number;
      }
    | undefined;
  if (!row) return null;

  let count = 0;
  let firstCorrect: boolean | null = null;
  let latestCorrect: boolean | null = null;
  let latestAt: number | null = null;
  if (hasTable(db, "question_attempts")) {
    const attemptRows = db
      .prepare(
        `SELECT correct, at FROM question_attempts
         WHERE course_key = ? AND question_id = ?
         ORDER BY at ASC, id ASC`,
      )
      .all(courseKey, questionId) as Array<{ correct: number; at: number }>;
    for (const a of attemptRows) {
      if (count === 0) firstCorrect = a.correct === 1;
      count += 1;
      latestCorrect = a.correct === 1;
      latestAt = a.at;
    }
  }

  const lapses = typeof row.lapses === "number" ? row.lapses : 0;
  const fsrsMeta = extractXingceStabilityDays({
    fsrsStateJson: row.fsrs_state_json ?? null,
    dueAt: row.due_at,
    streak: row.streak,
    lastReviewAt: latestAt ?? row.current_at ?? null,
    lapses,
  });

  return {
    courseKey: row.course_key,
    questionId: row.question_id,
    lessonId: row.lesson_id,
    currentChoice: row.current_choice,
    currentCorrect:
      row.current_correct === null ? null : row.current_correct === 1,
    currentAt: row.current_at,
    draftChoice: row.draft_choice,
    draftExcludedKeys: parseJsonStringArray(row.draft_excluded_json),
    draftPayload: row.draft_payload,
    favorite: row.favorite === 1,
    errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
    dueAt: row.due_at,
    streak: row.streak,
    firstAttemptUntraceable: row.first_attempt_untraceable === 1,
    lapses,
    leech: row.leech === 1,
    fsrsStabilityDays: fsrsMeta.stabilityDays,
    fsrsDifficulty: fsrsMeta.difficulty,
    fsrsState: fsrsMeta.state,
    attemptCount: count,
    firstAttemptCorrect:
      row.first_attempt_untraceable === 1 ? null : firstCorrect,
    latestAttemptCorrect: latestCorrect,
    latestAttemptAt: latestAt,
  };
}

export function getUserNoteText(
  db: DatabaseSync,
  courseKey: string,
  targetId: string,
): string {
  if (!hasTable(db, "user_notes")) return "";
  const row = db
    .prepare(
      `SELECT note_text FROM user_notes WHERE course_key = ? AND target_id = ?`,
    )
    .get(courseKey, targetId) as { note_text: string } | undefined;
  return row?.note_text ?? "";
}

export function getAllCourseSummaries(
  db: DatabaseSync,
  nowOrOptions: number | CourseQueryFilterOptions = Date.now(),
): Record<string, CourseLearningSummary> {
  const opts =
    typeof nowOrOptions === "number" ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const excluded = new Set(opts.excludeCourseKeys ?? []);
  const excludedPrefixes = opts.excludeCoursePrefixes ?? [];
  const validByCourse = opts.validQuestionIdsByCourse;

  const summaries = new Map<string, CourseLearningSummary>();
  const ensure = (courseKey: string): CourseLearningSummary => {
    let entry = summaries.get(courseKey);
    if (!entry) {
      entry = {
        courseKey,
        lastLessonId: null,
        lastVisitedAt: null,
        methodsReadLessons: 0,
        masteredLessons: 0,
        answeredQuestions: 0,
        firstAttemptSamples: 0,
        firstAttemptCorrect: 0,
        latestCorrect: 0,
        dueReviews: 0,
        scheduledReviews: 0,
        leechCount: 0,
        favoritesCount: 0,
        notesCount: 0,
        bookmarksCount: 0,
      };
      summaries.set(courseKey, entry);
    }
    return entry;
  };

  const metaRows = db
    .prepare(`SELECT course_key, last_lesson_id, last_visited_at FROM course_meta`)
    .all() as Array<{
    course_key: string;
    last_lesson_id: string | null;
    last_visited_at: number | null;
  }>;
  for (const row of metaRows) {
    if (isExcludedCourse(row.course_key, excluded, excludedPrefixes)) continue;
    const s = ensure(row.course_key);
    s.lastLessonId = row.last_lesson_id;
    s.lastVisitedAt = row.last_visited_at;
  }

  const lessonRows = db
    .prepare(`SELECT course_key, status, bookmarked FROM lesson_progress`)
    .all() as Array<{
    course_key: string;
    status: LessonStatus;
    bookmarked: number;
  }>;
  for (const row of lessonRows) {
    if (isExcludedCourse(row.course_key, excluded, excludedPrefixes)) continue;
    const s = ensure(row.course_key);
    if (row.status === "methods_read") s.methodsReadLessons += 1;
    if (row.status === "mastered") {
      s.methodsReadLessons += 1;
      s.masteredLessons += 1;
    }
    if (row.bookmarked === 1) s.bookmarksCount += 1;
  }

  const hasFsrs = hasColumn(db, "question_states", "leech");
  const stateRows = db
    .prepare(
      hasFsrs
        ? `SELECT course_key, question_id, favorite, due_at, first_attempt_untraceable, leech
           FROM question_states`
        : `SELECT course_key, question_id, favorite, due_at, first_attempt_untraceable
           FROM question_states`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    favorite: number;
    due_at: number | null;
    first_attempt_untraceable: number;
    leech?: number;
  }>;
  const untraceable = new Set<string>();
  for (const row of stateRows) {
    if (isExcludedCourse(row.course_key, excluded, excludedPrefixes)) continue;
    if (!isAllowedQuestion(row.course_key, row.question_id, validByCourse)) {
      continue;
    }
    const s = ensure(row.course_key);
    if (row.favorite === 1) s.favoritesCount += 1;
    if (row.leech === 1) s.leechCount += 1;
    if (row.due_at !== null) {
      if (row.due_at <= now) s.dueReviews += 1;
      else s.scheduledReviews += 1;
    }
    if (row.first_attempt_untraceable === 1) {
      untraceable.add(`${row.course_key}::${row.question_id}`);
    }
  }

  const attemptRows = db
    .prepare(
      `SELECT course_key, question_id, correct
       FROM question_attempts ORDER BY at ASC, id ASC`,
    )
    .all() as Array<{ course_key: string; question_id: string; correct: number }>;
  const perQuestion = new Map<
    string,
    { courseKey: string; first: number; latest: number }
  >();
  for (const row of attemptRows) {
    if (isExcludedCourse(row.course_key, excluded, excludedPrefixes)) continue;
    if (!isAllowedQuestion(row.course_key, row.question_id, validByCourse)) {
      continue;
    }
    const k = `${row.course_key}::${row.question_id}`;
    const existing = perQuestion.get(k);
    if (!existing) {
      perQuestion.set(k, {
        courseKey: row.course_key,
        first: row.correct,
        latest: row.correct,
      });
    } else {
      existing.latest = row.correct;
    }
  }
  for (const [k, stats] of perQuestion) {
    const s = ensure(stats.courseKey);
    s.answeredQuestions += 1;
    if (stats.latest === 1) s.latestCorrect += 1;
    if (!untraceable.has(k)) {
      s.firstAttemptSamples += 1;
      if (stats.first === 1) s.firstAttemptCorrect += 1;
    }
  }

  const noteRows = db
    .prepare(`SELECT course_key, COUNT(*) as cnt FROM user_notes GROUP BY course_key`)
    .all() as Array<{ course_key: string; cnt: number }>;
  for (const row of noteRows) {
    if (isExcludedCourse(row.course_key, excluded, excludedPrefixes)) continue;
    ensure(row.course_key).notesCount = row.cnt;
  }

  return Object.fromEntries(summaries);
}

export function getDueReviewQueue(
  db: DatabaseSync,
  options: {
    courseKey?: string;
    now?: number;
    includeScheduled?: boolean;
    excludeCourseKeys?: readonly string[];
    excludeCoursePrefixes?: readonly string[];
    validQuestionIdsByCourse?: ReadonlyMap<string, ReadonlySet<string>>;
    excludeActiveQbankMocks?: boolean;
  } = {},
): DueReviewItem[] {
  const now = options.now ?? Date.now();
  const excluded = new Set(options.excludeCourseKeys ?? []);
  const excludedPrefixes = options.excludeCoursePrefixes ?? [];
  const activeMocks =
    options.excludeActiveQbankMocks === false
      ? null
      : getActiveQbankMockInfo(db);
  const whereCourse = options.courseKey ? "AND qs.course_key = ?" : "";
  const whereAttemptCourse = options.courseKey ? "WHERE course_key = ?" : "";
  const whereDue = options.includeScheduled ? "qs.due_at IS NOT NULL" : "qs.due_at <= ?";
  const params: Array<string | number> = [];
  if (options.courseKey) params.push(options.courseKey);
  if (!options.includeScheduled) params.push(now);
  if (options.courseKey) params.push(options.courseKey);

  const hasFsrs = hasColumn(db, "question_states", "fsrs_state_json");
  const fsrsCols = hasFsrs
    ? "qs.fsrs_state_json, qs.lapses, qs.leech,"
    : "";
  const rows = db
    .prepare(
      `SELECT qs.course_key, qs.question_id, qs.lesson_id, qs.due_at, qs.streak, qs.error_tags_json,
              ${fsrsCols}
              COALESCE(qa.attempt_count, 0) AS attempt_count,
              qa.latest_at AS latest_at
       FROM question_states qs
       LEFT JOIN (
         SELECT course_key, question_id, COUNT(*) AS attempt_count, MAX(at) AS latest_at
         FROM question_attempts
         ${whereAttemptCourse}
         GROUP BY course_key, question_id
       ) qa ON qa.course_key = qs.course_key AND qa.question_id = qs.question_id
       WHERE ${whereDue} ${whereCourse}
       ORDER BY qs.due_at ASC, qs.course_key ASC, qs.question_id ASC`,
    )
    .all(...params) as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    due_at: number;
    streak: number;
    error_tags_json: string | null;
    fsrs_state_json?: string | null;
    lapses?: number;
    leech?: number;
    attempt_count: number;
    latest_at: number | null;
  }>;

  return rows
    .filter(
      (row) =>
        !isExcludedCourse(row.course_key, excluded, excludedPrefixes) &&
        !(
          activeMocks !== null &&
          isBlockedByActiveQbankMock(
            row.course_key,
            row.question_id,
            row.lesson_id,
            activeMocks,
          )
        ) &&
        isAllowedQuestion(
          row.course_key,
          row.question_id,
          options.validQuestionIdsByCourse,
        ),
    )
    .map((row) => {
      const lapses = typeof row.lapses === "number" ? row.lapses : 0;
      const fsrsMeta = extractXingceStabilityDays({
        fsrsStateJson: row.fsrs_state_json ?? null,
        dueAt: row.due_at,
        streak: row.streak,
        lastReviewAt: row.latest_at,
        lapses,
      });
      return {
        courseKey: row.course_key,
        questionId: row.question_id,
        lessonId: row.lesson_id,
        dueAt: row.due_at,
        streak: row.streak,
        lapses,
        leech: row.leech === 1,
        fsrsStabilityDays: fsrsMeta.stabilityDays,
        errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
        attemptCount: row.attempt_count,
        latestAttemptAt: row.latest_at,
        isDue: row.due_at <= now,
      };
    });
}

function loadAllQuestionLedgerItems(
  db: DatabaseSync,
  now: number,
): PracticeQuestionLedgerItem[] {
  const attemptStats = new Map<
    string,
    {
      count: number;
      firstCorrect: boolean | null;
      latestCorrect: boolean | null;
      latestAt: number | null;
    }
  >();
  const attemptRows = db
    .prepare(
      `SELECT course_key, question_id, correct, at
       FROM question_attempts
       ORDER BY at ASC, id ASC`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    correct: number;
    at: number;
  }>;
  for (const row of attemptRows) {
    const key = `${row.course_key}::${row.question_id}`;
    const existing = attemptStats.get(key);
    if (!existing) {
      attemptStats.set(key, {
        count: 1,
        firstCorrect: row.correct === 1,
        latestCorrect: row.correct === 1,
        latestAt: row.at,
      });
    } else {
      existing.count += 1;
      existing.latestCorrect = row.correct === 1;
      existing.latestAt = row.at;
    }
  }

  const hasFsrs = hasColumn(db, "question_states", "fsrs_state_json");
  const stateRows = db
    .prepare(
      hasFsrs
        ? `SELECT course_key, question_id, lesson_id, favorite, error_tags_json,
                  due_at, streak, first_attempt_untraceable,
                  fsrs_state_json, lapses, leech
           FROM question_states`
        : `SELECT course_key, question_id, lesson_id, favorite, error_tags_json,
                  due_at, streak, first_attempt_untraceable
           FROM question_states`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    favorite: number;
    error_tags_json: string | null;
    due_at: number | null;
    streak: number;
    first_attempt_untraceable: number;
    fsrs_state_json?: string | null;
    lapses?: number;
    leech?: number;
  }>;

  return stateRows.map((row) => {
    const key = `${row.course_key}::${row.question_id}`;
    const stats = attemptStats.get(key);
    const lapses = typeof row.lapses === "number" ? row.lapses : 0;
    const fsrsMeta = extractXingceStabilityDays({
      fsrsStateJson: row.fsrs_state_json ?? null,
      dueAt: row.due_at,
      streak: row.streak,
      lastReviewAt: stats?.latestAt ?? null,
      lapses,
    });
    return {
      courseKey: row.course_key,
      questionId: row.question_id,
      lessonId: row.lesson_id,
      favorite: row.favorite === 1,
      errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
      dueAt: row.due_at,
      isDue: row.due_at !== null && row.due_at <= now,
      streak: row.streak,
      lapses,
      leech: row.leech === 1,
      fsrsStabilityDays: fsrsMeta.stabilityDays,
      fsrsDifficulty: fsrsMeta.difficulty,
      attemptCount: stats?.count ?? 0,
      firstAttemptCorrect:
        row.first_attempt_untraceable === 1 ? null : (stats?.firstCorrect ?? null),
      latestAttemptCorrect: stats?.latestCorrect ?? null,
      latestAttemptAt: stats?.latestAt ?? null,
    };
  });
}

export function getPracticeLedgerSnapshot(
  db: DatabaseSync,
  nowOrOptions:
    | number
    | {
        now?: number;
        excludeCourseKeys?: readonly string[];
        excludeCoursePrefixes?: readonly string[];
        excludeActiveQbankMocks?: boolean;
      } = Date.now(),
): PracticeLedgerSnapshot {
  const opts =
    typeof nowOrOptions === "number" ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const excluded = new Set(opts.excludeCourseKeys ?? []);
  const excludedPrefixes = opts.excludeCoursePrefixes ?? [];
  const activeMocks =
    opts.excludeActiveQbankMocks === false
      ? null
      : getActiveQbankMockInfo(db);
  const questions = loadAllQuestionLedgerItems(db, now).filter(
    (q) =>
      !isExcludedCourse(q.courseKey, excluded, excludedPrefixes) &&
      !(
        activeMocks !== null &&
        isBlockedByActiveQbankMock(
          q.courseKey,
          q.questionId,
          q.lessonId,
          activeMocks,
        )
      ),
  );
  const runRows = db
    .prepare(
      `SELECT id, course_key, kind, chapter, size, correct, duration_ms, at
       FROM drill_runs
       ORDER BY at DESC
       LIMIT 50`,
    )
    .all() as Array<{
    id: string;
    course_key: string;
    kind: string;
    chapter: number | null;
    size: number;
    correct: number;
    duration_ms: number;
    at: number;
  }>;

  return {
    questions,
    recentRuns: runRows
      .filter((row) => !isExcludedCourse(row.course_key, excluded, excludedPrefixes))
      .map((row) => ({
      id: row.id,
      courseKey: row.course_key,
      kind: row.kind,
      chapter: row.chapter,
      size: row.size,
      correct: row.correct,
      durationMs: row.duration_ms,
      at: row.at,
    })),
  };
}

export function getNotebookSnapshot(
  db: DatabaseSync,
  nowOrOptions:
    | number
    | {
        now?: number;
        excludeCourseKeys?: readonly string[];
        excludeCoursePrefixes?: readonly string[];
      } = Date.now(),
): NotebookSnapshot {
  const opts =
    typeof nowOrOptions === "number" ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const excluded = new Set(opts.excludeCourseKeys ?? []);
  const excludedPrefixes = opts.excludeCoursePrefixes ?? [];
  const allQuestions = loadAllQuestionLedgerItems(db, now).filter(
    (q) => !isExcludedCourse(q.courseKey, excluded, excludedPrefixes),
  );
  const wrongQuestions = allQuestions
    .filter(
      (q) =>
        q.latestAttemptCorrect === false ||
        q.firstAttemptCorrect === false ||
        q.errorTags.length > 0 ||
        (q.dueAt !== null && q.streak === 0 && q.latestAttemptCorrect !== true),
    )
    .sort((a, b) => {
      // 优先展示当前到期 > 顽固错题 > 最近答错 > 有排期 > 时间新
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      if (a.leech !== b.leech) return a.leech ? -1 : 1;
      return (b.latestAttemptAt ?? 0) - (a.latestAttemptAt ?? 0);
    });

  const favorites = allQuestions
    .filter((q) => q.favorite)
    .sort((a, b) => (b.latestAttemptAt ?? 0) - (a.latestAttemptAt ?? 0));

  const noteRows = db
    .prepare(
      `SELECT course_key, target_id, lesson_id, note_text, updated_at
       FROM user_notes
       ORDER BY updated_at DESC`,
    )
    .all() as Array<{
    course_key: string;
    target_id: string;
    lesson_id: string | null;
    note_text: string;
    updated_at: number;
  }>;

  const bookmarkRows = db
    .prepare(
      `SELECT course_key, lesson_id, status, last_visited_at
       FROM lesson_progress
       WHERE bookmarked = 1
       ORDER BY COALESCE(last_visited_at, 0) DESC, lesson_id ASC`,
    )
    .all() as Array<{
    course_key: string;
    lesson_id: string;
    status: LessonStatus;
    last_visited_at: number | null;
  }>;

  return {
    wrongQuestions,
    favorites,
    notes: noteRows
      .filter((row) => !isExcludedCourse(row.course_key, excluded, excludedPrefixes))
      .map((row) => ({
      courseKey: row.course_key,
      targetId: row.target_id,
      lessonId: row.lesson_id,
      noteText: row.note_text,
      updatedAt: row.updated_at,
    })),
    bookmarks: bookmarkRows
      .filter((row) => !isExcludedCourse(row.course_key, excluded, excludedPrefixes))
      .map((row) => ({
      courseKey: row.course_key,
      lessonId: row.lesson_id,
      status: row.status,
      lastVisitedAt: row.last_visited_at,
    })),
  };
}
