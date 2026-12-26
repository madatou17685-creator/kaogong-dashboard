/**
 * FRZ — frozen fixture 口径锁（13 条）
 *
 * 这 13 条只在 `verify --mode=frozen` 创建的合成库上跑：
 *   scripts/fixtures/frozen-seed.sql + openFileTestDb(/tmp/kg-verify-frozen-<pid>.db)
 *
 * 为什么要有 frozen（P0-6）：
 *   - live 只断言跨表一致性、单调性与非负范围不变量，不锁任何历史快照精确值；
 *   - 所有数学公式/口径（弃卷 cutoff、有效/中断套卷与总体标准差、P90 线性插值、
 *     日汇总、双断档与连续日、覆盖与非分区树、贝叶斯收缩先验与兜底、ROI 与零缺口截断、
 *     蓝图与折算分剩余反算、情景差值、多标签错题聚类）全部由可手推的固定样本在此锁死。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  countWrongByPrefix,
  getActiveWrongPaths,
  getCoverageTotals,
  getCoverageTree,
  getDailyRollup,
  getExamSession,
  getExamSessionSummary,
  getHabits,
  getLeafPriority,
  getModuleCoverage,
  getModuleKeypointDetail,
  getModulePriority,
  getProjection,
  getSpeedSummary,
  getTopRoi,
  getWrongClusters,
  getWrongDebt,
  getWrongTagStats,
  loadActiveBlueprint,
  pickWeakSiblings,
  roiScore,
} from "../../packages/db/src/index.ts";
import {
  scenarioDelta,
  scoreScenario,
  type ScenarioLine,
} from "../../apps/web/src/lib/projection-scenario.ts";
import { near, openReadOnlyDb } from "./types.ts";
import type { CheckGroup, CheckResult } from "./types.ts";

/** fixture 的固定 asOf：2026-11-16T00:00:00+08:00 */
export const FROZEN_AS_OF = "2026-11-16";
export const FROZEN_NOW = Date.parse(`${FROZEN_AS_OF}T00:00:00+08:00`);

