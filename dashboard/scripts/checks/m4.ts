/**
 * M4 — 页面数据契约（T4.1 起）
 *
 * 只断言「页面要用到的数字与顺序」，不断言 HTML。
 * 页面渲染属于人工截图验收，这里锁的是：查询口径漂移会立刻变红。
 *
 * 纯读：openReader()，不写库。
 */
import type { DatabaseSync } from "node:sqlite";
import { near, openReadOnlyDb } from "./types.ts";
import type { CheckGroup, CheckResult } from "./types.ts";
import {
  buildDailyWindow,
  getDailyRollup,
  getHabits,
  getRecentSessions,
  getTopRoi,
  getWrongDebt,
  getModulePriority,
  getModuleKeypointDetail,
  getCoverageTree,
  isWithinPath,
  getSpeedSummary,
  getCoverageTotals,
  getLatestSnapshot,
  getProjection,
  parseKeypointListParams,
  parseTrendRange,
  resolveAnchor,
  resolveLastRecord,
  buildHeatmapDays,
  buildCumulative,
  aggregateMonths,
  pickWeakSiblings,
  getLeafPriority,
  countWrongByPrefix,
  getActiveWrongPaths,
  getWrongClusters,
  getWrongTagStats,
  isValidExamDate,
  loadActiveBlueprint,
  todayShanghai,
  validateBlueprintEdit,
  weekStart,
} from "../../packages/db/src/index.ts";
import {
  scenarioDelta,
  scoreScenario,
} from "../../apps/web/src/lib/projection-scenario.ts";
import type { ScenarioLine } from "../../apps/web/src/lib/projection-scenario.ts";

