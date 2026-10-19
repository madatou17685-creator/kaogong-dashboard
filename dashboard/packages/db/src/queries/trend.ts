/**
 * 趋势口径（T4.2，T4.1 复用窗口函数）
 *
 * 硬约束：
 *   1. 日粒度唯一数据源是 daily_rollup（D6：Asia/Shanghai 归日）。
 *   2. 区间白名单只有 7 / 30 / 90 / all；非法值回退 30，并显式告诉 UI
 *      发生了回退（fallback=true），不允许静默吞掉。
 *   3. 窗口终点默认 = 最近**有作答**的日期，而不是今天。
 *      实测最近作答 2026-04-20、今天 2026-10-19：若以今天为终点，
 *      7/30/90 天三个区间全是 0，切换区间无法验证，也没有信息量。
 *      UI 必须同时写明「今天」与「已 N 天未作答」。
 *   4. 正确率 = correct / answered（作答口径）。answered=0 的日期返回 null，
 *      **不返回 0**，避免把「没做题」画成「全错」。
 *
 * 本文件纯函数不读库，供单测与 apps/web 共用。
 */

export const TREND_RANGES = [7, 30, 90, "all"] as const;
export type TrendRange = (typeof TREND_RANGES)[number];
export const DEFAULT_TREND_RANGE: TrendRange = 30;

export interface TrendRangeParse {
  range: TrendRange;
  /** true = 输入非法，已回退默认值 */
  fallback: boolean;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * 解析 ?range=7|30|90|all。
 * 缺省 → 30（fallback=false）；非法（含 365、-1、0、空串、数组首个非法）→ 30 且 fallback=true。
 */
export function parseTrendRange(
  raw: string | string[] | undefined,
): TrendRangeParse {
  const value = firstParam(raw);
  if (value === undefined) return { range: DEFAULT_TREND_RANGE, fallback: false };
  if (value === "all") return { range: "all", fallback: false };
  if (value === "7") return { range: 7, fallback: false };
  if (value === "30") return { range: 30, fallback: false };
  if (value === "90") return { range: 90, fallback: false };
  return { range: DEFAULT_TREND_RANGE, fallback: true };
}

const DAY_MS = 86_400_000;

function assertDate(date: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`日期必须是 YYYY-MM-DD：${date}`);
  }
}

