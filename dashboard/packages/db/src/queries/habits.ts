/**
 * 习惯指标（T2.6）
 *
 * 口径：
 *   - 活跃日：98 有记录 / 57 有完成 / 56 有作答（daily_rollup）
 *   - streak：answered>0 的 56 天口径，不是 98
 *   - 断档保留两条：any-record（有任意记录）与 answered-day（有作答）
 *   - 完成率分母 375；弃卷 = status=0 且 updated_time 距 asOf > 7 天
 *   - 时段统计用 sessions.updated_time 的 Asia/Shanghai 小时
 *
 * 纯函数 computeStreaks / computeGaps 不读库，供 T2.9 单测。
 */
import type { DatabaseSync } from "node:sqlite";
import { getDailyRollup } from "../repo/rollup.ts";

export interface StreakResult {
  longest: number;
  current: number;
}

export interface GapInfo {
  from: string;
  to: string;
  days: number;
}

export interface TimeOfDayBucket {
  hour: number;
  count: number;
}

export interface TimeOfDaySessionBucket {
  hour: number;
  sessions: number;
}

export interface WeekdaySessionBucket {
  /** 0=周日，1=周一 … 6=周六 */
  dow: number;
  sessions: number;
}

/**
 * 纯函数：把稀疏的小时聚合补成 0..23，按小时升序。
 * 重复 hour 会累加；范围外的行忽略（防御 SQL 结果异常）。
 */
export function fillHourDistribution(
  rows: readonly TimeOfDaySessionBucket[],
): TimeOfDaySessionBucket[] {
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (!Number.isInteger(row.hour) || row.hour < 0 || row.hour > 23) continue;
    counts.set(row.hour, (counts.get(row.hour) ?? 0) + row.sessions);
  }
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    sessions: counts.get(hour) ?? 0,
  }));
}

/** 纯函数：把稀疏的星期聚合补成 0..6（0=周日），按 dow 升序。 */
export function fillWeekdayDistribution(
  rows: readonly WeekdaySessionBucket[],
): WeekdaySessionBucket[] {
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (!Number.isInteger(row.dow) || row.dow < 0 || row.dow > 6) continue;
    counts.set(row.dow, (counts.get(row.dow) ?? 0) + row.sessions);
  }
  return Array.from({ length: 7 }, (_, dow) => ({
    dow,
    sessions: counts.get(dow) ?? 0,
  }));
}

export interface HabitDistributionOptions {
  /** 仅统计实际作答过题目的场次（answer_count > 0），排除只开卷未答的占位记录 */
  answeredOnly?: boolean;
}

/**
 * 时段分布：sessions.updated_time 按 Asia/Shanghai 小时聚合。
 *
 * SQLite 的 `+8 hours` 是固定偏移（中国无夏令时），与 D6 的归日口径一致。
 */
export function getTimeOfDay(
  db: DatabaseSync,
  options: HabitDistributionOptions = {},
): TimeOfDaySessionBucket[] {
  const answeredClause = options.answeredOnly ? "AND answer_count > 0" : "";
  const rows = db
    .prepare(
      `SELECT CAST(strftime('%H', updated_time / 1000, 'unixepoch', '+8 hours') AS INTEGER) AS hour,
              COUNT(*) AS sessions
         FROM sessions
        WHERE updated_time IS NOT NULL
          ${answeredClause}
        GROUP BY hour
        ORDER BY hour`,
    )
    .all() as unknown as TimeOfDaySessionBucket[];
  return fillHourDistribution(rows);
}

/**
 * 星期分布：0=周日 … 6=周六，Asia/Shanghai。
 */
export function getWeekday(
  db: DatabaseSync,
  options: HabitDistributionOptions = {},
): WeekdaySessionBucket[] {
  const answeredClause = options.answeredOnly ? "AND answer_count > 0" : "";
  const rows = db
    .prepare(
      `SELECT CAST(strftime('%w', updated_time / 1000, 'unixepoch', '+8 hours') AS INTEGER) AS dow,
              COUNT(*) AS sessions
         FROM sessions
        WHERE updated_time IS NOT NULL
          ${answeredClause}
        GROUP BY dow
        ORDER BY dow`,
    )
    .all() as unknown as WeekdaySessionBucket[];
  return fillWeekdayDistribution(rows);
}

export interface WeeklyVolumeRow {
  weekStart: string;
  answered: number;
  sessions: number;
}

