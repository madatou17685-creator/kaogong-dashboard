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
  populationStdDev,
  roiScore,
  shrinkAccuracy,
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
      name: "月度 report 口径与 daily_rollup 跨表对齐",
      run: () =>
        withDb((db) => {
          const daily = db
            .prepare(
              `SELECT COALESCE(SUM(sessions), 0) AS sessions,
                      COALESCE(SUM(completed), 0) AS completed,
                      COALESCE(SUM(answered), 0) AS answered,
                      COALESCE(SUM(correct), 0) AS correct
                 FROM daily_rollup`,
            )
            .get() as unknown as {
            sessions: number;
            completed: number;
            answered: number;
            correct: number;
          };
          const ses = db
            .prepare(
              `SELECT COUNT(*) AS sessions,
                      SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed,
                      COALESCE(SUM(answer_count), 0) AS answered,
                      COALESCE(SUM(correct_count), 0) AS correct,
                      COALESCE(SUM(CASE WHEN status = 1 THEN question_count ELSE 0 END), 0) AS completed_q
                 FROM sessions
                WHERE updated_time IS NOT NULL`,
            )
            .get() as unknown as {
            sessions: number;
            completed: number | null;
            answered: number;
            correct: number;
            completed_q: number;
          };
          const byModuleQ = db
            .prepare(
              `SELECT COALESCE(SUM(json_extract(j.value, '$.q')), 0) AS q
                 FROM daily_rollup d, json_each(d.by_module) j`,
            )
            .get() as unknown as { q: number };

          const ok =
            daily.sessions > 0 &&
            daily.sessions === ses.sessions &&
            daily.completed === (ses.completed ?? 0) &&
            daily.answered === ses.answered &&
            daily.correct === ses.correct &&
            byModuleQ.q === ses.completed_q;
          return {
            ok,
            detail:
              `${daily.sessions} 条 / ${daily.completed} 完成 / ${ses.completed_q} 卷面 / ` +
              `${daily.answered} 已答 / ${daily.correct} 对 / by_module q=${byModuleQ.q}`,
            repro: sqlCmd(
              "SELECT SUM(sessions), SUM(completed), SUM(answered), SUM(correct) FROM daily_rollup",
            ),
          };
        }),
    },
    {
      id: "M2-05",
      name: "练习 / 真题卷面题量拆解守恒（practice + exam = completed）",
      run: () =>
        withDb((db) => {
          const practice = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count), 0) AS q
                 FROM sessions
                WHERE status = 1 AND sheet_type NOT IN (1, 2)`,
            )
            .get() as unknown as { n: number; q: number };
          const exam = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count), 0) AS q
                 FROM sessions
                WHERE status = 1 AND sheet_type IN (1, 2)`,
            )
            .get() as unknown as { n: number; q: number };
          const total = db
            .prepare(
              `SELECT COUNT(*) AS n, COALESCE(SUM(question_count), 0) AS q
                 FROM sessions WHERE status = 1`,
            )
            .get() as unknown as { n: number; q: number };
          return {
            ok:
              practice.n > 0 &&
              exam.n > 0 &&
              practice.n + exam.n === total.n &&
              practice.q + exam.q === total.q,
            detail: `练习 ${practice.n} 场 / ${practice.q} 题；真题 ${exam.n} 场 / ${exam.q} 题；合计 ${total.q}`,
            repro: sqlCmd(
              "SELECT sheet_type IN (1,2) AS is_exam, COUNT(*), SUM(question_count) FROM sessions WHERE status=1 GROUP BY is_exam",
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
      name: "六模块覆盖率（0 <= n <= q 且 coverage = n/q）",
      run: () =>
        withDb((db) => {
          const modules = getModuleCoverage(db);
          const expectedNames = new Set<string>(MODULE_NAMES);
          const ok =
            modules.length === 6 &&
            modules.every(
              (m) =>
                expectedNames.has(m.name) &&
                m.q > 0 &&
                m.n >= 0 &&
                m.n <= m.q &&
                m.coverage !== null &&
                near(m.coverage, m.n / m.q, 1e-12),
            );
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
      name: "覆盖口径总量（结构与公式不变量）",
      run: () =>
        withDb((db) => {
          const t = getCoverageTotals(db);
          if (!t) return { ok: false, detail: "无报告快照" };
          const ok =
            t.outlineAnswered > 0 &&
            t.outlineBank > 0 &&
            t.outlineAnswered <= t.outlineBank &&
            t.coverage !== null &&
            near(t.coverage, t.outlineAnswered / t.outlineBank, 1e-12) &&
            t.reportAnswerCount > 0 &&
            t.reportCorrectCount >= 0 &&
            t.reportCorrectCount <= t.reportAnswerCount &&
            t.outsideOutline === Math.max(0, t.reportAnswerCount - t.outlineAnswered);
          return {
            ok,
            detail:
              `大纲内 ${t.outlineAnswered}/${t.outlineBank}=${pct(t.coverage)}; ` +
              `报告累计 ${t.reportAnswerCount}; 大纲外 ${t.outsideOutline}（精确公式由 FRZ-07 锁）`,
            repro: sqlCmd(
              "SELECT SUM(answer_count), SUM(question_count) FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots) AND depth=0",
            ),
          };
        }),
    },
    {
      id: "M2-09",
      name: "父子节点禁止求和（parent >= max(child) 且存在交叉重叠）",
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
          return {
            ok:
              row.parents > 0 &&
              row.equal + row.diff === row.parents &&
              row.parent_lt_max === 0 &&
              depth.length >= 2,
            detail:
              `父节点 ${row.parents} / 相等 ${row.equal} / 不等 ${row.diff} / ` +
              `父<最大子 ${row.parent_lt_max}; depth 求和 ` +
              depth.map((x) => `${x.depth}:${x.n}`).join(" "),
            repro: sqlCmd(
              "WITH s AS (SELECT * FROM keypoint_stats WHERE snapshot_id=(SELECT MAX(id) FROM report_snapshots)), k AS (SELECT parent_id, SUM(answer_count) sum_a, MAX(answer_count) max_a FROM s WHERE parent_id IS NOT NULL GROUP BY parent_id) SELECT COUNT(*), SUM(p.answer_count=k.sum_a), SUM(p.answer_count<>k.sum_a), SUM(p.answer_count<k.max_a) FROM s p JOIN k ON k.parent_id=p.keypoint_id",
            ),
          };
        }),
    },
    {
      id: "M2-10",
      name: "贝叶斯收缩全树公式自洽（exact 由 FRZ-08 锁）",
      run: () =>
        withDb((db) => {
          const tree = getCoverageTree(db);
          const bad = tree.filter(
            (n) =>
              !near(
                n.shrunkAccuracy,
                shrinkAccuracy(n.correct, n.n, n.prior),
                1e-12,
              ) ||
              n.shrunkAccuracy < 0 ||
              n.shrunkAccuracy > 1 ||
              n.prior < 0 ||
              n.prior > 1,
          );
          return {
            ok: tree.length > 0 && bad.length === 0,
            detail: `校验 ${tree.length} 节点，异常 ${bad.length}（先验/兜底精确值由 FRZ-08 锁）`,
            repro: "npm run verify -- --only=M2-10",
          };
        }),
    },

    // ── T2.3 ROI ────────────────────────────────────────────────────────
    {
      id: "M2-11",
      name: "叶子 ROI 全量公式自洽（exact 由 FRZ-09 锁）",
      run: () =>
        withDb((db) => {
          const rows = getLeafPriority(db);
          const bad = rows.filter((r) => {
            const expectedShare = r.q / r.moduleQ;
            const expectedUnans = Math.max(0, r.q - r.n);
            const expectedGap = Math.max(0, r.target - r.shrunkAccuracy);
            const expectedRoi = roiScore(
              expectedGap,
              r.blueprintQ,
              expectedShare,
              expectedUnans,
            );
            return (
              !near(r.share, expectedShare, 1e-12) ||
              r.unanswered !== expectedUnans ||
              !near(r.gap, expectedGap, 1e-12) ||
              !near(r.roi, expectedRoi, 1e-12)
            );
          });
          return {
            ok: rows.length > 0 && bad.length === 0,
            detail: `校验 ${rows.length} 条已答叶子，公式偏差 ${bad.length} 条（手算样例由 FRZ-09 锁）`,
            repro: "npm run verify -- --only=M2-11",
          };
        }),
    },
    {
      id: "M2-12",
      name: "Top10 排序单调非增且 rank 连续",
      run: () =>
        withDb((db) => {
          const top = getTopRoi(db, 10);
          const ordered = top.every(
            (r, i) =>
              r.rank === i + 1 &&
              r.n > 0 &&
              r.roi >= 0 &&
              (i === 0 ||
                top[i - 1]!.roi > r.roi ||
                (top[i - 1]!.roi === r.roi &&
                  top[i - 1]!.keypointId < r.keypointId)),
          );
          return {
            ok: top.length > 0 && top.length <= 10 && ordered,
            detail:
              `Top${top.length} ` +
              top
                .slice(0, 3)
                .map((r) => `${r.name} ${r.roi.toFixed(4)}`)
                .join(" / "),
            repro: "npm run verify -- --only=M2-12",
          };
        }),
    },
    {
      id: "M2-13",
      name: "模块 ROI 公式与达标零缺口不变量",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const rows = getModulePriority(db);
          const ok =
            rows.length === bp.topLevel.length &&
            rows.every((r, i) => {
              const expectedGap = Math.max(0, r.target - r.shrunkAccuracy);
              const expectedRoi = r.missing
                ? 0
                : roiScore(expectedGap, r.blueprintQ, 1, r.unanswered);
              const zeroGapOk =
                r.missing || r.shrunkAccuracy < r.target
                  ? true
                  : r.gap === 0 && r.roi === 0;
              return (
                near(r.gap, expectedGap, 1e-12) &&
                near(r.roi, expectedRoi, 1e-12) &&
                zeroGapOk &&
                (i === 0 || rows[i - 1]!.roi >= r.roi)
              );
            });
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
      name: "active 蓝图结构与唯一部分索引不变量",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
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
          const topSum = bp.topLevel.reduce((s, m) => s + m.questionCount, 0);
          const targetsOk = bp.modules.every(
            (m) => m.targetAccuracy >= 0 && m.targetAccuracy <= 100,
          );
          const effOk = bp.topLevel.every(
            (m) => (bp.effectiveQ.get(m.module) ?? -1) >= 0,
          );
          const indexOk =
            idx !== undefined &&
            idx.is_unique === 1 &&
            idx.is_partial === 1 &&
            idx.index_sql.includes("WHERE is_active = 1");
          return {
            ok:
              bp.name.trim().length > 0 &&
              bp.totalQuestions > 0 &&
              topSum === bp.totalQuestions &&
              bp.topLevel.length === 6 &&
              targetsOk &&
              effOk &&
              indexOk,
            detail:
              `id=${bp.id} ${bp.name} total=${bp.totalQuestions} ${bp.durationMin ?? "-"}min 考期=${bp.examDate ?? "-"} ` +
              `一级=${bp.topLevel.length} 模块行=${bp.modules.length}; index=${idx?.is_unique ?? "-"}/${idx?.is_partial ?? "-"}`,
            repro: sqlCmd(
              "SELECT name, is_active, total_questions, duration_min, exam_date FROM blueprints; SELECT module, parent_module, question_count, target_accuracy FROM blueprint_modules ORDER BY sort_order",
            ),
          };
        }),
    },
    {
      id: "M2-15",
      name: "折算分公式守恒（Σ(q×acc)/Σq×100）",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const p = getProjection(db);
          const qSum = p.lines.reduce((s, l) => s + l.questionCount, 0);
          const contribSum = p.lines.reduce((s, l) => s + l.contribution, 0);
          const recomputed = qSum > 0 ? (contribSum / qSum) * 100 : 0;
          const srcSum =
            p.sourceCounts.report +
            p.sourceCounts.session +
            p.sourceCounts.zero +
            p.sourceCounts.scenario;
          return {
            ok:
              p.totalQuestions === bp.totalQuestions &&
              qSum === p.totalQuestions &&
              p.score >= 0 &&
              p.score <= 100 &&
              near(p.score, recomputed, 1e-9) &&
              srcSum === p.lines.length &&
              p.lines.length >= bp.topLevel.length,
            detail:
              `score=${p.score.toFixed(4)} (${bp.name}); ${p.lines.length} 行 / ${p.totalQuestions} 题; ` +
              `sources=${p.sourceCounts.report}/${p.sourceCounts.session}/${p.sourceCounts.zero}/${p.sourceCounts.scenario}`,
            repro: "npm run verify -- --only=M2-15",
          };
        }),
    },
    {
      id: "M2-16",
      name: "折算分子行与单行贡献自洽（数推/科推剩余精确值由 FRZ-11 锁）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          const linesOk = p.lines.every(
            (l) =>
              l.questionCount > 0 &&
              l.accuracy >= 0 &&
              l.accuracy <= 1 &&
              near(l.contribution, l.questionCount * l.accuracy, 1e-12) &&
              (l.parentModule === null || l.residual === false),
          );
          const childCount = p.lines.filter((l) => l.parentModule !== null).length;
          return {
            ok: p.lines.length > 0 && linesOk,
            detail: `共 ${p.lines.length} 行（子专项 ${childCount} 行），全部贡献与范围合法（剩余反算由 FRZ-11 锁）`,
            repro: "npm run verify -- --only=M2-16",
          };
        }),
    },
    {
      id: "M2-17",
      name: "蓝图父子题量约束 + residual 守恒",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const p = getProjection(db);
          const children = bp.modules.filter((m) => m.parentModule !== null);
          const childQ = new Map<string, number>();
          for (const c of children) {
            childQ.set(
              c.parentModule ?? "",
              (childQ.get(c.parentModule ?? "") ?? 0) + c.questionCount,
            );
          }
          const parentOk = bp.topLevel.every((parent) => {
            const cSum = childQ.get(parent.module) ?? 0;
            const eff = bp.effectiveQ.get(parent.module);
            const pLine = p.lines.find(
              (l) => l.module === parent.module && l.parentModule === null,
            );
            const residualExpected = parent.questionCount - cSum;
            return (
              cSum <= parent.questionCount &&
              eff === residualExpected &&
              (residualExpected === 0
                ? pLine === undefined
                : pLine !== undefined &&
                  pLine.questionCount === residualExpected &&
                  pLine.residual === (cSum > 0))
            );
          });
          return {
            ok: parentOk,
            detail:
              `${bp.name} 子行 ${children.length} 条；全部父子题量约束与 residual 守恒`,
            repro: "npm run verify -- --only=M2-17",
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
      name: "ROI effective_q 边界不变量（0 <= blueprintQ <= blueprintFullQ）",
      run: () =>
        withDb((db) => {
          const modules = getModulePriority(db);
          const leaves = getLeafPriority(db);
          const modOk = modules.every(
            (m) => m.blueprintQ >= 0 && m.blueprintQ <= m.blueprintFullQ,
          );
          const leafOk = leaves.every(
            (l) => l.blueprintQ >= 0 && l.blueprintQ <= l.blueprintFullQ,
          );
          return {
            ok: modules.length > 0 && leaves.length > 0 && modOk && leafOk,
            detail: modules
              .map((m) => `${m.module}:${m.blueprintQ}/${m.blueprintFullQ}`)
              .join(" | "),
            repro: "npm run verify -- --only=M2-19",
          };
        }),
    },
    {
      id: "M2-20",
      name: "projection 来源覆盖守恒（Σ sources = lines，zero = missing）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          const sum =
            p.sourceCounts.report +
            p.sourceCounts.session +
            p.sourceCounts.zero +
            p.sourceCounts.scenario;
          return {
            ok:
              p.lines.length > 0 &&
              p.sourceCounts.report > 0 &&
              sum === p.lines.length &&
              p.sourceCounts.zero === p.missing.length,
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
      name: "双断档单调不变量（answeredGap >= anyRecordGap > 0）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: todayShanghai() });
          const a = h.gaps.anyRecord;
          const b = h.gaps.answeredDay;
          return {
            ok:
              a !== null &&
              b !== null &&
              a.days > 0 &&
              b.days >= a.days &&
              a.from < a.to &&
              b.from < b.to,
            detail:
              `any=${a?.from}→${a?.to} ${a?.days} 天; ` +
              `answered=${b?.from}→${b?.to} ${b?.days} 天（精确双断档由 FRZ-06 锁）`,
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
      name: "错题负债计数与模块和守恒（active + cleared = total, Σ=active）",
      run: () =>
        withDb((db) => {
          const d = getWrongDebt(db, Date.now());
          const ok =
            d.total > 0 &&
            d.active >= 0 &&
            d.cleared >= 0 &&
            d.active + d.cleared === d.total &&
            d.missCountTotal >= 0 &&
            d.moduleDistributionSum === d.active &&
            d.moduleDistribution.every((m) => m.active > 0);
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
      name: "错题负债率公式自洽（active / reportAnswerCount）",
      run: () =>
        withDb((db) => {
          const d = getWrongDebt(db, Date.now());
          return {
            ok:
              d.reportAnswerCount !== null &&
              d.reportAnswerCount > 0 &&
              d.debtRatio !== null &&
              d.debtRatio >= 0 &&
              near(d.debtRatio, d.active / d.reportAnswerCount, 1e-12),
            detail:
              `${d.active} / ${d.reportAnswerCount} = ` +
              `${d.debtRatio === null ? "-" : (d.debtRatio * 100).toFixed(2)}%（精确口径由 FRZ-05 锁）`,
            repro: "npm run verify -- --only=M2-32",
          };
        }),
    },
    {
      id: "M2-33",
      name: "错题观测账龄与周口径一致性",
      run: () =>
        withDb((db) => {
          const d = getWrongDebt(db, Date.now());
          const weeklyOk = d.weekly.available
            ? d.weekly.newCount !== null &&
              d.weekly.newCount >= 0 &&
              d.weekly.clearedCount !== null &&
              d.weekly.clearedCount >= 0
            : d.weekly.newCount === null && d.weekly.clearedCount === null;
          const bucketSum = d.ageBuckets.reduce((s, b) => s + b.count, 0);
          return {
            ok:
              d.trackingSinceDate !== null &&
              d.trackingDays >= 0 &&
              d.agingMode === "observed_since_tracking" &&
              weeklyOk &&
              bucketSum === d.active,
            detail:
              `tracking_since=${d.trackingSinceDate} tracking_days=${d.trackingDays} ` +
              `aging_mode=${d.agingMode} weekly=${d.weekly.available ? `${d.weekly.newCount}/${d.weekly.clearedCount}` : "null"} ` +
              `buckets=${bucketSum}/${d.active}`,
            repro: "npm run verify -- --only=M2-33",
          };
        }),
    },
    {
      id: "M2-34",
      name: "有效套卷统计不变量（completion>=0.9, min<=mean<=max）",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, Date.now());
          const st = s.valid.stats;
          return {
            ok:
              s.threshold === 0.9 &&
              s.valid.count > 0 &&
              st !== null &&
              st.minScore <= st.meanScore &&
              st.meanScore <= st.maxScore &&
              st.stdDev !== null &&
              st.stdDev >= 0 &&
              st.percentileN <= st.count &&
              (st.avgPercentile === null ||
                (st.avgPercentile >= 0 && st.avgPercentile <= 100)) &&
              s.valid.sessions.every((r) => r.completionRate >= s.threshold && r.isValid),
            detail:
              `valid ${s.valid.count}: mean=${st?.meanScore.toFixed(2)} ` +
              `sd=${st?.stdDev?.toFixed(2)} min=${st?.minScore} max=${st?.maxScore} ` +
              `pct=${st?.avgPercentile === null || st === null ? "-" : st.avgPercentile.toFixed(1)} ` +
              `pctN=${st?.percentileN ?? "-"}/${st?.count ?? "-"}`,
            repro: "npm run verify -- --only=M2-34",
          };
        }),
    },
    {
      id: "M2-35",
      name: "中断套卷仅参考不参与有效均值（partial.sd=null, all.stats=null）",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, Date.now());
          const st = s.partial.stats;
          const partialOk =
            s.partial.count === 0
              ? st === null
              : st !== null &&
                st.stdDev === null &&
                st.minScore <= st.meanScore &&
                st.meanScore <= st.maxScore &&
                s.partial.sessions.every(
                  (r) => r.completionRate < s.threshold && !r.isValid,
                );
          return {
            ok:
              partialOk &&
              s.valid.count + s.partial.count === s.all.count &&
              s.all.stats === null,
            detail:
              `partial ${s.partial.count}: mean=${st?.meanScore.toFixed(2) ?? "-"} ` +
              `sd=${st?.stdDev ?? "null"}; all=${s.all.count} all.stats=null`,
            repro: "npm run verify -- --only=M2-35",
          };
        }),
    },
    {
      id: "M2-36",
      name: "单场真题详情查询与 scoreDelta 自洽",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, Date.now());
          const sample = s.valid.sessions[0];
          if (!sample) return { ok: false, detail: "无有效真题样本" };
          const r = getExamSession(db, sample.exerciseId);
          const expectedDelta =
            r && r.paperAvgScore !== null ? r.score - r.paperAvgScore : null;
          return {
            ok:
              r !== null &&
              r.isValid === true &&
              near(r.completionRate, r.answerCount / r.questionCount, 1e-12) &&
              (expectedDelta === null
                ? r.scoreDelta === null
                : r.scoreDelta !== null && near(r.scoreDelta, expectedDelta, 1e-9)),
            detail:
              r === null
                ? "未找到"
                : `id=${r.exerciseId} score=${r.score} avg=${r.paperAvgScore ?? "-"} ` +
                  `delta=${r.scoreDelta ?? "-"} completion=${r.completionRate.toFixed(3)}`,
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
      name: "总体标准差公式自洽（÷n 而非 ÷(n-1)，exact 由 FRZ-02 锁）",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, Date.now());
          const scores = s.valid.sessions.map((x) => x.score);
          const sd = s.valid.stats?.stdDev ?? null;
          const expected = populationStdDev(scores);
          const sampleSd =
            scores.length > 1
              ? expected * Math.sqrt(scores.length / (scores.length - 1))
              : expected;
          return {
            ok:
              scores.length > 0 &&
              sd !== null &&
              near(sd, expected, 1e-9) &&
              (scores.length <= 1 || expected === 0 || sd < sampleSd),
            detail:
              `n=${scores.length} valid popSD=${sd?.toFixed(4)}（÷${scores.length}）< sampleSD=${sampleSd.toFixed(4)}`,
            repro: "npm run verify -- --only=M2-38",
          };
        }),
    },
  ],
};
