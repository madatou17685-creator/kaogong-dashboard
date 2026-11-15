/**
 * 教程考点上下文（T9.9）
 *
 * 只读：最新 report_snapshots + keypoint_stats + wrong_questions。
 * 口径：
 *  - n / 正确率 / 目标来自报告口径（D26：作答正确率，已答为分母）
 *  - 缺口 = max(0, target − accuracy)，单位 pt
 *  - 活跃错题 = wrong_questions.cleared_at IS NULL AND module = '资料分析'
 */
import type { DatabaseSync } from "node:sqlite";

export interface TutorialOverallContext {
  snapshotId: number;
  capturedAt: number;
  /** keypoint_stats.answer_count 可空；无数据时为 null（不是 0） */
  n: number | null;
  correct: number | null;
  accuracy: number | null;
  target: number | null;
  /** target 或 accuracy 任一为 null 时为 null，禁止 NaN */
  gap: number | null;
  activeWrong: number;
}

export interface TutorialKeypointContext {
  path: string;
  name: string;
  n: number;
  correct: number;
  accuracy: number | null;
  target: number | null;
  gap: number | null;
}

export interface TutorialContext {
  overall: TutorialOverallContext | null;
  byPath: Record<string, TutorialKeypointContext>;
}

interface OverallRow {
  snapshot_id: number;
  captured_at: number;
  answer_count: number | null;
  correct_count: number | null;
  correct_ratio: number | null;
  target_ratio: number | null;
}

interface KeypointRow {
  path: string;
  name: string;
  answer_count: number | null;
  correct_count: number | null;
  correct_ratio: number | null;
  target_ratio: number | null;
}

export function getTutorialContext(
  db: DatabaseSync,
  paths: readonly string[],
  moduleName = "资料分析",
): TutorialContext {
  const latest = db
    .prepare("SELECT MAX(id) AS id FROM report_snapshots")
    .get() as unknown as { id: number | null } | undefined;
  const snapshotId = latest?.id ?? null;

  let overall: TutorialOverallContext | null = null;

  if (snapshotId !== null) {
    const row = db
      .prepare(
        `SELECT s.snapshot_id, r.captured_at,
                s.answer_count, s.correct_count, s.correct_ratio, s.target_ratio
           FROM keypoint_stats s
           JOIN report_snapshots r ON r.id = s.snapshot_id
          WHERE s.snapshot_id = ? AND s.path = ?
          LIMIT 1`,
      )
      .get(snapshotId, moduleName) as unknown as OverallRow | undefined;

    if (row) {
      const wrong = db
        .prepare(
          `SELECT COUNT(*) AS c
             FROM wrong_questions
            WHERE cleared_at IS NULL AND module = ?`,
        )
        .get(moduleName) as unknown as { c: number } | undefined;

      overall = {
        snapshotId: row.snapshot_id,
        capturedAt: row.captured_at,
        n: row.answer_count,
        correct: row.correct_count,
        accuracy: row.correct_ratio,
        target: row.target_ratio,
        gap:
          row.target_ratio === null || row.correct_ratio === null
            ? null
            : Math.max(0, row.target_ratio - row.correct_ratio),
        activeWrong: wrong?.c ?? 0,
      };
    }
  }

  const byPath: Record<string, TutorialKeypointContext> = {};

  if (snapshotId !== null && paths.length > 0) {
    const placeholders = paths.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `SELECT c.path, c.name,
                s.answer_count, s.correct_count, s.correct_ratio, s.target_ratio
           FROM keypoint_catalog c
           LEFT JOIN keypoint_stats s
             ON s.keypoint_id = c.keypoint_id AND s.snapshot_id = ?
          WHERE c.path IN (${placeholders})`,
      )
      .all(snapshotId, ...paths) as unknown as KeypointRow[];

    for (const row of rows) {
      const accuracy = row.correct_ratio;
      const target = row.target_ratio;
      byPath[row.path] = {
        path: row.path,
        name: row.name,
        n: row.answer_count ?? 0,
        correct: row.correct_count ?? 0,
        accuracy,
        target,
        gap:
          accuracy === null || target === null
            ? null
            : Math.max(0, target - accuracy),
      };
    }
  }

  return { overall, byPath };
}
