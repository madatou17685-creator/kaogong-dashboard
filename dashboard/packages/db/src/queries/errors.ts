/**
 * 错题负债（T2.7）
 *
 * 口径：
 *   - 活跃 = cleared_at IS NULL；清除 = cleared_at IS NOT NULL，两者分开计数，
 *     禁止用 total - cleared 反推活跃。
 *   - 负债率 = active / 最新 report_snapshots.answer_count（不是 2837）。
 *   - 账龄是**观测账龄**：粉笔接口不提供错题实际产生时间，只能从首次同步
 *     tracking_since 起算。API 返回 aging_mode='observed_since_tracking'。
 *   - 周新增/清除：tracking 不足 7 天或成功观测不足 2 次时返回 null，不返回 0。
 *     未来实现「本周新增」必须用 first_seen_at，不能用 last_seen_at
 *     （last_seen_at 是最近一次仍在错题本里的时间，不是产生时间）。
 *   - 模块分布包含「非行测考试大纲的题目」在内，不过滤，和必须等于 active。
 *
 * 本文件只读。
 */
import type { DatabaseSync } from "node:sqlite";
import { getLatestSnapshot } from "../repo/reports.ts";
import { MODULE_ORDER } from "../repo/errors.ts";

const DAY_MS = 86_400_000;

export type AgingMode = "observed_since_tracking";

export interface WrongDebtModuleRow {
  module: string;
  active: number;
}

export interface WrongAgeBucket {
  label: string;
  minDays: number;
  maxDays: number | null;
  count: number;
}

export interface WrongDebtSummary {
  active: number;
  cleared: number;
  total: number;
  missCountTotal: number;
  moduleDistribution: WrongDebtModuleRow[];
  moduleDistributionSum: number;
  debtRatio: number | null;
  reportAnswerCount: number | null;
  trackingSince: number | null;
  trackingSinceDate: string | null;
  trackingDays: number;
  agingMode: AgingMode;
  agingNote: string;
  observationCount: number;
  ageBuckets: WrongAgeBucket[];
  weekly: {
    available: boolean;
    newCount: number | null;
    clearedCount: number | null;
    reason: string | null;
  };
}

function shanghaiDate(ms: number): string {
  return new Date(ms).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Shanghai",
  });
}

function shanghaiWeekStartMs(now: number): number {
  const today = shanghaiDate(now);
  const ms = Date.parse(`${today}T00:00:00Z`);
  const dow = new Date(ms).getUTCDay(); // 0=Sun
  const offset = (dow + 6) % 7; // Monday=0
  const monday = new Date(ms - offset * DAY_MS).toISOString().slice(0, 10);
  return Date.parse(`${monday}T00:00:00+08:00`);
}

function ratio(numerator: number, denominator: number | null): number | null {
  if (denominator === null || denominator <= 0) return null;
  return numerator / denominator;
}

/**
 * 错题负债汇总。
 *
 * @param now 用于计算 tracking_days / 周窗口 / 观测账龄；verify 可注入固定值
 */
export function getWrongDebt(
  db: DatabaseSync,
  now: number = Date.now(),
): WrongDebtSummary {
  const totals = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN cleared_at IS NULL THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN cleared_at IS NOT NULL THEN 1 ELSE 0 END) AS cleared,
              COALESCE(SUM(miss_count), 0) AS miss_total,
              MIN(first_seen_at) AS tracking_since
         FROM wrong_questions`,
    )
    .get() as unknown as {
    total: number;
    active: number;
    cleared: number;
    miss_total: number;
    tracking_since: number | null;
  };

  const moduleRows = db
    .prepare(
      `SELECT module, COUNT(*) AS n
         FROM wrong_questions
        WHERE cleared_at IS NULL
        GROUP BY module`,
    )
    .all() as unknown as Array<{ module: string | null; n: number }>;

  const order = new Map<string, number>(
    MODULE_ORDER.map((name, i) => [name, i]),
  );
  const moduleDistribution: WrongDebtModuleRow[] = moduleRows
    .map((r) => ({ module: r.module ?? "(未归类)", active: r.n }))
    .sort((a, b) => {
      const ai = order.get(a.module) ?? Number.MAX_SAFE_INTEGER;
      const bi = order.get(b.module) ?? Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
      return a.module.localeCompare(b.module);
    });
  const moduleDistributionSum = moduleDistribution.reduce(
    (s, r) => s + r.active,
    0,
  );

  const snapshot = getLatestSnapshot(db);
  const reportAnswerCount = snapshot?.answer_count ?? null;

  const trackingSince = totals.tracking_since;
  const trackingSinceDate =
    trackingSince === null ? null : shanghaiDate(trackingSince);
  const trackingDays =
    trackingSince === null
      ? 0
      : Math.max(0, Math.floor((now - trackingSince) / DAY_MS));

  const observationCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM sync_runs
          WHERE mode = 'wrong_questions' AND status = 'ok'`,
      )
      .get() as unknown as { n: number }
  ).n;

  const canWeekly = trackingDays >= 7 && observationCount >= 2;
  let weeklyNew: number | null = null;
  let weeklyCleared: number | null = null;
  if (canWeekly) {
    const weekStart = shanghaiWeekStartMs(now);
    weeklyNew = (
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM wrong_questions
            WHERE first_seen_at >= ?`,
        )
        .get(weekStart) as unknown as { n: number }
    ).n;
    weeklyCleared = (
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM wrong_questions
            WHERE cleared_at IS NOT NULL AND cleared_at >= ?`,
        )
        .get(weekStart) as unknown as { n: number }
    ).n;
  }
  const weeklyReason = !canWeekly
    ? trackingDays < 7
      ? `tracking_days=${trackingDays} < 7`
      : `wrong_questions 成功观测 ${observationCount} 次 < 2`
    : null;

  const firstSeenRows = db
    .prepare(`SELECT first_seen_at FROM wrong_questions`)
    .all() as unknown as Array<{ first_seen_at: number | null }>;
  const buckets: WrongAgeBucket[] = [
    { label: "0-6 天", minDays: 0, maxDays: 6, count: 0 },
    { label: "7-29 天", minDays: 7, maxDays: 29, count: 0 },
    { label: "30-89 天", minDays: 30, maxDays: 89, count: 0 },
    { label: "90+ 天", minDays: 90, maxDays: null, count: 0 },
  ];
  for (const row of firstSeenRows) {
    if (row.first_seen_at === null) continue;
    const ageDays = Math.max(
      0,
      Math.floor((now - row.first_seen_at) / DAY_MS),
    );
    const bucket =
      buckets.find(
        (b) =>
          ageDays >= b.minDays &&
          (b.maxDays === null || ageDays <= b.maxDays),
      ) ?? buckets[buckets.length - 1];
    if (bucket) bucket.count += 1;
  }

  return {
    active: totals.active,
    cleared: totals.cleared,
    total: totals.total,
    missCountTotal: totals.miss_total,
    moduleDistribution,
    moduleDistributionSum,
    debtRatio: ratio(totals.active, reportAnswerCount),
    reportAnswerCount,
    trackingSince,
    trackingSinceDate,
    trackingDays,
    agingMode: "observed_since_tracking",
    agingNote:
      "观测账龄：自首次同步 tracking_since 起算；粉笔接口不提供实际错题产生时间",
    observationCount,
    ageBuckets: buckets,
    weekly: {
      available: canWeekly,
      newCount: weeklyNew,
      clearedCount: weeklyCleared,
      reason: weeklyReason,
    },
  };
}