function toUtcMs(date: string): number {
  assertDate(date);
  return Date.parse(`${date}T00:00:00Z`);
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** to − from 的日历天数（可负） */
export function dayDiff(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

/** 周一作为一周起点（与 habits.ts 一致） */
export function weekStart(date: string): string {
  const ms = toUtcMs(date);
  const dow = new Date(ms).getUTCDay(); // 0=Sun
  return fromUtcMs(ms - ((dow + 6) % 7) * DAY_MS);
}

/** daily_rollup 的最小投影，避免纯函数依赖完整行类型 */
export interface DailyInputRow {
  date: string;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
}

export interface DailyPoint {
  date: string;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  /** correct / answered；answered=0 时为 null */
  accuracy: number | null;
}

export interface DailySummary {
  days: number;
  /** answered>0 的天数（56 口径） */
  activeDays: number;
  /** 有任意记录的天数（98 口径） */
  recordDays: number;
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  accuracy: number | null;
}

function toPoint(row: DailyInputRow): DailyPoint {
  return {
    date: row.date,
    sessions: row.sessions,
    completed: row.completed,
    answered: row.answered,
    correct: row.correct,
    accuracy: row.answered > 0 ? row.correct / row.answered : null,
  };
}

/**
 * 窗口终点：最后一条 answered>0 的日期；没有作答则退回最后一条记录日。
 * 空表返回 null。
 */
export function resolveAnchor(rows: readonly DailyInputRow[]): string | null {
  let lastAnswered: string | null = null;
  let lastRecord: string | null = null;
  for (const row of rows) {
    if (lastRecord === null || row.date > lastRecord) lastRecord = row.date;
    if (row.answered > 0 && (lastAnswered === null || row.date > lastAnswered)) {
      lastAnswered = row.date;
    }
  }
  return lastAnswered ?? lastRecord;
}

/** 最后一条记录日（不论是否作答）；空表返回 null */
export function resolveLastRecord(
  rows: readonly DailyInputRow[],
): string | null {
  let last: string | null = null;
  for (const row of rows) {
    if (last === null || row.date > last) last = row.date;
  }
  return last;
}

export interface DailyWindow {
  range: TrendRange;
  /** 窗口第一天（含） */
  start: string;
  /** 窗口最后一天（含），= 锚点 */
  end: string;
  /** 逐日补齐，缺的日 answered=0、accuracy=null */
  points: DailyPoint[];
  summary: DailySummary;
}

/**
 * 构造窗口。
 *
 * - all：从最早一条记录日到锚点。
 * - N：锚点往前 N−1 天。
 * - 逐日补齐：图上的横轴必须连续，否则断档会被压缩成相邻两天。
 *
 * @param anchor 可注入固定日期（verify 用），默认 resolveAnchor(rows)
 */
export function buildDailyWindow(
  rows: readonly DailyInputRow[],
  range: TrendRange,
  anchor?: string,
): DailyWindow | null {
  const end = anchor ?? resolveAnchor(rows);
  if (end === null) return null;

  const byDate = new Map(rows.map((row) => [row.date, row]));
  const firstDate =
    rows.length > 0
      ? rows.reduce((min, row) => (row.date < min ? row.date : min), rows[0]!.date)
      : end;

  const start =
    range === "all" ? (firstDate < end ? firstDate : end) : addDays(end, -(range - 1));

  const total = dayDiff(start, end) + 1;
  const points: DailyPoint[] = [];
  for (let i = 0; i < total; i += 1) {
    const date = addDays(start, i);
    const row = byDate.get(date);
    points.push(
      row
        ? toPoint(row)
        : {
            date,
            sessions: 0,
            completed: 0,
            answered: 0,
            correct: 0,
            accuracy: null,
          },
    );
  }

  return { range, start, end, points, summary: summarizeDaily(points) };
}

export function summarizeDaily(
  points: readonly DailyPoint[],
): DailySummary {
  let activeDays = 0;
  let recordDays = 0;
  let sessions = 0;
  let completed = 0;
  let answered = 0;
  let correct = 0;

  for (const point of points) {
    if (point.answered > 0) activeDays += 1;
    if (point.sessions > 0) recordDays += 1;
    sessions += point.sessions;
    completed += point.completed;
    answered += point.answered;
    correct += point.correct;
  }

  return {
    days: points.length,
    activeDays,
    recordDays,
    sessions,
    completed,
    answered,
    correct,
    accuracy: answered > 0 ? correct / answered : null,
  };
}

export interface MonthPoint {
  /** YYYY-MM（Asia/Shanghai） */
  month: string;
  answered: number;
  correct: number;
  sessions: number;
  accuracy: number | null;
}

/** 按自然月聚合；区间内没有记录的月份补 0，不跳月。 */
export function aggregateMonths(
  points: readonly DailyPoint[],
): MonthPoint[] {
  if (points.length === 0) return [];

  const map = new Map<string, { answered: number; correct: number; sessions: number }>();
  for (const point of points) {
    const month = point.date.slice(0, 7);
    const agg = map.get(month) ?? { answered: 0, correct: 0, sessions: 0 };
    agg.answered += point.answered;
    agg.correct += point.correct;
    agg.sessions += point.sessions;
    map.set(month, agg);
  }

  const first = points[0]!.date.slice(0, 7);
  const last = points[points.length - 1]!.date.slice(0, 7);
  const [fy, fm] = first.split("-").map(Number) as [number, number];
  const [ly, lm] = last.split("-").map(Number) as [number, number];

  const out: MonthPoint[] = [];
  let year = fy;
  let month = fm;
  while (year < ly || (year === ly && month <= lm)) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const agg = map.get(key) ?? { answered: 0, correct: 0, sessions: 0 };
    out.push({
      month: key,
      answered: agg.answered,
      correct: agg.correct,
      sessions: agg.sessions,
      accuracy:
        agg.answered > 0 ? agg.correct / agg.answered : null,
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

export interface CumulativePoint {
  date: string;
  cumulative: number;
}

/**
 * 累计作答曲线：全期，不随区间切换。
 *
 * 只在「有记录」的日期输出点：累计值在无记录日不变，多于的点只是重复值。
 * 额外补一个 windowEnd 点，让终点与当前区间对齐。
 */
export function buildCumulative(
  rows: readonly DailyInputRow[],
  through?: string,
): CumulativePoint[] {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const out: CumulativePoint[] = [];
  let sum = 0;
  for (const row of sorted) {
    if (through !== undefined && row.date > through) break;
    sum += row.answered;
    out.push({ date: row.date, cumulative: sum });
  }
  if (out.length > 0 && through !== undefined) {
    const last = out[out.length - 1]!;
    if (last.date < through) {
      out.push({ date: through, cumulative: last.cumulative });
    }
  }
  return out;
}

export const HEATMAP_LEVEL_MIN = 0;
export const HEATMAP_LEVEL_MAX = 5;
export type HeatmapLevelValue = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * 热力图分档（T4.2 验收口径）：
 *   0 = 无记录
 *   1 = 有记录但 answered=0（41 天仅未完成记录 + 1 天完成但未作答）
 *   2 = 1-20
 *   3 = 21-50
 *   4 = 51-100
 *   5 = 100+
 *
 * 为什么「仅记录」不并进 0：任务书要求 98 个活跃色块，其中 56 天有作答；
 * 若把仅记录画成空格，只剩 56 块，与 98 的基线不符。
 */
export function heatmapLevel(answered: number, hasRecord: boolean): HeatmapLevelValue {
  if (!hasRecord) return 0;
  if (answered <= 0) return 1;
  if (answered <= 20) return 2;
  if (answered <= 50) return 3;
  if (answered <= 100) return 4;
  return 5;
}

export interface HeatmapDayValue {
  date: string;
  value: number;
  level: HeatmapLevelValue;
  /** 为对齐星期补的空位，不渲染颜色 */
  placeholder?: boolean;
}

export interface HeatmapOptions {
  /** 起始日，默认最早记录日 */
  from?: string;
  /** 结束日，默认最后一条记录日 */
  to?: string;
  /** 周起始：0=周日（GitHub 默认），1=周一 */
  weekStartsOn?: 0 | 1;
}

/**
 * 构造热力图日序列：从 from 所在周的周首日到 to 所在周的周末，
 * 逐日补齐，首尾用 placeholder 对齐 7 行网格。
 */
export function buildHeatmapDays(
  rows: readonly DailyInputRow[],
  options: HeatmapOptions = {},
): HeatmapDayValue[] {
  if (rows.length === 0 && (!options.from || !options.to)) return [];

  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const first = options.from ?? sorted[0]?.date;
  const last = options.to ?? sorted[sorted.length - 1]?.date;
  if (!first || !last) return [];

  const byDate = new Map(rows.map((row) => [row.date, row]));

  const weekStartsOn = options.weekStartsOn ?? 0;
  const firstDow = new Date(toUtcMs(first)).getUTCDay();
  const padStart = (firstDow - weekStartsOn + 7) % 7;
  const lastDow = new Date(toUtcMs(last)).getUTCDay();
  const padEnd = 6 - ((lastDow - weekStartsOn + 7) % 7);

  const start = addDays(first, -padStart);
  const end = addDays(last, padEnd);
  const total = dayDiff(start, end) + 1;

  const out: HeatmapDayValue[] = [];
  for (let i = 0; i < total; i += 1) {
    const date = addDays(start, i);
    if (date < first || date > last) {
      out.push({ date, value: 0, level: 0, placeholder: true });
      continue;
    }
    const row = byDate.get(date);
    const answered = row?.answered ?? 0;
    out.push({
      date,
      value: answered,
      level: heatmapLevel(answered, row !== undefined),
    });
  }
  return out;
}