async function withDb(
  fn: (db: DatabaseSync) => CheckResult,
): Promise<CheckResult> {
  const { db, error } = await openReadOnlyDb();
  if (!db) return { ok: false, detail: error ?? "fixture 库不可读" };
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

export const frozenGroup: CheckGroup = {
  prefix: "FRZ",
  label: "frozen fixture（公式/口径锁）",
  checks: [
    {
      id: "FRZ-01",
      mode: "frozen",
      name: "习惯完成率 / 未完成 / 弃卷（4/7、3/7、2/7）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: FROZEN_AS_OF });
          const c = h.completion;
          // seed：7 场；status=1 的 4 场；status=0 的 3 场；
          // 其中 updated_time=-30d/-8d 的 2 场早于 asOf 的 7 天 cutoff。
          const ok =
            c.total === 7 &&
            c.completed === 4 &&
            c.uncompleted === 3 &&
            c.abandoned === 2 &&
            near(c.completionRate, 4 / 7, 1e-9) &&
            near(c.uncompletedRate, 3 / 7, 1e-9) &&
            near(c.abandonmentRate, 2 / 7, 1e-9);
          return {
            ok,
            detail:
              `${c.completed}/${c.total}=${(c.completionRate * 100).toFixed(1)}%; ` +
              `未完成 ${c.uncompleted}=${(c.uncompletedRate * 100).toFixed(1)}%; ` +
              `弃卷 ${c.abandoned}=${(c.abandonmentRate * 100).toFixed(1)}%`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-01",
          };
        }),
    },
    {
      id: "FRZ-02",
      mode: "frozen",
      name: "真题有效/中断分离 + 总体标准差（5 vs 样本 7.07）+ scoreDelta",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, FROZEN_NOW);
          const o = s.overview;
          const v = s.valid.stats;
          const p = s.partial.stats;
          const s1 = getExamSession(db, 1001);
          const s7 = getExamSession(db, 1007);
          // valid: S1(70,avg=62,pct=80) & S2(60,avg=65,pct=50) → mean=65, popSD=5 (sampleSD≈7.071)
          // partial: S7(30,avg=60,pct=10, 5/10<0.9) → stdDev=null, all.stats=null
          const ok =
            s.threshold === 0.9 &&
            o.total === 7 &&
            o.completed === 4 &&
            o.uncompleted === 3 &&
            o.abandoned === 2 &&
            s.all.count === 3 &&
            s.all.stats === null &&
            s.valid.count === 2 &&
            v !== null &&
            near(v.meanScore, 65, 1e-9) &&
            v.minScore === 60 &&
            v.maxScore === 70 &&
            v.avgPercentile !== null &&
            near(v.avgPercentile, 65, 1e-9) &&
            v.percentileN === 2 &&
            v.stdDev !== null &&
            near(v.stdDev, 5, 1e-9) &&
            Math.abs(v.stdDev - Math.SQRT2 * 5) > 1 &&
            s.partial.count === 1 &&
            p !== null &&
            near(p.meanScore, 30, 1e-9) &&
            p.stdDev === null &&
            s1 !== null &&
            s1.scoreDelta === 8 &&
            s1.isValid === true &&
            s7 !== null &&
            s7.scoreDelta === -30 &&
            s7.isValid === false &&
            near(s7.completionRate, 0.5, 1e-9);
          return {
            ok,
            detail:
              `valid=${s.valid.count}(mean=${v?.meanScore} popSD=${v?.stdDev?.toFixed(2)}); ` +
              `partial=${s.partial.count}(sd=${String(p?.stdDev)}); all.stats=${String(s.all.stats)}; ` +
              `delta S1=${s1?.scoreDelta} S7=${s7?.scoreDelta}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-02",
          };
        }),
    },
    {
      id: "FRZ-03",
      mode: "frozen",
      name: "速度中位数 / P90 线性插值（30 / 46）",
      run: () =>
        withDb((db) => {
          const s = getSpeedSummary(db, "all");
          // seed：S3 正耗时 [10,20,30,40,50]。
          // median = 30；P90 idx=(5-1)*0.9=3.6 → 40+(50-40)*0.6=46。
          const ok =
            s.overall.positiveTimeRecords === 5 &&
            s.overall.medianSec === 30 &&
            s.overall.p90Sec === 46;
          return {
            ok,
            detail:
              `n=${s.overall.positiveTimeRecords} median=${s.overall.medianSec} ` +
              `P90=${s.overall.p90Sec}（线性插值；nearest-rank 会是 50）`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-03",
          };
        }),
    },
    {
      id: "FRZ-04",
      mode: "frozen",
      name: "日汇总 16 天合计（150 / 105 / 9000）",
      run: () =>
        withDb((db) => {
          const rows = getDailyRollup(db);
          const answered = rows.reduce((sum, row) => sum + row.answered, 0);
          const correct = rows.reduce((sum, row) => sum + row.correct, 0);
          const seconds = rows.reduce(
            (sum, row) => sum + (row.seconds_known ?? 0),
            0,
          );
          const ok =
            rows.length === 16 &&
            answered === 150 &&
            correct === 105 &&
            seconds === 9000;
          return {
            ok,
            detail: `${rows.length} 天 / answered=${answered} / correct=${correct} / seconds=${seconds}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-04",
          };
        }),
    },
    {
      id: "FRZ-05",
      mode: "frozen",
      name: "错题负债率（3/300 = 1%）+ 多标签聚类 + 观测账龄",
      run: () =>
        withDb((db) => {
          const d = getWrongDebt(db, FROZEN_NOW);
          const tags = getWrongTagStats(db);
          const clusters = getWrongClusters(db, 10);
          const ok =
            d.active === 3 &&
            d.cleared === 2 &&
            d.total === 5 &&
            d.missCountTotal === 4 &&
            d.reportAnswerCount === 300 &&
            d.debtRatio !== null &&
            near(d.debtRatio, 3 / 300, 1e-9) &&
            d.moduleDistributionSum === 3 &&
            d.trackingSinceDate === "2026-11-06" &&
            d.trackingDays === 10 &&
            d.agingMode === "observed_since_tracking" &&
            d.weekly.available === false &&
            d.weekly.newCount === null &&
            d.weekly.clearedCount === null &&
            d.ageBuckets[1]?.count === 3 &&
            tags.allRows === 5 &&
            tags.leafRows === 3 &&
            tags.leafNodes === 2 &&
            tags.taggedQuestions === 3 &&
            tags.leafTaggedQuestions === 2 &&
            tags.parentOnlyQuestions === 1 &&
            clusters.length === 2 &&
            clusters[0]?.leafName === "对应关系-前后呼应" &&
            clusters[0]?.n === 2 &&
            clusters[1]?.leafName === "图形推理-数量类" &&
            clusters[1]?.n === 1;
          return {
            ok,
            detail:
              `活跃 ${d.active}/清除 ${d.cleared}/总 ${d.total} debt=${((d.debtRatio ?? 0) * 100).toFixed(2)}%; ` +
              `tags=${tags.allRows}/${tags.leafRows} leafQ=${tags.leafTaggedQuestions} parentOnly=${tags.parentOnlyQuestions}; ` +
              `Top1=${clusters[0]?.leafName}:${clusters[0]?.n}; trackingDays=${d.trackingDays} weekly=${String(d.weekly.available)}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-05",
          };
        }),
    },
    {
      id: "FRZ-06",
      mode: "frozen",
      name: "习惯活跃日（16/15/15）+ 连续日（14）+ 双断档（17d vs 31d）",
      run: () =>
        withDb((db) => {
          const h16 = getHabits(db, { asOf: "2026-11-16" });
          const h15 = getHabits(db, { asOf: "2026-11-15" });
          const ok =
            h16.activeDays.any === 16 &&
            h16.activeDays.completed === 15 &&
            h16.activeDays.answered === 15 &&
            h16.streak.longest === 14 &&
            h16.streak.current === 0 &&
            h16.streak.lastAnsweredDate === "2026-11-14" &&
            h16.streak.daysSinceLastAnswered === 2 &&
            h15.streak.longest === 14 &&
            h15.streak.current === 14 &&
            h15.streak.daysSinceLastAnswered === 1 &&
            h16.gaps.anyRecord?.from === "2026-10-15" &&
            h16.gaps.anyRecord?.to === "2026-11-01" &&
            h16.gaps.anyRecord?.days === 17 &&
            h16.gaps.answeredDay?.from === "2026-10-01" &&
            h16.gaps.answeredDay?.to === "2026-11-01" &&
            h16.gaps.answeredDay?.days === 31;
          return {
            ok,
            detail:
              `活跃 ${h16.activeDays.any}/${h16.activeDays.completed}/${h16.activeDays.answered}; ` +
              `streak=${h16.streak.longest} cur(11-16)=${h16.streak.current} cur(11-15)=${h15.streak.current}; ` +
              `gap any=${h16.gaps.anyRecord?.days}d answered=${h16.gaps.answeredDay?.days}d`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-06",
          };
        }),
    },
    {
      id: "FRZ-07",
      mode: "frozen",
      name: "覆盖总量（200/2000=10%、大纲外 100）+ 父子节点非分区树",
      run: () =>
        withDb((db) => {
          const totals = getCoverageTotals(db);
          const modules = getModuleCoverage(db);
          const tree = getCoverageTree(db);
          const parent301 = tree.find((n) => n.keypointId === 301);
          const kids301Sum = tree
            .filter((n) => n.parentId === 301)
            .reduce((sum, n) => sum + n.n, 0);
          const expectedCov = new Map<string, number>([
            ["政治理论", 40 / 200],
            ["常识判断", 10 / 200],
            ["言语理解与表达", 40 / 400],
            ["数量关系", 30 / 400],
            ["判断推理", 40 / 400],
            ["资料分析", 40 / 400],
          ]);
          const ok =
            totals !== null &&
            totals.outlineAnswered === 200 &&
            totals.outlineBank === 2000 &&
            totals.reportAnswerCount === 300 &&
            totals.reportCorrectCount === 210 &&
            totals.outsideOutline === 100 &&
            totals.coverage !== null &&
            near(totals.coverage, 0.1, 1e-12) &&
            modules.length === 6 &&
            modules.every((m) => {
              const e = expectedCov.get(m.name);
              return e !== undefined && m.coverage !== null && near(m.coverage, e, 1e-12);
            }) &&
            parent301 !== undefined &&
            parent301.n === 30 &&
            kids301Sum === 35;
          return {
            ok,
            detail:
              `大纲内 ${totals?.outlineAnswered}/${totals?.outlineBank}=${((totals?.coverage ?? 0) * 100).toFixed(1)}% ` +
              `大纲外=${totals?.outsideOutline}; 逻辑填空父=${parent301?.n} 子和=${kids301Sum}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-07",
          };
        }),
    },
    {
      id: "FRZ-08",
      mode: "frozen",
      name: "贝叶斯收缩（n≥30 祖先先验 11/21 vs n<30 兜底 17/30）",
      run: () =>
        withDb((db) => {
          const tree = getCoverageTree(db);
          const history = tree.find((n) => n.keypointId === 101); // 唯物史观
          const law = tree.find((n) => n.keypointId === 201); // 法律基础
          const ok =
            history !== undefined &&
            history.n === 1 &&
            history.rawAccuracy === 1 &&
            history.priorFrom === "政治理论" &&
            history.priorN === 40 &&
            near(history.prior, 0.5, 1e-12) &&
            near(history.shrunkAccuracy, 11 / 21, 1e-12) &&
            law !== undefined &&
            law.n === 10 &&
            law.priorFrom === null &&
            law.priorN === null &&
            near(law.prior, 0.6, 1e-12) &&
            near(law.shrunkAccuracy, 17 / 30, 1e-12);
          return {
            ok,
            detail:
              `唯物史观 prior=${history?.prior}(${history?.priorFrom} n=${history?.priorN}) shrunk=${history?.shrunkAccuracy.toFixed(6)}; ` +
              `法律基础 prior=${law?.prior}(default) shrunk=${law?.shrunkAccuracy.toFixed(6)}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-08",
          };
        }),
    },
    {
      id: "FRZ-09",
      mode: "frozen",
      name: "ROI 精确公式 + 达标模块（判断推理）零缺口截断",
      run: () =>
        withDb((db) => {
          const leaves = getLeafPriority(db);
          const modules = getModulePriority(db);
          const history = leaves.find((r) => r.keypointId === 101);
          const judgment = modules.find((m) => m.module === "判断推理");
          const top = getTopRoi(db, 3);
          const expectedHistoryRoi = roiScore(0.65 - 11 / 21, 15, 50 / 200, 49);
          const sortedDesc = leaves.every(
            (r, i) => i === 0 || leaves[i - 1]!.roi >= r.roi,
          );
          const ok =
            history !== undefined &&
            history.blueprintQ === 15 &&
            near(history.share, 0.25, 1e-12) &&
            near(history.gap, 0.65 - 11 / 21, 1e-12) &&
            near(history.roi, expectedHistoryRoi, 1e-12) &&
            judgment !== undefined &&
            near(judgment.shrunkAccuracy, 0.8, 1e-12) &&
            judgment.gap === 0 &&
            judgment.roi === 0 &&
            sortedDesc &&
            top.length === 3 &&
            top[0]!.roi >= top[1]!.roi &&
            top[1]!.roi >= top[2]!.roi;
          return {
            ok,
            detail:
              `唯物史观 ROI=${history?.roi.toFixed(7)} (期望 ${expectedHistoryRoi.toFixed(7)}); ` +
              `判断推理 shrunk=${judgment?.shrunkAccuracy} gap=${judgment?.gap} roi=${judgment?.roi}; ` +
              `Top3=${top.map((r) => r.name).join("/")}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-09",
          };
        }),
    },
    {
      id: "FRZ-10",
      mode: "frozen",
      name: "蓝图种子约束（江苏A 135 题 / 7 行 / 6 周 7 套 / 唯一 active 索引）",
      run: () =>
        withDb((db) => {
          const bp = loadActiveBlueprint(db);
          const weeks = db
            .prepare(
              "SELECT week_no, target_sets, target_questions FROM plan_weeks ORDER BY week_no",
            )
            .all() as unknown as Array<{
            week_no: number;
            target_sets: number;
            target_questions: number | null;
          }>;
          const idx = db
            .prepare(
              `SELECT il."unique" AS is_unique, il.partial AS is_partial, sm.sql AS index_sql
                 FROM pragma_index_list('blueprints') il
                 JOIN sqlite_master sm ON sm.type='index' AND sm.name=il.name
                WHERE il.name='idx_blueprints_one_active'`,
            )
            .get() as
            | { is_unique: number; is_partial: number; index_sql: string }
            | undefined;
          const ok =
            bp.name === "江苏省考（A类）" &&
            bp.totalQuestions === 135 &&
            bp.durationMin === 120 &&
            bp.examDate === "2026-12-06" &&
            bp.topLevel.length === 6 &&
            bp.modules.length === 7 &&
            bp.effectiveQ.get("数量关系") === 15 &&
            bp.effectiveQ.get("判断推理") === 45 &&
            weeks.length === 6 &&
            weeks.reduce((s, w) => s + w.target_sets, 0) === 7 &&
            weeks.every((w) => w.target_questions === null) &&
            idx?.is_unique === 1 &&
            idx?.is_partial === 1 &&
            idx.index_sql.includes("WHERE is_active = 1");
          return {
            ok,
            detail:
              `${bp.name} ${bp.totalQuestions}题 ${bp.modules.length}行 ` +
              `effQ(数量=${bp.effectiveQ.get("数量关系")},判断=${bp.effectiveQ.get("判断推理")}); ` +
              `plan=${weeks.length}周/${weeks.reduce((s, w) => s + w.target_sets, 0)}套`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-10",
          };
        }),
    },
    {
      id: "FRZ-11",
      mode: "frozen",
      name: "折算分（99/135 = 73.33%）+ 数量剩余反算（0.50 ≠ 0.60）+ 情景差值（10/9）",
      run: () =>
        withDb((db) => {
          const p = getProjection(db);
          const digital = p.lines.find((l) => l.module === "数字推理");
          const mathResidual = p.lines.find(
            (l) => l.module === "数量关系" && l.residual,
          );
          const scenarioLines: ScenarioLine[] = p.lines.map((line) => ({
            key:
              line.module === "数量关系" && line.residual ? "math" : line.module,
            label: line.module,
            questionCount: line.questionCount,
            accuracy: line.accuracy,
            source: line.source === "report" ? "report" : "zero",
          }));
          const scenario = scoreScenario(scenarioLines);
          const delta = scenarioDelta(scenarioLines, "math", 0.6);
          const ok =
            p.lines.length === 7 &&
            p.totalQuestions === 135 &&
            p.sourceCounts.report === 7 &&
            p.missing.length === 0 &&
            near(p.score, (99 / 135) * 100, 1e-9) &&
            digital !== undefined &&
            digital.questionCount === 5 &&
            near(digital.accuracy, 0.8, 1e-12) &&
            mathResidual !== undefined &&
            mathResidual.questionCount === 15 &&
            near(mathResidual.accuracy, 0.5, 1e-12) &&
            near(scenario.score, p.score, 1e-9) &&
            near(delta, 10 / 9, 1e-9);
          return {
            ok,
            detail:
              `score=${p.score.toFixed(4)} (220/3); 数推=${digital?.accuracy} 数量剩余=${mathResidual?.accuracy}; ` +
              `math→60% delta=${delta.toFixed(6)} (10/9)`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-11",
          };
        }),
    },
    {
      id: "FRZ-12",
      mode: "frozen",
      name: "报告快照排名百分位（20%）与 catalog 同构（17 节点）",
      run: () =>
        withDb((db) => {
          const snap = db
            .prepare(
              `SELECT id, score_rank, total_users
                 FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1`,
            )
            .get() as { id: number; score_rank: number; total_users: number };
          const statsN = (
            db
              .prepare(
                "SELECT COUNT(*) AS n FROM keypoint_stats WHERE snapshot_id = ?",
              )
              .get(snap.id) as { n: number }
          ).n;
          const catN = (
            db
              .prepare("SELECT COUNT(*) AS n FROM keypoint_catalog")
              .get() as { n: number }
          ).n;
          const missingInCat = (
            db
              .prepare(
                `SELECT COUNT(*) AS n FROM keypoint_stats ks
                  WHERE ks.snapshot_id = ?
                    AND NOT EXISTS (
                      SELECT 1 FROM keypoint_catalog kc WHERE kc.keypoint_id = ks.keypoint_id
                    )`,
              )
              .get(snap.id) as { n: number }
          ).n;
          const pct = (snap.score_rank / snap.total_users) * 100;
          const ok =
            near(pct, 20, 1e-9) &&
            statsN === 17 &&
            catN === 17 &&
            missingInCat === 0;
          return {
            ok,
            detail: `rank=${snap.score_rank}/${snap.total_users}=${pct.toFixed(1)}%; stats=${statsN} catalog=${catN} missing=${missingInCat}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-12",
          };
        }),
    },
    {
      id: "FRZ-13",
      mode: "frozen",
      name: "模块下钻分区 + 同模块弱项筛选（n≥10）+ 错题前缀计数",
      run: () =>
        withDb((db) => {
          const detail = getModuleKeypointDetail(db, "政治理论");
          const leaves = getLeafPriority(db);
          const verbalLeaf = leaves.find((r) => r.keypointId === 302);
          const siblings = verbalLeaf ? pickWeakSiblings(leaves, verbalLeaf, 3) : [];
          const wrongByPrefix = countWrongByPrefix(
            getActiveWrongPaths(db),
            "言语理解与表达 > 逻辑填空",
          );
          const ok =
            detail !== null &&
            detail.branches.length === 3 &&
            detail.leaves.length === 2 &&
            detail.unseen.length === 1 &&
            detail.unseen[0]?.name === "未接触政理" &&
            siblings.length === 1 &&
            siblings[0]?.keypointId === 303 &&
            wrongByPrefix === 1 &&
            getModuleKeypointDetail(db, "不存在模块") === null;
          return {
            ok,
            detail:
              `政治 branches=${detail?.branches.length} leaves=${detail?.leaves.length} unseen=${detail?.unseen.length}; ` +
              `siblings=${siblings.map((s) => s.name).join("/")}; prefixWrong=${wrongByPrefix}`,
            repro: "npm run verify -- --mode=frozen --only=FRZ-13",
          };
        }),
    },
  ],
};
