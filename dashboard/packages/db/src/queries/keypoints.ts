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
import { REPORT_MODULE_ORDER } from "./coverage.ts";
import type { KeypointPriorityRow } from "./priority.ts";

export const KEYPOINT_SORT_KEYS = ["roi", "n", "accuracy", "gap"] as const;
export type KeypointSortKey = (typeof KEYPOINT_SORT_KEYS)[number];
export const DEFAULT_KEYPOINT_SORT: KeypointSortKey = "roi";
export const DEFAULT_KEYPOINT_DIR: SortDir = "desc";
export const KEYPOINT_PAGE_SIZE = 20;

export const KEYPOINT_SAMPLE_FILTERS = ["all", "sufficient", "low"] as const;
export type KeypointSampleFilter = (typeof KEYPOINT_SAMPLE_FILTERS)[number];

export const KEYPOINT_GAP_FILTERS = ["all", "has_gap", "met"] as const;
export type KeypointGapFilter = (typeof KEYPOINT_GAP_FILTERS)[number];

export const KEYPOINT_SEARCH_MAX_LEN = 80;

export type SortDir = "asc" | "desc";

export interface KeypointListParams {
  sort: KeypointSortKey;
  dir: SortDir;
  page: number;
  /** true = 任一参数非法，已回退默认 */
  fallback: boolean;
}

