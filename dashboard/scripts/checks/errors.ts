/**
 * ERR — 错题清单不变量（4 条）
 *
 * 来源：wrong_questions（由 --errors 写入）
 * P0-6：精确模块分布与负债率公式已迁入 FRZ-05，此处保留跨表与生命周期不变量。
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const errorsGroup: CheckGroup = {
  prefix: "ERR",
  label: "错题清单（wrong_questions）",
  checks: [
    {
      id: "ERR-01",
      name: "错题计数守恒（active + cleared = total）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const w = db
            .prepare(
              `SELECT COUNT(*) AS total,
                      SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) AS active,
                      SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) AS cleared
                 FROM wrong_questions`,
            )
            .get() as { total: number; active: number | null; cleared: number | null };
          const active = w.active ?? 0;
          const cleared = w.cleared ?? 0;
          return {
            ok: w.total > 0 && active >= 0 && cleared >= 0 && active + cleared === w.total,
            detail: `活跃 ${active} / 清除 ${cleared} / 总 ${w.total}（精确负债公式由 FRZ-05 锁）`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(cleared_at IS NULL), SUM(cleared_at IS NOT NULL) FROM wrong_questions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ERR-02",
      name: "错题模块分布守恒（Σ 模块 = active）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const active = (
            db
              .prepare("SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL")
              .get() as { n: number }
          ).n;
          const rows = db
            .prepare(
              `SELECT module, COUNT(*) AS n FROM wrong_questions
                WHERE cleared_at IS NULL GROUP BY module ORDER BY n DESC`,
            )
            .all() as unknown as Array<{ module: string | null; n: number }>;
          const sum = rows.reduce((acc, r) => acc + r.n, 0);
          const ok =
            sum === active &&
            rows.every((r) => typeof r.module === "string" && r.module.length > 0 && r.n > 0);
          return {
            ok,
            detail: `Σ=${sum}/active=${active}; ` + rows.map((r) => `${r.module}:${r.n}`).join(" | "),
            repro: sqlCmd(
              "SELECT module, COUNT(*) FROM wrong_questions WHERE cleared_at IS NULL GROUP BY module ORDER BY COUNT(*) DESC",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ERR-03",
      name: "full_path 归属一致",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM wrong_questions
                  WHERE module IS NULL
                     OR full_path IS NULL
                     OR (full_path NOT LIKE module || ' > %' AND full_path != module)`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `module/full_path 为 NULL 或不一致的行：${n}`,
            repro: sqlCmd(
              "SELECT question_id, module, full_path FROM wrong_questions WHERE module IS NULL OR full_path IS NULL OR (full_path NOT LIKE module || ' > %' AND full_path != module) LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ERR-04",
      name: "错题生命周期不变量（时间戳单调、miss_count 非负）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT
                 SUM(CASE WHEN miss_count IS NULL OR miss_count < 0 THEN 1 ELSE 0 END) AS bad_miss,
                 SUM(CASE WHEN first_seen_at IS NULL OR last_seen_at IS NULL OR last_seen_at < first_seen_at THEN 1 ELSE 0 END) AS bad_time,
                 SUM(CASE WHEN cleared_at IS NOT NULL AND cleared_at < first_seen_at THEN 1 ELSE 0 END) AS bad_cleared,
                 SUM(COALESCE(miss_count, 0)) AS miss_sum,
                 SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) AS cleared
               FROM wrong_questions`,
            )
            .get() as {
            bad_miss: number | null;
            bad_time: number | null;
            bad_cleared: number | null;
            miss_sum: number | null;
            cleared: number | null;
          };
          const ok =
            (r.bad_miss ?? 0) === 0 &&
            (r.bad_time ?? 0) === 0 &&
            (r.bad_cleared ?? 0) === 0;
          return {
            ok,
            detail:
              `miss_sum=${r.miss_sum ?? 0} cleared=${r.cleared ?? 0}; ` +
              `异常 miss=${r.bad_miss ?? 0} time=${r.bad_time ?? 0} cleared=${r.bad_cleared ?? 0}`,
            repro: sqlCmd(
              "SELECT question_id, miss_count, first_seen_at, last_seen_at, cleared_at FROM wrong_questions WHERE miss_count<0 OR last_seen_at<first_seen_at OR (cleared_at IS NOT NULL AND cleared_at<first_seen_at) LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
