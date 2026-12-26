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
      name: "总览 6 KPI 范围与口径不变量",
      run: () =>
        withDb((db) => {
          const snapshot = getLatestSnapshot(db);
          const coverage = getCoverageTotals(db);
          const habits = getHabits(db, { asOf: todayShanghai() });
          const debt = getWrongDebt(db);
          const projection = getProjection(db);

          const forecast = snapshot?.forecast_score ?? null;
          const checks: Array<[string, boolean, string]> = [
            [
              "预测分 [0,100]",
              forecast !== null && forecast >= 0 && forecast <= 100,
              `${forecast?.toFixed(2) ?? "-"}`,
            ],
            [
              "折算分 [0,100]",
              projection.score >= 0 && projection.score <= 100,
              `${projection.score.toFixed(4)}`,
            ],
            [
              "覆盖率 (0,100%]",
              coverage !== null &&
                coverage.coverage !== null &&
                coverage.coverage > 0 &&
                coverage.coverage <= 1,
              pct(coverage?.coverage),
            ],
            [
              "连续日 0<=cur<=longest",
              habits.streak.current >= 0 &&
                habits.streak.longest >= habits.streak.current,
              `${habits.streak.current}/${habits.streak.longest}`,
            ],
            [
              "错题负债 >=0",
              debt.debtRatio !== null && debt.debtRatio >= 0,
              pct(debt.debtRatio, 2),
            ],
          ];
          const bad = checks.filter(([, pass]) => !pass);
          const detail = checks.map(([n, pass, v]) => `${n}=${v}${pass ? "" : "✗"}`).join("；");

          if (bad.length === 0) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-01");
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
      name: "Top5 排序单调非增且与全表一致",
      run: () =>
        withDb((db) => {
          const rows = getTopRoi(db, 5);
          const all = getLeafPriority(db).slice(0, 5);
          const pass =
            rows.length === 5 &&
            rows.every(
              (r, i) =>
                r.keypointId === all[i]?.keypointId &&
                r.n > 0 &&
                r.roi >= 0 &&
                (i === 0 || rows[i - 1]!.roi >= r.roi),
            );
          const detail = rows.map((r) => `${r.name}(${r.roi.toFixed(4)})`).join(" → ");
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-04");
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
      name: "热力图色块守恒 / 分档边界 / 累计单调",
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
          const siblingOk =
            siblings.length <= 3 &&
            siblings.every(
              (s, i) =>
                s.module === self.module &&
                s.n >= 10 &&
                s.keypointId !== self.keypointId &&
                (i === 0 || siblings[i - 1]!.roi >= s.roi),
            );

          const activePaths = getActiveWrongPaths(db);
          const wrongTotal = countWrongByPrefix(activePaths, self.path);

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
            wrongTotal >= 0 &&
            wrongTotal <= activePaths.length;

          const detail = `模块卡 ${moduleRows.map(([n, ok, v]) => `${n}${ok ? "✓" : "✗"}(${v})`).join("；")}；白名单 accuracy/asc/2 ✓；非法 → ${badParams.sort}/${badParams.dir}/${badParams.page} fallback=${badParams.fallback}；同模块 Top3 ${siblings.map((s) => s.name).join("/")}；${self.name} 相关错题 ${wrongTotal}`;
          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-08");
        }),
    },
    {
      id: "M4-09",
      name: "错题页：负债守恒 / 多标签统计自洽 / Top10 聚类降序",
      run: () =>
        withDb((db) => {
          const debt = getWrongDebt(db, Date.now());
          const tags = getWrongTagStats(db);
          const clusters = getWrongClusters(db, 10);
          const top = clusters[0];
          const topSum = clusters.reduce((sum, row) => sum + row.n, 0);

          const leaf = db
            .prepare(
              `SELECT COUNT(*) AS groups, COALESCE(SUM(n), 0) AS total
                 FROM (SELECT leaf_name, COUNT(*) AS n
                         FROM wrong_questions
                        WHERE cleared_at IS NULL
                        GROUP BY leaf_name)`,
            )
            .get() as unknown as { groups: number; total: number };

          const clustersOrdered = clusters.every(
            (c, i) => c.n > 0 && (i === 0 || clusters[i - 1]!.n >= c.n),
          );
          const bucketSum = debt.ageBuckets.reduce((s, b) => s + b.count, 0);

          const pass =
            debt.active + debt.cleared === debt.total &&
            debt.moduleDistributionSum === debt.active &&
            debt.debtRatio !== null &&
            debt.reportAnswerCount !== null &&
            near(debt.debtRatio, debt.active / debt.reportAnswerCount, 1e-12) &&
            bucketSum === debt.active &&
            tags.allRows >= tags.leafRows &&
            tags.leafRows >= 0 &&
            tags.leafTaggedQuestions + tags.parentOnlyQuestions === tags.taggedQuestions &&
            tags.taggedQuestions <= debt.active &&
            leaf.total === debt.active &&
            clusters.length <= 10 &&
            clustersOrdered;

          const detail =
            `负债 ${debt.active}/${debt.cleared}/${debt.total}，` +
            `负债率 ${pct(debt.debtRatio)}；模块和 ${debt.moduleDistributionSum}；` +
            `标签 ${tags.allRows}/${tags.leafRows}，叶子覆盖 ${tags.leafTaggedQuestions} + 父兜底 ${tags.parentOnlyQuestions} = ${tags.taggedQuestions}；` +
            `canonical ${leaf.groups} 组 / 和 ${leaf.total}；` +
            `Top1 ${top?.leafName ?? "-"} ${top?.n ?? "-"}，Top${clusters.length} 和 ${topSum}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-09");
        }),
    },
    {
      id: "M4-10",
      name: "计划页：周计划单调 / 折算分与情景模拟公式对齐",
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

          const blueprint = loadActiveBlueprint(db);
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
          const scenarioLines: ScenarioLine[] = projA.lines
            .filter((line) => line.questionCount > 0)
            .map((line) => ({
              key: line.residual ? `${line.module}-residual` : line.module,
              label: line.module,
              questionCount: line.questionCount,
              accuracy: line.accuracy,
              source: line.source === "report" ? ("report" as const) : ("zero" as const),
            }));

          const scenario = scoreScenario(scenarioLines);
          const targetLine =
            scenarioLines.find((l) => l.key.startsWith("数量关系")) ??
            scenarioLines[0];
          const mathDelta = targetLine
            ? scenarioDelta(scenarioLines, targetLine.key, 0.55)
            : 0;
          const expectedDelta = targetLine
            ? ((0.55 - targetLine.accuracy) * targetLine.questionCount) /
              scenario.totalQuestions *
              100
            : 0;

          const weeksOk =
            weeks.length > 0 &&
            weeks.every(
              (w, i) =>
                w.startDate <= w.endDate &&
                w.targetSets >= 0 &&
                (i === 0 || weeks[i - 1]!.weekNo < w.weekNo),
            );

          const pass =
            weeksOk &&
            projA.score >= 0 &&
            projA.score <= 100 &&
            scenario.totalQuestions === projA.totalQuestions &&
            scenario.score >= 0 &&
            scenario.score <= 100 &&
            near(scenario.score, projA.score, 0.0001) &&
            near(mathDelta, expectedDelta, 1e-9);

          const detail =
            `plan_weeks ${weeks.length} 周，目标套卷 ${weeks.reduce((s, w) => s + w.targetSets, 0)}；` +
            `考期 ${examDate ?? "-"}，今天 ${today}，倒计时 ${daysLeft ?? "-"} 天；` +
            `折算分 ${projA.score.toFixed(4)}；模拟 ${scenarioLines.length} 行 ${scenario.totalQuestions} 题 = ${scenario.score.toFixed(4)}，` +
            `${targetLine?.label ?? "-"}→55% 差值 ${mathDelta.toFixed(4)}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-10");
        }),
    },
    {
      id: "M4-11",
      name: "设置页：任意 active 蓝图校验守恒 / 非法编辑拒绝 / 考期校验",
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
          badTop[0]!.questionCount = Math.max(0, badTop[0]!.questionCount - 1);
          const badTarget = clone();
          badTarget[0]!.targetAccuracy = 101;
          const missing = clone().slice(0, Math.max(1, rows.length - 1));

          // 子超父测试：若当前蓝图有子行直接测，否则用合成父子蓝图测校验器
          const childIdx = current.modules.findIndex((m) => m.parentModule !== null);
          let errorsChild: ReturnType<typeof validateBlueprintEdit>;
          if (childIdx >= 0) {
            const parentName = current.modules[childIdx]!.parentModule!;
            const parentQ =
              current.modules.find((m) => m.module === parentName)?.questionCount ?? 0;
            const badChild = clone();
            badChild[childIdx]!.questionCount = parentQ + 1;
            errorsChild = validateBlueprintEdit(current, badChild);
          } else {
            const synthCurrent = {
              totalQuestions: 20,
              modules: [
                { module: "数量关系", parentModule: null, questionCount: 20, targetAccuracy: 65 },
                { module: "数字推理", parentModule: "数量关系", questionCount: 5, targetAccuracy: 82 },
              ],
            };
            errorsChild = validateBlueprintEdit(synthCurrent, [
              { module: "数量关系", questionCount: 20, targetAccuracy: 65 },
              { module: "数字推理", questionCount: 21, targetAccuracy: 82 },
            ]);
          }

          const errorsTop = validateBlueprintEdit(current, badTop);
          const errorsTarget = validateBlueprintEdit(current, badTarget);
          const errorsMissing = validateBlueprintEdit(current, missing);

          const pass =
            current.modules.length >= 6 &&
            topSum === blueprint.totalQuestions &&
            childrenOk &&
            current.modules.every(
              (module) =>
                module.targetAccuracy >= 0 && module.targetAccuracy <= 100,
            ) &&
            valid.length === 0 &&
            errorsTop.some((e) => e.module === "总计") &&
            errorsChild.some((e) => /子行合计 .* 超过父行/.test(e.message)) &&
            errorsTarget.some(
              (e) =>
                e.field === "targetAccuracy" && /超出 0–100/.test(e.message),
            ) &&
            errorsMissing.some((e) => /缺少模块/.test(e.message)) &&
            isValidExamDate(blueprint.examDate) &&
            isValidExamDate(null) &&
            !isValidExamDate("2026-02-31");

          const detail =
            `${blueprint.name} ${current.modules.length} 行，一级和 ${topSum}/${blueprint.totalQuestions}；` +
            `合法 ${valid.length} 错；top ${errorsTop.length} 错；child ${errorsChild.length} 错；target101 ${errorsTarget.length} 错；missing ${errorsMissing.length} 错；` +
            `exam_date ${blueprint.examDate ?? "null"}`;

          if (pass) return ok(detail);
          return fail(detail, "npm run verify -- --only=M4-11");
        }),
    },
    {
      id: "M4-12",
      name: "模块详情：二级分支 / 叶子 / 未接触按模块分区自洽",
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
              "二级分支非空且按缺口降序",
              moduleDetail.branches.length > 0 &&
                moduleDetail.branches.every(
                  (b, i) => i === 0 || moduleDetail.branches[i - 1]!.gap >= b.gap,
                ),
              branchOrder.join("/"),
            ],
            [
              "已答叶子 + 未接触 = 模块全叶子",
              moduleDetail.leaves.length + moduleDetail.unseen.length ===
                moduleLeaves.length && moduleLeaves.length > 0,
              `${moduleDetail.leaves.length}+${moduleDetail.unseen.length}=${moduleLeaves.length}`,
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
