/**
 * answers 表读写（T1.4 写骨架 / T1.5 补明细）
 *
 * 读写分离：本文件的所有写入函数只能由 apps/collector 调用。
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │ 两阶段写入（关键设计）                                                    │
 * │                                                                         │
 * │ 阶段 1（T1.4，applyReport）：从 report.answers 写**行骨架**              │
 * │   question_id / correct / answer_status  ← 只有 report 有这些            │
 * │   真题 26 场 2885 行在这一步就齐了，永不发 detail 请求                   │
 * │                                                                         │
 * │ 阶段 2（T1.5，applyDetailAnswers）：从 detail.userAnswers **UPDATE 补列** │
 * │   time_sec / flag / choice / question_index ← 只有 detail 有这些         │
 * │   只对 125 场练习生效，不增删行                                          │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * 为什么必须分两阶段：
 *  - `detail.userAnswers` **没有正确性字段**（实测全字段无 correct/isCorrect），
 *    所以 correct 只能来自 report.answers。
 *  - 真题（sheet_type 1/2）**永不拉 detail**（逐题 time 恒 0，D7），
 *    它们那 2885 行只能由阶段 1 产生。
 *  - 因此「行集来自 report、明细来自 detail」不是优化，是唯一可行的结构。
 */
import type { DatabaseSync } from "node:sqlite";

/** absent 冷却：接口显式返回 data:null 后，隔 24h 再试一次（not_applicable 仍永久排除） */
export const DETAIL_ABSENT_RETRY_MS = 24 * 60 * 60 * 1000;

/**
 * report.answers 单条（接口原样）。
 *
 * 实测 status 三值（全库 4109 行）：
 *   1  → 1985 条 答对
 *   -1 →  852 条 答错
 *   10 → 1272 条 未作答（判错）
 */
export interface ReportAnswerEntry {
  questionId: number;
  correct: boolean;
  status?: number | null;
}

/** detail.userAnswers 单条（接口原样，已扁平化） */
export interface DetailAnswerEntry {
  questionId: number;
  answer?: { choice?: string; type?: number } | null;
  questionIndex?: number;
  time?: number;
  flag?: number;
}

/** 阶段 1 写出的骨架行 */
export interface AnswerSkeletonRow {
  session_id: number;
  question_id: number;
  correct: number;
  answer_status: number | null;
  /** 真题恒为 0（无耗时记录，终态）；练习为 NULL（等 detail 补） */
  time_sec: number | null;
}

/**
 * 阶段 1：把 report.answers 转成骨架行。
 *
 * 三条硬规则：
 *
 * 1. **status=10 写 correct=0**。
 *    report.correctCount 的口径已经把它算作不正确
 *    （151/151 场 `correctCount == status==1 的条数`）。
 *    若写 NULL，`SUM(correct)/COUNT(*)` 会跳过这 1272 条，把正确率算高。
 *    原值仍存进 answer_status：速度分析与弃题率需要区分「答错」和「没答」。
 *
 * 2. **time_sec 的初值分两种**：
 *    真题（isExam=true）→ **0**。逐题 time 恒为 0 是「无耗时记录」这件事
 *      实（D7），且永不拉 detail，0 就是终态。
 *    练习（isExam=false）→ **NULL**。等阶段 2 用 detail 覆盖；
 *      detail 里没有的题（status=10 未作答）保持 NULL，
 *      于是「测到 0」与「没作答」自然可区分。
 *
 * 3. **question_index / choice / flag 一律写默认值**，等 T1.5 的 detail 来填。
 *    question_index 绝不在此处用数组下标冒充（修正 B）。
 */
export function buildAnswerSkeletons(
  sessionId: number,
  reportAnswers: readonly ReportAnswerEntry[],
  isExam: boolean,
): AnswerSkeletonRow[] {
  const rows: AnswerSkeletonRow[] = [];
  for (const a of reportAnswers) {
    rows.push({
      session_id: sessionId,
      question_id: a.questionId,
      correct: a.correct ? 1 : 0,
      answer_status: a.status ?? null,
      // 真题：0（无耗时记录，终态）；练习：NULL（等 detail 补）
      time_sec: isExam ? 0 : null,
    });
  }
  return rows;
}

