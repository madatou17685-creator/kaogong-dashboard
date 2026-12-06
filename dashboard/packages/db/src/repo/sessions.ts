/**
 * sessions 表读写（T1.3 历史回填 / T1.4 单场 report）
 *
 * 读写分离：本文件的所有写入函数只能由 apps/collector 调用。
 */
import type { DatabaseSync } from "node:sqlite";
import { applyAnswerSkeletons, buildAnswerSkeletons } from "./answers.ts";
import type { ReportAnswerEntry } from "./answers.ts";

/** history 接口的单条记录（字段名保持接口原样） */
export interface HistoryItem {
  exerciseId: number;
  exerciseKey: string;
  sheetName: string;
  sheetType?: number;
  difficulty?: number;
  status?: number;
  updatedTime?: number;
  questionCount?: number;
  correctCount?: number;
  score?: number;
  fullScore?: number;
  hasVideo?: number;
  miniTitle?: string | null;
}

/** 一次 history 回填的统计（CLI 输出 + sync_runs） */
export interface HistoryUpsertResult {
  /** 接口返回的原始条数（含重复） */
  received: number;
  /** 实际 INSERT 的条数 */
  inserted: number;
  /** 已存在 → UPDATE 的条数 */
  updated: number;
  /** 接口内部重复被丢弃的条数（同一 exerciseId 出现多次） */
  deduped: number;
}

interface HistoryParams {
  exercise_id: number;
  exercise_key: string | null;
  name: string;
  sheet_type: number | null;
  status: number | null;
  difficulty: number | null;
  updated_time: number | null;
  question_count: number;
}

function toParams(item: HistoryItem): HistoryParams {
  return {
    exercise_id: item.exerciseId,
    exercise_key: item.exerciseKey ?? null,
    name: item.sheetName,
    sheet_type: item.sheetType ?? null,
    status: item.status ?? null,
    difficulty: item.difficulty ?? null,
    updated_time: item.updatedTime ?? null,
    // 坑（任务书 §1.6-1）：type=1/2 的 questionCount 在 history 里恒为 0
    // （实测 26 套真题 26/26 为 0），真实题量必须靠 report。
    // 但 score 不是恒 0：26 套真题里有 25 套 score != 0，只有 id=2600372547
    // 的 answerCount=0 / score=0 是合法真值。
    // 因此 **禁止用 score != 0 判断「是否已拉过 report」**，
    // 唯一判据是 sessions.report_fetched_at IS NOT NULL。
    question_count: item.questionCount ?? 0,
  };
}

/**
 * history 独占的列：重复回填时允许覆盖。
 * report 独占的列（client / paper_* / elapsed_time / report_fetched_at / ...）
 * **不出现在**本语句里，因此重跑不会抹掉 T1.4 已拉好的报告数据。
 *
 * difficulty 与 question_count 两边都有：report 更权威（1 位小数、真题真实题量），
 * 故仅在尚未拉过 report（report_fetched_at IS NULL）时才允许 history 覆盖。
 *
 * 状态迁移自愈（status 0 → 1）：
 * 用户把一张未完成的卷子做完后，历史里 status 变 1，但 sessions 里可能残留着
 * 上一轮采集留下的失败标记。若不清理，这张卷子可能因为 attempts >= 3、
 * 或被标成 absent / not_applicable 而被选择器永久跳过。
 * 所以 status 从 0 迁到 1 的同时，把 report 与 detail **两套**失败标记一并归零
 * （共 6 个字段：*_status / *_attempts / *_last_tried_at）。
 *
 * 注意：不清 report_fetched_at 与 detail_fetched_at —— 已成功拉过的数据与
 * 状态变更无关，无需重拉。也不清 *_last_error（保留最后一次错误现场便于排查，
 * 下次成功时会自动置 NULL）。
 */