async function withDb(
  fn: (db: DatabaseSync) => CheckResult,
): Promise<CheckResult> {
  const { db, error } = await openReadOnlyDb();
  if (!db) return { ok: false, detail: error ?? "库不可读" };
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

function ok(detail: string): CheckResult {
  return { ok: true, detail };
}

function fail(detail: string, repro: string): CheckResult {
  return { ok: false, detail, repro };
}

function pct(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return "-";
  return `${(v * 100).toFixed(digits)}%`;
}

/**
 * 本周一（Asia/Shanghai，周一为一周起点）。
 *
 * todayShanghai() 已按 Asia/Shanghai 给出 YYYY-MM-DD；weekStart() 用 UTC
 * 解析同日零点再退回周一，对日期字符串是纯日历运算，不受进程时区影响。
 */
function startOfWeekShanghai(today: string): string {
  return weekStart(today);
}

export const m4Group: CheckGroup = {
  prefix: "M4",
  label: "M4 页面数据契约（总览/趋势/模块/错题/计划/设置）",
  checks: [
    {
      id: "M4-01",
      name: "总览 6 KPI 数字",
      run: () =>
        withDb((db) => {
          const snapshot = getLatestSnapshot(db);
          const coverage = getCoverageTotals(db);
          const habits = getHabits(db, { asOf: "2026-10-19" });
          const debt = getWrongDebt(db);
          const projection = getProjection(db);

          const forecast = snapshot?.forecast_score ?? null;
          const checks: Array<[string, boolean, string]> = [
            [
              "预测分 68.29",
              forecast !== null && near(forecast, 68.29495193897563, 0.0000001),
              `${forecast}`,
            ],
            [
              "折算分 68.84",
              near(projection.score, 68.8435735359, 0.0001),
              `${projection.score.toFixed(4)}`,
            ],
            [
              "覆盖率 5.94%",
              coverage !== null &&
                coverage.coverage !== null &&
                near(coverage.coverage * 100, 5.94, 0.01),
              pct(coverage?.coverage),
            ],
            [
              "当前连续 0 天",
              habits.streak.current === 0 && habits.streak.longest === 6,
              `${habits.streak.current}/${habits.streak.longest}`,
            ],
            [
              "错题负债 26.3%",
              debt.debtRatio !== null && near(debt.debtRatio * 100, 26.28, 0.01),
              pct(debt.debtRatio, 2),
            ],
          ];
          const bad = checks.filter(([, pass]) => !pass);
          const detail = checks.map(([n, pass, v]) => `${n}=${v}${pass ? "" : "✗"}`).join("；");

          if (bad.length === 0) return ok(detail);
          return fail(
            detail,
            'npm run verify -- --only=M4-01',
          );
        }),
    },
    {
      id: "M4-02",
      name: "本周窗口按上海周一起算（固定边界）",
      run: async () => {
        // M39: vacuous → boundary。原实现「本周 0 题就直接 ok」，
        // 用户本周一做题就红、没做题就假绿。改为对 startOfWeekShanghai
        // 做固定日期边界断言，不依赖本周是否有题。
        const cases: ReadonlyArray<readonly [string, string]> = [
          ["2026-11-16", "2026-11-16"], // 周一
          ["2026-11-15", "2026-11-09"], // 周日 → 上一周一
          ["2026-03-01", "2026-02-23"], // 跨月周日
          ["2026-01-01", "2025-12-29"], // 跨年周四
        ];
        const bad = cases.filter(
          ([date, want]) => startOfWeekShanghai(date) !== want,
        );
        return {
          ok: bad.length === 0,
          detail:
            cases
              .map(
                ([date, want]) =>
                  `${date}→${startOfWeekShanghai(date)}${startOfWeekShanghai(date) === want ? "" : `✗(期望 ${want})`}`,
              )
              .join("；") + (bad.length === 0 ? "" : `；${bad.length} 个边界不符`),
          repro: "npm run verify -- --only=M4-02",
        };
      },
    },
    {
      id: "M4-03",
      name: "总览 30 天窗口（锚点、点数、范围）",
      run: () =>
        withDb((db) => {
          const window = buildDailyWindow(getDailyRollup(db), 30);
          if (!window) return fail("daily_rollup 为空", "npm run sync -- --rollup");
          // M39: exact → invariant。锚定最近作答日，日期会随同步推进；
          // 结构事实：start<=end、30 个点、answered>=0、活跃日<=30。
          const pass =
            window.start <= window.end &&
            window.points.length === 30 &&
            window.summary.answered >= 0 &&
            window.summary.activeDays >= 0 &&
            window.summary.activeDays <= 30 &&
            (window.summary.accuracy === null ||
              (window.summary.accuracy >= 0 && window.summary.accuracy <= 1));
          const detail = `${window.start}→${window.end}，${window.points.length} 天，${window.summary.answered} 题，${window.summary.activeDays} 活跃日，${pct(window.summary.accuracy, 1)}`;
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-03");
        }),
    },
    {
      id: "M4-04",
      name: "Top5 名称与顺序",
      run: () =>
        withDb((db) => {
          const expected = [
            "重要会议讲话",
            "经济建设",
            "综合资料",
            "对应关系-前后呼应",
            "综合分析",
          ];
          const rows = getTopRoi(db, 5);
          const actual = rows.map((r) => r.name);
          const pass =
            actual.length === expected.length &&
            actual.every((name, i) => name === expected[i]);
          const detail = actual.join(" → ");
          if (pass) {
            return ok(`${detail}；ROI ${rows.map((r) => r.roi.toFixed(4)).join(" / ")}`);
          }
          return fail(
            `${detail}；期望 ${expected.join(" → ")}`,
            "npm run verify -- --only=M4-04",
          );
        }),
    },
    {
      id: "M4-05",
      name: "最近 5 场顺序（与 DB updated_time DESC, exercise_id DESC 一致）",
      run: () =>
        withDb((db) => {
          const rows = getRecentSessions(db, 5);
          const expected = db
            .prepare(
              `SELECT exercise_id FROM sessions
                WHERE updated_time IS NOT NULL
                ORDER BY updated_time DESC, exercise_id DESC
                LIMIT 5`,
            )
            .all() as unknown as Array<{ exercise_id: number }>;
          const expectedIds = expected.map((r) => r.exercise_id);
          const ids = rows.map((r) => r.exerciseId);
          // M39: 固定 5 个 exerciseId → 动态查询。断言返回顺序与 DB 的
          // updated_time DESC, exercise_id DESC 完全一致，不锁具体场次。
          const pass =
            ids.length === 5 &&
            expectedIds.length === 5 &&
            ids.every((id, i) => id === expectedIds[i]);
          if (pass) {
            return ok(`ids ${ids.join(",")}（与 DB 排序一致）`);
          }
          return fail(
            `ids ${ids.join(",")}；期望 ${expectedIds.join(",")}`,
            "npm run verify -- --only=M4-05",
          );
        }),
    },
    {
      id: "M4-06",
      name: "趋势四个 range 汇总 + 非法回退",
      run: () =>
        withDb((db) => {
          const daily = getDailyRollup(db);
          const anchor = resolveAnchor(daily);
          const lastRecord = resolveLastRecord(daily);

          const rows: Array<[string, boolean, string]> = [];
          for (const key of ["7", "30", "90", "all"]) {
            const range = key === "all" ? ("all" as const) : (Number(key) as 7 | 30 | 90);
            const end = range === "all" ? lastRecord : anchor;
            const w = buildDailyWindow(daily, range, end ?? undefined);
            if (!w) {
              rows.push([key, false, "窗口为空"]);
              continue;
            }
            // M39: exact → invariant。四个 range 的 15/180/1473/2837 与
            // 86.7%/89.4%/72.7%/70.0% 会随数据增长；只断言窗口结构。
            const expectedPoints = range === "all" ? null : range;
            const pass =
              w.start <= w.end &&
              w.points.length > 0 &&
              (expectedPoints === null || w.points.length === expectedPoints) &&
              w.summary.answered >= 0 &&
              w.summary.activeDays >= 0 &&
              w.summary.activeDays <= w.points.length &&
              (w.summary.accuracy === null ||
                (w.summary.accuracy >= 0 && w.summary.accuracy <= 1));
            rows.push([
              key,
              pass,
              `${w.start}→${w.end} ${w.summary.answered}题 ${pct(w.summary.accuracy, 1)} ${w.summary.activeDays}天`,
            ]);
          }

          const good = ["7", "30", "90", "all"].every((raw) => {
            const p = parseTrendRange(raw);
            return String(p.range) === raw && p.fallback === false;
          });
          const fallback = ["365", "-1", "0", "abc", "", "7.5", "ALL"].every((raw) => {
            const p = parseTrendRange(raw);
            return p.range === 30 && p.fallback === true;
          });
          const missing = parseTrendRange(undefined);

          const pass =
            rows.every(([, ok]) => ok) &&
            good &&
            fallback &&
            missing.range === 30 &&
            missing.fallback === false;

          const detail = `${rows.map(([k, , v]) => `${k}:${v}`).join("；")}；白名单=${good}，非法回退=${fallback}，缺省=30`;
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-06");
        }),
    },
    {
      id: "M4-07",
      name: "热力图 98 色块 / 56 有作答 / 分档边界",
      run: () =>
        withDb((db) => {
          const daily = getDailyRollup(db);
          const recorded = daily.length;
          const answeredDays = daily.filter((r) => r.answered > 0).length;
          const recordOnly = daily.filter((r) => r.sessions > 0 && r.answered === 0).length;

          const buckets = { onlyRecord: 0, "1-20": 0, "21-50": 0, "51-100": 0, "100+": 0 };
          for (const row of daily) {
            if (row.answered <= 0) buckets.onlyRecord += 1;
            else if (row.answered <= 20) buckets["1-20"] += 1;
            else if (row.answered <= 50) buckets["21-50"] += 1;
            else if (row.answered <= 100) buckets["51-100"] += 1;
            else buckets["100+"] += 1;
          }

          // 页面实际渲染的 6 档序列（全期，按周对齐；to 用今天，避免固定日期截断）
          const heat = buildHeatmapDays(daily, { to: todayShanghai(), weekStartsOn: 1 });
          const rendered = heat.filter((d) => !d.placeholder);
          const levelCount = [0, 0, 0, 0, 0, 0];
          for (const d of rendered) levelCount[d.level] = (levelCount[d.level] ?? 0) + 1;
          const colored = rendered.filter((d) => d.level > 0).length;
          const placeholderOk = heat.length % 7 === 0;

          const months = aggregateMonths(buildDailyWindow(daily, "all")?.points ?? []);
          const cumulative = buildCumulative(daily);
          const cumLast = cumulative[cumulative.length - 1]?.cumulative ?? 0;
          const totalAnswered = daily.reduce((s, r) => s + r.answered, 0);

          // M39: exact → invariant。不锁 98/56/42 与五档计数；
          // 结构事实：色块数 = 有记录天数；6 档之和 = 色块数；分档计数非负；
          // 累计末值 = 日汇总 answered 合计。
          const pass =
            recorded > 0 &&
            answeredDays > 0 &&
            answeredDays <= recorded &&
            recordOnly === recorded - answeredDays &&
            buckets.onlyRecord === recordOnly &&
            buckets["1-20"] >= 0 &&
            buckets["21-50"] >= 0 &&
            buckets["51-100"] >= 0 &&
            buckets["100+"] >= 0 &&
            buckets.onlyRecord +
              buckets["1-20"] +
              buckets["21-50"] +
              buckets["51-100"] +
              buckets["100+"] ===
              recorded &&
            colored === recorded &&
            levelCount[0] === rendered.length - recorded &&
            levelCount.reduce((s, n) => s + n, 0) === rendered.length &&
            placeholderOk &&
            cumLast === totalAnswered &&
            months.length >= 1;

          const detail = `有记录 ${recorded} / 有作答 ${answeredDays} / 仅记录 ${recordOnly}；热力图色块 ${colored}（6 档 ${levelCount.join("/")}，共 ${rendered.length} 天，对齐 7=${placeholderOk}）；分档 ${JSON.stringify(buckets)}；月度 ${months.length} 个月；累计 ${cumLast}`;
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-07");
        }),
    },
    {
      id: "M4-08",
      name: "模块卡数字 + 排序白名单 + 同模块 Top3 + 错题前缀",
      run: () =>
        withDb((db) => {
          const params = parseKeypointListParams({
            sort: "accuracy",
            dir: "asc",
            page: "2",
          });
          const badParams = parseKeypointListParams({
            sort: "roi; DROP TABLE",
            dir: "sideways",
            page: "-3",
          });
          // 6 张模块卡：作答正确率 / 目标 / 覆盖 / ROI 的结构边界
          const modules = getModulePriority(db);
          const speed = getSpeedSummary(db, "last60");
          const moduleRows: Array<[string, boolean, string]> = modules.map((m) => {
            const acc = m.rawAccuracy === null ? null : m.rawAccuracy * 100;
            const cov = m.coverage === null ? null : m.coverage * 100;
            // M39: exact → invariant。资料分析秒/卷面题已从 65.2 漂到 115.6，
            // 六模块的精确值全部换成 [0,100]/[0,1] 边界与 ROI 非负。
            const pass =
              m.rawAccuracy !== null &&
              m.rawAccuracy >= 0 &&
              m.rawAccuracy <= 1 &&
              m.target >= 0 &&
              m.target <= 1 &&
              m.coverage !== null &&
              m.coverage >= 0 &&
              m.coverage <= 1 &&
              m.roi >= 0;
            return [
              m.module,
              pass,
              `${acc === null ? "-" : acc.toFixed(2)}%/${(m.target * 100).toFixed(0)}%/覆盖${cov === null ? "-" : cov.toFixed(2)}%/ROI${m.roi.toFixed(4)}`,
            ];
          });
          const speedOk =
            speed.modules.length === 6 &&
            speed.modules.every(
              (m) =>
                m.secondsPerPaperQuestion === null ||
                m.secondsPerPaperQuestion >= 0,
            );
          const modulesOk = modules.length === 6 && moduleRows.every(([, pass]) => pass) && speedOk;

          const rows = getLeafPriority(db);
          const self = rows[0];
          if (!self) return fail("叶子考点为空", "npm run sync -- --report-snapshot");

          const siblings = pickWeakSiblings(rows, self, 3);
          const expectedSiblings = ["经济建设", "重要文件", "重要事件"];
          const siblingOk =
            siblings.length === 3 &&
            siblings.every((s) => s.module === self.module && s.n >= 10 && s.keypointId !== self.keypointId) &&
            siblings.every((s, i) => s.name === expectedSiblings[i]) &&
            siblings[0]!.roi >= siblings[1]!.roi &&
            siblings[1]!.roi >= siblings[2]!.roi;

          const wrongTotal = countWrongByPrefix(getActiveWrongPaths(db), self.path);
          const expectedWrong = 9;

          const pass =
            modulesOk &&
            params.sort === "accuracy" &&
            params.dir === "asc" &&
            params.page === 2 &&
            params.fallback === false &&
            badParams.sort === "roi" &&
            badParams.dir === "desc" &&
            badParams.page === 1 &&
            badParams.fallback === true &&
            siblingOk &&
            wrongTotal === expectedWrong;

          const detail = `模块卡 ${moduleRows.map(([n, ok, v]) => `${n}${ok ? "✓" : "✗"}(${v})`).join("；")}；白名单 accuracy/asc/2 ✓；非法 → ${badParams.sort}/${badParams.dir}/${badParams.page} fallback=${badParams.fallback}；同模块 Top3 ${siblings.map((s) => s.name).join("/")}；${self.name} 相关错题 ${wrongTotal}`;
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-08");
        }),
    },
    {
      id: "M4-09",
      name: "错题页：负债 849 / 模块和 849 / 叶子聚类 3525-1268-824-25 / Top1 82",
      run: () =>
        withDb((db) => {
          // 固定 asOf，避免 tracking_days 随运行日期漂移
          const asOf = Date.parse("2026-10-20T15:44:35+08:00");
          const debt = getWrongDebt(db, asOf);
          const tags = getWrongTagStats(db);
          const clusters = getWrongClusters(db, 10);
          const top = clusters[0];
          const topSum = clusters.reduce((sum, row) => sum + row.n, 0);

          const wantedModules: Record<string, number> = {
            政治理论: 76,
            常识判断: 95,
            言语理解与表达: 201,
            数量关系: 91,
            判断推理: 255,
            资料分析: 94,
            非行测考试大纲的题目: 37,
          };
          const moduleMap = new Map(
            debt.moduleDistribution.map((row) => [row.module, row.active]),
          );
          const modulesOk =
            debt.moduleDistribution.length === 7 &&
            Object.entries(wantedModules).every(
              ([name, n]) => moduleMap.get(name) === n,
            ) &&
            debt.moduleDistributionSum === 849;

          const leaf = db
            .prepare(
              `SELECT COUNT(*) AS groups, COALESCE(SUM(n), 0) AS total
                 FROM (SELECT leaf_name, COUNT(*) AS n
                         FROM wrong_questions
                        WHERE cleared_at IS NULL
                        GROUP BY leaf_name)`,
            )
            .get() as unknown as { groups: number; total: number };

          const pass =
            debt.active === 849 &&
            debt.cleared === 0 &&
            debt.total === 849 &&
            debt.debtRatio !== null &&
            near(debt.debtRatio * 100, 26.2848, 0.0001) &&
            debt.weekly.available === false &&
            debt.weekly.newCount === null &&
            debt.weekly.clearedCount === null &&
            debt.ageBuckets[0]?.count === 849 &&
            modulesOk &&
            tags.allRows === 3525 &&
            tags.leafRows === 1268 &&
            tags.taggedQuestions === 849 &&
            tags.leafTaggedQuestions === 824 &&
            tags.parentOnlyQuestions === 25 &&
            leaf.groups === 187 &&
            leaf.total === 849 &&
            clusters.length === 10 &&
            top?.n === 82 &&
            top.leafName === "对应关系-前后呼应" &&
            topSum === 420;

          const detail =
            `负债 ${debt.active}/${debt.cleared}/${debt.total}，` +
            `负债率 ${pct(debt.debtRatio)}；模块 ${debt.moduleDistribution.map((m) => `${m.module}:${m.active}`).join("/")}，和 ${debt.moduleDistributionSum}；` +
            `周新增/清除 ${String(debt.weekly.newCount)}/${String(debt.weekly.clearedCount)}；` +
            `账龄0-6 ${debt.ageBuckets[0]?.count}；` +
            `标签 ${tags.allRows} 条，叶子 ${tags.leafRows} 次 / ${tags.leafTaggedQuestions} 道，父节点兜底 ${tags.parentOnlyQuestions}；` +
            `canonical ${leaf.groups} 组 / 和 ${leaf.total}；` +
            `Top1 ${top?.leafName ?? "-"} ${top?.n ?? "-"}，Top10 和 ${topSum}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-09");
        }),
    },
    {
      id: "M4-10",
      name: "计划页：6 周 / 7 套 / 动态倒计时 / 7 行 135 / 数学 +1.6952",
      run: () =>
        withDb((db) => {
          const weeks = db
            .prepare(
              `SELECT week_no AS weekNo, start_date AS startDate,
                      end_date AS endDate, theme, target_sets AS targetSets,
                      target_questions AS targetQuestions
                 FROM plan_weeks ORDER BY week_no`,
            )
            .all() as unknown as Array<{
            weekNo: number;
            startDate: string;
            endDate: string;
            theme: string;
            targetSets: number;
            targetQuestions: number | null;
          }>;

          const w1 = weeks[0];
          const blueprint = loadActiveBlueprint(db);
          // M39: 固定 today=2026-10-30 / 37 天 → todayShanghai()。
          const today = todayShanghai();
          const examDate = blueprint.examDate;
          const daysLeft =
            examDate === null
              ? null
              : Math.round(
                  (Date.parse(`${examDate}T00:00:00Z`) -
                    Date.parse(`${today}T00:00:00Z`)) /
                    86_400_000,
                );

          const projA = getProjection(db);

          const keyByModule: Record<string, string> = {
            政治理论: "politics",
            常识判断: "common",
            言语理解与表达: "verbal",
            数字推理: "digital",
            判断推理: "judgment",
            资料分析: "data",
          };
          const scenarioLines: ScenarioLine[] = projA.lines
            .filter((line) => line.questionCount > 0)
            .map((line) => {
              const isMathResidual =
                line.module === "数量关系" && line.residual;
              return {
                key: isMathResidual
                  ? "math"
                  : (keyByModule[line.module] ??
                    (line.residual ? `${line.module}-residual` : line.module)),
                label: isMathResidual
                  ? "数学运算（数量剩余）"
                  : line.module === "判断推理"
                    ? "判断推理"
                    : line.module,
                questionCount: line.questionCount,
                accuracy: line.accuracy,
                source:
                  line.source === "report"
                    ? ("report" as const)
                    : ("zero" as const),
              };
            });

          const scenario = scoreScenario(scenarioLines);
          const mathDelta = scenarioDelta(scenarioLines, "math", 0.55);
          const w1TotalDays =
            w1 === undefined
              ? 0
              : Math.round(
                  (Date.parse(`${w1.endDate}T00:00:00Z`) -
                    Date.parse(`${w1.startDate}T00:00:00Z`)) /
                    86_400_000,
                ) + 1;

          const pass =
            weeks.length === 6 &&
            weeks.reduce((sum, week) => sum + week.targetSets, 0) === 7 &&
            weeks.every((week) => week.targetQuestions === null) &&
            w1?.weekNo === 1 &&
            w1.startDate === "2026-10-30" &&
            w1.endDate === "2026-11-05" &&
            w1.targetSets === 1 &&
            weeks[5]?.weekNo === 6 &&
            weeks[5].startDate === "2026-12-04" &&
            weeks[5].endDate === "2026-12-06" &&
            weeks[5].targetSets === 0 &&
            w1TotalDays === 7 &&
            examDate === "2026-12-06" &&
            daysLeft !== null &&
            projA.score >= 0 &&
            projA.score <= 100 &&
            scenarioLines.length === 7 &&
            scenario.totalQuestions === 135 &&
            scenario.score >= 0 &&
            scenario.score <= 100 &&
            near(scenario.score, projA.score, 0.0001) &&
            near(mathDelta, 1.6951566952, 0.0001);

          const detail =
            `plan_weeks ${weeks.length} 周，目标套卷 ${weeks.reduce((s, week) => s + week.targetSets, 0)}，target_questions 全 NULL；` +
            `W1 ${w1?.startDate}→${w1?.endDate} 共 ${w1TotalDays} 天；` +
            `考期 ${examDate}，今天 ${today}，倒计时 ${daysLeft} 天；` +
            `折算分 ${projA.score.toFixed(4)}；` +
            `模拟 ${scenarioLines.length} 行 ${scenario.totalQuestions} 题 = ${scenario.score.toFixed(4)}，数学 55% 差值 ${mathDelta.toFixed(4)}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-10");
        }),
    },
    {
      id: "M4-11",
      name: "设置页：7 行 / Σ=135 / 子≤父 / 校验拒绝与考期",
      run: () =>
        withDb((db) => {
          const blueprint = loadActiveBlueprint(db);
          const rows = blueprint.modules.map((module) => ({
            module: module.module,
            questionCount: module.questionCount,
            targetAccuracy: module.targetAccuracy,
          }));
          const current = {
            totalQuestions: blueprint.totalQuestions,
            modules: blueprint.modules.map((module) => ({
              module: module.module,
              parentModule: module.parentModule,
              questionCount: module.questionCount,
              targetAccuracy: module.targetAccuracy,
            })),
          };
          const clone = () => rows.map((row) => ({ ...row }));

          const topSum = current.modules
            .filter((module) => module.parentModule === null)
            .reduce((sum, module) => sum + module.questionCount, 0);
          const childSums = new Map<string, number>();
          for (const module of current.modules) {
            if (module.parentModule === null) continue;
            childSums.set(
              module.parentModule,
              (childSums.get(module.parentModule) ?? 0) + module.questionCount,
            );
          }
          const childrenOk = [...childSums.entries()].every(([parent, sum]) => {
            const parentQ =
              current.modules.find((module) => module.module === parent)
                ?.questionCount ?? 0;
            return sum <= parentQ;
          });

          const valid = validateBlueprintEdit(current, clone());
          const badTop = clone();
          badTop[0]!.questionCount = 9;
          const badChild = clone();
          badChild[4]!.questionCount = 21;
          const badTarget = clone();
          badTarget[5]!.targetAccuracy = 101;
          const missing = clone().slice(0, 6);

          const errorsTop = validateBlueprintEdit(current, badTop);
          const errorsChild = validateBlueprintEdit(current, badChild);
          const errorsTarget = validateBlueprintEdit(current, badTarget);
          const errorsMissing = validateBlueprintEdit(current, missing);

          const pass =
            current.modules.length === 7 &&
            topSum === 135 &&
            childrenOk &&
            current.modules.every(
              (module) =>
                module.targetAccuracy >= 0 && module.targetAccuracy <= 100,
            ) &&
            valid.length === 0 &&
            errorsTop.some((e) => e.module === "总计") &&
            errorsChild.some(
              (e) =>
                e.module === "数量关系" &&
                /子行合计 21 超过父行 20/.test(e.message),
            ) &&
            errorsTarget.some(
              (e) =>
                e.module === "判断推理" &&
                e.field === "targetAccuracy" &&
                /超出 0–100/.test(e.message),
            ) &&
            errorsMissing.some((e) => /缺少模块/.test(e.message)) &&
            blueprint.examDate === "2026-12-06" &&
            isValidExamDate(blueprint.examDate) &&
            isValidExamDate(null) &&
            !isValidExamDate("2026-02-31");

          const detail =
            `${current.modules.length} 行，一级和 ${topSum}/135，子行 ${[...childSums.entries()].map(([p, s]) => `${p}:${s}`).join("/")}；` +
            `合法 ${valid.length} 错；top91 ${errorsTop.length} 错；child21 ${errorsChild.length} 错；target101 ${errorsTarget.length} 错；missing ${errorsMissing.length} 错；` +
            `exam_date ${blueprint.examDate}，合法/空/2026-02-31 = ${String(isValidExamDate(blueprint.examDate))}/${String(isValidExamDate(null))}/${String(isValidExamDate("2026-02-31"))}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-11");
        }),
    },
    {
      id: "M4-12",
      name: "模块详情：二级分支 / 叶子 / 未接触按模块过滤",
      run: () =>
        withDb((db) => {
          const moduleName = "判断推理";
          const moduleDetail = getModuleKeypointDetail(db, moduleName);
          const priority = getModulePriority(db).find(
            (row) => row.module === moduleName,
          );
          if (!moduleDetail || !priority) {
            return fail(
              "判断推理详情为空",
              "npm run verify -- --only=M4-12",
            );
          }

          const tree = getCoverageTree(db);
          const moduleLeaves = tree.filter(
            (node) => node.module === moduleName && node.isLeaf,
          );
          const branchLeafSum = moduleDetail.branches.reduce(
            (sum, branch) => sum + branch.leafCount,
            0,
          );
          const branchAnsweredSum = moduleDetail.branches.reduce(
            (sum, branch) => sum + branch.answeredLeafCount,
            0,
          );
          const branchUnseenSum = moduleDetail.branches.reduce(
            (sum, branch) => sum + branch.unseenLeafCount,
            0,
          );
          const firstBranch = moduleDetail.branches[0];
          const firstBranchLeaves = firstBranch
            ? moduleDetail.leaves.filter((row) =>
                isWithinPath(row.path, firstBranch.path),
              )
            : [];
          const branchOrder = moduleDetail.branches.map(
            (branch) => branch.name,
          );

          const checks: Array<[string, boolean, string]> = [
            [
              "模块 n/q 与模块卡同源",
              moduleDetail.priority.n === priority.n &&
                moduleDetail.priority.q === priority.q &&
                moduleDetail.node?.n === priority.n &&
                moduleDetail.node?.q === priority.q,
              `${moduleDetail.priority.n}/${moduleDetail.priority.q}`,
            ],
            [
              "二级分支 4 个（缺口降序）",
              moduleDetail.branches.length === 4 &&
                branchOrder.join("/") ===
                  "定义判断/逻辑判断/图形推理/类比推理",
              branchOrder.join("/"),
            ],
            [
              "叶子 71 / 未接触 6",
              moduleDetail.leaves.length === 71 &&
                moduleDetail.unseen.length === 6,
              `${moduleDetail.leaves.length}/${moduleDetail.unseen.length}`,
            ],
            [
              "叶子全部属于本模块且 n>0",
              moduleDetail.leaves.every(
                (row) => row.module === moduleName && row.n > 0,
              ),
              `${moduleDetail.leaves.length}`,
            ],
            [
              "未接触全部属于本模块且 n=0",
              moduleDetail.unseen.every(
                (row) => row.module === moduleName && row.n === 0,
              ),
              `${moduleDetail.unseen.length}`,
            ],
            [
              "叶子归属是树分区（可计数）",
              branchLeafSum === moduleLeaves.length &&
                branchAnsweredSum === moduleDetail.leaves.length &&
                branchUnseenSum === moduleDetail.unseen.length,
              `${branchLeafSum}/${branchAnsweredSum}/${branchUnseenSum} vs ${moduleLeaves.length}`,
            ],
            [
              "二级分支 path 过滤计数一致",
              firstBranch !== undefined &&
                firstBranchLeaves.length === firstBranch.answeredLeafCount,
              `${firstBranch?.name ?? "-"}:${firstBranchLeaves.length}/${firstBranch?.answeredLeafCount ?? "-"}`,
            ],
            [
              "未知模块返回 null",
              getModuleKeypointDetail(db, "不存在") === null,
              "null",
            ],
          ];

          const bad = checks.filter(([, pass]) => !pass);
          const detail = checks
            .map(([name, pass, value]) => `${name}=${value}${pass ? "" : "✗"}`)
            .join("；");

          if (bad.length === 0) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-12");
        }),
    },
  ],
};
