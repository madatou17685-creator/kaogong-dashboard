import "server-only";

import type { DatabaseSync } from "node:sqlite";
import type { SyncRunSummary } from "@/lib/sync-types";

/**
 * 顶栏「数据截至」的口径（ADR D27）。
 *
 * dataAsOf = 最后一次**成功的数据写入**，不是汇总重算时间。
 *
 *   MAX(sync_runs.finished_at)
 *   WHERE status = 'ok'
 *     AND mode IN ('history','session_report','session_detail',
 *                  'report_snapshot','wrong_questions','incremental')
 *
 * `rollup` 被显式排除：它只重算 daily_rollup，不改变任何采集数据的新鲜度。
 * 若一条命中的记录都没有（新库、从未成功同步），回退到
 * MAX(report_snapshots.captured_at)；再为空才是 null。
 *
 * reportSnapshotAt / rollupAt 只用于页脚并列展示与排查，
 * **不得**用来表示「数据截至」。
 */
const DATA_WRITE_MODES = [
  "history",
  "session_report",
  "session_detail",
  "report_snapshot",
  "wrong_questions",
  "incremental",
] as const;

const MODE_PLACEHOLDERS = DATA_WRITE_MODES.map(() => "?").join(", ");

export interface TopbarMeta {
  /** 最后一次成功的数据写入；为空时回退报告快照时间 */
  dataAsOf: number | null;
  /** 该时间来自 sync_runs 还是 report_snapshots 回退 */
  dataAsOfSource: "sync_runs" | "report_snapshots" | "none";
  /** 最新报告快照的采集时间（仅页脚/排查与新鲜度校验） */
  reportSnapshotAt: number | null;
  /** 最新错题本成功同步时间 */
  wrongSyncAt: number | null;
  /** 最新 daily_rollup 重算时间（仅调试） */
  rollupAt: number | null;
  /** MAX(daily_rollup.date)，YYYY-MM-DD（Asia/Shanghai） */
  latestRollupDate: string | null;
  /**
   * 最近一次**数据同步**（不含 rollup）。
   *
   * 顶栏的「上次同步结果」与总览横幅都用它；rollup 只是汇总重算，
   * 失败不应被描述成「数据同步失败」。
   */
  lastRun: SyncRunSummary | null;
  /** 本次读库时刻（毫秒时间戳，避免 RSC 渲染体直接调用 Date.now） */
  readAt: number;
}

export function readTopbarMeta(db: DatabaseSync): TopbarMeta {
  const writeRow = db
    .prepare(
      `SELECT MAX(finished_at) AS dataAsOf
         FROM sync_runs
        WHERE status = 'ok'
          AND mode IN (${MODE_PLACEHOLDERS})
          AND finished_at IS NOT NULL`,
    )
    .get(...DATA_WRITE_MODES) as { dataAsOf: number | null } | undefined;

  const snapshotRow = db
    .prepare(
      `SELECT MAX(captured_at) AS reportSnapshotAt FROM report_snapshots`,
    )
    .get() as { reportSnapshotAt: number | null } | undefined;

  const wrongRow = db
    .prepare(
      `SELECT MAX(finished_at) AS wrongSyncAt
         FROM sync_runs
        WHERE mode = 'wrong_questions'
          AND status = 'ok'
          AND finished_at IS NOT NULL`,
    )
    .get() as { wrongSyncAt: number | null } | undefined;

  const rollupRow = db
    .prepare(
      `SELECT MAX(recomputed_at) AS rollupAt, MAX(date) AS latestRollupDate
         FROM daily_rollup`,
    )
    .get() as
    | { rollupAt: number | null; latestRollupDate: string | null }
    | undefined;

  const lastRunRow = db
    .prepare(
      `SELECT id, mode, status, started_at, finished_at, requests, failed, error
         FROM sync_runs
        WHERE mode IN (${MODE_PLACEHOLDERS})
        ORDER BY id DESC LIMIT 1`,
    )
    .get(...DATA_WRITE_MODES) as
    | {
        id: number;
        mode: string | null;
        status: string | null;
        started_at: number | null;
        finished_at: number | null;
        requests: number;
        failed: number;
        error: string | null;
      }
    | undefined;

  const reportSnapshotAt = snapshotRow?.reportSnapshotAt ?? null;
  const fromSyncRuns = writeRow?.dataAsOf ?? null;

  return {
    dataAsOf: fromSyncRuns ?? reportSnapshotAt,
    dataAsOfSource: fromSyncRuns !== null
      ? "sync_runs"
      : reportSnapshotAt !== null
        ? "report_snapshots"
        : "none",
    reportSnapshotAt,
    wrongSyncAt: wrongRow?.wrongSyncAt ?? null,
    rollupAt: rollupRow?.rollupAt ?? null,
    latestRollupDate: rollupRow?.latestRollupDate ?? null,
    lastRun: lastRunRow
      ? {
          id: lastRunRow.id,
          mode: lastRunRow.mode ?? "unknown",
          status: lastRunRow.status ?? "unknown",
          startedAt: lastRunRow.started_at,
          finishedAt: lastRunRow.finished_at,
          requests: lastRunRow.requests,
          failed: lastRunRow.failed,
          error: lastRunRow.error,
        }
      : null,
    readAt: Date.now(),
  };
}

export function countSessions(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as
    | { n: number }
    | undefined;

  return row?.n ?? 0;
}
