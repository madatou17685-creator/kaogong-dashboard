/**
 * SNP — 报告快照与考点树（9 条）
 *
 * 来源：report_snapshots + keypoint_stats + keypoint_catalog（由 --report-snapshot 写入）
 * 快照是 append-only，断言一律针对「最新一条」（ORDER BY captured_at DESC, id DESC）。
 */
import { BASELINE, near, openReadOnlyDb, sqlCmd } from "./types.ts";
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
      name: "最新快照指标",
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
          return {
            ok:
              near(s.forecast_score, BASELINE.forecastScore, 0.01) &&
              s.answer_count === BASELINE.answerCount &&
              s.correct_count === BASELINE.correctCount &&
              s.exercise_count === BASELINE.exerciseCount &&
              s.exercise_day === BASELINE.exerciseDay,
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
      name: "快照口径",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | { quiz_name: string | null }
            | undefined;
          return {
            ok: s?.quiz_name === "江苏省考（A类）",
            detail: `实际 ${s?.quiz_name ?? "-"}（报告口径，非单场口径）`,
            repro: sqlCmd("SELECT quiz_name FROM report_snapshots ORDER BY captured_at DESC LIMIT 1"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-04",
      name: "快照排名百分位",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db.prepare(LATEST_SNAPSHOT_SQL).get() as
            | { score_rank: number | null; total_users: number | null }
            | undefined;
          const pct =
            s?.score_rank !== null && s?.total_users
              ? ((s.score_rank as number) / s.total_users) * 100
              : NaN;
          return {
            ok: near(pct, BASELINE.rankPercentile, BASELINE.rankPercentileTolerancePt),
            detail: `${s?.score_rank ?? "-"}/${s?.total_users ?? "-"} = ${Number.isNaN(pct) ? "-" : pct.toFixed(4)}%`,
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
      name: "快照 depth 分布",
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
          const m = new Map(rows.map((r) => [r.depth, r.n]));
          return {
            ok:
              m.get(0) === 6 && m.get(1) === 33 && m.get(2) === 175 && m.get(3) === 157,
            detail: `0:${m.get(0) ?? 0} 1:${m.get(1) ?? 0} 2:${m.get(2) ?? 0} 3:${m.get(3) ?? 0} / 期望 6/33/175/157`,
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
      name: "快照节点总数",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const n = (
            db
              .prepare("SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ?")
              .get(latest.id) as { n: number }
          ).n;
          return {
            ok: n === 371,
            detail: `实际 ${n} / 期望 371`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC LIMIT 1)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SNP-07",
      name: "快照六模块",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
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
          return {
            ok:
              mod0.length === 6 && uniqueNames.size === 6 && sumAnswered === 1811 && sumBank === 30510,
            detail: `模块 ${mod0.length} 个（去重 ${uniqueNames.size}） 已答 ${sumAnswered} 题库 ${sumBank} / 期望 6 / 1811 / 30510`,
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
      name: "快照根节点唯一",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const latest = db.prepare(LATEST_SNAPSHOT_SQL).get() as { id: number } | undefined;
          if (!latest) return { ok: false, detail: "无快照" };
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ? AND parent_id IS NULL",
              )
              .get(latest.id) as { n: number }
          ).n;
          return {
            ok: n === 6,
            detail: `parent_id IS NULL 的行数 ${n} / 期望 6`,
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
      name: "catalog 与报告树一致",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const total = (db.prepare("SELECT COUNT(*) AS n FROM keypoint_catalog").get() as {
            n: number;
          }).n;
          const rows = db
            .prepare("SELECT depth, COUNT(*) AS n FROM keypoint_catalog GROUP BY depth ORDER BY depth")
            .all() as unknown as Array<{ depth: number; n: number }>;
          const m = new Map(rows.map((r) => [r.depth, r.n]));
          return {
            ok:
              total === 371 &&
              m.get(0) === 6 &&
              m.get(1) === 33 &&
              m.get(2) === 175 &&
              m.get(3) === 157,
            detail: `${total} 节点；depth 0:${m.get(0) ?? 0} 1:${m.get(1) ?? 0} 2:${m.get(2) ?? 0} 3:${m.get(3) ?? 0}`,
            repro: sqlCmd(
              "SELECT depth, COUNT(*) FROM keypoint_catalog GROUP BY depth ORDER BY depth",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