const UPSERT_SQL = `
  INSERT INTO sessions (
    exercise_id, exercise_key, name, sheet_type, status,
    difficulty, updated_time, question_count
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(exercise_id) DO UPDATE SET
    exercise_key = excluded.exercise_key,
    name         = excluded.name,
    sheet_type   = excluded.sheet_type,
    status       = excluded.status,
    updated_time = excluded.updated_time,
    difficulty   = CASE
                     WHEN sessions.report_fetched_at IS NULL THEN excluded.difficulty
                     ELSE sessions.difficulty
                   END,
    question_count = CASE
                       WHEN sessions.report_fetched_at IS NULL THEN excluded.question_count
                       ELSE sessions.question_count
                     END,
    report_status = CASE
                      WHEN sessions.status = 0 AND excluded.status = 1 THEN NULL
                      ELSE sessions.report_status
                    END,
    report_attempts = CASE
                        WHEN sessions.status = 0 AND excluded.status = 1 THEN 0
                        ELSE sessions.report_attempts
                      END,
    report_last_tried_at = CASE
                             WHEN sessions.status = 0 AND excluded.status = 1 THEN NULL
                             ELSE sessions.report_last_tried_at
                           END,
    detail_status = CASE
                      WHEN sessions.status = 0 AND excluded.status = 1 THEN NULL
                      ELSE sessions.detail_status
                    END,
    detail_attempts = CASE
                        WHEN sessions.status = 0 AND excluded.status = 1 THEN 0
                        ELSE sessions.detail_attempts
                      END,
    detail_last_tried_at = CASE
                             WHEN sessions.status = 0 AND excluded.status = 1 THEN NULL
                             ELSE sessions.detail_last_tried_at
                           END
`;

/**
 * 批量 upsert 练习历史（**调用方负责开事务**）。
 *
 * 幂等：ON CONFLICT(exercise_id) DO UPDATE；重复执行行数不变。
 */
export function upsertHistoryRows(
  db: DatabaseSync,
  items: readonly HistoryItem[],
): HistoryUpsertResult {
  const stmt = db.prepare(UPSERT_SQL);
  const findExisting = db.prepare(
    `SELECT exercise_key, name, sheet_type, status, difficulty,
            updated_time, question_count, report_fetched_at
       FROM sessions
      WHERE exercise_id = ?`,
  );

  const visited = new Set<number>();
  const unique: HistoryItem[] = [];
  let deduped = 0;
  for (const item of items) {
    if (visited.has(item.exerciseId)) {
      deduped += 1;
      continue;
    }
    visited.add(item.exerciseId);
    unique.push(item);
  }

  let inserted = 0;
  let updated = 0;
  for (const item of unique) {
    const p = toParams(item);
    const existing = findExisting.get(p.exercise_id) as
      | {
          exercise_key: string | null;
          name: string;
          sheet_type: number | null;
          status: number | null;
          difficulty: number | null;
          updated_time: number | null;
          question_count: number | null;
          report_fetched_at: number | null;
        }
      | undefined;

    if (
      existing !== undefined &&
      existing.exercise_key === p.exercise_key &&
      existing.name === p.name &&
      existing.sheet_type === p.sheet_type &&
      existing.status === p.status &&
      existing.updated_time === p.updated_time &&
      (existing.report_fetched_at !== null ||
        (existing.difficulty === p.difficulty &&
          existing.question_count === p.question_count))
    ) {
      continue;
    }

    stmt.run(
      p.exercise_id,
      p.exercise_key,
      p.name,
      p.sheet_type,
      p.status,
      p.difficulty,
      p.updated_time,
      p.question_count,
    );
    if (existing) updated += 1;
    else inserted += 1;
  }

  return { received: items.length, inserted, updated, deduped };
}

/** 会话总数 */
export function countSessions(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as unknown as
    | { n: number }
    | undefined;
  return row?.n ?? 0;
}

/** sheetType × status 分布（T1.3 验收用） */
export interface TypeStatusRow {
  sheet_type: number | null;
  total: number;
  completed: number;
}

export function sheetTypeBreakdown(db: DatabaseSync): TypeStatusRow[] {
  return db
    .prepare(
      `SELECT sheet_type,
              COUNT(*) AS total,
              SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
         FROM sessions
        GROUP BY sheet_type
        ORDER BY sheet_type`,
    )
    .all() as unknown as TypeStatusRow[];
}

// ---------------------------------------------------------------------------
// T1.4：单场 report
// ---------------------------------------------------------------------------