export interface HabitSummary {
  asOf: string;
  activeDays: {
    any: number;
    completed: number;
    answered: number;
  };
  streak: {
    current: number;
    longest: number;
    basis: "answered>0";
    lastAnsweredDate: string | null;
    daysSinceLastAnswered: number | null;
  };
  gaps: {
    anyRecord: GapInfo | null;
    answeredDay: GapInfo | null;
    topAnyRecord: GapInfo[];
    topAnsweredDay: GapInfo[];
  };
  completion: {
    total: number;
    completed: number;
    uncompleted: number;
    completionRate: number;
    uncompletedRate: number;
    abandoned: number;
    abandonmentRate: number;
    abandonedAfterDays: 7;
  };
  timeOfDay: TimeOfDayBucket[];
  timeOfDayPeaks: TimeOfDayBucket[];
  recent28: {
    days: 28;
    answeredDays: number;
    activeRate: number;
    from: string;
    to: string;
  };
  weeklyVolume: WeeklyVolumeRow[];
}

export interface HabitOptions {
  /** YYYY-MM-DD；默认今天（Asia/Shanghai）。verify 用固定日期保证可复现 */
  asOf?: string;
}

const DAY_MS = 86_400_000;

function assertDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`日期必须是 YYYY-MM-DD：${date}`);
  }
}

function toUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

/**
 * asOf（YYYY-MM-DD，上海）当天 23:59:59.999 的绝对毫秒。
 *
 * 只用于「按日期字符串算距 asOf 的窗口」（弃卷 cutoff）。
 * **不要**用它替换 toUtcMs：addDays / dayDiff / fromUtcMs 做的是日历加减，
 * 换成 +08:00 会让整条日期链漂移。
 */
function endOfDayShanghai(date: string): number {
  assertDate(date);
  return Date.parse(`${date}T23:59:59.999+08:00`);
}

/**
 * 弃卷 cutoff（ADR D9）：asOf 当天上海日末往前 7 天。
 *
 * 旧实现 `toUtcMs(asOf) + DAY_MS - 1 - 7*DAY_MS` 把上海日期按 UTC 零点解析，
 * cutoff 落在 asOf-6 07:59:59.999 上海，比正确边界晚 8 小时 → 多算弃卷。
 */
