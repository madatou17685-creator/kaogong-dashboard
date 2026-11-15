/**
 * M2 — 指标层（日汇总 / 覆盖 / ROI / 折算分）
 *
 * 纯读：只用 openReader()，不写库。
 * 失败时 repro 必须能直接粘贴执行（SQL 或单条 verify）。
 *
 * 数据来源：
 *   - daily_rollup：T2.1 全量重算结果
 *   - keypoint_stats / report_snapshots：最新报告快照（2026-10-30 江苏A）
 *   - blueprints / blueprint_modules：0007 江苏A 种子
 *   - projection：active 蓝图 + 报告树，数字推理取报告子节点
 */
import type { DatabaseSync } from "node:sqlite";
import { near, openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup, CheckResult } from "./types.ts";
import {
  getCoverageTotals,
  getCoverageTree,
  getDailyRollup,
  getExamSession,
  getExamSessionSummary,
  getHabits,
  getLeafPriority,
  getModuleCoverage,
  getModulePriority,
  getProjection,
  getSpeedSummary,
  getTopRoi,
  getWrongDebt,
  loadActiveBlueprint,
  todayShanghai,
} from "../../packages/db/src/index.ts";

async function withDb(
  fn: (db: DatabaseSync) => CheckResult | Promise<CheckResult>,
): Promise<CheckResult> {
  const { db, error } = await openReadOnlyDb();
  if (!db) return { ok: false, detail: error ?? "库不可读" };
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

function pct(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return "-";
  return `${(v * 100).toFixed(digits)}%`;
}

const MODULE_NAMES = [
  "政治理论",
  "常识判断",
  "言语理解与表达",
  "数量关系",
  "判断推理",
  "资料分析",
] as const;

export const metricsGroup: CheckGroup = {
  prefix: "M2",
  label: "指标层（日汇总/覆盖/ROI/折算分）",
  checks: [
    // ── T2.1 日汇总 ─────────────────────────────────────────────────────
    {
      id: "M2-01",
      name: "daily_rollup 总量（结构关系）",
      run: () =>
        withDb((db) => {
          const rows = getDailyRollup(db);
          const sessions = rows.reduce((s, r) => s + r.sessions, 0);
          const completed = rows.reduce((s, r) => s + r.completed, 0);
          const answered = rows.reduce((s, r) => s + r.answered, 0);
          const correct = rows.reduce((s, r) => s + r.correct, 0);
          const seconds = rows.reduce((s, r) => s + (r.seconds_known ?? 0), 0);
          const timed = rows.reduce((s, r) => s + r.timed_sessions, 0);
          // M39: exact → invariant。日汇总随同步增长，锁 98/375/151 必然漂移；
          // 结构事实：有天数、有场次、完成<=场次、正确<=已答、秒数非负。
          const ok =
            rows.length > 0 &&
            sessions > 0 &&
            completed >= 0 &&
            completed <= sessions &&
            answered >= 0 &&
            correct >= 0 &&
            correct <= answered &&
            seconds >= 0 &&
            timed >= 0 &&
            timed <= sessions;
          return {
            ok,
            detail:
              `${rows.length} 天 / ${sessions} 场 / ${completed} 完成 / ` +
              `${answered} 已答 / ${correct} 对 / ${seconds} 秒 / ${timed} 场有耗时`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(sessions), SUM(completed), SUM(answered), SUM(correct), SUM(seconds_known), SUM(timed_sessions) FROM daily_rollup",
            ),
          };
        }),
    },
    {
      id: "M2-02",
      name: "三种活跃日口径（recorded >= completed >= answered > 0）",
      run: () =>
        withDb((db) => {
          const rows = getDailyRollup(db);
          const any = rows.length;
          const completed = rows.filter((r) => r.completed > 0).length;
          const answered = rows.filter((r) => r.answered > 0).length;
          // M39: exact → invariant。活跃日数每天可能增加。
          return {
            ok:
              any > 0 &&
              completed > 0 &&
              answered > 0 &&
              any >= completed &&
              completed >= answered,
            detail: `有记录 ${any} / 有完成 ${completed} / 有作答 ${answered}`,
            repro: sqlCmd(
              "SELECT COUNT(*) days_any, SUM(completed>0) days_completed, SUM(answered>0) days_answered FROM daily_rollup",
            ),
          };
        }),
    },
    {
      id: "M2-03",
      name: "日汇总逐日双向对账",
      run: () =>
        withDb((db) => {
          const row = db
            .prepare(
              `WITH direct AS (
                 SELECT date(updated_time / 1000, 'unixepoch', '+8 hours') AS date,
                        COUNT(*) AS sessions,
                        SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed,
                        SUM(answer_count) AS answered,
                        SUM(correct_count) AS correct,
                        CASE WHEN SUM(CASE WHEN elapsed_time > 0 THEN 1 ELSE 0 END) > 0
                             THEN CAST(ROUND(SUM(elapsed_time) / 60.0) AS INTEGER) END AS minutes,
                        CASE WHEN SUM(CASE WHEN elapsed_time > 0 THEN 1 ELSE 0 END) > 0
                             THEN SUM(elapsed_time) END AS seconds_known,
                        SUM(CASE WHEN elapsed_time > 0 THEN 1 ELSE 0 END) AS timed_sessions
                   FROM sessions
                  WHERE updated_time IS NOT NULL
                  GROUP BY date
               )
               SELECT
                 (SELECT COUNT(*) FROM (
                    SELECT date,sessions,completed,answered,correct,
                           COALESCE(minutes,-1),COALESCE(seconds_known,-1),timed_sessions
                      FROM daily_rollup
                    EXCEPT
                    SELECT date,sessions,completed,answered,correct,
                           COALESCE(minutes,-1),COALESCE(seconds_known,-1),timed_sessions
                      FROM direct
                 )) AS daily_minus_direct,
                 (SELECT COUNT(*) FROM (
                    SELECT date,sessions,completed,answered,correct,
                           COALESCE(minutes,-1),COALESCE(seconds_known,-1),timed_sessions
                      FROM direct
                    EXCEPT
                    SELECT date,sessions,completed,answered,correct,
                           COALESCE(minutes,-1),COALESCE(seconds_known,-1),timed_sessions
                      FROM daily_rollup
                 )) AS direct_minus_daily`,
            )
            .get() as unknown as {
            daily_minus_direct: number;
            direct_minus_daily: number;
          };
          return {
            ok:
              row.daily_minus_direct === 0 && row.direct_minus_daily === 0,
            detail: `daily−direct=${row.daily_minus_direct} / direct−daily=${row.direct_minus_daily}`,
            repro: "npm run verify -- --only=M2-03",
          };
        }),
    },
    {
      id: "M2-04",
      name: "2026-03 report 口径",
      run: () =>
        withDb((db) => {
          const daily = db
            .prepare(
              `SELECT SUM(sessions) AS sessions, SUM(completed) AS completed,
                      SUM(answered) AS answered, SUM(correct) AS correct
                 FROM daily_rollup
                WHERE date BETWEEN '2026-03-01' AND '2026-03-31'`,
            )
            .get() as unknown as {
            sessions: number;
            completed: number;
            answered: number;
            correct: number;
          };
          const q = db
            .prepare(
              `SELECT COALESCE(SUM(question_count), 0) AS q
                 FROM sessions
                WHERE status = 1
                  AND date(updated_time / 1000, 'unixepoch', '+8 hours')
                      BETWEEN '2026-03-01' AND '2026-03-31'`,
            )
            .get() as unknown as { q: number };
          const byModuleQ = db
            .prepare(
              `SELECT COALESCE(SUM(json_extract(j.value, '$.q')), 0) AS q
                 FROM daily_rollup d, json_each(d.by_module) j
                WHERE d.date BETWEEN '2026-03-01' AND '2026-03-31'`,
            )
            .get() as unknown as { q: number };

          const ok =
            daily.sessions === 85 &&
            daily.completed === 67 &&
            daily.answered === 1447 &&
            daily.correct === 1047 &&
            q.q === 1641 &&
            byModuleQ.q === 1641;
          return {
            ok,
            detail:
              `${daily.sessions} 条 / ${daily.completed} 完成 / ${q.q} 卷面 / ` +
              `${daily.answered} 已答 / ${daily.correct} 对 / by_module q=${byModuleQ.q}`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(question_count), SUM(answer_count), SUM(correct_count) FROM sessions WHERE status=1 AND date(updated_time/1000,'unixepoch','+8 hours') BETWEEN '2026-03-01' AND '2026-03-31'",
            ),
          };
        }),
    },
    {
      id: "M2-05",
      name: "2026-03 history 口径对照",
      run: () =>
        withDb((db) => {
          const practice = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count), 0) AS q
                 FROM sessions
                WHERE status = 1
                  AND sheet_type NOT IN (1, 2)
                  AND date(updated_time / 1000, 'unixepoch', '+8 hours')
                      BETWEEN '2026-03-01' AND '2026-03-31'`,
            )
            .get() as unknown as { n: number; q: number };
          const exam = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count), 0) AS q
                 FROM sessions
                WHERE status = 1
                  AND sheet_type IN (1, 2)
                  AND date(updated_time / 1000, 'unixepoch', '+8 hours')
                      BETWEEN '2026-03-01' AND '2026-03-31'`,
            )
            .get() as unknown as { n: number; q: number };
          return {
            ok:
              practice.n === 57 &&
              practice.q === 531 &&
              exam.n === 10 &&
              exam.q === 1110 &&
              practice.q + exam.q === 1641,
            detail: `练习 ${practice.n} 场 / ${practice.q} 题；真题 ${exam.n} 场 / ${exam.q} 题；合计 ${practice.q + exam.q}`,
            repro: sqlCmd(
              "SELECT sheet_type IN (1,2) AS is_exam, COUNT(*), SUM(question_count) FROM sessions WHERE status=1 AND date(updated_time/1000,'unixepoch','+8 hours') BETWEEN '2026-03-01' AND '2026-03-31' GROUP BY is_exam",
            ),
          };
        }),
    },
    {
      id: "M2-06",
      name: "全库题量/正确数对账",
      run: () =>
        withDb((db) => {
          const ses = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count),0) AS q,
                      COALESCE(SUM(correct_count),0) AS c
                 FROM sessions`,
            )
            .get() as unknown as { n: number; q: number; c: number };
          const ans = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS c FROM answers`,
            )
            .get() as unknown as { n: number; c: number };
          const mismatch = db
            .prepare(
              `SELECT COUNT(*) AS n FROM sessions s
                WHERE s.question_count <>
                      (SELECT COUNT(*) FROM answers a WHERE a.session_id = s.exercise_id)`,
            )
            .get() as unknown as { n: number };
          return {
            // M39: exact → invariant。去掉 375/4109/1985 精确总数；
            // 保留「sessions 与 answers 的题量/正确数必须相等，逐场 mismatch=0」。
            ok:
              ses.n > 0 &&
              ses.q === ans.n &&
              ses.c === ans.c &&
              mismatch.n === 0,
            detail:
              `sessions ${ses.n} / q=${ses.q} / c=${ses.c}; ` +
              `answers ${ans.n} / c=${ans.c}; 逐场 mismatch=${mismatch.n}`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(question_count), SUM(correct_count) FROM sessions; SELECT COUNT(*), SUM(correct) FROM answers",
            ),
          };
        }),
    },

    // ── T2.2 覆盖与收缩 ─────────────────────────────────────────────────
    {
      id: "M2-07",
      name: "六模块覆盖率",
      run: () =>
        withDb((db) => {
          const modules = getModuleCoverage(db);
          const expected = new Map<string, number>([
            ["政治理论", 0.02072328321820398],
            ["常识判断", 0.03294117647058824],
            ["言语理解与表达", 0.06967005076142133],
            ["数量关系", 0.024152106885919837],
            ["判断推理", 0.07890572009947999],
            ["资料分析", 0.07203770197486535],
          ]);
          const ok =
            modules.length === 6 &&
            modules.every((m) => {
              const e = expected.get(m.name);
              return e !== undefined && m.coverage !== null && near(m.coverage, e, 0.0001);
            });
          const detail = modules
            .map((m) => `${m.name} ${pct(m.coverage)} (${m.n}/${m.q})`)
            .join(" | ");
          return {
            ok,
            detail,
            repro: sqlCmd(
              "SELECT name, answer_count, question_count, ROUND(100.0*answer_count/question_count,2) FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots) AND depth=0 ORDER BY name",
            ),
          };
        }),
    },
    {
      id: "M2-08",
      name: "覆盖口径总量",
      run: () =>
        withDb((db) => {
          const t = getCoverageTotals(db);
          if (!t) return { ok: false, detail: "无报告快照" };
          return {
            ok:
              t.outlineAnswered === 1811 &&
              t.outlineBank === 30510 &&
              t.outsideOutline === 1419 &&
              t.reportAnswerCount === 3230 &&
              t.reportCorrectCount === 2305 &&
              near(t.coverage, 0.05935758767617175, 0.0001),
            detail:
              `大纲内 ${t.outlineAnswered}/${t.outlineBank}=${pct(t.coverage)}; ` +
              `报告累计 ${t.reportAnswerCount}; 大纲外 ${t.outsideOutline}`,
            repro: sqlCmd(
              "SELECT SUM(answer_count), SUM(question_count) FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots) AND depth=0",
            ),
          };
        }),
    },
    {
      id: "M2-09",
      name: "父子节点禁止求和",
      run: () =>
        withDb((db) => {
          const row = db
            .prepare(
              `WITH s AS (
                 SELECT * FROM keypoint_stats
                  WHERE snapshot_id = (SELECT MAX(id) FROM report_snapshots)
               ), k AS (
                 SELECT parent_id, COUNT(*) AS nkids,
                        SUM(answer_count) AS sum_a, MAX(answer_count) AS max_a
                   FROM s WHERE parent_id IS NOT NULL GROUP BY parent_id
               )
               SELECT COUNT(*) AS parents,
                      SUM(CASE WHEN p.answer_count = k.sum_a THEN 1 ELSE 0 END) AS equal,
                      SUM(CASE WHEN p.answer_count <> k.sum_a THEN 1 ELSE 0 END) AS diff,
                      SUM(CASE WHEN p.answer_count < k.max_a THEN 1 ELSE 0 END) AS parent_lt_max
                 FROM s p JOIN k ON k.parent_id = p.keypoint_id`,
            )
            .get() as unknown as {
            parents: number;
            equal: number;
            diff: number;
            parent_lt_max: number;
          };
          const depth = db
            .prepare(
              `SELECT depth, SUM(answer_count) AS n
                 FROM keypoint_stats
                WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots)
                GROUP BY depth ORDER BY depth`,
            )
            .all() as unknown as Array<{ depth: number; n: number }>;
          const d = new Map(depth.map((x) => [x.depth, x.n]));
          return {
            ok:
              row.parents === 69 &&
              row.equal === 49 &&
              row.diff === 20 &&
              row.parent_lt_max === 0 &&
              d.get(0) === 1811 &&
              d.get(1) === 2157 &&
              d.get(2) === 2276 &&
              d.get(3) === 1661,
            detail:
              `父节点 ${row.parents} / 相等 ${row.equal} / 不等 ${row.diff} / ` +
              `父<最大子 ${row.parent_lt_max}; depth 求和 0:${d.get(0)} 1:${d.get(1)} 2:${d.get(2)} 3:${d.get(3)}`,
            repro: sqlCmd(
              "WITH s AS (SELECT * FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots)), k AS (SELECT parent_id, SUM(answer_count) sum_a, MAX(answer_count) max_a FROM s WHERE parent_id IS NOT NULL GROUP BY parent_id) SELECT COUNT(*), SUM(p.answer_count=k.sum_a), SUM(p.answer_count<>k.sum_a), SUM(p.answer_count<k.max_a) FROM s p JOIN k ON k.parent_id=p.keypoint_id",
            ),
          };
        }),
    },
    {
      id: "M2-10",
      name: "唯物史观收缩正确率",
      run: () =>
        withDb((db) => {
          const node = getCoverageTree(db).find((n) => n.name === "唯物史观");
          if (!node) return { ok: false, detail: "未找到唯物史观" };
          return {
            ok:
              node.n === 1 &&
              near(node.shrunkAccuracy, 0.5331465919701214, 0.0001) &&
              node.shrunkAccuracy < 0.7 &&
              node.priorFrom === "政治理论" &&
              node.priorN === 51,
            detail:
              `n=${node.n} 原始=${pct(node.rawAccuracy)} 先验=${pct(node.prior)} ` +
              `(${node.priorFrom} n=${node.priorN}) 收缩=${pct(node.shrunkAccuracy)}`,
            repro: sqlCmd(
              "SELECT name, answer_count, correct_count, correct_ratio FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots) AND name='唯物史观'",
            ),
          };
        }),
    },

    // ── T2.3 ROI ────────────────────────────────────────────────────────
    {
      id: "M2-11",
      name: "ROI 手算样本（并列关系）",
      run: () =>
        withDb((db) => {
          const rows = getLeafPriority(db);
          const node = rows.find((r) => r.name === "关联关系-并列关系");
          if (!node) return { ok: false, detail: "未找到关联关系-并列关系" };
          return {
            ok:
              node.n === 38 &&
              node.q === 488 &&
              node.blueprintQ === 30 &&
              near(node.shrunkAccuracy, 0.6383431790081056, 0.0001) &&
              near(node.gap, 0.1616568209918945, 1e-9) &&
              near(node.share, 488 / 7880, 1e-9) &&
              near(node.roi, 0.04223278033165294, 1e-9),
            detail:
              `n=${node.n} q=${node.q} 收缩=${pct(node.shrunkAccuracy)} ` +
              `g=${pct(node.gap)} share=${node.share.toFixed(6)} ROI=${node.roi.toFixed(7)}`,
            repro: "npm run verify -- --only=M2-11",
          };
        }),
    },
    {
      id: "M2-12",
      name: "Top10 稳定 + Top3",
      run: () =>
        withDb((db) => {
          const a = getTopRoi(db, 10);
          const top3 = a.slice(0, 3);
          const expected = [
            ["重要会议讲话", 0.145117200842329],
            ["经济建设", 0.137502773182404],
            ["综合资料", 0.109686021959434],
          ] as const;
          // M39: remove vacuous。原来连续调用两次 getTopRoi 比较（同进程纯读几乎恒真），
          // 已删除 same；保留 Top3 排序与 ROI 公式锁。
          const ok =
            top3.length === 3 &&
            top3.every(
              (r, i) =>
                r.name === expected[i]?.[0] &&
                near(r.roi, expected[i]?.[1] ?? 0, 1e-9),
            );
          return {
            ok,
            detail:
              "Top3 " +
              top3.map((r) => `${r.name} ${r.roi.toFixed(7)}`).join(" / "),
            repro: "npm run verify -- --only=M2-12",
          };
        }),
    },
    {
      id: "M2-13",
      name: "模块 ROI + 判断为 0",
      run: () =>
        withDb((db) => {
          const rows = getModulePriority(db);
          const byName = new Map(rows.map((r) => [r.module, r]));
          const expected = new Map<string, number>([
            ["数量关系", 0.243440807875957],
            ["资料分析", 0.239446241386131],
            ["言语理解与表达", 0.226766706491101],
            ["政治理论", 0.195934317757224],
            ["常识判断", 0.097839735995603],
            ["判断推理", 0],
          ]);
          const ok =
            rows.length === 6 &&
            rows.every((r) => {
              const e = expected.get(r.module);
              return e !== undefined && near(r.roi, e, 1e-9);
            }) &&
            byName.get("判断推理")?.gap === 0 &&
            byName.get("判断推理")?.roi === 0;
          return {
            ok,
            detail: rows
              .map(
                (r) =>
                  `${r.module} ROI=${r.roi.toFixed(4)} gap=${pct(r.gap)} q_eff=${r.blueprintQ}`,
              )
              .join(" | "),
            repro: "npm run verify -- --only=M2-13",
          };
        }),
    },

    // ── T2.4 折算分 + 蓝图 ──────────────────────────────────────────────
    {
      id: "M2-14",
      name: "蓝图种子 + active 唯一索引（江苏A 135）",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const targets = new Map(
            bp.topLevel.map((m) => [m.module, m.targetAccuracy]),
          );
          const expectedTargets = new Map<string, number>([
            ["政治理论", 65],
            ["常识判断", 65],
            ["言语理解与表达", 82],
            ["数量关系", 65],
            ["判断推理", 75],
            ["资料分析", 88],
          ]);
          const idx = db
            .prepare(
              `SELECT il.name, il."unique" AS is_unique, il.partial AS is_partial,
                      sm.sql AS index_sql
                 FROM pragma_index_list('blueprints') il
                 JOIN sqlite_master sm ON sm.type='index' AND sm.name=il.name
                WHERE il.name='idx_blueprints_one_active'`,
            )
            .get() as unknown as
            | { name: string; is_unique: number; is_partial: number; index_sql: string }
            | undefined;
          const targetOk =
            bp.topLevel.length === 6 &&
            bp.modules.length === 7 &&
            [...expectedTargets].every(
              ([name, value]) => targets.get(name) === value,
            );
          const indexOk =
            idx !== undefined &&
            idx.is_unique === 1 &&
            idx.is_partial === 1 &&
            idx.index_sql.includes("WHERE is_active = 1");
          return {
            ok:
              bp.id === 1 &&
              bp.name === "江苏省考（A类）" &&
              bp.totalQuestions === 135 &&
              bp.durationMin === 120 &&
              bp.examDate === "2026-12-06" &&
              bp.topLevel.reduce((s, m) => s + m.questionCount, 0) === 135 &&
              bp.effectiveQ.get("数量关系") === 15 &&
              bp.effectiveQ.get("判断推理") === 45 &&
              targetOk &&
              indexOk,
            detail:
              `id=${bp.id} ${bp.name} total=${bp.totalQuestions} ${bp.durationMin}min 考期=${bp.examDate} 一级=${bp.topLevel.length} 模块行=${bp.modules.length}; ` +
              `effective 数量=${bp.effectiveQ.get("数量关系")} 判断=${bp.effectiveQ.get("判断推理")}; ` +
              `targets=${bp.topLevel.map((m) => `${m.module}:${m.targetAccuracy}`).join(",")}; ` +
              `index unique/partial=${idx?.is_unique ?? "-"}/${idx?.is_partial ?? "-"}`,
            repro: sqlCmd(
              "SELECT name, is_active, total_questions, duration_min, exam_date FROM blueprints; SELECT module, parent_module, question_count, target_accuracy FROM blueprint_modules ORDER BY sort_order",
            ),
          };
        }),
    },
    {
      id: "M2-15",
      name: "折算分（江苏A 7 行 / 报告树驱动）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          const missing = p.missing.map((m) => m.module).sort().join(",");
          return {
            ok:
              near(p.score, 68.8435735359, 0.01) &&
              p.lines.length === 7 &&
              p.totalQuestions === 135 &&
              p.sourceCounts.report === 7 &&
              p.sourceCounts.session === 0 &&
              p.sourceCounts.zero === 0 &&
              p.sourceCounts.scenario === 0 &&
              p.missing.length === 0,
            detail:
              `score=${p.score.toFixed(4)}; ${p.lines.length} 行 / ${p.totalQuestions} 题; ` +
              `sources report/session/zero/scenario=` +
              `${p.sourceCounts.report}/${p.sourceCounts.session}/${p.sourceCounts.zero}/${p.sourceCounts.scenario}; ` +
              `missing=${missing || "[]"}`,
            repro: "npm run verify -- --only=M2-15",
          };
        }),
    },
    {
      id: "M2-16",
      name: "数字推理按报告子节点（n=16 / 87.5%）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          const digital = p.lines.find((l) => l.module === "数字推理");
          return {
            ok:
              digital !== undefined &&
              digital.parentModule === "数量关系" &&
              digital.questionCount === 5 &&
              digital.source === "report" &&
              digital.n === 16 &&
              near(digital.accuracy, 0.875, 1e-9) &&
              digital.residual === false,
            detail:
              digital === undefined
                ? "缺少数字推理行"
                : `数字推理 q=${digital.questionCount} source=${digital.source} ` +
                  `n=${digital.n} acc=${pct(digital.accuracy)} residual=${digital.residual}`,
            repro: "npm run verify -- --only=M2-16",
          };
        }),
    },
    {
      id: "M2-17",
      name: "蓝图子行约束 + residual（江苏A 数推 5）",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const children = bp.modules.filter((m) => m.parentModule !== null);
          const childSum = children.reduce((s, m) => s + m.questionCount, 0);
          const parentQ = new Map(
            bp.topLevel.map((m) => [m.module, m.questionCount]),
          );
          const childQ = new Map<string, number>();
          for (const c of children) {
            childQ.set(c.parentModule ?? "", (childQ.get(c.parentModule ?? "") ?? 0) + c.questionCount);
          }
          const boundsOk = [...childQ].every(
            ([parent, sum]) => sum <= (parentQ.get(parent) ?? 0),
          );
          const p = getProjection(db);
          const residual = (name: string) =>
            p.lines.find((l) => l.module === name && l.parentModule === null)
              ?.questionCount;
          const judgment = p.lines.find((l) => l.module === "判断推理");
          return {
            ok:
              childSum === 5 &&
              children.length === 1 &&
              boundsOk &&
              bp.effectiveQ.get("数量关系") === 15 &&
              bp.effectiveQ.get("判断推理") === 45 &&
              residual("数量关系") === 15 &&
              judgment?.questionCount === 45 &&
              judgment?.residual === false,
            detail:
              `子行 ${children.length} 条 Σ=${childSum}; ` +
              `effective 数量=${bp.effectiveQ.get("数量关系")} 判断=${bp.effectiveQ.get("判断推理")}; ` +
              `projection residual 数量=${residual("数量关系")} 判断=${judgment?.questionCount}`,
            repro: sqlCmd(
              "SELECT p.module, p.question_count, SUM(c.question_count) child_q, p.question_count-SUM(c.question_count) effective_q FROM blueprint_modules p JOIN blueprint_modules c ON c.blueprint_id=p.blueprint_id AND c.parent_module=p.module WHERE p.blueprint_id=1 AND p.parent_module IS NULL GROUP BY p.module, p.question_count",
            ),
          };
        }),
    },
    {
      id: "M2-18",
      name: "by_module 逐日 q/c 对账",
      run: () =>
        withDb((db) => {
          const totals = db
            .prepare(
              `SELECT
                 (SELECT COUNT(*) FROM daily_rollup WHERE by_module IS NULL) AS null_days,
                 (SELECT COUNT(*) FROM daily_rollup WHERE by_module IS NOT NULL) AS nonnull_days,
                 (SELECT COALESCE(SUM(json_extract(j.value,'$.q')),0)
                    FROM daily_rollup d, json_each(d.by_module) j) AS q_total,
                 (SELECT COALESCE(SUM(json_extract(j.value,'$.c')),0)
                    FROM daily_rollup d, json_each(d.by_module) j) AS c_total,
                 (SELECT COUNT(*) FROM daily_rollup d, json_each(d.by_module) j
                   WHERE j.key NOT IN ('政治理论','常识判断','言语理解与表达','数量关系','判断推理','资料分析')) AS unknown_keys`,
            )
            .get() as unknown as {
            null_days: number;
            nonnull_days: number;
            q_total: number;
            c_total: number;
            unknown_keys: number;
          };
          const mismatch = db
            .prepare(
              `WITH per_day AS (
                 SELECT d.date,
                        SUM(json_extract(j.value,'$.q')) AS q,
                        SUM(json_extract(j.value,'$.c')) AS c
                   FROM daily_rollup d, json_each(d.by_module) j
                  GROUP BY d.date
               ), expected AS (
                 SELECT date(updated_time/1000,'unixepoch','+8 hours') AS date,
                        SUM(question_count) AS q, SUM(correct_count) AS c
                   FROM sessions
                  WHERE status=1 AND updated_time IS NOT NULL
                  GROUP BY date
               )
               SELECT COUNT(*) AS n
                 FROM daily_rollup d
                 LEFT JOIN per_day p ON p.date=d.date
                 LEFT JOIN expected e ON e.date=d.date
                WHERE (d.completed > 0
                       AND (COALESCE(p.q,-1) <> COALESCE(e.q,-1)
                            OR COALESCE(p.c,-1) <> COALESCE(e.c,-1)))
                   OR (d.completed = 0 AND d.by_module IS NOT NULL)`,
            )
            .get() as unknown as { n: number };
          const answers = db
            .prepare(
              "SELECT COUNT(*) AS n, COALESCE(SUM(correct),0) AS c FROM answers",
            )
            .get() as unknown as { n: number; c: number };
          const totalDays = totals.null_days + totals.nonnull_days;
          // M39: exact → invariant。不锁 41/57/4109/1985；
          // 结构事实：NULL+非 NULL = 全部日行；by_module 的 Σq/Σc 与答案表一致；
          // 模块 key 不越界；逐日 mismatch=0。
          return {
            ok:
              totalDays > 0 &&
              totals.nonnull_days > 0 &&
              totals.q_total === answers.n &&
              totals.c_total === answers.c &&
              totals.unknown_keys === 0 &&
              mismatch.n === 0,
            detail:
              `NULL ${totals.null_days} / 非 NULL ${totals.nonnull_days}（共 ${totalDays}）; ` +
              `Σq=${totals.q_total} Σc=${totals.c_total}; ` +
              `answers=${answers.n}/${answers.c}; unknown=${totals.unknown_keys}; mismatch=${mismatch.n}`,
            repro: sqlCmd(
              "SELECT SUM(json_extract(j.value,'$.q')), SUM(json_extract(j.value,'$.c')) FROM daily_rollup d, json_each(d.by_module) j",
            ),
          };
        }),
    },
    {
      id: "M2-19",
      name: "ROI 使用 effective_q（反证）",
      run: () =>
        withDb((db) => {
          const top = getTopRoi(db, 10);
          const node = top.find((r) => r.name === "和差倍比问题");
          const modules = getModulePriority(db);
          const quantity = modules.find((m) => m.module === "数量关系");
          const wrongRoi = node ? node.roi * (20 / 15) : 0;
          return {
            ok:
              node !== undefined &&
              node.blueprintQ === 15 &&
              near(node.roi, 0.06446604186076153, 1e-9) &&
              Math.abs(node.roi - 0.08595472248101537) > 0.001 &&
              near(wrongRoi, 0.08595472248101537, 1e-9) &&
              quantity?.blueprintQ === 15 &&
              quantity?.blueprintFullQ === 20 &&
              near(quantity.roi, 0.243440807875957, 1e-9),
            detail:
              `和差倍比 ROI=${node?.roi.toFixed(7)} (q_eff=${node?.blueprintQ}); ` +
              `若用 20 会变成 ${wrongRoi.toFixed(7)}; ` +
              `数量模块 ROI=${quantity?.roi.toFixed(4)} q_eff=${quantity?.blueprintQ}/${quantity?.blueprintFullQ}`,
            repro: "npm run verify -- --only=M2-19",
          };
        }),
    },
    {
      id: "M2-20",
      name: "projection 来源覆盖（江苏A 7/0/0/0）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          return {
            ok:
              p.sourceCounts.report === 7 &&
              p.sourceCounts.session === 0 &&
              p.sourceCounts.zero === 0 &&
              p.sourceCounts.scenario === 0 &&
              p.missing.length === 0 &&
              p.lines.length === 7,
            detail:
              `sources report/session/zero/scenario=` +
              `${p.sourceCounts.report}/${p.sourceCounts.session}/${p.sourceCounts.zero}/${p.sourceCounts.scenario}; ` +
              `missing=${p.missing.length}; lines=${p.lines.length}`,
            repro: "npm run verify -- --only=M2-20",
          };
        }),
    },
    {
      id: "M2-21",
      name: "last60 模块均值（窗口与结构）",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "last60");
          // M39: exact → invariant。窗口滚动后 548/488/33808 必然变化；
          // 结构事实：n<=60、卷面>0、秒数非负、六个模块均值都 > 0。
          const ok =
            s.sessionCount > 0 &&
            s.sessionCount <= 60 &&
            s.overall.paperQuestions > 0 &&
            s.overall.sessionAnswerCount >= 0 &&
            s.overall.sessionAnswerCount <= s.overall.paperQuestions &&
            s.overall.recordsWithTimeField >= 0 &&
            s.overall.recordsWithTimeField <= s.overall.paperQuestions &&
            s.overall.positiveTimeRecords >= 0 &&
            s.overall.positiveTimeRecords <= s.overall.recordsWithTimeField &&
            s.overall.seconds >= 0 &&
            s.modules.length === 6 &&
            s.modules.every(
              (m) =>
                m.secondsPerPaperQuestion !== null &&
                m.secondsPerPaperQuestion > 0,
            );
          return {
            ok,
            detail:
              `${s.sessionCount} 场 / ${s.overall.paperQuestions} 卷面 / ` +
              `${s.overall.recordsWithTimeField} 有耗时记录 / ${s.overall.seconds} 秒; ` +
              s.modules
                .map((m) => `${m.module}:${m.secondsPerPaperQuestion?.toFixed(1)}`)
                .join(" | "),
            repro: "npm run verify -- --only=M2-21",
          };
        }),
    },
    {
      id: "M2-22",
      name: "all 模块均值 + 四种分母关系",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "all");
          // M39: exact → invariant。全部练习窗口会持续增长；
          // 结构事实：questions>0、answer<=questions、records<=questions、
          // positive<=records、seconds>0。
          const ok =
            s.sessionCount > 0 &&
            s.overall.paperQuestions > 0 &&
            s.overall.sessionAnswerCount >= 0 &&
            s.overall.sessionAnswerCount <= s.overall.paperQuestions &&
            s.overall.recordsWithTimeField >= 0 &&
            s.overall.recordsWithTimeField <= s.overall.paperQuestions &&
            s.overall.positiveTimeRecords >= 0 &&
            s.overall.positiveTimeRecords <= s.overall.recordsWithTimeField &&
            s.overall.seconds > 0 &&
            s.modules.length === 6 &&
            s.modules.every(
              (m) =>
                m.secondsPerPaperQuestion !== null &&
                m.secondsPerPaperQuestion > 0,
            );
          return {
            ok,
            detail:
              `${s.sessionCount} 场 / ${s.overall.paperQuestions} 卷面 / ` +
              `answer_count=${s.overall.sessionAnswerCount} / ` +
              `recordsWithTimeField=${s.overall.recordsWithTimeField} / ` +
              `positiveTimeRecords=${s.overall.positiveTimeRecords} / ` +
              `${s.overall.seconds} 秒; ` +
              s.modules
                .map((m) => `${m.module}:${m.secondsPerPaperQuestion?.toFixed(1)}`)
                .join(" | "),
            repro: "npm run verify -- --only=M2-22",
          };
        }),
    },
    {
      id: "M2-23",
      name: "整体中位数 / P90（>0 且 median <= P90）",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "all");
          // M39: exact → FRZ-03。精确 58/164 由 frozen fixture 的
          // [10,20,30,40,50] → median 30 / P90 46 锁死；live 只留结构关系。
          const ok =
            s.overall.positiveTimeRecords > 0 &&
            s.overall.medianSec !== null &&
            s.overall.p90Sec !== null &&
            s.overall.medianSec > 0 &&
            s.overall.p90Sec >= s.overall.medianSec;
          return {
            ok,
            detail:
              `n=${s.overall.positiveTimeRecords} median=${s.overall.medianSec} ` +
              `P90=${s.overall.p90Sec}（线性插值，time>0；精确算法由 FRZ-03 锁）`,
            repro: "npm run verify -- --only=M2-23",
          };
        }),
    },
    {
      id: "M2-24",
      name: "模块级中位数/P90 不提供（形状断言）",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "all");
          const hasMedian = s.modules.some((m) => {
            const raw = m as unknown as Record<string, unknown>;
            return "median" in raw || "medianSec" in raw || "p90" in raw;
          });
          // M39: vacuous → shape。原来断言硬编码 moduleMedianAvailable === false
          // （speed.ts 里就是常量 false），等于自证；改为检查模块行确实没有
          // median/p90 字段，且说明文案非空。
          const ok = !hasMedian && s.moduleMedianNote.trim().length > 0;
          return {
            ok,
            detail:
              `模块行含 median/p90 字段=${hasMedian}; ` +
              `说明=${s.moduleMedianNote}`,
            repro: "npm run verify -- --only=M2-24",
          };
        }),
    },
    {
      id: "M2-25",
      name: "P90 算法锁（>0 且 median <= P90）",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "last60");
          // M39: exact → FRZ-03。last60 的 141.2 会随窗口滚动漂移；
          // 线性插值 vs nearest-rank 的差异由 FRZ-03 的固定样本锁死。
          const ok =
            s.overall.positiveTimeRecords > 0 &&
            s.overall.medianSec !== null &&
            s.overall.p90Sec !== null &&
            s.overall.medianSec > 0 &&
            s.overall.p90Sec >= s.overall.medianSec;
          return {
            ok,
            detail:
              `last60 n=${s.overall.positiveTimeRecords} median=${s.overall.medianSec} ` +
              `P90=${s.overall.p90Sec}（精确算法由 FRZ-03 锁）`,
            repro: "npm run verify -- --only=M2-25",
          };
        }),
    },
    {
      id: "M2-26",
      name: "活跃日口径（recorded >= completed >= answered > 0）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: todayShanghai() });
          const a = h.activeDays;
          // M39: exact → invariant。与 M2-02 同一结构关系，不锁 98/57/56。
          return {
            ok:
              a.any > 0 &&
              a.completed > 0 &&
              a.answered > 0 &&
              a.any >= a.completed &&
              a.completed >= a.answered,
            detail: `有记录 ${a.any} / 有完成 ${a.completed} / 有作答 ${a.answered}`,
            repro: "npm run verify -- --only=M2-26",
          };
        }),
    },
    {
      id: "M2-27",
      name: "连续 / 最近作答（longest >= 0、daysSince >= 0）",
      run: () =>
        withDb((db) => {
          // M39: 固定 asOf=2026-10-19 会随真实日期变成负数；改用 todayShanghai()。
          const h = getHabits(db, { asOf: todayShanghai() });
          return {
            ok:
              h.streak.longest >= 0 &&
              h.streak.daysSinceLastAnswered !== null &&
              h.streak.daysSinceLastAnswered >= 0 &&
              h.streak.basis === "answered>0",
            detail:
              `longest=${h.streak.longest} current=${h.streak.current} ` +
              `last=${h.streak.lastAnsweredDate} daysSince=${h.streak.daysSinceLastAnswered} ` +
              `basis=${h.streak.basis}`,
            repro: "npm run verify -- --only=M2-27",
          };
        }),
    },
    {
      id: "M2-28",
      name: "断档 326 / 400 并存",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: "2026-10-19" });
          const a = h.gaps.anyRecord;
          const b = h.gaps.answeredDay;
          return {
            ok:
              a?.days === 326 &&
              a.from === "2023-02-09" &&
              a.to === "2024-01-01" &&
              b?.days === 400 &&
              b.from === "2024-10-15" &&
              b.to === "2025-11-19",
            detail:
              `any=${a?.from}→${a?.to} ${a?.days} 天; ` +
              `answered=${b?.from}→${b?.to} ${b?.days} 天`,
            repro: "npm run verify -- --only=M2-28",
          };
        }),
    },
    {
      id: "M2-29",
      name: "完成率 / 未完成 / 弃卷（结构 + 公式）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: todayShanghai() });
          const c = h.completion;
          // M39: exact → FRZ-01。3/6、3/6、2/6 的弃卷 cutoff 口径由 frozen fixture 锁死；
          // live 只留范围关系与三个比率公式。
          const ok =
            c.total > 0 &&
            c.completed >= 0 &&
            c.uncompleted >= 0 &&
            c.abandoned >= 0 &&
            c.completed + c.uncompleted === c.total &&
            c.abandoned <= c.uncompleted &&
            near(c.completionRate, c.completed / c.total, 1e-9) &&
            near(c.uncompletedRate, c.uncompleted / c.total, 1e-9) &&
            near(c.abandonmentRate, c.abandoned / c.total, 1e-9);
          return {
            ok,
            detail:
              `${c.completed}/${c.total}=${(c.completionRate * 100).toFixed(1)}%; ` +
              `未完成 ${c.uncompleted}=${(c.uncompletedRate * 100).toFixed(1)}%; ` +
              `弃卷 ${c.abandoned}=${(c.abandonmentRate * 100).toFixed(1)}%`,
            repro: "npm run verify -- --only=M2-29",
          };
        }),
    },
    {
      id: "M2-30",
      name: "时段峰值（hour 0–23、按 count 降序、top3 不重复）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: todayShanghai() });
          const p = h.timeOfDayPeaks;
          // M39: exact → invariant。峰值会随新作答变；结构事实是
          // 24 个小时桶、top3 按 count 降序、小时不重复。
          const ok =
            h.timeOfDay.length === 24 &&
            p.length === 3 &&
            p.every((x) => x.hour >= 0 && x.hour <= 23) &&
            p.every((x, i) => x.count >= 0 && (i === 0 || p[i - 1]!.count >= x.count)) &&
            new Set(p.map((x) => x.hour)).size === 3;
          return {
            ok,
            detail: p
              .map((x) => `${String(x.hour).padStart(2, "0")}:${x.count}`)
              .join(" / "),
            repro: "npm run verify -- --only=M2-30",
          };
        }),
    },
    {
      id: "M2-31",
      name: "错题 849 / 0 清除 / miss 0 / 7 模块",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const d = getWrongDebt(db, now);
          const expected = new Map<string, number>([
            ["政治理论", 76],
            ["常识判断", 95],
            ["言语理解与表达", 201],
            ["数量关系", 91],
            ["判断推理", 255],
            ["资料分析", 94],
            ["非行测考试大纲的题目", 37],
          ]);
          const ok =
            d.active === 849 &&
            d.cleared === 0 &&
            d.missCountTotal === 0 &&
            d.moduleDistribution.length === 7 &&
            d.moduleDistributionSum === 849 &&
            d.moduleDistribution.every((m) => expected.get(m.module) === m.active) &&
            [...expected].every(([name, n]) =>
              d.moduleDistribution.some((m) => m.module === name && m.active === n),
            );
          return {
            ok,
            detail:
              `活跃 ${d.active} / 清除 ${d.cleared} / miss ${d.missCountTotal}; ` +
              d.moduleDistribution.map((m) => `${m.module}:${m.active}`).join(" | ") +
              `; Σ=${d.moduleDistributionSum}`,
            repro: "npm run verify -- --only=M2-31",
          };
        }),
    },
    {
      id: "M2-32",
      name: "错题负债率 26.28%",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const d = getWrongDebt(db, now);
          const expected = 849 / 3230;
          return {
            ok:
              d.reportAnswerCount === 3230 &&
              d.debtRatio !== null &&
              near(d.debtRatio, expected, 0.0001),
            detail:
              `${d.active} / ${d.reportAnswerCount} = ` +
              `${d.debtRatio === null ? "-" : (d.debtRatio * 100).toFixed(2)}%`,
            repro: "npm run verify -- --only=M2-32",
          };
        }),
    },
    {
      id: "M2-33",
      name: "tracking_since / weekly null / tracking_days",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const d = getWrongDebt(db, now);
          return {
            ok:
              d.trackingSinceDate === "2026-10-19" &&
              d.trackingDays === 0 &&
              d.agingMode === "observed_since_tracking" &&
              d.weekly.available === false &&
              d.weekly.newCount === null &&
              d.weekly.clearedCount === null,
            detail:
              `tracking_since=${d.trackingSinceDate} tracking_days=${d.trackingDays} ` +
              `aging_mode=${d.agingMode} weekly=${d.weekly.available ? "available" : "null"} ` +
              `reason=${d.weekly.reason ?? "-"}`,
            repro: "npm run verify -- --only=M2-33",
          };
        }),
    },
    {
      id: "M2-34",
      name: "有效套卷 15 / 64.21 / 3.92",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const s = getExamSessionSummary(db, now);
          const st = s.valid.stats;
          return {
            ok:
              s.threshold === 0.9 &&
              s.valid.count === 15 &&
              st !== null &&
              near(st.meanScore, 64.214, 0.01) &&
              near(st.stdDev ?? 0, 3.92446310553, 0.01) &&
              st.minScore === 57 &&
              st.maxScore === 73.3 &&
              st.avgPercentile !== null &&
              near(st.avgPercentile, 60.66, 0.1) &&
              st.percentileN === s.valid.count,
            detail:
              `valid ${s.valid.count}: mean=${st?.meanScore.toFixed(2)} ` +
              `sd=${st?.stdDev?.toFixed(2)} min=${st?.minScore} ` +
              `max=${st?.maxScore} ` +
              `pct=${st?.avgPercentile === null || st === null ? "-" : st.avgPercentile.toFixed(1)} ` +
              `pctN=${st?.percentileN ?? "-"}/${st?.count ?? "-"}`,
            repro: "npm run verify -- --only=M2-34",
          };
        }),
    },
    {
      id: "M2-35",
      name: "中断 11 套仅参考、不参与均值",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const s = getExamSessionSummary(db, now);
          const st = s.partial.stats;
          return {
            ok:
              s.partial.count === 11 &&
              st !== null &&
              near(st.meanScore, 14.2, 0.01) &&
              st.minScore === 0 &&
              st.maxScore === 33 &&
              st.avgPercentile !== null &&
              near(st.avgPercentile, 0.21818181818, 0.1) &&
              st.percentileN === s.partial.count &&
              st.stdDev === null &&
              s.valid.count + s.partial.count === s.all.count &&
              s.all.stats === null,
            detail:
              `partial ${s.partial.count}: mean=${st?.meanScore.toFixed(2)} ` +
              `min=${st?.minScore} max=${st?.maxScore} ` +
              `pct=${st?.avgPercentile === null || st === null ? "-" : st.avgPercentile.toFixed(1)} ` +
              `pctN=${st?.percentileN ?? "-"}/${st?.count ?? "-"} ` +
              `sd=${st?.stdDev ?? "null"}; ` +
              `all.stats=${s.all.stats === null ? "null" : "present"}`,
            repro: "npm run verify -- --only=M2-35",
          };
        }),
    },
    {
      id: "M2-36",
      name: "云南卷 3900638915",
      run: () =>
        withDb((db) => {
          const r = getExamSession(db, 3900638915);
          return {
            ok:
              r !== null &&
              near(r.score, 73.3, 0.01) &&
              near(r.paperAvgScore ?? 0, 63.3, 0.01) &&
              near(r.paperRankPct ?? 0, 77, 0.01) &&
              near(r.scoreDelta ?? 0, 10, 0.01),
            detail:
              r === null
                ? "未找到"
                : `score=${r.score} avg=${r.paperAvgScore} pct=${r.paperRankPct} ` +
                  `delta=${r.scoreDelta} completion=${r.completionRate}`,
            repro: "npm run verify -- --only=M2-36",
          };
        }),
    },
    {
      id: "M2-37",
      name: "真题 / 完成 / 弃卷（结构关系）",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, Date.parse(`${todayShanghai()}T23:59:59+08:00`));
          const o = s.overview;
          // M39: exact → FRZ-02。6/3/2、exams 2/valid 2 的口径由 frozen fixture 锁死；
          // live 只留计数守恒与包含关系。
          const ok =
            o.total > 0 &&
            o.completed >= 0 &&
            o.uncompleted >= 0 &&
            o.abandoned >= 0 &&
            o.completed + o.uncompleted === o.total &&
            o.abandoned <= o.uncompleted &&
            o.completedExams >= 0 &&
            o.completedExams <= o.completed &&
            o.validExams >= 0 &&
            o.validExams <= o.completedExams &&
            s.all.count === o.completedExams;
          return {
            ok,
            detail:
              `completedExams=${o.completedExams} valid=${o.validExams}; ` +
              `total=${o.total} completed=${o.completed} ` +
              `uncompleted=${o.uncompleted} abandoned=${o.abandoned}`,
            repro: "npm run verify -- --only=M2-37",
          };
        }),
    },
    {
      id: "M2-38",
      name: "总体标准差 3.92（不是样本 4.05）",
      run: () =>
        withDb((db) => {
          const now = Date.parse("2026-10-19T23:59:59+08:00");
          const s = getExamSessionSummary(db, now);
          const sd = s.valid.stats?.stdDev ?? 0;
          return {
            ok:
              near(sd, 3.92446310553, 0.01) &&
              Math.abs(sd - 4.06220524205) > 0.05,
            detail:
              `valid sd=${sd.toFixed(4)}（总体，÷15）；样本 sd≈4.0622（÷14）`,
            repro: "npm run verify -- --only=M2-38",
          };
        }),
    },
  ],
};