/** 四舍五入到 1 位小数（difficulty 口径） */
export function round1(v: number | undefined | null): number | null {
  if (v === undefined || v === null || !Number.isFinite(v)) return null;
  return Math.round(v * 10) / 10;
}

/**
 * report 结构合法但内容不自洽（如 answers 行数与 questionCount 不符）。
 *
 * 与 FenbiApiError 的区别：这不是网络/接口故障，重试没有意义；
 * 调用方必须把它当作 `invalid` 处理 —— **整场不写任何业务字段、
 * 不写 report_fetched_at**，让下次重跑还能再试。
 */
export class InvalidReportError extends Error {
  readonly exerciseId: number;

  constructor(exerciseId: number, message: string) {
    super(message);
    this.name = "InvalidReportError";
    this.exerciseId = exerciseId;
  }
}

/** report 里与本次落库相关的字段（结构由调用方校验） */
export interface ReportPayload {
  exerciseId: number;
  type?: number;
  paperId?: number;
  paperAverageScore?: number;
  paperScoreRank?: number;
  paperHighestScore?: number;
  fullMark?: number;
  score?: number;
  questionCount?: number;
  answerCount?: number;
  correctCount?: number;
  elapsedTime?: number;
  presetTime?: number;
  createdTime?: number;
  difficulty?: number;
  client?: string;
  quizId?: number;
  chapters?: readonly ReportChapter[] | null;
  keypoints?: readonly ReportKeypoint[] | null;
  answers?: readonly ReportAnswerEntry[] | null;
}

export interface ReportChapter {
  name?: string | null;
  questionCount?: number;
  correctCount?: number;
  score?: number;
  accurateScore?: number;
  presetScore?: number;
  presetTime?: number;
  elapsedTime?: number;
  desc?: string | null;
}

export interface ReportKeypoint {
  id: number;
  name: string;
  correctCount?: number;
  questionCount?: number;
  score?: number;
  totalScore?: number;
  time?: number;
  keypoints?: readonly ReportKeypoint[] | null;
}

/** chapters 与 keypoints 的严格对齐判定（兜底章节名用） */
export function checkAlignment(
  chapters: readonly ReportChapter[],
  keypoints: readonly ReportKeypoint[],
): { aligned: boolean; mismatches: number[] } {
  if (chapters.length !== keypoints.length) {
    return { aligned: false, mismatches: [] };
  }
  const mismatches: number[] = [];
  for (let i = 0; i < chapters.length; i += 1) {
    const c = chapters[i];
    const k = keypoints[i];
    if (!c || !k || c.questionCount !== k.questionCount) {
      mismatches.push(i);
      if (mismatches.length >= 10) break;
    }
  }
  return { aligned: mismatches.length === 0, mismatches };
}

/** absent 冷却：接口显式返回 data:null 后，隔 24h 再试一次（不是永久放弃） */
export const REPORT_ABSENT_RETRY_MS = 24 * 60 * 60 * 1000;

const UPDATE_SESSIONS_SQL = `
  UPDATE sessions SET
    difficulty        = ?,
    created_time      = ?,
    client            = ?,
    quiz_id           = ?,
    question_count    = ?,
    answer_count      = ?,
    correct_count     = ?,
    score             = ?,
    full_mark         = ?,
    elapsed_time      = ?,
    preset_time       = ?,
    paper_id          = ?,
    paper_avg_score   = ?,
    paper_rank_pct    = ?,
    paper_highest     = ?,
    report_fetched_at = ?,
    report_status     = 'ok',
    report_attempts   = 0,
    report_last_tried_at = ?,
    report_last_error = NULL
  WHERE exercise_id = ?
`;