/**
 * 阶段 1 落库（**调用方负责开事务**）。
 *
 * ⚠️ 必须用 UPSERT，**禁止「先删后插」**（隐患 1）。
 *
 * 反例（错的做法）：
 *   DELETE FROM answers WHERE session_id = ?;  -- 这一行会抹掉阶段 2 的成果
 *   然后重新 INSERT 骨架
 * 后果：`--details` 跑完后再执行 `--reports --force`，time_sec / choice /
 * flag / question_index 全部被重置为 NULL/0，但 detail_fetched_at 仍是
 * 「已拉过」→ 速度指标静默归零，且断点判据认为数据完好。这种静默丢数据
 * 比报错更难发现。
 *
 * 正确做法：UPSERT 且 DO UPDATE 只碰阶段 1 自己的两列
 * （correct / answer_status）。time_sec / question_index / choice / flag
 * 属阶段 2（detail）独占，重复拉 report 不得回退。
 *
 * 另外清理「本次 report 里已不存在」的题：
 *   DELETE ... WHERE question_id NOT IN (本次 id 列表)
 * 这等于接受「该题已不存在」（题集变化），属正确行为；被删的题若已有
 * detail 明细，也一并消失——因为该题在接口层面已经不在这份卷子里了。
 */
export function applyAnswerSkeletons(
  db: DatabaseSync,
  sessionId: number,
  rows: readonly AnswerSkeletonRow[],
  timeSecForInsert: number | null,
): number {
  const upsert = db.prepare(`
    INSERT INTO answers (
      session_id, question_id, correct, answer_status,
      time_sec, question_index, choice, flag
    ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 0)
    ON CONFLICT(session_id, question_id) DO UPDATE SET
      correct       = excluded.correct,
      answer_status = excluded.answer_status
      -- 故意不更新 time_sec / question_index / choice / flag：
      -- 这 4 列属阶段 2（detail）独占，重复拉 report 不得回退
  `);

  for (const r of rows) {
    upsert.run(
      r.session_id,
      r.question_id,
      r.correct,
      r.answer_status,
      // 只在新插入时生效；已存在的行由 ON CONFLICT 保护，不会被改
      timeSecForInsert,
    );
  }

  // 清理本题集里已消失的题（题集变化时才可能发生）
  //
  // 注意：rows.length === 0 时**没有 delete-all 兜底**。
  // 调用方（applyReport）会先用「answers.length === questionCount」的不变量
  // 拦掉空数组/残缺数组，走到这里时 rows 一定是完整的一套。
  // 保留 delete-all 反而危险：若 report.answers 因接口退化返回空数组，
  // 它会清空该场全部 answers，而 report_fetched_at 照样写成 now，
  // 断点判据就会认为「已拉过」，数据永久缺失。
  const placeholders = rows.map(() => "?").join(",");
  db.prepare(
    `DELETE FROM answers
      WHERE session_id = ?
        AND question_id NOT IN (${placeholders})`,
  ).run(sessionId, ...rows.map((r) => r.question_id));

  return rows.length;
}

/**
 * 阶段 2：用 detail 补 4 列（**调用方负责开事务**）。
 *
 * 只 UPDATE，不 INSERT / DELETE：
 *  - 行集由阶段 1 决定（= report.answers 全集），这里无权增删。
 *  - detail 里没有某题（status=10 未作答）→ 该行保持 time_sec=NULL、
 *    question_index=NULL、choice=NULL，这正是我们要的语义。
 *
 * question_index **只从 detail 取**（修正 B）。detail 的 questionIndex 是真实
 * 卷面题序；report.answers 的数组顺序虽然实测 25/25 与 detail.sheet.questionIds
 * 一致，但没有接口契约保证，不能拿来当 index。取不到就留 NULL。
 */
export interface ApplyDetailResult {
  /** 实际被 UPDATE 命中的行数 */
  updated: number;
  /** detail 里出现但 answers 表没有的题号（正常应为 0） */
  orphanEntries: number;
  /** 其中 time_sec > 0 的条数 */
  timedRows: number;
}

