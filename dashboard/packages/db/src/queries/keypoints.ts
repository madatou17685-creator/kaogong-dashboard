/**
 * 考点列表参数与抽屉数据（T4.3 / T4.4）
 *
 * 硬约束：
 *   1. 排序白名单只有 roi / n / accuracy / gap；非法值回退 roi（desc）。
 *      白名单外字段一律不拼进 SQL —— 本文件全部在内存里对已算好的数组排序，
 *      不存在 SQL 注入面。
 *   2. n<10 的「样本不足」只是灰标，**不剔除**：剔除会让 Top 榜只剩大样本，
 *      掩盖真实薄弱点（ADR D5 / D21）。
 *   3. 相关错题按 wrong_questions.full_path 的**路径前缀**匹配（D16 规定
 *      full_path 只作展示；这里用于「定位相关题」，不参与任何统计口径）。
 *   4. 走势只读 keypoint_stats 的真实快照。当前只有 1 个快照时返回 1 个点，
 *      UI 必须显示「仅 1 个快照」，禁止插值或造点。
 */
import type { DatabaseSync } from "node:sqlite";
import type { KeypointPriorityRow } from "./priority.ts";

export const KEYPOINT_SORT_KEYS = ["roi", "n", "accuracy", "gap"] as const;
export type KeypointSortKey = (typeof KEYPOINT_SORT_KEYS)[number];
export const DEFAULT_KEYPOINT_SORT: KeypointSortKey = "roi";
export const DEFAULT_KEYPOINT_DIR: SortDir = "desc";
export const KEYPOINT_PAGE_SIZE = 20;

export type SortDir = "asc" | "desc";

export interface KeypointListParams {
  sort: KeypointSortKey;
  dir: SortDir;
  page: number;
  /** true = 任一参数非法，已回退默认 */
  fallback: boolean;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseKeypointListParams(raw: {
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
}): KeypointListParams {
  let fallback = false;

  const rawSort = firstParam(raw.sort);
  const sort: KeypointSortKey = KEYPOINT_SORT_KEYS.some((k) => k === rawSort)
    ? (rawSort as KeypointSortKey)
    : DEFAULT_KEYPOINT_SORT;
  if (rawSort !== undefined && sort !== rawSort) fallback = true;

  const rawDir = firstParam(raw.dir);
  const dir: SortDir =
    rawDir === "asc" || rawDir === "desc" ? rawDir : DEFAULT_KEYPOINT_DIR;
  if (rawDir !== undefined && dir !== rawDir) fallback = true;

  const rawPage = firstParam(raw.page);
  const parsed = rawPage !== undefined && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  if (rawPage !== undefined && !/^\d+$/.test(rawPage)) fallback = true;

  return { sort, dir, page: Math.max(1, parsed), fallback };
}

function sortValue(row: KeypointPriorityRow, key: KeypointSortKey): number {
  switch (key) {
    case "roi":
      return row.roi;
    case "n":
      return row.n;
    case "accuracy":
      // n=0 不会出现在 getLeafPriority，但防御性处理，避免 null 参与减法
      return row.rawAccuracy ?? -1;
    case "gap":
      return row.gap;
  }
}

/**
 * 排序：白名单字段优先，始终以 keypointId 升序兜底。
 * 稳定兜底是验收「同一 URL 两次结果一致」的前提。
 */
export function sortKeypointRows(
  rows: readonly KeypointPriorityRow[],
  sort: KeypointSortKey,
  dir: SortDir,
): KeypointPriorityRow[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = sortValue(a, sort);
    const bv = sortValue(b, sort);
    if (av !== bv) return (av - bv) * sign;
    return a.keypointId - b.keypointId;
  });
}

export function paginateKeypoints<T>(
  rows: readonly T[],
  page: number,
  pageSize: number = KEYPOINT_PAGE_SIZE,
): { rows: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), page: safePage, totalPages };
}

export interface KeypointSnapshotPoint {
  /** YYYY-MM-DD（Asia/Shanghai） */
  date: string;
  /** 毫秒时间戳，用于排序与 title */
  capturedAt: number;
  n: number;
  correct: number;
  rawAccuracy: number | null;
}

/**
 * 某批考点的历史快照（T4.4 走势）。
 *
 * 一次 IN 查询取回，避免 20 行 × N 次查询。快照按 captured_at 升序；
 * 目前实测只有 1 个快照，返回长度 1，UI 显示单点。
 */