const INSERT_CHAPTER_SQL = `
  INSERT INTO session_chapters (
    session_id, ordinal, name, name_source,
    question_count, correct_count, score, accurate_score,
    preset_score, preset_time, elapsed_time, description
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

const INSERT_KEYPOINT_SQL = `
  INSERT INTO session_keypoints (
    session_id, keypoint_id, parent_id, name, path, depth,
    question_count, correct_count, time_sec, score, total_score, ordinal
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

export interface ApplyReportResult {
  chapters: number;
  keypoints: number;
  /** 章节名来源分布，便于校验兜底是否生效 */
  nameSources: { chapter: number; keypoint: number; missing: number };
  /** chapters/keypoints 未对齐时，被兜底规则拦下的章节数 */
  alignmentMismatches: number[];
  /** 写入 answers 骨架的行数（= report.answers 条数 = questionCount） */
  answerRows: number;
}

/**
 * 把一份单场 report 写入库（**调用方负责开事务**）。
 *
 * 保证：
 *  - 单场一个事务；report_fetched_at 与业务字段同事务写入，
 *    崩溃最多丢 1 场，不会出现「chapters 写了一半」的半成品。
 *  - 章节与考点树先删后插，重复拉取行数不变（幂等）。
 *  - paperId = 0 → NULL（125 场练习用 0 占位）；归一化后 paper_id IS NOT NULL
 *    就是「26 套真题」的精确判据。
 *  - difficulty 一律 round 到 1 位小数。
 *  - 章节名兜底三道闸见 checkAlignment()。
 *  - **不写 name**：name 只由 history 写入（历史是唯一权威，report 虽有值
 *    但 151/151 与 history 一致，没有覆盖的必要）。
 */
export function applyReport(
  db: DatabaseSync,
  report: ReportPayload,
  now: number = Date.now(),
): ApplyReportResult {
  const chapters = report.chapters ?? [];
  const keypoints = report.keypoints ?? [];

  // ── 不变量校验（修正 2）：answers 必须覆盖全部题目 ──────────────────
  // 实测 151/151 成立：练习 1224 = Σquestion_count；真题 2885 = Σquestion_count。
  // 若接口退化返回空数组或残缺数组，这里直接抛错 → 走 invalid 分支 →
  // 整场不写任何业务字段、不写 report_fetched_at，下次重跑还能再试。
  // 这条同时替代了「rows.length === 0 时 delete-all」那个危险的兜底。
  const reportAnswers = report.answers ?? [];
  if (reportAnswers.length !== (report.questionCount ?? 0)) {
    throw new InvalidReportError(
      report.exerciseId,
      `report.answers 行数 ${reportAnswers.length} != questionCount ${report.questionCount ?? 0}`,
    );
  }

  const paperId = report.paperId && report.paperId > 0 ? report.paperId : null;
  const isPaper = paperId !== null;

  db.prepare(UPDATE_SESSIONS_SQL).run(
    round1(report.difficulty),
    report.createdTime ?? null,
    report.client ?? null,
    report.quizId ?? null,
    report.questionCount ?? 0,
    report.answerCount ?? 0,
    report.correctCount ?? 0,
    report.score ?? 0,
    report.fullMark ?? 0,
    report.elapsedTime ?? 0,
    report.presetTime ?? 0,
    paperId,
    isPaper ? (report.paperAverageScore ?? null) : null,
    isPaper ? (report.paperScoreRank ?? null) : null,
    isPaper ? (report.paperHighestScore ?? null) : null,
    now,
    now,
    report.exerciseId,
  );

  // 先删后插：保证该场次的行集与接口完全一致（UPSERT 会留下陈旧行）
  db.prepare("DELETE FROM session_chapters WHERE session_id = ?").run(report.exerciseId);
  db.prepare("DELETE FROM session_keypoints WHERE session_id = ?").run(report.exerciseId);

  const alignment = checkAlignment(chapters, keypoints);
  const nameSources = { chapter: 0, keypoint: 0, missing: 0 };

  const insertChapter = db.prepare(INSERT_CHAPTER_SQL);
  for (let i = 0; i < chapters.length; i += 1) {
    const c = chapters[i];
    // 防御第二层（M36.4）：调用方（syncSession）已用 guardReportPayload 拦过元素形状。
    // 这里再拦一次，避免将来有人绕过 validator 直接调 repo 时静默少写章节。
    if (!c) {
      throw new InvalidReportError(
        report.exerciseId,
        `session_chapters[${i}] 为 null（残缺 report，拒绝写入）`,
      );
    }

    let name: string | null;
    let nameSource: "chapter" | "keypoint" | "missing";
    if (c.name !== undefined && c.name !== null && c.name !== "") {
      name = c.name;
      nameSource = "chapter";
    } else if (alignment.aligned) {
      name = keypoints[i]?.name ?? null;
      nameSource = name === null ? "missing" : "keypoint";
    } else {
      name = null;
      nameSource = "missing";
    }
    nameSources[nameSource] += 1;

    insertChapter.run(
      report.exerciseId,
      i,
      name,
      nameSource,
      c.questionCount ?? 0,
      c.correctCount ?? 0,
      c.score ?? 0,
      c.accurateScore ?? null,
      c.presetScore ?? null,
      c.presetTime ?? null,
      c.elapsedTime ?? null,
      c.desc ?? null,
    );
  }

  const insertKeypoint = db.prepare(INSERT_KEYPOINT_SQL);
  let keypointCount = 0;

  const flatten = (
    nodes: readonly ReportKeypoint[],
    parentId: number | null,
    pathPrefix: string,
    depth: number,
  ): void => {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      // 同上：元素级残缺一律抛错，不静默跳过（否则 keypoint_stats 少行且仍标 ok）
      if (!n) {
        throw new InvalidReportError(
          report.exerciseId,
          `session_keypoints${pathPrefix === "" ? "" : `（${pathPrefix}）`}[${i}] 为 null（残缺 report，拒绝写入）`,
        );
      }
      const path = pathPrefix === "" ? n.name : `${pathPrefix} > ${n.name}`;
      insertKeypoint.run(
        report.exerciseId,
        n.id,
        parentId,
        n.name,
        path,
        depth,
        n.questionCount ?? null,
        n.correctCount ?? null,
        n.time ?? null,
        n.score ?? null,
        n.totalScore ?? null,
        i,
      );
      keypointCount += 1;
      if (n.keypoints && n.keypoints.length > 0) {
        flatten(n.keypoints, n.id, path, depth + 1);
      }
    }
  };
  flatten(keypoints, null, "", 0);

  // ── answers 骨架（T1.5 阶段 1）────────────────────────────────────────
  // report.answers 是逐题对错的**唯一来源**（detail.userAnswers 没有 correct），
  // 而真题永不拉 detail，所以骨架必须在这里就写全。
  // T1.5 只对这些行做 UPDATE，补 time/flag/choice/question_index。
  const isExam = report.type === 1 || report.type === 2;
  const answerRows = applyAnswerSkeletons(
    db,
    report.exerciseId,
    buildAnswerSkeletons(report.exerciseId, reportAnswers, isExam),
    // 仅对新插入的行生效：真题写 0（无耗时记录，终态），练习写 NULL（等 detail）
    isExam ? 0 : null,
  );

  return {
    chapters: chapters.length,
    keypoints: keypointCount,
    nameSources,
    alignmentMismatches: alignment.mismatches,
    answerRows,
  };
}

