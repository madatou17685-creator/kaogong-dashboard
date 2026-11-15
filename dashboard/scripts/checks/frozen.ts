/**
 * FRZ — frozen fixture 口径锁（M39.1，5 条）
 *
 * 这 5 条只在 `verify --mode=frozen` 创建的合成库上跑：
 *   scripts/fixtures/frozen-seed.sql + openFileTestDb(/tmp/kg-verify-frozen-<pid>.db)
 *
 * 为什么要有 frozen：
 *   - live 只断言不变量，精确值会随数据增长漂移；
 *   - 公式/口径（弃卷 cutoff、P90 线性插值、错题负债分母）需要一组
 *     可手推的固定样本锁死，不能靠「跑一次把输出抄进断言」。
 *
 * 期望值全部在 seed SQL 顶部与每条 check 的注释里手推。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  getDailyRollup,
  getExamSessionSummary,
  getHabits,
  getSpeedSummary,
  getWrongDebt,
} from "../../packages/db/src/index.ts";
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
      name: "习惯完成率 / 未完成 / 弃卷（3/6、3/6、2/6）",
      run: () =>
        withDb((db) => {
          const h = getHabits(db, { asOf: FROZEN_AS_OF });
          const c = h.completion;
          // seed：6 场；status=1 的 3 场；status=0 的 3 场；
          // 其中 updated_time=-30d/-8d 的 2 场早于 asOf 的 7 天 cutoff。
          const ok =
            c.total === 6 &&
            c.completed === 3 &&
            c.uncompleted === 3 &&
            c.abandoned === 2 &&
            near(c.completionRate, 3 / 6, 1e-9) &&
            near(c.uncompletedRate, 3 / 6, 1e-9) &&
            near(c.abandonmentRate, 2 / 6, 1e-9);
          return {
            ok,
            detail:
              `${c.completed}/${c.total}=${(c.completionRate * 100).toFixed(1)}%; ` +
              `未完成 ${c.uncompleted}=${(c.uncompletedRate * 100).toFixed(1)}%; ` +
              `弃卷 ${c.abandoned}=${(c.abandonmentRate * 100).toFixed(1)}%`,
            repro: `npm run verify -- --mode=frozen --only=FRZ-01`,
          };
        }),
    },
    {
      id: "FRZ-02",
      mode: "frozen",
      name: "真题汇总 total/completed/abandoned + exams/valid（6/3/2、2/2）",
      run: () =>
        withDb((db) => {
          const s = getExamSessionSummary(db, FROZEN_NOW);
          const o = s.overview;
          // seed：S1/S2 为 sheet_type 1/2，各 10 题全答 → valid 2。
          const ok =
            o.total === 6 &&
            o.completed === 3 &&
            o.uncompleted === 3 &&
            o.abandoned === 2 &&
            s.all.count === 2 &&
            s.valid.count === 2;
          return {
            ok,
            detail:
              `total=${o.total} completed=${o.completed} ` +
              `uncompleted=${o.uncompleted} abandoned=${o.abandoned}; ` +
              `exams=${s.all.count} valid=${s.valid.count}`,
            repro: `npm run verify -- --mode=frozen --only=FRZ-02`,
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
          // nearest-rank 会得到 50，这条专门锁线性插值（ADR D22）。
          const ok =
            s.overall.positiveTimeRecords === 5 &&
            s.overall.medianSec === 30 &&
            s.overall.p90Sec === 46;
          return {
            ok,
            detail:
              `n=${s.overall.positiveTimeRecords} median=${s.overall.medianSec} ` +
              `P90=${s.overall.p90Sec}（线性插值；nearest-rank 会是 50）`,
            repro: `npm run verify -- --mode=frozen --only=FRZ-03`,
          };
        }),
    },
    {
      id: "FRZ-04",
      mode: "frozen",
      name: "日汇总 14 天合计（140 / 98 / 8400）",
      run: () =>
        withDb((db) => {
          const rows = getDailyRollup(db);
          const answered = rows.reduce((sum, row) => sum + row.answered, 0);
          const correct = rows.reduce((sum, row) => sum + row.correct, 0);
          const seconds = rows.reduce(
            (sum, row) => sum + (row.seconds_known ?? 0),
            0,
          );
          // seed：14 天 ×（answered 10 / correct 7 / seconds_known 600）。
          const ok =
            rows.length === 14 &&
            answered === 14 * 10 &&
            correct === 14 * 7 &&
            seconds === 14 * 600;
          return {
            ok,
            detail: `${rows.length} 天 / answered=${answered} / correct=${correct} / seconds=${seconds}`,
            repro: `npm run verify -- --mode=frozen --only=FRZ-04`,
          };
        }),
    },
    {
      id: "FRZ-05",
      mode: "frozen",
      name: "错题负债率 active/reportAnswerCount（3/30 = 10%）",
      run: () =>
        withDb((db) => {
          const d = getWrongDebt(db, FROZEN_NOW);
          // seed：3 active + 2 cleared；snapshot.answer_count=30。
          // cleared 不计入分子；分母取最新快照，不用 sessions.answer_count。
          const ok =
            d.active === 3 &&
            d.cleared === 2 &&
            d.total === 5 &&
            d.reportAnswerCount === 30 &&
            d.debtRatio !== null &&
            near(d.debtRatio, 3 / 30, 1e-9) &&
            d.moduleDistributionSum === 3;
          return {
            ok,
            detail:
              `活跃 ${d.active} / 清除 ${d.cleared} / 总 ${d.total}; ` +
              `${d.active}/${d.reportAnswerCount ?? "-"} = ` +
              `${d.debtRatio === null ? "-" : (d.debtRatio * 100).toFixed(2)}%; ` +
              `模块和 ${d.moduleDistributionSum}`,
            repro: `npm run verify -- --mode=frozen --only=FRZ-05`,
          };
        }),
    },
  ],
};
