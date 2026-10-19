/**
 * SES — 单场 report / 章节 / 考点树（11 条）
 *
 * 来源：sessions + session_chapters + session_keypoints（由 --reports 写入）
 */
import { BASELINE, near, openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const sessionGroup: CheckGroup = {
  prefix: "SES",
  label: "单场 report（章节 / 考点）",
  checks: [
    {
      id: "SES-01",
      name: "report 已拉取",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare("SELECT COUNT(*) AS n FROM sessions WHERE report_fetched_at IS NOT NULL")
              .get() as { n: number }
          ).n;
          return {
            ok: n === BASELINE.completedSessions,
            detail: `实际 ${n} / 期望 ${BASELINE.completedSessions}`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions WHERE report_fetched_at IS NOT NULL"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-02",
      name: "章节总数",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM session_chapters").get() as { n: number }).n;
          return {
            ok: n === 263,
            detail: `实际 ${n} / 期望 263`,
            repro: sqlCmd("SELECT COUNT(*) FROM session_chapters"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-03",
      name: "考点节点总数",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM session_keypoints").get() as { n: number }).n;
          return {
            ok: n === 4772,
            detail: `实际 ${n} / 期望 4772`,
            repro: sqlCmd("SELECT COUNT(*) FROM session_keypoints"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-04",
      name: "真题套数（paper_id）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE paper_id IS NOT NULL").get() as {
              n: number;
            }
          ).n;
          return {
            ok: n === BASELINE.examSessions,
            detail: `实际 ${n} / 期望 ${BASELINE.examSessions}`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions WHERE paper_id IS NOT NULL"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-05",
      name: "真题满分非 0",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE paper_id IS NOT NULL AND full_mark = 0",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `paper_id 非空但 full_mark=0 的场次：${n}`,
            repro: sqlCmd(
              "SELECT exercise_id, paper_id, full_mark FROM sessions WHERE paper_id IS NOT NULL AND full_mark=0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-06",
      name: "difficulty 已 round1",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE report_fetched_at IS NOT NULL AND difficulty != ROUND(difficulty, 1)",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `不符：${n} 场`,
            repro: sqlCmd(
              "SELECT exercise_id, difficulty, ROUND(difficulty,1) FROM sessions WHERE report_fetched_at IS NOT NULL AND difficulty != ROUND(difficulty,1)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-07",
      name: "depth=0 题量对齐",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(`
                SELECT COUNT(*) AS n FROM (
                  SELECT s.exercise_id
                    FROM sessions s
                    JOIN session_keypoints k ON k.session_id = s.exercise_id AND k.depth = 0
                   WHERE s.report_fetched_at IS NOT NULL
                   GROUP BY s.exercise_id
                  HAVING SUM(k.question_count) != s.question_count
                )
              `)
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `不符：${n} 场（全树求和会超 417.8%，只能看 depth=0）`,
            repro: sqlCmd(
              "SELECT s.exercise_id, SUM(k.question_count), s.question_count FROM sessions s JOIN session_keypoints k ON k.session_id=s.exercise_id AND k.depth=0 WHERE s.report_fetched_at IS NOT NULL GROUP BY s.exercise_id HAVING SUM(k.question_count)!=s.question_count LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-08",
      name: "章节 accurate_score 对齐",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(`
                SELECT COUNT(*) AS n FROM (
                  SELECT s.exercise_id
                    FROM sessions s
                    JOIN session_chapters c ON c.session_id = s.exercise_id
                   WHERE s.report_fetched_at IS NOT NULL
                   GROUP BY s.exercise_id
                  HAVING ABS(SUM(c.accurate_score) - s.score) > 0.001
                )
              `)
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `不符：${n} 场`,
            repro: sqlCmd(
              "SELECT s.exercise_id, SUM(c.accurate_score), s.score FROM sessions s JOIN session_chapters c ON c.session_id=s.exercise_id WHERE s.report_fetched_at IS NOT NULL GROUP BY s.exercise_id HAVING ABS(SUM(c.accurate_score)-s.score)>0.001 LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-09",
      name: "章节名兜底",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const rows = db
            .prepare("SELECT name_source, COUNT(*) AS n FROM session_chapters GROUP BY 1 ORDER BY 1")
            .all() as unknown as Array<{ name_source: string; n: number }>;
          const m = new Map(rows.map((s) => [s.name_source, s.n]));
          const chapterN = m.get("chapter") ?? 0;
          const keypointN = m.get("keypoint") ?? 0;
          const missingN = m.get("missing") ?? 0;
          return {
            ok: chapterN === 138 && keypointN === 125 && missingN === 0,
            detail: `chapter=${chapterN} keypoint=${keypointN} missing=${missingN} / 期望 138/125/0`,
            repro: sqlCmd(
              "SELECT name_source, COUNT(*) FROM session_chapters GROUP BY 1 ORDER BY 1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-10",
      name: "云南卷 3900638915",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const y = db
            .prepare(
              `SELECT score, correct_count, question_count, paper_rank_pct, paper_avg_score
                 FROM sessions WHERE exercise_id = 3900638915`,
            )
            .get() as
            | {
                score: number;
                correct_count: number;
                question_count: number;
                paper_rank_pct: number;
                paper_avg_score: number;
              }
            | undefined;
          if (!y) {
            return {
              ok: false,
              detail: "该场不存在",
              repro: sqlCmd("SELECT * FROM sessions WHERE exercise_id=3900638915"),
            };
          }
          return {
            ok:
              near(y.score, 73.3, 0.01) &&
              y.correct_count === 81 &&
              y.question_count === 110 &&
              near(y.paper_rank_pct, 77, 0.01) &&
              near(y.paper_avg_score, 63.3, 0.01),
            detail: `${y.score} / ${y.correct_count}/${y.question_count} / pct ${y.paper_rank_pct} / avg ${y.paper_avg_score}`,
            repro: sqlCmd(
              "SELECT score, correct_count, question_count, paper_rank_pct, paper_avg_score FROM sessions WHERE exercise_id=3900638915",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-11",
      name: "未完成会话未被标记",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE status = 0 AND report_status IS NOT NULL",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `status=0 却带 report_status 的场次：${n}（必须为 0，否则做完后会被永久跳过）`,
            repro: sqlCmd(
              "SELECT exercise_id, report_status FROM sessions WHERE status=0 AND report_status IS NOT NULL",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
