/**
 * HIS — 练习历史与 sheet_type 分布（8 条）
 *
 * 来源：sessions 表（由 --history 写入）
 */
import { BASELINE, SHEET_TYPE_BASELINE, openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const historyGroup: CheckGroup = {
  prefix: "HIS",
  label: "练习历史（sessions）",
  checks: [
    {
      id: "HIS-01",
      name: "sessions 总数",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读", repro: "npm run sync -- --history" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n;
          return {
            ok: n === BASELINE.historyRecords,
            detail: `实际 ${n} / 期望 ${BASELINE.historyRecords}`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-02",
      name: "已完成会话",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE status = 1").get() as { n: number }
          ).n;
          return {
            ok: n === BASELINE.completedSessions,
            detail: `实际 ${n} / 期望 ${BASELINE.completedSessions}`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions WHERE status = 1"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-03",
      name: "sheet_type 分布",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const rows = db
            .prepare(
              `SELECT sheet_type, COUNT(*) AS total,
                      SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
                 FROM sessions GROUP BY sheet_type ORDER BY sheet_type`,
            )
            .all() as unknown as Array<{ sheet_type: number; total: number; completed: number }>;
          const ok =
            rows.length === SHEET_TYPE_BASELINE.length &&
            SHEET_TYPE_BASELINE.every(([t, totalN, doneN], i) => {
              const r = rows[i];
              return r !== undefined && r.sheet_type === t && r.total === totalN && r.completed === doneN;
            });
          return {
            ok,
            detail: `${rows.length} 组 ` + rows.map((r) => `${r.sheet_type}:${r.total}/${r.completed}`).join(" "),
            repro: sqlCmd(
              "SELECT sheet_type, COUNT(*), SUM(CASE WHEN status=1 THEN 1 ELSE 0 END) FROM sessions GROUP BY 1 ORDER BY 1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-04",
      name: "最早 / 最近记录",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const range = db
            .prepare(
              `SELECT MIN(datetime(updated_time / 1000, 'unixepoch', '+8 hours')) AS min_d,
                      MAX(datetime(updated_time / 1000, 'unixepoch', '+8 hours')) AS max_d
                 FROM sessions`,
            )
            .get() as { min_d: string | null; max_d: string | null };
          return {
            ok:
              range.min_d?.slice(0, 10) === "2022-03-03" &&
              range.max_d?.slice(0, 10) === "2026-10-15",
            detail: `实际 ${range.min_d?.slice(0, 10)} ~ ${range.max_d?.slice(0, 10)} / 期望 2022-03-03 ~ 2026-10-15`,
            repro: sqlCmd(
              "SELECT MIN(datetime(updated_time/1000,'unixepoch','+8 hours')), MAX(datetime(updated_time/1000,'unixepoch','+8 hours')) FROM sessions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-05",
      name: "真题/模考已完成",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE sheet_type IN (1, 2) AND status = 1",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === BASELINE.examSessions,
            detail: `实际 ${n} / 期望 ${BASELINE.examSessions}`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM sessions WHERE sheet_type IN (1,2) AND status=1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-06",
      name: "活跃日",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COUNT(DISTINCT date(updated_time / 1000, 'unixepoch', '+8 hours')) AS n FROM sessions`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === BASELINE.activeDays,
            detail: `实际 ${n} / 期望 ${BASELINE.activeDays}`,
            repro: sqlCmd(
              "SELECT COUNT(DISTINCT date(updated_time/1000,'unixepoch','+8 hours')) FROM sessions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-07",
      name: "智能练习题量",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COALESCE(SUM(question_count), 0) AS n FROM sessions WHERE sheet_type IN (3, 151, 253, 3122)`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 1224,
            detail: `实际 ${n} / 期望 1224`,
            repro: sqlCmd(
              "SELECT SUM(question_count) FROM sessions WHERE sheet_type IN (3,151,253,3122)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-08",
      name: "真题题量未被 history 污染",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE sheet_type IN (1, 2) AND status = 1 AND report_fetched_at IS NULL AND question_count > 0`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `report_fetched_at IS NULL 却 question_count>0 的真题：${n} 条（T1.4 前应为 26 套全 0）`,
            repro: sqlCmd(
              "SELECT exercise_id FROM sessions WHERE sheet_type IN (1,2) AND status=1 AND report_fetched_at IS NULL AND question_count>0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