/**
 * 记录一次 report 拉取失败（**调用方负责开事务**）。
 *
 * 只写运维字段，不动任何业务字段 —— 保证「单场一个事务」的完整性：
 * 失败时该场次的 chapters/keypoints 一行都不会被碰。
 *
 * absent 不增加 attempts：它不是故障，重试没有意义。
 * 注意 M36.4 之后 absent 只表示接口**显式**返回 `{code:1, data:null}`；
 * HTTP 200 + 空 body 已被 http.ts 归为可重试异常（走 error）。
 */
export function markReportFailure(
  db: DatabaseSync,
  exerciseId: number,
  status: "absent" | "invalid" | "error",
  message: string,
  now: number = Date.now(),
): void {
  const increment = status === "absent" ? 0 : 1;
  db.prepare(
    `UPDATE sessions SET
       report_status        = ?,
       report_attempts      = report_attempts + ?,
       report_last_tried_at = ?,
       report_last_error    = ?
     WHERE exercise_id = ?`,
  ).run(status, increment, now, message.slice(0, 500), exerciseId);
}

/** 选择待拉 report 的会话（断点续跑的唯一判据是 report_fetched_at IS NULL） */
export interface PendingReportRow {
  exercise_id: number;
  name: string;
  status: number | null;
}

/**
 * 选择待拉 report 的会话（断点续跑的唯一判据是 report_fetched_at）。
 *
 * 增量模式（`incremental: true`）比全量模式多两条判据：
 *
 *   1. `updated_time > report_fetched_at` → 拉过之后用户又改过（重做同一套卷）
 *   2. `report_fetched_at > now + 1d`     → 时钟异常兜底（S4）
 *
 * 为什么需要第 2 条：`report_fetched_at` 是本地 Date.now()，若本地时钟曾跳到
 * 未来，该列会变成未来时间，第 1 条永远不成立 → 该场被永久跳过。
 * 阈值 1 天足够容忍正常时钟漂移。
 *
 * **只兜「fetched_at 在未来」，不做「太旧就重拉」** —— 后者会让每场每轮都重拉。
 *
 * absent 冷却（M37.2）：显式 `data:null` 不再永久排除，`last_tried_at` 超过
 * `REPORT_ABSENT_RETRY_MS`（24h）后允许再试一次；现有 1h `retryAfterMs`
 * 仍然对 error/invalid 生效，两层条件是「且」不是「或」。
 *
 * now 由调用方传入并**在每次运行开始时算一次**，避免长跑时判定漂移。
 */