export function applyDetailAnswers(
  db: DatabaseSync,
  sessionId: number,
  detailEntries: readonly DetailAnswerEntry[],
): ApplyDetailResult {
  const existing = new Set(
    (
      db
        .prepare("SELECT question_id FROM answers WHERE session_id = ?")
        .all(sessionId) as unknown as Array<{ question_id: number }>
    ).map((r) => r.question_id),
  );

  const stmt = db.prepare(
    `UPDATE answers SET
       question_index = ?,
       choice         = ?,
       time_sec       = ?,
       flag           = ?
     WHERE session_id = ? AND question_id = ?`,
  );

  let updated = 0;
  let orphanEntries = 0;
  let timedRows = 0;

  for (const d of detailEntries) {
    if (!existing.has(d.questionId)) {
      orphanEntries += 1;
      continue;
    }
    stmt.run(
      // question_index 只从 detail 取；detail 没给就是 NULL，不猜
      d.questionIndex ?? null,
      // 空串 "" 原样保留（表示「点了但没选」），不归一化成 NULL
      d.answer?.choice ?? null,
      // time 有值（含 0）就照写；没有就 NULL
      d.time ?? null,
      d.flag ?? 0,
      sessionId,
      d.questionId,
    );
    updated += 1;
    if ((d.time ?? 0) > 0) timedRows += 1;
  }

  return { updated, orphanEntries, timedRows };
}

/** 待补明细的会话（修正 A：真题永久排除） */
export interface PendingDetailRow {
  exercise_id: number;
  name: string;
  sheet_type: number | null;
  status: number | null;
}

/**
 * 选择器。
 *
 * 断点判据：`detail_fetched_at IS NOT NULL`（与 report 完全对称）。
 * 禁止用「answers 有行」判断 —— absent 的场次可能一行都没有。
 *
 * 修正 A：`sheet_type NOT IN (1,2)` 永久排除真题/模考。
 *  - 真题逐题 time 恒为 0（D7），对错已由阶段 1 从 report.answers 写入，
 *    没有需要 detail 补的东西；
 *  - 它们的 detail_status 被写成 'not_applicable'，detail_fetched_at 保持 NULL
 *    （**禁止用 now 冒充「拉过」**，否则 T1.8 增量会误判数据新鲜度）；
 *  - 这里的 NOT IN 是第二道保险：即使有人手动改坏 detail_status，
 *    真题也不会被选中。
 *
 * 增量模式（`incremental: true`）额外两条：
 *  1. `report_fetched_at IS NOT NULL` —— **骨架必须先就绪**。
 *     否则 report 预算耗尽时，detail 会选中「有新会话但没骨架」的场次，
 *     每次都 hasSkeletonRows 失败、计入 skipped、打印一堆噪音。
 *     加上这条后，detail 天然与 report 串行，且「report 本轮只跑了 5 场，
 *     detail 最多也只跑这 5 场」自动成立，不需要额外联动逻辑。
 *  2. `updated_time > detail_fetched_at` / `detail_fetched_at > now + 1d`
 *     —— 重做补拉 + 时钟异常兜底（与 report 对称）。
 *
 * absent 冷却（M37.2）：`absent` 在 `last_tried_at` 超过 24h 后允许重试；
 * `not_applicable` **保持永久排除**（真题本来就不适用，重试没有意义）。
 */