export interface KeypointFilterParams {
  /** 模块过滤；null = 全部模块 */
  module: string | null;
  /** 样本量过滤；all = 全部，sufficient = n≥10，low = n<10 */
  sample: KeypointSampleFilter;
  /** 缺口状态过滤；all = 全部，has_gap = gap>0，met = gap<=0 */
  gap: KeypointGapFilter;
  /** 考点名称/路径关键词 */
  q: string;
  /** true = 任一筛选参数非法，已回退默认 */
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

export function parseKeypointFilterParams(
  raw: {
    module?: string | string[];
    sample?: string | string[];
    gap?: string | string[];
    q?: string | string[];
  },
  validModules: readonly string[] = REPORT_MODULE_ORDER,
): KeypointFilterParams {
  let fallback = false;

  const rawModule = firstParam(raw.module)?.trim();
  let module: string | null = null;
  if (rawModule !== undefined && rawModule !== "" && rawModule !== "all") {
    if (validModules.includes(rawModule)) {
      module = rawModule;
    } else {
      fallback = true;
    }
  }

  const rawSample = firstParam(raw.sample);
  const sample: KeypointSampleFilter = KEYPOINT_SAMPLE_FILTERS.some(
    (item) => item === rawSample,
  )
    ? (rawSample as KeypointSampleFilter)
    : "all";
  if (rawSample !== undefined && rawSample !== "" && sample !== rawSample) {
    fallback = true;
  }

  const rawGap = firstParam(raw.gap);
  const gap: KeypointGapFilter = KEYPOINT_GAP_FILTERS.some(
    (item) => item === rawGap,
  )
    ? (rawGap as KeypointGapFilter)
    : "all";
  if (rawGap !== undefined && rawGap !== "" && gap !== rawGap) {
    fallback = true;
  }

  const rawQ = firstParam(raw.q);
  const q = (rawQ ?? "").trim().slice(0, KEYPOINT_SEARCH_MAX_LEN);

  return { module, sample, gap, q, fallback };
}

export function hasActiveKeypointFilters(
  filters: Pick<KeypointFilterParams, "module" | "sample" | "gap" | "q">,
): boolean {
  return (
    filters.module !== null ||
    filters.sample !== "all" ||
    filters.gap !== "all" ||
    filters.q !== ""
  );
}

export function filterKeypointRows(
  rows: readonly KeypointPriorityRow[],
  filters: Pick<KeypointFilterParams, "module" | "sample" | "gap" | "q">,
): KeypointPriorityRow[] {
  if (!hasActiveKeypointFilters(filters)) return [...rows];
  const needle = filters.q.toLowerCase();

  return rows.filter((row) => {
    if (filters.module !== null && row.module !== filters.module) return false;
    if (filters.sample === "sufficient" && row.lowSample) return false;
    if (filters.sample === "low" && !row.lowSample) return false;
    if (filters.gap === "has_gap" && row.gap <= 0) return false;
    if (filters.gap === "met" && row.gap > 0) return false;
    if (
      needle !== "" &&
      !row.name.toLowerCase().includes(needle) &&
      !row.path.toLowerCase().includes(needle)
    ) {
      return false;
    }
    return true;
  });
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
 * 活跃错题的逐条 full_path（T4.4）。
 *
 * 与 getActiveWrongPaths 的 GROUP BY 版本不同：这里保留 849 条原始行，
 * 由 JS 做前缀匹配。两版结果一致，但逐条版本能直接对应「一次取出 849 条」
 * 的数据契约，避免以后有人误以为只查了聚合行。
 */
export function getActiveWrongFullPaths(db: DatabaseSync): string[] {
  const rows = db
    .prepare(
      `SELECT full_path AS fullPath
         FROM wrong_questions
        WHERE cleared_at IS NULL AND full_path IS NOT NULL`,
    )
    .all() as unknown as Array<{ fullPath: string }>;
  return rows.map((row) => row.fullPath);
}

/** 纯函数：full_path 前缀计数（与 countWrongByPrefix 同口径，输入为逐条路径） */
export function countWrongFullPathsByPrefix(
  paths: readonly string[],
  path: string,
): number {
  let total = 0;
  for (const fullPath of paths) {
    if (fullPath === path || fullPath.startsWith(`${path} > `)) total += 1;
  }
  return total;
}

/**
 * 读取全部活跃错题的完整路径集合（按 question_id 归并 wrong_questions.full_path 与 wrong_question_tags.path）。
 * 解决一题多标签考点（如资料分析「综合分析」同时挂「综合资料」）在仅查主路径时漏计为 0 的问题。
 */
export function getActiveWrongQuestionPathSets(db: DatabaseSync): string[][] {
  const byQuestion = new Map<number, Set<string>>();
  const primaryRows = db
    .prepare(
      `SELECT question_id AS questionId, full_path AS fullPath
         FROM wrong_questions
        WHERE cleared_at IS NULL`,
    )
    .all() as Array<{ questionId: number; fullPath: string | null }>;
  for (const row of primaryRows) {
    const set = byQuestion.get(row.questionId) ?? new Set<string>();
    if (row.fullPath) set.add(row.fullPath);
    byQuestion.set(row.questionId, set);
  }

  try {
    const tagRows = db
      .prepare(
        `SELECT t.question_id AS questionId, t.path AS path
           FROM wrong_question_tags t
           JOIN wrong_questions q ON q.question_id = t.question_id
          WHERE q.cleared_at IS NULL AND t.path IS NOT NULL`,
      )
      .all() as Array<{ questionId: number; path: string }>;
    for (const row of tagRows) {
      const set = byQuestion.get(row.questionId) ?? new Set<string>();
      set.add(row.path);
      byQuestion.set(row.questionId, set);
    }
  } catch {
    // 兼容不含 wrong_question_tags 表的旧测试库
  }

  return [...byQuestion.values()].map((set) => [...set]);
}

/** 纯函数：按前缀统计至少命中一次该路径（精确或子路径）的去重活跃错题数 */
export function countWrongQuestionSetsByPrefix(
  questionPathSets: readonly (readonly string[])[],
  path: string,
): number {
  let total = 0;
  for (const paths of questionPathSets) {
    if (paths.some((p) => p === path || p.startsWith(`${path} > `))) {
      total += 1;
    }
  }
  return total;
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

// 建议动作的规则实现在 apps/web/src/lib/keypoint-advice.ts（T4.4）：
// 它是纯展示规则，不属于指标层，放在 Web 侧可以单测而不依赖数据库。
