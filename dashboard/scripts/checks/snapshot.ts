/**
 * SNP — 报告快照与考点树不变量（9 条）
 *
 * 来源：report_snapshots + keypoint_stats + keypoint_catalog（由 --report-snapshot 写入）
 * 快照是 append-only，断言一律针对「最新一条」（ORDER BY captured_at DESC, id DESC）。
 * P0-6：精确数值与排名百分位公式已迁入 FRZ-12，此处只保留跨表一致性与范围不变量。
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

const LATEST_SNAPSHOT_SQL = `
  SELECT id, quiz_name, forecast_score, answer_count, correct_count,
         exercise_count, exercise_day, score_rank, total_users
    FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1
`;

export const snapshotGroup: CheckGroup = {
  prefix: "SNP",
  label: "报告快照（snapshots）",
  checks: [
    {
      id: "SNP-01",
      name: "快照已生成",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM report_snapshots").get() as { n: number }).n;
          return {
            ok: n >= 1,
            detail: `实际 ${n} 条（append-only，每次运行 +1）`,
            repro: "npm run sync -- --report-snapshot",
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-02",
      name: "最新快照指标（范围与单调性不变量）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | {
                forecast_score: number | null;
                answer_count: number | null;
                correct_count: number | null;
                exercise_count: number | null;
                exercise_day: number | null;
              }
            | undefined;
          if (!s) return { ok: false, detail: "无快照", repro: "npm run sync -- --report-snapshot" };
          const ok =
            s.forecast_score !== null &&
            s.forecast_score >= 0 &&
            s.forecast_score <= 100 &&
            s.answer_count !== null &&
            s.correct_count !== null &&
            s.answer_count > 0 &&
            s.correct_count >= 0 &&
            s.correct_count <= s.answer_count &&
            s.exercise_count !== null &&
            s.exercise_count > 0 &&
            s.exercise_day !== null &&
            s.exercise_day > 0;
          return {
            ok,
            detail:
              `预测分 ${s.forecast_score?.toFixed(4)} 答题 ${s.answer_count}/${s.correct_count} ` +
              `套数 ${s.exercise_count} 天数 ${s.exercise_day}`,
            repro: sqlCmd(
              "SELECT forecast_score, answer_count, correct_count, exercise_count, exercise_day FROM report_snapshots ORDER BY captured_at DESC LIMIT 1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-03",
      name: "快照口径（非空考区名）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | { quiz_name: string | null }
            | undefined;
          const ok = typeof s?.quiz_name === "string" && s.quiz_name.trim().length > 0;
          return {
            ok,
            detail: `实际 ${s?.quiz_name ?? "-"}（报告口径，随账号所选考区同步更新）`,
            repro: sqlCmd("SELECT quiz_name FROM report_snapshots ORDER BY captured_at DESC LIMIT 1"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-04",
      name: "快照排名百分位（0 < rank <= total_users）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | { score_rank: number | null; total_users: number | null }
            | undefined;
          const rank = s?.score_rank ?? null;
          const users = s?.total_users ?? null;
          const pct = rank !== null && users ? (rank / users) * 100 : NaN;
          const ok =
            rank !== null &&
            users !== null &&
            rank > 0 &&
            users > 0 &&
            rank <= users &&
            Number.isFinite(pct) &&
            pct > 0 &&
            pct <= 100;
          return {
            ok,
            detail: `${rank ?? "-"}/${users ?? "-"} = ${Number.isNaN(pct) ? "-" : pct.toFixed(4)}%（公式由 FRZ-12 锁）`,
            repro: sqlCmd(
              "SELECT score_rank, total_users, 100.0*score_rank/total_users FROM report_snapshots ORDER BY captured_at DESC LIMIT 1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-05",
      name: "快照 depth 分布（depth=0 为 6 模块，层级连续且合计守恒）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const rows = db
            .prepare(
              "SELECT depth, COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ? GROUP BY depth ORDER BY depth",
            )
            .all(latest.id) as unknown as Array<{ depth: number; n: number }>;
          const total = (
            db
              .prepare("SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ?")
              .get(latest.id) as { n: number }
          ).n;
          const m = new Map(rows.map((r) => [r.depth, r.n]));
          const sum = rows.reduce((acc, r) => acc + r.n, 0);
          const ok =
            m.get(0) === 6 &&
            rows.length >= 2 &&
            rows.every((r, idx) => r.depth === idx && r.n > 0) &&
            sum === total;
          return {
            ok,
            detail: rows.map((r) => `${r.depth}:${r.n}`).join(" ") + ` / Σ=${sum}`,
            repro: sqlCmd(
              "SELECT depth, COUNT(*) FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1) GROUP BY depth ORDER BY depth",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-06",
      name: "快照节点总数（> 0 且 keypoint_id 唯一）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const r = db
            .prepare(
              "SELECT COUNT(*) AS n, COUNT(DISTINCT keypoint_id) AS uniq FROM keypoint_stats WHERE snapshot_id = ?",
            )
            .get(latest.id) as { n: number; uniq: number };
          return {
            ok: r.n > 0 && r.n === r.uniq,
            detail: `节点 ${r.n}（去重 ${r.uniq}）`,
            repro: sqlCmd(
              "SELECT COUNT(*), COUNT(DISTINCT keypoint_id) FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-07",
      name: "快照六模块（6 唯一根模块，0 <= answered <= bank）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | { id: number; answer_count: number | null }
            | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const mod0 = db
            .prepare(
              `SELECT name, answer_count, question_count
                 FROM keypoint_stats WHERE snapshot_id = ? AND depth = 0`,
            )
            .all(latest.id) as unknown as Array<{
            name: string;
            answer_count: number | null;
            question_count: number | null;
          }>;
          const sumAnswered = mod0.reduce((s, m) => s + (m.answer_count ?? 0), 0);
          const sumBank = mod0.reduce((s, m) => s + (m.question_count ?? 0), 0);
          const uniqueNames = new Set(mod0.map((m) => m.name));
          const boundsOk = mod0.every(
            (m) =>
              (m.answer_count ?? 0) >= 0 &&
              (m.question_count ?? 0) > 0 &&
              (m.answer_count ?? 0) <= (m.question_count ?? 0),
          );
          return {
            ok:
              mod0.length === 6 &&
              uniqueNames.size === 6 &&
              boundsOk &&
              sumAnswered > 0 &&
              sumAnswered <= sumBank,
            detail: `模块 ${mod0.length} 个（去重 ${uniqueNames.size}） 已答 ${sumAnswered} 题库 ${sumBank}`,
            repro: sqlCmd(
              "SELECT name, answer_count, question_count FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1) AND depth=0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-08",
      name: "快照根节点唯一（parent_id IS NULL == depth=0 且无孤儿父指针）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const roots = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ? AND parent_id IS NULL",
              )
              .get(latest.id) as { n: number }
          ).n;
          const orphans = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM keypoint_stats c
                  WHERE c.snapshot_id = ? AND c.parent_id IS NOT NULL
                    AND NOT EXISTS (
                      SELECT 1 FROM keypoint_stats p
                       WHERE p.snapshot_id = c.snapshot_id AND p.keypoint_id = c.parent_id
                    )`,
              )
              .get(latest.id) as { n: number }
          ).n;
          return {
            ok: roots === 6 && orphans === 0,
            detail: `parent_id IS NULL 的行数 ${roots} / 期望 6；孤儿父指针 ${orphans}`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1) AND parent_id IS NULL",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-09",
      name: "catalog 覆盖最新快照全部节点（跨表一致性）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const statsN = (
            db
              .prepare("SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ?")
              .get(latest.id) as { n: number }
          ).n;
          const catN = (
            db.prepare("SELECT COUNT(*) AS n FROM keypoint_catalog").get() as { n: number }
          ).n;
          const missing = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM keypoint_stats ks
                  WHERE ks.snapshot_id = ?
                    AND NOT EXISTS (
                      SELECT 1 FROM keypoint_catalog kc WHERE kc.keypoint_id = ks.keypoint_id
                    )`,
              )
              .get(latest.id) as { n: number }
          ).n;
          const catDepth0 = (
            db
              .prepare("SELECT COUNT(*) AS n FROM keypoint_catalog WHERE depth = 0")
              .get() as { n: number }
          ).n;
          return {
            ok: statsN > 0 && catN >= statsN && missing === 0 && catDepth0 >= 6,
            detail: `catalog ${catN} 节点（depth=0 ${catDepth0}）/ 最新快照 ${statsN} 节点 / 缺口 ${missing}`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM keypoint_stats ks WHERE ks.snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1) AND NOT EXISTS (SELECT 1 FROM keypoint_catalog kc WHERE kc.keypoint_id=ks.keypoint_id)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
