import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  aggregateMonths,
  buildCumulative,
  buildDailyWindow,
  buildHeatmapDays,
  getDailyRollup,
  getHabits,
  resolveAnchor,
  resolveLastRecord,
  todayShanghai,
} from "@kg/db";
import type {
  CumulativePoint,
  DailyPoint,
  DailyWindow,
  HabitSummary,
  HeatmapDayValue,
  MonthPoint,
  TrendRange,
} from "@kg/db";
import type { DailyAreaPoint } from "@/components/charts/daily-area-chart";
import type { MonthDatum } from "@/components/charts/monthly-bar-chart";
import type { CumulativeDatum } from "@/components/charts/cumulative-chart";
import type { HeatmapDay } from "@/components/heatmap";

export interface TrendData {
  range: TrendRange;
  /** 非法参数已回退 */
  fallback: boolean;
  today: string;
  anchor: string | null;
  /** 最近作答日（与区间无关） */
  lastAnsweredDate: string | null;
  /** 最后一条记录日（不论是否作答） */
  lastRecordDate: string | null;
  /** 今天距最近作答日的天数 */
  daysSinceLastAnswered: number | null;
  window: DailyWindow | null;
  daily: DailyAreaPoint[];
  months: MonthDatum[];
  cumulative: CumulativeDatum[];
  heatmap: HeatmapDay[];
  heatmapRange: { start: string; end: string } | null;
  habits: HabitSummary;
  /** 全期累计总量（= 热力图/累计曲线终点） */
  totalAnswered: number;
}

const DAY_MS = 86_400_000;

function dayDiff(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/**
 * 趋势页取数。
 *
 * 窗口终点由 buildDailyWindow 内部解析为「最近作答日」，这里再取一次
 * 用于页头「已 N 天未作答」文案；两处必须同源，否则会自相矛盾。
 */
export function readTrend(
  db: DatabaseSync,
  range: TrendRange,
  asOf: string = todayShanghai(),
): TrendData {
  const daily = getDailyRollup(db);
  const habits = getHabits(db, { asOf });

  /**
   * 区间终点：
   *   - 7/30/90：最近**作答**日。若以今天为终点，三个区间全是 0。
   *   - all：最后一条**记录**日。否则 2026-07-08 与 2026-10-15 两条
   *     只有记录、没有作答的日期会被切掉，「全部」就不再是全部。
   */
  const lastAnswered = resolveAnchor(daily);
  const end = range === "all" ? resolveLastRecord(daily) : lastAnswered;
  const window = buildDailyWindow(daily, range, end ?? undefined);

  const dailyPoints: DailyAreaPoint[] = (window?.points ?? []).map((p) => ({
    date: p.date,
    answered: p.answered,
    accuracy: p.accuracy,
  }));

  const months: MonthDatum[] = aggregateMonths(window?.points ?? []).map(
    (m: MonthPoint) => ({
      month: m.month,
      answered: m.answered,
      accuracy: m.accuracy,
    }),
  );

  const cumulative: CumulativeDatum[] = buildCumulative(
    daily,
    window?.end,
  ).map((p: CumulativePoint) => ({
    date: p.date,
    cumulative: p.cumulative,
  }));

  // 热力图固定全期：98 个色块是「全部学习史」的验收口径，
  // 不随 range 变化，否则 7 天区间只剩几个格子，看不出断档。
  const heatmapRaw: HeatmapDayValue[] = buildHeatmapDays(daily, {
    to: asOf,
    weekStartsOn: 1,
  });
  const heatmap: HeatmapDay[] = heatmapRaw.map((d) => ({
    date: d.date,
    value: d.value,
    level: d.level,
    ...(d.placeholder ? { placeholder: true } : {}),
  }));

  const firstHeat = heatmap.find((d) => !d.placeholder)?.date ?? null;
  const lastHeat = [...heatmap].reverse().find((d) => !d.placeholder)?.date ?? null;

  const totalAnswered = daily.reduce((sum, row) => sum + row.answered, 0);

  return {
    range,
    fallback: false,
    today: asOf,
    anchor: window?.end ?? null,
    lastAnsweredDate: lastAnswered,
    lastRecordDate: resolveLastRecord(daily),
    daysSinceLastAnswered:
      lastAnswered === null ? null : dayDiff(lastAnswered, asOf),
    window,
    daily: dailyPoints,
    months,
    cumulative,
    heatmap,
    heatmapRange:
      firstHeat && lastHeat ? { start: firstHeat, end: lastHeat } : null,
    habits,
    totalAnswered,
  };
}

export type TrendResult =
  | { ok: true; data: TrendData }
  | { ok: false; detail: string };
