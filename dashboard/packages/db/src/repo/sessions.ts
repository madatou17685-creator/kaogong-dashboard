/**
 * sessions 表读写（T1.3 历史回填 / T1.4 单场 report）
 *
 * 读写分离：本文件的所有写入函数只能由 apps/collector 调用。
 */
import type { DatabaseSync } from "node:sqlite";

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
  const exists = db.prepare("SELECT 1 AS hit FROM sessions WHERE exercise_id = ?");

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
    const hit = exists.get(p.exercise_id) as { hit: number } | undefined;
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
    if (hit) updated += 1;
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
