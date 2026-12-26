/**
 * ANS — 逐题作答明细（12 条）
 *
 * 来源：answers 表（阶段 1 由 --reports 写骨架，阶段 2 由 --details 补明细）
 */
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

export const answersGroup: CheckGroup = {
  prefix: "ANS",
  label: "逐题明细（answers）",
  checks: [
    {
      id: "ANS-01",
      name: "answers 总数（> 0）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (db.prepare("SELECT COUNT(*) AS n FROM answers").get() as { n: number }).n;
          // M39: exact → invariant。逐题行随新场增长。
          return {
            ok: n > 0,
            detail: `实际 ${n}（要求 > 0）`,
            repro: sqlCmd("SELECT COUNT(*) FROM answers"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-02",
      name: "answer_status 分布（和 = 总数，状态 ∈ {1,-1,10}）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const dist = db
            .prepare("SELECT answer_status, COUNT(*) AS n FROM answers GROUP BY 1 ORDER BY 1")
            .all() as unknown as Array<{ answer_status: number; n: number }>;
          const total = (db.prepare("SELECT COUNT(*) AS n FROM answers").get() as { n: number }).n;
          const sum = dist.reduce((s, d) => s + d.n, 0);
          const allowed = new Set([1, -1, 10]);
          const m = new Map(dist.map((d) => [d.answer_status, d.n]));
          // M39: exact → invariant。三个状态的分组和必须等于总行数，
          // 且不允许出现第四种状态。
          return {
            ok:
              sum === total &&
              dist.every((d) => allowed.has(d.answer_status) && d.n > 0),
            detail:
              `1:${m.get(1) ?? 0} -1:${m.get(-1) ?? 0} 10:${m.get(10) ?? 0} / 总 ${total}` +
              (sum === total ? "" : `（和 ${sum} ≠ 总 ${total}）`),
            repro: sqlCmd("SELECT answer_status, COUNT(*) FROM answers GROUP BY 1 ORDER BY 1"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-03",
      name: "逐场 correct 对齐",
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
                    JOIN answers a ON a.session_id = s.exercise_id
                   WHERE s.report_fetched_at IS NOT NULL
                   GROUP BY s.exercise_id
                  HAVING COUNT(a.correct) != COUNT(*)
                      OR SUM(a.correct) != s.correct_count
                )
              `)
              .get() as { n: number }
          ).n;
          // M39: NULL 盲区。原 SUM(a.correct) != s.correct_count 在 correct
          // 全 NULL 时得到 NULL，不计数；显式比较 COUNT(a.correct) 与 COUNT(*)。
          return {
            ok: n === 0,
            detail: `不符：${n} 场（correct 只认 report）`,
            repro: sqlCmd(
              "SELECT s.exercise_id, COUNT(*), COUNT(a.correct), SUM(a.correct), s.correct_count FROM sessions s JOIN answers a ON a.session_id=s.exercise_id WHERE s.report_fetched_at IS NOT NULL GROUP BY s.exercise_id HAVING COUNT(a.correct)!=COUNT(*) OR SUM(a.correct)!=s.correct_count LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-04",
      name: "逐场行数对齐",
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
                    JOIN answers a ON a.session_id = s.exercise_id
                   WHERE s.report_fetched_at IS NOT NULL
                   GROUP BY s.exercise_id
                  HAVING COUNT(*) != s.question_count
                )
              `)
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `不符：${n} 场（行集 = report.answers 全集）`,
            repro: sqlCmd(
              "SELECT s.exercise_id, COUNT(*), s.question_count FROM sessions s JOIN answers a ON a.session_id=s.exercise_id WHERE s.report_fetched_at IS NOT NULL GROUP BY s.exercise_id HAVING COUNT(*)!=s.question_count LIMIT 5",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-05",
      name: "time_sec>0 样本（positive > 0 且 seconds >= 0）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const t = db
            .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(time_sec),0) AS s FROM answers WHERE time_sec > 0")
            .get() as { n: number; s: number | null };
          const total = (db.prepare("SELECT COUNT(*) AS n FROM answers").get() as { n: number }).n;
          const seconds = t.s ?? 0;
          // M39: exact → invariant。逐题耗时会随新场增长；锁 948/82806 会漂移。
          return {
            ok: t.n > 0 && t.n <= total && seconds >= 0,
            detail: `正耗时 ${t.n} 条 / ${seconds} 秒（总 ${total} 条）`,
            repro: sqlCmd("SELECT COUNT(*), SUM(time_sec) FROM answers WHERE time_sec > 0"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-06",
      name: "真题无耗时",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const rows = (
            db
              .prepare(`
                SELECT COUNT(*) AS n FROM answers a
                  JOIN sessions s ON s.exercise_id = a.session_id
                 WHERE s.sheet_type IN (1, 2)
              `)
              .get() as { n: number }
          ).n;
          const timed = (
            db
              .prepare(`
                SELECT COUNT(*) AS n FROM answers a
                  JOIN sessions s ON s.exercise_id = a.session_id
                 WHERE s.sheet_type IN (1, 2) AND a.time_sec > 0
              `)
              .get() as { n: number }
          ).n;
          const expectedExamQ = (
            db
              .prepare(
                `SELECT COALESCE(SUM(question_count), 0) AS n FROM sessions
                  WHERE sheet_type IN (1, 2) AND report_fetched_at IS NOT NULL`,
              )
              .get() as { n: number }
          ).n;
          return {
            ok: rows > 0 && rows === expectedExamQ && timed === 0,
            detail: `真题 ${rows} 行（sessions Σq=${expectedExamQ}） / time>0 的 ${timed} 行（必须 0，D7）`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM answers a JOIN sessions s ON s.exercise_id=a.session_id WHERE s.sheet_type IN (1,2) AND a.time_sec>0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-07",
      name: "真题无明细列",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(`
              SELECT SUM(CASE WHEN a.question_index IS NOT NULL THEN 1 ELSE 0 END) AS idx,
                     SUM(CASE WHEN a.choice IS NOT NULL THEN 1 ELSE 0 END) AS ch
                FROM answers a JOIN sessions s ON s.exercise_id = a.session_id
               WHERE s.sheet_type IN (1, 2)
            `)
            .get() as { idx: number | null; ch: number | null };
          return {
            ok: (r.idx ?? 0) === 0 && (r.ch ?? 0) === 0,
            detail: `question_index 非空 ${r.idx ?? 0} / choice 非空 ${r.ch ?? 0}（均须 0）`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM answers a JOIN sessions s ON s.exercise_id=a.session_id WHERE s.sheet_type IN (1,2) AND (a.question_index IS NOT NULL OR a.choice IS NOT NULL)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-08",
      name: "明细已拉取（0 < fetched <= 练习完成场）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT
                 (SELECT COUNT(*) FROM sessions WHERE detail_fetched_at IS NOT NULL) AS fetched,
                 (SELECT COUNT(*) FROM sessions
                   WHERE status = 1 AND sheet_type NOT IN (1, 2)) AS practice_completed`,
            )
            .get() as { fetched: number; practice_completed: number };
          // M39: exact → invariant。练习完成场增长时，detail 也应同步增长，
          // 但绝不能多于练习完成场。
          return {
            ok: r.fetched > 0 && r.fetched <= r.practice_completed,
            detail: `已拉 ${r.fetched} / 练习完成 ${r.practice_completed}（要求 0 < fetched <= 练习完成）`,
            repro: sqlCmd("SELECT COUNT(*) FROM sessions WHERE detail_fetched_at IS NOT NULL"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-09",
      name: "detail_status 分布（练习全有状态，真题全 not_applicable）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const ds = db
            .prepare(
              "SELECT COALESCE(detail_status, '(null)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1",
            )
            .all() as unknown as Array<{ s: string; n: number }>;
          const m = new Map(ds.map((d) => [d.s, d.n]));
          const practiceMissing = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE status = 1 AND sheet_type NOT IN (1, 2)
                    AND (detail_status IS NULL OR detail_status != 'ok')`,
              )
              .get() as { n: number }
          ).n;
          const examsWrong = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM sessions
                  WHERE status = 1 AND sheet_type IN (1, 2)
                    AND (detail_status IS NULL OR detail_status != 'not_applicable')`,
              )
              .get() as { n: number }
          ).n;
          // M39: exact → invariant。ok/not_applicable 的绝对数会增长；
          // 结构事实是「练习完成场全部 ok，真题完成场全部 not_applicable」。
          return {
            ok: practiceMissing === 0 && examsWrong === 0,
            detail:
              `ok:${m.get("ok") ?? 0} not_applicable:${m.get("not_applicable") ?? 0} ` +
              `null:${m.get("(null)") ?? 0}; 练习缺状态 ${practiceMissing} / 真题状态错 ${examsWrong}`,
            repro: sqlCmd(
              "SELECT COALESCE(detail_status,'(null)'), COUNT(*) FROM sessions GROUP BY 1",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-10",
      name: "未完成真题未被标 not_applicable",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const n = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM sessions WHERE detail_status = 'not_applicable' AND status = 0",
              )
              .get() as { n: number }
          ).n;
          return {
            ok: n === 0,
            detail: `status=0 且 not_applicable：${n} 行（必须 0，否则做完后会被永久跳过）`,
            repro: sqlCmd(
              "SELECT exercise_id FROM sessions WHERE detail_status='not_applicable' AND status=0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-11",
      name: "60 套样本双分母（n<=60、answered<=questions、seconds>0）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const s = db
            .prepare(`
              WITH s60 AS (
                SELECT exercise_id, question_count, answer_count, correct_count, elapsed_time
                  FROM sessions
                 WHERE status = 1 AND sheet_type IN (3, 151, 253, 3122)
                 ORDER BY updated_time DESC LIMIT 60
              )
              SELECT COUNT(*) AS n, SUM(question_count) AS sum_q, SUM(answer_count) AS sum_ans,
                     SUM(correct_count) AS sum_correct, SUM(elapsed_time) AS sum_elapsed
                FROM s60
            `)
            .get() as {
            n: number;
            sum_q: number;
            sum_ans: number;
            sum_correct: number;
            sum_elapsed: number;
          };
          const secAnswered = s.sum_ans > 0 ? s.sum_elapsed / s.sum_ans : null;
          const secPaper = s.sum_q > 0 ? s.sum_elapsed / s.sum_q : null;
          // M39: exact → invariant。窗口内套数/题量/秒数都会随新场变化。
          return {
            ok:
              s.n > 0 &&
              s.n <= 60 &&
              s.sum_q > 0 &&
              s.sum_ans >= 0 &&
              s.sum_ans <= s.sum_q &&
              s.sum_correct >= 0 &&
              s.sum_correct <= s.sum_ans &&
              s.sum_elapsed > 0,
            detail:
              `n=${s.n} q=${s.sum_q} ans=${s.sum_ans} c=${s.sum_correct} ` +
              `t=${s.sum_elapsed} ` +
              `${secAnswered === null ? "-" : secAnswered.toFixed(1)}/已答 ` +
              `${secPaper === null ? "-" : secPaper.toFixed(1)}/卷面`,
            repro: sqlCmd(
              "WITH s60 AS (SELECT exercise_id,question_count,answer_count,correct_count,elapsed_time FROM sessions WHERE status=1 AND sheet_type IN (3,151,253,3122) ORDER BY updated_time DESC LIMIT 60) SELECT COUNT(*),SUM(question_count),SUM(answer_count),SUM(correct_count),SUM(elapsed_time) FROM s60",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "ANS-12",
      name: "模块 depth=0 对齐（Σ 模块 = 同一 last60 窗口）",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const session = db
            .prepare(`
              WITH s60 AS (
                SELECT exercise_id, question_count, correct_count, elapsed_time FROM sessions
                 WHERE status = 1 AND sheet_type IN (3, 151, 253, 3122)
                 ORDER BY updated_time DESC LIMIT 60
              )
              SELECT COALESCE(SUM(question_count),0) AS q,
                     COALESCE(SUM(correct_count),0) AS c,
                     COALESCE(SUM(elapsed_time),0) AS t
                FROM s60
            `)
            .get() as { q: number; c: number; t: number };
          const m = db
            .prepare(`
              WITH s60 AS (
                SELECT exercise_id FROM sessions
                 WHERE status = 1 AND sheet_type IN (3, 151, 253, 3122)
                 ORDER BY updated_time DESC LIMIT 60
              )
              SELECT SUM(k.question_count) AS q, SUM(k.correct_count) AS c, SUM(k.time_sec) AS t
                FROM session_keypoints k
                JOIN s60 ON s60.exercise_id = k.session_id
               WHERE k.depth = 0
            `)
            .get() as { q: number | null; c: number | null; t: number | null };
          const q = m.q ?? 0;
          const c = m.c ?? 0;
          const t = m.t ?? 0;
          // M39: exact → invariant。不锁 548/418/33808；
          // 结构事实是「depth=0 模块合计 == 同一 last60 窗口的场级合计」。
          return {
            ok:
              session.q > 0 &&
              q === session.q &&
              c === session.c &&
              t === session.t,
            detail:
              `模块 q=${q} c=${c} t=${t} / 场级 q=${session.q} c=${session.c} t=${session.t}`,
            repro: sqlCmd(
              "WITH s60 AS (SELECT exercise_id FROM sessions WHERE status=1 AND sheet_type IN (3,151,253,3122) ORDER BY updated_time DESC LIMIT 60) SELECT SUM(k.question_count),SUM(k.correct_count),SUM(k.time_sec) FROM session_keypoints k JOIN s60 ON s60.exercise_id=k.session_id WHERE k.depth=0",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