export function abandonedCutoff(asOf: string): number {
  return endOfDayShanghai(asOf) - 7 * DAY_MS;
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

function dayDiff(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

function uniqueSorted(dates: readonly string[]): string[] {
  return [...new Set(dates)].sort();
}

/** 今天（Asia/Shanghai），YYYY-MM-DD */
export function todayShanghai(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
}

/**
 * 最长连续与当前连续。
 *
 * @param dates 有作答的日期（YYYY-MM-DD，可重复/乱序）
 * @param asOf  参考日；当前连续只从 asOf 或 asOf-1 向前算
 */
export function computeStreaks(
  dates: readonly string[],
  asOf: string,
): StreakResult {
  assertDate(asOf);
  const sorted = uniqueSorted(dates);
  if (sorted.length === 0) return { longest: 0, current: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (prev === undefined || cur === undefined) continue;
    if (dayDiff(prev, cur) === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const last = sorted[sorted.length - 1];
  if (last === undefined) return { longest, current: 0 };
  const sinceLast = dayDiff(last, asOf);
  if (sinceLast !== 0 && sinceLast !== 1) {
    return { longest, current: 0 };
  }

  let current = 1;
  for (let i = sorted.length - 1; i > 0; i -= 1) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (prev === undefined || cur === undefined) break;
    if (dayDiff(prev, cur) === 1) current += 1;
    else break;
  }
  return { longest, current };
}

/**
 * 相邻日期之间的断档（days = 后一日 − 前一日）。
 * 返回按 from 升序的全部断档；空数组/单日返回 []。
 */
export function computeGaps(dates: readonly string[]): GapInfo[] {
  const sorted = uniqueSorted(dates);
  const out: GapInfo[] = [];
  for (let i = 1; i < sorted.length; i += 1) {
    const from = sorted[i - 1];
    const to = sorted[i];
    if (from === undefined || to === undefined) continue;
    const days = dayDiff(from, to);
    if (days > 0) out.push({ from, to, days });
  }
  return out;
}

function maxGap(gaps: readonly GapInfo[]): GapInfo | null {
  let best: GapInfo | null = null;
  for (const g of gaps) {
    if (!best || g.days > best.days) best = g;
  }
  return best;
}

function topGaps(gaps: readonly GapInfo[], n: number): GapInfo[] {
  return [...gaps].sort((a, b) => b.days - a.days).slice(0, n);
}

/** 周一作为一周起点 */
function weekStart(date: string): string {
  const ms = toUtcMs(date);
  const dow = new Date(ms).getUTCDay(); // 0=Sun
  const offset = (dow + 6) % 7;
  return fromUtcMs(ms - offset * DAY_MS);
}

function ratio(numerator: number, denominator: number): number {
  return denominator > 0 ? numerator / denominator : 0;
}

export function getHabits(
  db: DatabaseSync,
  options: HabitOptions = {},
): HabitSummary {
  const asOf = options.asOf ?? todayShanghai();
  assertDate(asOf);

  const daily = getDailyRollup(db);
  const anyDates = daily.map((r) => r.date);
  const answeredDates = daily.filter((r) => r.answered > 0).map((r) => r.date);

  const streaks = computeStreaks(answeredDates, asOf);
  const anyGaps = computeGaps(anyDates);
  const answeredGaps = computeGaps(answeredDates);

  const lastAnsweredDate =
    answeredDates.length > 0
      ? (answeredDates[answeredDates.length - 1] ?? null)
      : null;
  const daysSinceLastAnswered =
    lastAnsweredDate === null ? null : dayDiff(lastAnsweredDate, asOf);

  const cutoff = abandonedCutoff(asOf);
  const completionRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS uncompleted,
              SUM(CASE WHEN status = 0 AND updated_time < ? THEN 1 ELSE 0 END) AS abandoned
         FROM sessions`,
    )
    .get(cutoff) as unknown as {
    total: number;
    completed: number | null;
    uncompleted: number | null;
    abandoned: number | null;
  };
  // SUM 在空表返回 NULL；计数器归一化为 0，避免空库把「无数据」显示成 NaN
  const completion = {
    total: Number(completionRow.total ?? 0),
    completed: Number(completionRow.completed ?? 0),
    uncompleted: Number(completionRow.uncompleted ?? 0),
    abandoned: Number(completionRow.abandoned ?? 0),
  };

  const timeOfDay: TimeOfDayBucket[] = getTimeOfDay(db).map((row) => ({
    hour: row.hour,
    count: row.sessions,
  }));
  const timeOfDayPeaks = [...timeOfDay]
    .sort((a, b) => b.count - a.count || a.hour - b.hour)
    .slice(0, 3);

  const weeklyMap = new Map<string, { answered: number; sessions: number }>();
  for (const row of daily) {
    const week = weekStart(row.date);
    const agg = weeklyMap.get(week) ?? { answered: 0, sessions: 0 };
    agg.answered += row.answered;
    agg.sessions += row.sessions;
    weeklyMap.set(week, agg);
  }
  const currentWeek = weekStart(asOf);
  const weeklyVolume: WeeklyVolumeRow[] = [];
  for (let i = 11; i >= 0; i -= 1) {
    const week = addDays(currentWeek, -7 * i);
    const agg = weeklyMap.get(week);
    weeklyVolume.push({
      weekStart: week,
      answered: agg?.answered ?? 0,
      sessions: agg?.sessions ?? 0,
    });
  }

  const recentFrom = addDays(asOf, -27);
  const recentAnswered = answeredDates.filter(
    (d) => d >= recentFrom && d <= asOf,
  ).length;

  return {
    asOf,
    activeDays: {
      any: daily.length,
      completed: daily.filter((r) => r.completed > 0).length,
      answered: daily.filter((r) => r.answered > 0).length,
    },
    streak: {
      current: streaks.current,
      longest: streaks.longest,
      basis: "answered>0",
      lastAnsweredDate,
      daysSinceLastAnswered,
    },
    gaps: {
      anyRecord: maxGap(anyGaps),
      answeredDay: maxGap(answeredGaps),
      topAnyRecord: topGaps(anyGaps, 5),
      topAnsweredDay: topGaps(answeredGaps, 5),
    },
    completion: {
      total: completion.total,
      completed: completion.completed,
      uncompleted: completion.uncompleted,
      completionRate: ratio(completion.completed, completion.total),
      uncompletedRate: ratio(completion.uncompleted, completion.total),
      abandoned: completion.abandoned,
      abandonmentRate: ratio(completion.abandoned, completion.total),
      abandonedAfterDays: 7,
    },
    timeOfDay,
    timeOfDayPeaks,
    recent28: {
      days: 28,
      answeredDays: recentAnswered,
      activeRate: recentAnswered / 28,
      from: recentFrom,
      to: asOf,
    },
    weeklyVolume,
  };
}
