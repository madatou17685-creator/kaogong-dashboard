/**
 * HIS — 练习历史与 sheet_type 分布（8 条）
 *
 * 来源：sessions 表（由 --history 写入）
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const historyGroup: CheckGroup = {
  prefix: "HIS",
  label: "练习历史（sessions）",
  checks: [
    {
      id: "HIS-01",
      name: "sessions 总数（> 0）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读", repro: "npm run sync -- --history" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n;
          // M39: exact → invariant。历史只增不减，锁 375 必然漂移。
          return {
            ok: n > 0,
            detail: `实际 ${n}（要求 > 0）`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-02",
      name: "已完成会话（0 < completed <= total）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT COUNT(*) AS total,
                      SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
                 FROM sessions`,
            )
            .get() as { total: number; completed: number | null };
          const completed = r.completed ?? 0;
          // M39: exact → invariant。完成场次随使用增长，锁 151 会漂移。
          return {
            ok: completed > 0 && completed <= r.total,
            detail: `完成 ${completed} / 总 ${r.total}（要求 0 < completed <= total）`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(CASE WHEN status=1 THEN 1 ELSE 0 END) FROM sessions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-03",
      name: "sheet_type 分布（分组之和 = total，逐组 completed <= total）",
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
          const total = (
            db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }
          ).n;
          const sum = rows.reduce((s, r) => s + r.total, 0);
          // P0-6: live 只锁分组和守恒与每组 completed <= total，不锁固定组数。
          const ok =
            rows.length >= 1 &&
            sum === total &&
            rows.every((r) => r.completed >= 0 && r.completed <= r.total);
          return {
            ok,
            detail:
              `${rows.length} 组 Σ=${sum} / total=${total}; ` +
              rows.map((r) => `${r.sheet_type}:${r.total}/${r.completed}`).join(" "),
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
      name: "最早 / 最近记录（earliest <= latest <= 今天+1d）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const range = db
            .prepare(
              `SELECT MIN(date(updated_time / 1000, 'unixepoch', '+8 hours')) AS min_d,
                      MAX(date(updated_time / 1000, 'unixepoch', '+8 hours')) AS max_d
                 FROM sessions`,
            )
            .get() as { min_d: string | null; max_d: string | null };
          const { todayShanghai } = await import("../../packages/db/src/index.ts");
          const tomorrow = new Date(Date.parse(`${todayShanghai()}T00:00:00Z`) + 86_400_000)
            .toISOString()
            .slice(0, 10);
          // M39: exact → invariant。最近记录会随同步推进，不锁 2026-10-15；
          // 只要求日期有序、不晚于明天、不早于 2000 年。
          const ok =
            range.min_d !== null &&
            range.max_d !== null &&
            range.min_d >= "2000-01-01" &&
            range.min_d <= range.max_d &&
            range.max_d <= tomorrow;
          return {
            ok,
            detail: `实际 ${range.min_d} ~ ${range.max_d}（上限 ${tomorrow}）`,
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
      name: "真题/模考已完成（0 < exams <= completed）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT
                 SUM(CASE WHEN sheet_type IN (1, 2) AND status = 1 THEN 1 ELSE 0 END) AS exams,
                 SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
               FROM sessions`,
            )
            .get() as { exams: number | null; completed: number | null };
          const exams = r.exams ?? 0;
          const completed = r.completed ?? 0;
          return {
            ok: exams > 0 && exams <= completed,
            detail: `真题/模考完成 ${exams} / 总完成 ${completed}（要求 0 < exams <= completed）`,
            repro: sqlCmd(
              "SELECT SUM(CASE WHEN sheet_type IN (1,2) AND status=1 THEN 1 ELSE 0 END), SUM(CASE WHEN status=1 THEN 1 ELSE 0 END) FROM sessions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "HIS-06",
      name: "活跃日（1 <= activeDays <= 日期跨度+1）",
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
          const range = db
            .prepare(
              `SELECT MIN(date(updated_time / 1000, 'unixepoch', '+8 hours')) AS min_d,
                      MAX(date(updated_time / 1000, 'unixepoch', '+8 hours')) AS max_d
                 FROM sessions`,
            )
            .get() as { min_d: string | null; max_d: string | null };
          const span =
            range.min_d !== null && range.max_d !== null
              ? Math.round(
                  (Date.parse(`${range.max_d}T00:00:00Z`) -
                    Date.parse(`${range.min_d}T00:00:00Z`)) /
                    86_400_000,
                ) + 1
              : 0;
          // M39: exact → invariant。活跃日只会增长，锁 98 必然漂移。
          return {
            ok: n > 0 && n <= span,
            detail: `实际 ${n} 天 / 日期跨度 ${Math.max(0, span - 1)} 天（上限 ${span}）`,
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
      name: "智能练习题量（0 < practice <= 全库题量）",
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
          const all = (
            db
              .prepare("SELECT COALESCE(SUM(question_count), 0) AS n FROM sessions")
              .get() as { n: number }
          ).n;
          // M39: exact → invariant。练习场题量是真题题量的子集。
          return {
            ok: n > 0 && n <= all,
            detail: `练习 ${n} / 全库 ${all}（要求 0 < practice <= 全库题量）`,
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
