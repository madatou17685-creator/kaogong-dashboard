/**
 * 展示格式化（只做字符串，不做口径计算）
 *
 * 规则：
 *   - 比率一律 *100 保留 1 位，缺值显示「—」（不显示 0%）。
 *   - 日期一律 Asia/Shanghai，避免服务器 UTC 导致差一天（D6）。
 */

export const EMPTY = "—";

const SHANGHAI_DATE = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const SHANGHAI_DATE_TIME = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function parts(ms: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of SHANGHAI_DATE.formatToParts(new Date(ms))) {
    out[part.type] = part.value;
  }
  return out;
}

/** 毫秒 → YYYY-MM-DD（Asia/Shanghai） */
export function formatDate(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return EMPTY;
  const p = parts(ms);
  return `${p.year}-${p.month}-${p.day}`;
}

/** 毫秒 → MM-DD HH:mm（Asia/Shanghai） */
export function formatDateTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return EMPTY;
  return SHANGHAI_DATE_TIME.format(new Date(ms)).replace(/\//g, "-");
}

/** 0.0593 → "5.93%"；缺值 → "—" */
export function formatPercent(
  ratio: number | null | undefined,
  digits = 2,
): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return EMPTY;
  }
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** 0.0593 → "5.9"（数字部分，用于 KpiCard 的 value + unit） */
export function percentValue(
  ratio: number | null | undefined,
  digits = 2,
): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return EMPTY;
  }
  return (ratio * 100).toFixed(digits);
}

export function formatScore(
  score: number | null | undefined,
  digits = 2,
): string {
  if (score === null || score === undefined || !Number.isFinite(score)) {
    return EMPTY;
  }
  return score.toFixed(digits);
}

export function formatInt(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY;
  }
  return new Intl.NumberFormat("zh-CN").format(value);
}

/** 0.0565 → "0.0565"（优先级指数固定 4 位） */
export function formatIndex(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY;
  }
  return value.toFixed(4);
}

/** 路径截断到最后一个 " > " 之前，用于窄屏 */
export function pathTail(path: string): string {
  const index = path.lastIndexOf(" > ");
  return index === -1 ? path : path.slice(0, index);
}

export function pathLeaf(path: string): string {
  const index = path.lastIndexOf(" > ");
  return index === -1 ? path : path.slice(index + 3);
}
