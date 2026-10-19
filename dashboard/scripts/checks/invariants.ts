/**
 * INV — 增量同步的状态收敛不变量（5 条）
 *
 * 这 5 条是「长期反复跑增量后，库是否仍处于自洽状态」的直接证据，
 * 比单次运行的 requests 数字更有价值 —— 它们能捕捉「跑了很多次之后
 * 慢慢变脏」的问题（僵尸锁、未来时间戳、漏拉）。
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const invariantsGroup: CheckGroup = {
  prefix: "INV",
  label: "增量收敛不变量",
  checks: [
    {
      id: "INV-01",
      name: "无僵尸增量运行",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const now = Date.now();
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sync_runs
                  WHERE status = 'running' AND started_at < ?`,
              )
              .get(now - 600_000) as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `status=running 且超过 10 分钟的记录：${n} 条（必须 0，否则互斥永久锁死）`,
            repro: sqlCmd(
              "SELECT id, mode, started_at FROM sync_runs WHERE status='running'",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "INV-02",
      name: "无未来时间戳",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const now = Date.now();
          const guard = now + 86_400_000;
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE report_fetched_at > ?
                     OR detail_fetched_at > ?`,
              )
              .get(guard, guard) as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `fetched_at 超过 now+1d 的行：${n} 条（必须 0）`,
            repro: sqlCmd(
              "SELECT exercise_id, report_fetched_at, detail_fetched_at FROM sessions WHERE report_fetched_at > (strftime('%s','now')*1000 + 86400000) OR detail_fetched_at > (strftime('%s','now')*1000 + 86400000)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "INV-03",
      name: "已完成必有 report",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE status = 1 AND report_fetched_at IS NULL",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `status=1 但 report_fetched_at IS NULL：${n} 条`,
            repro: sqlCmd(
              "SELECT exercise_id FROM sessions WHERE status=1 AND report_fetched_at IS NULL",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "INV-04",
      name: "练习必有 detail 状态",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE status = 1
                    AND sheet_type NOT IN (1, 2)
                    AND detail_fetched_at IS NULL
                    AND detail_status IS NULL`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `练习场 detail 完全空白（既无 fetched_at 也无 status）：${n} 条`,
            repro: sqlCmd(
              "SELECT exercise_id FROM sessions WHERE status=1 AND sheet_type NOT IN (1,2) AND detail_fetched_at IS NULL AND detail_status IS NULL",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "INV-05",
      name: "真题必标 not_applicable",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE status = 1
                    AND sheet_type IN (1, 2)
                    AND (detail_status IS NULL OR detail_status != 'not_applicable')`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `status=1 的真题未标 not_applicable：${n} 条`,
            repro: sqlCmd(
              "SELECT exercise_id, detail_status FROM sessions WHERE status=1 AND sheet_type IN (1,2) AND (detail_status IS NULL OR detail_status != 'not_applicable')",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