export function listPendingDetails(
  db: DatabaseSync,
  options: {
    force?: boolean;
    incremental?: boolean;
    maxAttempts?: number;
    retryAfterMs?: number;
    now?: number;
    limit?: number;
  } = {},
): PendingDetailRow[] {
  const maxAttempts = options.maxAttempts ?? 3;
  const retryAfterMs = options.retryAfterMs ?? 3_600_000;
  const now = options.now ?? Date.now();
  const limit = options.limit ?? -1;
  const clockGuard = now + 86_400_000;
  const absentCutoff = now - DETAIL_ABSENT_RETRY_MS;

  if (options.force) {
    return db
      .prepare(
        `SELECT exercise_id, name, sheet_type, status FROM sessions
          WHERE status = 1
            AND sheet_type NOT IN (1, 2)
          ORDER BY updated_time DESC, exercise_id DESC
          LIMIT ?`,
      )
      .all(limit) as unknown as PendingDetailRow[];
  }

  if (options.incremental) {
    return db
      .prepare(
        `SELECT exercise_id, name, sheet_type, status FROM sessions
          WHERE status = 1
            AND sheet_type NOT IN (1, 2)
            AND report_fetched_at IS NOT NULL
            AND (detail_fetched_at IS NULL
                 OR updated_time > detail_fetched_at
                 OR detail_fetched_at > ?)
            AND (
              detail_status IS NULL
              OR detail_status NOT IN ('absent', 'not_applicable')
              OR (detail_status = 'absent'
                  AND (detail_last_tried_at IS NULL OR detail_last_tried_at < ?))
            )
            AND detail_attempts < ?
            AND (detail_last_tried_at IS NULL OR detail_last_tried_at < ?)
          ORDER BY updated_time DESC, exercise_id DESC
          LIMIT ?`,
      )
      .all(clockGuard, absentCutoff, maxAttempts, now - retryAfterMs, limit) as unknown as PendingDetailRow[];
  }

  return db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status FROM sessions
        WHERE status = 1
          AND sheet_type NOT IN (1, 2)
          AND detail_fetched_at IS NULL
          AND (
            detail_status IS NULL
            OR detail_status NOT IN ('absent', 'not_applicable')
            OR (detail_status = 'absent'
                AND (detail_last_tried_at IS NULL OR detail_last_tried_at < ?))
          )
          AND detail_attempts < ?
          AND (detail_last_tried_at IS NULL OR detail_last_tried_at < ?)
        ORDER BY updated_time DESC, exercise_id DESC
        LIMIT ?`,
    )
    .all(absentCutoff, maxAttempts, now - retryAfterMs, limit) as unknown as PendingDetailRow[];
}

/**
 * 把 26 场**已完成的真题/模考**标记为 not_applicable（修正 A / 隐患 2）。
 *
 * WHERE 三个条件缺一不可：
 *   status = 1            ← 只标已完成的。未完成的真题（42 套，含 4224866735
 *                            2026 广东卷、冲刺计划 W1 诊断卷）一旦被标
 *                            not_applicable，做完后会被永久跳过。
 *   sheet_type IN (1, 2)  ← 只标真题/模考
 *   detail_status IS NULL ← 只标还没标过的，保持幂等；已失败的 error/invalid
 *                            不被覆盖（那些需要重试）
 *
 * 且**不写 detail_fetched_at**：not_applicable 表示「不需要拉」，
 * 不表示「已经拉过」。用 now 冒充会让 T1.8 增量同步误判数据新鲜度。
 */
export function markDetailsNotApplicable(db: DatabaseSync): number {
  const res = db
    .prepare(
      `UPDATE sessions
          SET detail_status = 'not_applicable'
        WHERE status = 1
          AND sheet_type IN (1, 2)
          AND detail_status IS NULL`,
    )
    .run();
  return Number(res.changes);
}

/** 记录一次 detail 拉取失败（只动运维字段，不碰 answers） */
export function markDetailFailure(
  db: DatabaseSync,
  exerciseId: number,
  status: "absent" | "invalid" | "error",
  message: string,
  now: number = Date.now(),
): void {
  const increment = status === "absent" ? 0 : 1;
  db.prepare(
    `UPDATE sessions SET
       detail_status        = ?,
       detail_attempts      = detail_attempts + ?,
       detail_last_tried_at = ?,
       detail_last_error    = ?
     WHERE exercise_id = ?`,
  ).run(status, increment, now, message.slice(0, 500), exerciseId);
}

/** 标记一场明细已成功拉取（**必须在写 answers 的同一事务里调用**） */
export function markDetailFetched(
  db: DatabaseSync,
  exerciseId: number,
  now: number = Date.now(),
): void {
  db.prepare(
    `UPDATE sessions SET
       detail_fetched_at    = ?,
       detail_status        = 'ok',
       detail_attempts      = 0,
       detail_last_tried_at = ?,
       detail_last_error    = NULL
     WHERE exercise_id = ?`,
  ).run(now, now, exerciseId);
}

/** 统计明细采集状态（--status 与验收共用） */
export interface DetailStatusRow {
  detail_status: string | null;
  total: number;
}

export function detailStatusBreakdown(db: DatabaseSync): DetailStatusRow[] {
  return db
    .prepare(
      `SELECT detail_status, COUNT(*) AS total
         FROM sessions GROUP BY detail_status ORDER BY detail_status`,
    )
    .all() as unknown as DetailStatusRow[];
}