export function getKeypointHistory(
  db: DatabaseSync,
  keypointIds: readonly number[],
): Map<number, KeypointSnapshotPoint[]> {
  const map = new Map<number, KeypointSnapshotPoint[]>();
  if (keypointIds.length === 0) return map;

  const placeholders = keypointIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT k.keypoint_id, k.answer_count, k.correct_count, k.correct_ratio,
              s.captured_at
         FROM keypoint_stats k
         JOIN report_snapshots s ON s.id = k.snapshot_id
        WHERE k.keypoint_id IN (${placeholders})
        ORDER BY s.captured_at ASC, s.id ASC`,
    )
    .all(...keypointIds) as unknown as Array<{
    keypoint_id: number;
    answer_count: number | null;
    correct_count: number | null;
    correct_ratio: number | null;
    captured_at: number;
  }>;

  for (const row of rows) {
    const list = map.get(row.keypoint_id) ?? [];
    const n = row.answer_count ?? 0;
    list.push({
      date: new Date(row.captured_at).toLocaleDateString("sv-SE", {
        timeZone: "Asia/Shanghai",
      }),
      capturedAt: row.captured_at,
      n,
      correct: row.correct_count ?? 0,
      rawAccuracy:
        n > 0 && row.correct_ratio !== null ? row.correct_ratio / 100 : null,
    });
    map.set(row.keypoint_id, list);
  }
  return map;
}

export interface WrongPathRow {
  fullPath: string;
  count: number;
}

/** 活跃错题的 full_path 计数（一次查询，供抽屉做前缀匹配） */
export function getActiveWrongPaths(db: DatabaseSync): WrongPathRow[] {
  const rows = db
    .prepare(
      `SELECT full_path AS fullPath, COUNT(*) AS count
         FROM wrong_questions
        WHERE cleared_at IS NULL AND full_path IS NOT NULL
        GROUP BY full_path`,
    )
    .all() as unknown as WrongPathRow[];
  return rows.map((r) => ({ fullPath: r.fullPath, count: r.count }));
}

/**
 * 前缀匹配：路径相等，或 key 是 path 的祖先（path 以 `${key} > ` 开头）。
 *
 * 为什么带 ` > `：单纯 startsWith("数量关系") 会把「数量关系式」这类
 * 兄弟路径误算进来。分隔符是 path 的固定格式（repo/sessions.ts flatten）。
 */
export function countWrongByPrefix(
  rows: readonly WrongPathRow[],
  path: string,
): number {
  let total = 0;
  for (const row of rows) {
    if (row.fullPath === path || row.fullPath.startsWith(`${path} > `)) {
      total += row.count;
    }
  }
  return total;
}

/**
 * 同模块其他薄弱考点 Top-N（T4.4）。
 *
 * 条件：同 module、n>=10（排除样本不足）、排除自己；ROI 降序、keypointId 升序。
 */
export function pickWeakSiblings(
  rows: readonly KeypointPriorityRow[],
  self: KeypointPriorityRow,
  limit: number = 3,
): KeypointPriorityRow[] {
  return rows
    .filter(
      (row) =>
        row.module === self.module &&
        row.keypointId !== self.keypointId &&
        row.n >= 10 &&
        row.roi > 0,
    )
    .sort((a, b) => {
      if (b.roi !== a.roi) return b.roi - a.roi;
      return a.keypointId - b.keypointId;
    })
    .slice(0, Math.max(0, limit));
}

/**
 * 建议动作（规则写死，不用 LLM）。
 *
 * 目标是「一句可执行的话」，所以只暴露三件事：差距多少、补多少题、
 * 用多少题一组验证。所有分支都必须能在 n/gap 上复现。
 */
export function buildAdvice(input: {
  gap: number;
  n: number;
  rawAccuracy: number | null;
  target: number;
  q: number;
}): string {
  const targetPct = Math.round(input.target * 100);
  const rawPct =
    input.rawAccuracy === null ? null : Math.round(input.rawAccuracy * 100);

  if (input.gap <= 0) {
    return `已达标（目标 ${targetPct}%），保持每周一次复训，把时间让给缺口更大的考点。`;
  }
  if (input.n < 10) {
    return `样本不足（n=${input.n}），先做 10 题建立基线，再判断是否值得投入。`;
  }
  if (rawPct !== null && rawPct < targetPct) {
    return `当前 ${rawPct}%，低于目标 ${targetPct}%；以 20 题为一组，正确率连续两组过 ${targetPct}% 再加量。`;
  }

  // 原始值已达目标但收缩值没达：靠增加样本把噪声压下去。
  const numerator = input.target * input.n - (input.rawAccuracy ?? 0) * input.n;
  const denominator = (input.rawAccuracy ?? 0) - input.target;
  const unlimited = denominator > 0 ? Math.ceil(numerator / denominator) : 0;
  const remaining = Math.max(0, input.q - input.n);
  const need = Math.min(Math.max(0, unlimited), remaining);

  if (need <= 0) {
    return `原始正确率已达目标，但样本仍偏少；再补 10 题巩固，避免回归。`;
  }
  return `先补 ${need} 题，把得分率稳定拉到 ${targetPct}% 以上。`;
}