export function listPendingReports(
  db: DatabaseSync,
  options: {
    force?: boolean;
    incremental?: boolean;
    maxAttempts?: number;
    retryAfterMs?: number;
    now?: number;
    limit?: number;
  } = {},
): PendingReportRow[] {
  const maxAttempts = options.maxAttempts ?? 3;
  const retryAfterMs = options.retryAfterMs ?? 3_600_000;
  const now = options.now ?? Date.now();
  const limit = options.limit ?? -1; // -1 = 不限（SQLite 语义）
  const clockGuard = now + 86_400_000;
  const absentCutoff = now - REPORT_ABSENT_RETRY_MS;

  if (options.force) {
    return db
      .prepare(
        `SELECT exercise_id, name, status FROM sessions
          WHERE status = 1
          ORDER BY updated_time DESC, exercise_id DESC
          LIMIT ?`,
      )
      .all(limit) as unknown as PendingReportRow[];
  }

  if (options.incremental) {
    return db
      .prepare(
        `SELECT exercise_id, name, status FROM sessions
          WHERE status = 1
            AND (report_fetched_at IS NULL
                 OR updated_time > report_fetched_at
                 OR report_fetched_at > ?)
            AND (
              report_status IS NULL
              OR report_status NOT IN ('absent')
              OR (report_status = 'absent'
                  AND (report_last_tried_at IS NULL OR report_last_tried_at < ?))
            )
            AND report_attempts < ?
            AND (report_last_tried_at IS NULL OR report_last_tried_at < ?)
          ORDER BY updated_time DESC, exercise_id DESC
          LIMIT ?`,
      )
      .all(clockGuard, absentCutoff, maxAttempts, now - retryAfterMs, limit) as unknown as PendingReportRow[];
  }

  return db
    .prepare(
      `SELECT exercise_id, name, status FROM sessions
        WHERE status = 1
          AND report_fetched_at IS NULL
          AND (
            report_status IS NULL
            OR report_status NOT IN ('absent')
            OR (report_status = 'absent'
                AND (report_last_tried_at IS NULL OR report_last_tried_at < ?))
          )
          AND report_attempts < ?
          AND (report_last_tried_at IS NULL OR report_last_tried_at < ?)
        ORDER BY updated_time DESC, exercise_id DESC
        LIMIT ?`,
    )
    .all(absentCutoff, maxAttempts, now - retryAfterMs, limit) as unknown as PendingReportRow[];
}

/** 统计 report 采集状态（--status 与验收共用） */
export interface ReportStatusRow {
  report_status: string | null;
  total: number;
}

export function reportStatusBreakdown(db: DatabaseSync): ReportStatusRow[] {
  return db
    .prepare(
      `SELECT report_status, COUNT(*) AS total
         FROM sessions GROUP BY report_status ORDER BY report_status`,
    )
    .all() as unknown as ReportStatusRow[];
}
