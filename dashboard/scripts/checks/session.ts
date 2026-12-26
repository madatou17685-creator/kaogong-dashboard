/**
 * SES — 单场 report / 章节 / 考点树（11 条）
 *
 * 来源：sessions + session_chapters + session_keypoints（由 --reports 写入）
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const sessionGroup: CheckGroup = {
  prefix: "SES",
  label: "单场 report（章节 / 考点）",
  checks: [
    {
      id: "SES-01",
      name: "report 已拉取（0 < fetched <= completed）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT COUNT(*) AS completed,
                      SUM(CASE WHEN report_fetched_at IS NOT NULL THEN 1 ELSE 0 END) AS fetched
                 FROM sessions WHERE status = 1`,
            )
            .get() as { completed: number; fetched: number | null };
          const fetched = r.fetched ?? 0;
          // M39: exact → invariant。完成场与已拉 report 都会增长。
          return {
            ok: fetched > 0 && fetched <= r.completed,
            detail: `已拉 ${fetched} / 完成 ${r.completed}（要求 0 < fetched <= completed）`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(CASE WHEN report_fetched_at IS NOT NULL THEN 1 ELSE 0 END) FROM sessions WHERE status=1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-02",
      name: "章节总数（> 0 且每场 report 至少 1 章）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM session_chapters").get() as { n: number }).n;
          const empty = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions s
                  WHERE s.report_fetched_at IS NOT NULL
                    AND NOT EXISTS (
                      SELECT 1 FROM session_chapters c WHERE c.session_id = s.exercise_id
                    )`,
              )
              .get() as { n: number }
          ).n;
          // M39: exact → invariant。章节数随新场增长，锁 263 会漂移；
          // 结构事实是「有 report 的场次至少有一章」。
          return {
            ok: n > 0 && empty === 0,
            detail: `章节 ${n} 条；有 report 但 0 章的场次 ${empty}（要求 0）`,
            repro: sqlCmd("SELECT COUNT(*) FROM session_chapters"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-03",
      name: "考点节点总数（> 0 且 depth=0 >= 6）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT COUNT(*) AS n,
                      SUM(CASE WHEN depth = 0 THEN 1 ELSE 0 END) AS depth0
                 FROM session_keypoints`,
            )
            .get() as { n: number; depth0: number | null };
          const depth0 = r.depth0 ?? 0;
          // M39: exact → invariant。节点数随新场增长；锁 4772 会漂移。
          return {
            ok: r.n > 0 && depth0 >= 6,
            detail: `节点 ${r.n} 条 / depth=0 ${depth0} 个（要求 >0 且 >=6）`,
            repro: sqlCmd("SELECT COUNT(*) FROM session_keypoints"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "SES-04",
      name: "真题套数（paper_id 与已拉取真题一致）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT
                 SUM(CASE WHEN paper_id IS NOT NULL THEN 1 ELSE 0 END) AS with_paper,
                 SUM(CASE WHEN sheet_type IN (1, 2) AND status = 1 AND report_fetched_at IS NOT NULL THEN 1 ELSE 0 END) AS fetched_exams
               FROM sessions`,
            )
            .get() as { with_paper: number | null; fetched_exams: number | null };
          const withPaper = r.with_paper ?? 0;
          const fetchedExams = r.fetched_exams ?? 0;
          return {
            ok: withPaper > 0 && withPaper === fetchedExams,
            detail: `paper_id 非空 ${withPaper} / 已拉 report 真题 ${fetchedExams}`,
            repro: sqlCmd(
              "SELECT SUM(paper_id IS NOT NULL), SUM(sheet_type IN (1,2) AND status=1 AND report_fetched_at IS NOT NULL) FROM sessions",
            ),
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
                  HAVING COUNT(c.accurate_score) = 0
                      OR ABS(COALESCE(SUM(c.accurate_score), 0) - s.score) > 0.001
                )
              `)
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `不符：${n} 场`,
            repro: sqlCmd(
              "SELECT s.exercise_id, COUNT(c.accurate_score), SUM(c.accurate_score), s.score FROM sessions s JOIN session_chapters c ON c.session_id=s.exercise_id WHERE s.report_fetched_at IS NOT NULL GROUP BY s.exercise_id HAVING COUNT(c.accurate_score)=0 OR ABS(COALESCE(SUM(c.accurate_score),0)-s.score)>0.001 LIMIT 5",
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
          const total = rows.reduce((sum, s) => sum + s.n, 0);
          // M39: exact → invariant。chapter/keypoint 两类数量随新场增长，
          // 结构事实是「两类之和 = 章节总数，且没有 missing 兜底」。
          return {
            ok:
              chapterN > 0 &&
              keypointN > 0 &&
              missingN === 0 &&
              chapterN + keypointN + missingN === total,
            detail:
              `chapter=${chapterN} keypoint=${keypointN} missing=${missingN} / 总 ${total}`,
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
      name: "真题套卷字段范围不变量（score / correct / rank_pct / avg）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT
                 COUNT(*) AS total,
                 SUM(CASE WHEN question_count <= 0
                            OR correct_count < 0 OR correct_count > question_count
                            OR score < 0 OR score > full_mark
                            OR (paper_rank_pct IS NOT NULL AND (paper_rank_pct < 0 OR paper_rank_pct > 100))
                            OR (paper_avg_score IS NOT NULL AND (paper_avg_score < 0 OR paper_avg_score > full_mark))
                          THEN 1 ELSE 0 END) AS invalid
                 FROM sessions
                WHERE paper_id IS NOT NULL AND report_fetched_at IS NOT NULL`,
            )
            .get() as { total: number; invalid: number | null };
          const invalid = r.invalid ?? 0;
          return {
            ok: r.total > 0 && invalid === 0,
            detail: `真题套卷 ${r.total} 套，越界异常 ${invalid} 套（精确单场口径由 FRZ-02 锁）`,
            repro: sqlCmd(
              "SELECT exercise_id, score, full_mark, correct_count, question_count, paper_rank_pct, paper_avg_score FROM sessions WHERE paper_id IS NOT NULL AND report_fetched_at IS NOT NULL LIMIT 5",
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
