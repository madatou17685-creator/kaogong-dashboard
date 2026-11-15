/**
 * ERR — 错题清单（4 条）
 *
 * 来源：wrong_questions（由 --errors 写入）
 *
 * 注意：错题树的父子重复按 questionId 去重（306 节点 / 3451 条记录 → 849 唯一题），
 * module 取 depth=0 的节点名，一题只归一个模块（D16）。
 */
import { BASELINE, openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const errorsGroup: CheckGroup = {
  prefix: "ERR",
  label: "错题清单（wrong_questions）",
  checks: [
    {
      id: "ERR-01",
      name: "活跃错题",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const w = db
            .prepare(
              `SELECT COUNT(*) AS total,
                      SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) AS active
                 FROM wrong_questions`,
            )
            .get() as { total: number; active: number | null };
          return {
            ok: w.active === BASELINE.wrongActive && w.total === BASELINE.wrongActive,
            detail: `活跃 ${w.active ?? 0} / 总 ${w.total} / 期望 ${BASELINE.wrongActive}`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) FROM wrong_questions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ERR-02",
      name: "错题模块分布",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const rows = db
            .prepare(
              `SELECT module, COUNT(*) AS n FROM wrong_questions
                WHERE cleared_at IS NULL GROUP BY module`,
            )
            .all() as unknown as Array<{ module: string; n: number }>;
          const m = new Map(rows.map((r) => [r.module, r.n]));
          const expected: ReadonlyArray<readonly [string, number]> = [
            ["判断推理", 255],
            ["言语理解与表达", 201],
            ["常识判断", 95],
            ["资料分析", 94],
            ["数量关系", 91],
            ["政治理论", 76],
            ["非行测考试大纲的题目", 37],
          ];
          const ok =
            rows.length === expected.length && expected.every(([name, n]) => m.get(name) === n);
          return {
            ok,
            detail: rows.map((r) => `${r.module}:${r.n}`).join(" | "),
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
          // M39: NULL 盲区。原谓词在 module/full_path 为 NULL 时得到 NULL，
          // NOT LIKE 不会把该行计入；显式补 IS NULL 分支。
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
      name: "错题生命周期初始态",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT SUM(miss_count) AS s,
                      SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) AS cleared
                 FROM wrong_questions`,
            )
            .get() as { s: number | null; cleared: number | null };
          return {
            ok: (r.s ?? 0) === 0 && (r.cleared ?? 0) === 0,
            detail: `miss_count 合计 ${r.s ?? 0} / 已清除 ${r.cleared ?? 0}（首次同步后应全 0）`,
            repro: sqlCmd(
              "SELECT SUM(miss_count), SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) FROM wrong_questions",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
