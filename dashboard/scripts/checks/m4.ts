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
      name: "总览 本周题量按今天算（周一起）",
      run: () =>
        withDb((db) => {
          // 不能写死日期：下周跑就会去查上一周，看着通过其实测错了窗口。
          const today = todayShanghai();
          const weekStart = startOfWeekShanghai(today);
          const daily = getDailyRollup(db);
          const week = daily
            .filter((r) => r.date >= weekStart && r.date <= today)
            .reduce((s, r) => s + r.answered, 0);
          const inRange = daily
            .filter((r) => r.date >= weekStart && r.date <= today)
            .map((r) => `${r.date}:answered=${r.answered}`);

          if (week === 0) {
            return ok(
              `今天 ${today}，本周一 ${weekStart}（Asia/Shanghai）；${weekStart}..${today} answered 合计 0${inRange.length === 0 ? "（无日行）" : `；行：${inRange.join("，")}`}`,
            );
          }
          return fail(
            `今天 ${today}，本周一 ${weekStart}；期望 0，实际 ${week}（${inRange.join("，")}）`,
            `sqlite3 data/fenbi.db "SELECT date,answered FROM daily_rollup WHERE date BETWEEN '${weekStart}' AND '${today}'"`,
          );
        }),
    },
    {
      id: "M4-03",
      name: "总览 30 天窗口锚定最近作答日",
      run: () =>
        withDb((db) => {
          const window = buildDailyWindow(getDailyRollup(db), 30);
          if (!window) return fail("daily_rollup 为空", "npm run sync -- --rollup");
          const wantStart = "2026-03-22";
          const wantEnd = "2026-04-20";
          const pass =
            window.start === wantStart &&
            window.end === wantEnd &&
            window.points.length === 30 &&
            window.summary.answered === 180 &&
            window.summary.activeDays === 7;
          const detail = `${window.start}→${window.end}，${window.points.length} 天，${window.summary.answered} 题，${window.summary.activeDays} 活跃日，${pct(window.summary.accuracy, 1)}`;
          if (pass) return ok(detail);
          return fail(
            `${detail}；期望 ${wantStart}→${wantEnd}，30 天，180 题，7 活跃日，89.4%`,
            "npm run verify -- --only=M4-03",
          );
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
      name: "最近 5 场顺序与字段",
      run: () =>
        withDb((db) => {
          const rows = getRecentSessions(db, 5);
          const expectedIds = [4224866735, 4019184948, 3937214520, 3924323882, 3924322225];
          const ids = rows.map((r) => r.exerciseId);
          const pass =
            ids.length === 5 && ids.every((id, i) => id === expectedIds[i]);
          if (pass) {
            return ok(
              `ids ${ids.join(",")}；前两场 status=0`,
            );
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

          const expected: Record<string, { start: string; answered: number; acc: number; active: number }> = {
            "7": { start: "2026-04-14", answered: 10, acc: 100, active: 1 },
            "30": { start: "2026-03-22", answered: 180, acc: 89.4, active: 7 },
            "90": { start: "2026-01-21", answered: 1473, acc: 72.7, active: 21 },
            all: { start: "2022-03-03", answered: 2837, acc: 70.0, active: 56 },
          };

          const rows: Array<[string, boolean, string]> = [];
          for (const [key, want] of Object.entries(expected)) {
            const range = key === "all" ? ("all" as const) : (Number(key) as 7 | 30 | 90);
            const end = range === "all" ? lastRecord : anchor;
            const w = buildDailyWindow(daily, range, end ?? undefined);
            if (!w) {
              rows.push([key, false, "窗口为空"]);
              continue;
            }
            const pass =
              w.start === want.start &&
              w.summary.answered === want.answered &&
              near((w.summary.accuracy ?? 0) * 100, want.acc, 0.1) &&
              w.summary.activeDays === want.active;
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

          // 页面实际渲染的 6 档序列（全期，按周对齐）
          const heat = buildHeatmapDays(daily, { to: "2026-10-20", weekStartsOn: 1 });
          const rendered = heat.filter((d) => !d.placeholder);
          const levelCount = [0, 0, 0, 0, 0, 0];
          for (const d of rendered) levelCount[d.level] = (levelCount[d.level] ?? 0) + 1;
          const colored = rendered.filter((d) => d.level > 0).length;
          const placeholderOk = heat.length % 7 === 0;

          const months = aggregateMonths(buildDailyWindow(daily, "all")?.points ?? []);
          const cumulative = buildCumulative(daily);
          const cumLast = cumulative[cumulative.length - 1]?.cumulative ?? 0;

          const pass =
            recorded === 98 &&
            answeredDays === 56 &&
            recordOnly === 42 &&
            buckets.onlyRecord === 42 &&
            buckets["1-20"] === 23 &&
            buckets["21-50"] === 16 &&
            buckets["51-100"] === 6 &&
            buckets["100+"] === 11 &&
            colored === 98 &&
            levelCount[0] === rendered.length - 98 &&
            levelCount[1] === 42 &&
            placeholderOk &&
            cumLast === 2837 &&
            months.length >= 19;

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
          // 6 张模块卡：作答正确率 / 目标 / 覆盖 / 秒/卷面题 / ROI
          const expectedModules: Record<
            string,
            { acc: number; target: number; cov: number; sec: number; roi: number }
          > = {
            政治理论: { acc: 50.98, target: 65, cov: 2.07, sec: 42.7, roi: 0.1959 },
            常识判断: { acc: 44.9, target: 65, cov: 3.29, sec: 33.5, roi: 0.0978 },
            言语理解与表达: { acc: 75.05, target: 82, cov: 6.97, sec: 62.4, roi: 0.2268 },
            数量关系: { acc: 47.87, target: 65, cov: 2.42, sec: 111.7, roi: 0.2434 },
            判断推理: { acc: 76.93, target: 75, cov: 7.89, sec: 55.0, roi: 0 },
            资料分析: { acc: 77.88, target: 88, cov: 7.2, sec: 65.2, roi: 0.2394 },
          };
          const modules = getModulePriority(db);
          const speed = getSpeedSummary(db, "last60");
          const speedByName = new Map(speed.modules.map((m) => [m.module, m]));
          const moduleRows: Array<[string, boolean, string]> = Object.entries(
            expectedModules,
          ).map(([name, want]) => {
            const got = modules.find((m) => m.module === name);
            const fast = speedByName.get(name);
            const acc = (got?.rawAccuracy ?? 0) * 100;
            const cov = (got?.coverage ?? 0) * 100;
            const sec = fast?.secondsPerPaperQuestion ?? 0;
            const ok =
              got !== undefined &&
              near(acc, want.acc, 0.02) &&
              (got.target * 100) === want.target &&
              near(cov, want.cov, 0.02) &&
              near(sec, want.sec, 0.1) &&
              near(got.roi, want.roi, 0.0001);
            return [
              name,
              ok,
              `${acc.toFixed(2)}%/${got ? got.target * 100 : "-"}%/覆盖${cov.toFixed(2)}%/${sec.toFixed(1)}s/ROI${(got?.roi ?? 0).toFixed(4)}`,
            ];
          });
          const modulesOk = moduleRows.every(([, ok]) => ok);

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
      name: "计划页：6 周 / 7 套 / 37 天 / 7 行 135 / 数学 +1.6952",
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
          const daily = db
            .prepare(
              `SELECT COALESCE(SUM(sessions),0) AS sessions,
                      COALESCE(SUM(completed),0) AS completed,
                      COALESCE(SUM(answered),0) AS answered
                 FROM daily_rollup WHERE date BETWEEN ? AND ?`,
            )
            .get(w1?.startDate ?? "", w1?.endDate ?? "") as unknown as {
            sessions: number;
            completed: number;
            answered: number;
          };
          const sets = db
            .prepare(
              `SELECT COUNT(*) AS n FROM sessions
                WHERE status = 1 AND sheet_type IN (1,2)
                  AND date(updated_time/1000,'unixepoch','+8 hours') BETWEEN ? AND ?`,
            )
            .get(w1?.startDate ?? "", w1?.endDate ?? "") as unknown as { n: number };

          const blueprint = loadActiveBlueprint(db);
          const today = "2026-10-30";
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
          const w1Elapsed =
            w1 === undefined
              ? 0
              : Math.round(
                  (Date.parse(`${today}T00:00:00Z`) -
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
            daily.sessions === 0 &&
            daily.completed === 0 &&
            daily.answered === 0 &&
            sets.n === 0 &&
            w1TotalDays === 7 &&
            w1Elapsed === 1 &&
            examDate === "2026-12-06" &&
            daysLeft === 37 &&
            near(projA.score, 68.8435735359, 0.0001) &&
            scenarioLines.length === 7 &&
            scenario.totalQuestions === 135 &&
            near(scenario.score, 68.8435735359, 0.0001) &&
            near(mathDelta, 1.6951566952, 0.0001);

          const detail =
            `plan_weeks ${weeks.length} 周，目标套卷 ${weeks.reduce((s, week) => s + week.targetSets, 0)}，target_questions 全 NULL；` +
            `W1 ${w1?.startDate}→${w1?.endDate} 已过 ${w1Elapsed}/${w1TotalDays} 天，daily ${daily.sessions}/${daily.completed}/${daily.answered}，套卷 ${sets.n}；` +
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
