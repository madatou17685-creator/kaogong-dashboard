import "server-only";

import type { DatabaseSync } from "node:sqlite";

export interface TopbarMeta {
  /** MAX(daily_rollup.recomputed_at)，毫秒时间戳 */
  dataAsOf: number | null;
  /** MAX(daily_rollup.date)，YYYY-MM-DD（Asia/Shanghai） */
  latestRollupDate: string | null;
}

export function readTopbarMeta(db: DatabaseSync): TopbarMeta {
  const row = db
    .prepare(
      "SELECT MAX(recomputed_at) AS dataAsOf, MAX(date) AS latestRollupDate FROM daily_rollup",
    )
    .get() as
    | { dataAsOf: number | null; latestRollupDate: string | null }
    | undefined;

  return {
    dataAsOf: row?.dataAsOf ?? null,
    latestRollupDate: row?.latestRollupDate ?? null,
  };
}

export function countSessions(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as
    | { n: number }
    | undefined;

  return row?.n ?? 0;
}
