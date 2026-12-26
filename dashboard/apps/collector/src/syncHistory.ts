/**
 * 回填练习历史（T1.3）
 *
 * 流程：游标翻页拉全量 → 单事务 upsert sessions → 写 sync_runs。
 *
 * 翻页终止条件（5 道保险，一条都不能省）：
 *  0. 正常结束：page.cursor === null（JSON 字面 null，不是空串 / undefined）
 *  1. cursor 未前进：新 cursor 与上一页完全相同，或 exerciseId 部分没有严格递减
 *     → 中止，sync_runs.status = 'cursor_stuck'
 *     实测：非法 cursor "0_0" / "abc" / "" 会被服务端静默忽略并返回第一页，
 *     表现为「cursor 从 0 跳回 4224866735」= 没有前进，正好被这条拦住。
 *  2. 空页但有 cursor：historyItems 为空且 cursor 非 null → 接口异常，中止
 *  3. 本轮出现重复 exerciseId：翻页窗口漂移，中止
 *  4. 页数 > MAX_PAGES：兜底，防死循环
 *
 * 不做 cursor 持久化：全量 13 页约 2 秒，upsert 幂等，重跑即续跑。
 *
 * M36.3：每页先过 `parseHistoryPage` —— `cursor` 必须存在且为 string / null，
 *        `historyItems` 必须是数组。结构异常 → `status = 'bad_page'`，本轮一页都不写。
 *        `cursor: 0` / `""` / 缺字段一律中断，绝不当成「翻到底」。
 */
import type { DatabaseSync } from "node:sqlite";
import { getHistory } from "@kg/fenbi";
import { sheetTypeBreakdown, upsertHistoryRows, withTransaction } from "@kg/db";
import type { HistoryItem } from "@kg/db";
import { parseHistoryPage } from "./payload-guards.ts";

/** 实测 limit=50 会报「参数不合法」，30 是服务端上限 */
const PAGE_SIZE = 30;
/** 375 条 ≈ 13 页，留 4 倍余量 */
const MAX_PAGES = 50;

export type AbortReason =
  | "cursor_stuck"
  | "empty_page"
  | "bad_page"
  | "duplicate_exercise"
  | "too_many_pages";

export interface CursorParts {
  exerciseId: number;
  offset: number;
}

/**
 * 解析游标 "3915434991_50" → { exerciseId: 3915434991, offset: 50 }
 * 格式不对返回 null（调用方据此判定游标非法）。
 */
export function parseCursor(cursor: string): CursorParts | null {
  const m = /^(-?\d+)_(-?\d+)$/.exec(cursor);
  if (!m) return null;
  const exerciseId = Number(m[1]);
  const offset = Number(m[2]);
  if (!Number.isFinite(exerciseId) || !Number.isFinite(offset)) return null;
  return { exerciseId, offset };
}

/**
 * 「cursor 是否前进」唯一判据：
 *  - 完全相同的 cursor → 未前进
 *  - 新的 exerciseId >= 旧的 → 未前进（列表按 updatedTime 降序，cursor 的
 *    exerciseId 部分实测严格递减：3915434991 → 3910420802 → 3875675555 → ...）
 *  - 无法解析 → 视为未前进（宁停勿死循环）
 */
function isAdvancing(prev: CursorParts, next: CursorParts): boolean {
  return next.exerciseId < prev.exerciseId;
}

export interface SyncHistoryOptions {
  /** 起始游标，仅调试/验证保险时使用；正常回填不传 = 从第一页开始 */
  startCursor?: string;
  /** 是否打印每页进度 */
  verbose?: boolean;
  /**
   * 增量模式：翻到「已进入库里旧数据区」就停，不翻完全部 13 页。
   *
   * 终止判据（任一成立）：
   *  a. page.cursor === null（翻到底）
   *  b. 本页最老一条的 updatedTime **<** 库里 MAX(updated_time)
   *     —— 说明后面的只会更老，已经覆盖完所有新数据
   *  c. pages >= maxPages（兜底，默认 3 页 = 90 条）
   *
   * 为什么用 `<` 而不是 `<=`：同一毫秒可能有多条记录，
   * 用 `<=` 会漏掉与 MAX(updated_time) 同毫秒的那条。用 `<` 会多翻一页，但不会漏。
   */
  incremental?: boolean;
  /** 增量模式最多翻几页（默认 3） */
  maxPages?: number;
  /**
   * 增量模式的「旧数据区」边界：库里 MAX(updated_time)。
   * 由调用方（syncIncremental）查好传入；null 表示空库（继续翻到底或到上限）。
   */
  newestInDb?: number | null;
  /** 可注入的拉页函数（默认 getHistory；供离线单测验证翻页与乱序防早停） */
  fetchPage?: (params: { limit: number; cursor?: string }) => Promise<unknown>;
}

/**
 * 增量模式判断本页是否可安全提前停止翻页（防乱序早停）：
 *  - 正常页按 updatedTime 严格/非严格降序排列，只要末条 updatedTime < newestInDb 即已进入旧数据区；
 *  - 若本页出现乱序（后条 updatedTime > 前条）或缺失 updatedTime，禁止仅凭末条早停，
 *    只有本页所有条目的最大 updatedTime 均 < newestInDb 时才允许停止。
 */
export function shouldStopIncrementalHistoryPage(
  pageItems: readonly Pick<HistoryItem, "updatedTime">[],
  newestInDb: number,
): boolean {
  if (pageItems.length === 0) return false;
  let prevTime: number | null = null;
  let maxTime = -Infinity;
  let lastTime: number | null = null;
  let isMonotonicDesc = true;
  let timedCount = 0;

  for (const item of pageItems) {
    const t = item.updatedTime;
    if (typeof t !== "number" || !Number.isFinite(t)) {
      isMonotonicDesc = false;
      continue;
    }
    timedCount += 1;
    if (prevTime !== null && t > prevTime) {
      isMonotonicDesc = false;
    }
    prevTime = t;
    lastTime = t;
    if (t > maxTime) maxTime = t;
  }

  if (timedCount === 0) return false;
  if (isMonotonicDesc) {
    return lastTime !== null && lastTime < newestInDb;
  }
  return maxTime < newestInDb;
}

export interface SyncHistoryResult {
  ok: boolean;
  status:
    | "ok"
    | "cursor_stuck"
    | "empty_page"
    | "bad_page"
    | "duplicate_exercise"
    | "too_many_pages"
    | "invalid_cursor";
  /** 发出的请求数（等价于页数） */
  requests: number;
  /** 接口返回的原始条数 */
  received: number;
  /** 去重后的唯一 exerciseId 数 */
  unique: number;
  inserted: number;
  updated: number;
  deduped: number;
  firstPageAt: number | null;
  lastPageAt: number | null;
  /** 中止时的可读原因 */
  error: string | null;
}

/** 拉全量历史（不写库）。失败时抛错，由调用方记 sync_runs。 */
export async function fetchAllHistory(
  options: SyncHistoryOptions = {},
): Promise<{ items: HistoryItem[]; result: SyncHistoryResult }> {
  const items: HistoryItem[] = [];
  const seen = new Set<number>();

  let cursor: string | null = options.startCursor ?? null;
  if (cursor !== null && parseCursor(cursor) === null) {
    return {
      items: [],
      result: {
        ok: false,
        status: "invalid_cursor",
        requests: 0,
        received: 0,
        unique: 0,
        inserted: 0,
        updated: 0,
        deduped: 0,
        firstPageAt: null,
        lastPageAt: null,
        error: `起始 cursor 格式非法：${JSON.stringify(cursor)}（期望 "<exerciseId>_<offset>"）`,
      },
    };
  }

  let prevCursor: CursorParts | null = cursor === null ? null : parseCursor(cursor);
  let pages = 0;
  let firstPageAt: number | null = null;
  let lastPageAt: number | null = null;

  // 增量模式的「旧数据区」边界：库里已有的最新记录时间
  const maxPages = options.maxPages ?? 3;
  const newestInDb: number | null = options.incremental ? (options.newestInDb ?? null) : null;

  const base: SyncHistoryResult = {
    ok: true,
    status: "ok",
    requests: 0,
    received: 0,
    unique: 0,
    inserted: 0,
    updated: 0,
    deduped: 0,
    firstPageAt: null,
    lastPageAt: null,
    error: null,
  };

  const abort = (status: SyncHistoryResult["status"], error: string) => {
    base.ok = false;
    base.status = status;
    base.requests = pages;
    base.received = items.length;
    base.unique = seen.size;
    base.firstPageAt = firstPageAt;
    base.lastPageAt = lastPageAt;
    base.error = error;
    return { items, result: base };
  };

  while (true) {
    if (pages >= MAX_PAGES) {
      return abort("too_many_pages", `已翻 ${pages} 页仍未结束（上限 ${MAX_PAGES}），疑似死循环`);
    }

    const fetcher = options.fetchPage ?? getHistory;
    const page = (await fetcher({
      limit: PAGE_SIZE,
      cursor: cursor ?? undefined,
    })) as unknown;
    pages += 1;

    // ── 响应结构校验（M36.3）：cursor 三态 + historyItems 必须是数组 ──────
    // 旧实现用 `page.historyItems ?? []` 与 `page.cursor ?? null`：
    // 漏字段会被当成「翻到底」，字符串会被按字符迭代，一页就「成功」结束。
    const parsed = parseHistoryPage(page);
    if (!parsed.ok) {
      return abort("bad_page", `第 ${pages} 页结构异常：${parsed.reason}`);
    }
    const pageItems = parsed.items as readonly HistoryItem[];
    const nextCursor = parsed.nextCursor;

    for (const it of pageItems) items.push(it);
    if (pageItems[0]?.updatedTime) {
      if (firstPageAt === null) firstPageAt = pageItems[0].updatedTime;
      lastPageAt = pageItems[pageItems.length - 1]?.updatedTime ?? lastPageAt;
    }

    if (options.verbose) {
      console.log(
        `  page ${String(pages).padStart(2)}  items=${String(pageItems.length).padStart(2)}  cursor=${JSON.stringify(nextCursor)}`,
      );
    }

    // 保险 3：空页但 cursor 非空 → 接口异常
    if (pageItems.length === 0 && nextCursor !== null) {
      return abort("empty_page", `第 ${pages} 页为空但 cursor=${JSON.stringify(nextCursor)} 非空`);
    }

    // 保险 2：本轮出现重复 exerciseId（窗口漂移）
    // 必须在任何 break 之前执行，否则末页不参与判重（会漏 15 条）。
    const dup = pageItems.find((it) => seen.has(it.exerciseId));
    if (dup) {
      return abort("duplicate_exercise", `第 ${pages} 页出现重复 exerciseId=${dup.exerciseId}（翻页窗口漂移）`);
    }
    for (const it of pageItems) seen.add(it.exerciseId);

    // 保险 0：正常结束（软告警，不阻断）
    if (nextCursor === null) {
      if (pageItems.length === PAGE_SIZE) {
        console.warn(
          `⚠ 第 ${pages} 页刚好 ${PAGE_SIZE} 条且 cursor=null：可能是截断，也可能是恰好整除`,
        );
      }
      break;
    }

    // 增量模式：已进入库里旧数据区 → 停（乱序页仅在全页最大值 < newestInDb 时早停）
    if (
      newestInDb !== null &&
      shouldStopIncrementalHistoryPage(pageItems, newestInDb)
    ) {
      break;
    }

    // 增量模式：页数上限兜底
    if (options.incremental && pages >= maxPages) break;

    // 保险 1：cursor 未前进
    const nextParts = parseCursor(nextCursor);
    if (nextParts === null) {
      return abort("cursor_stuck", `第 ${pages} 页返回无法解析的 cursor：${JSON.stringify(nextCursor)}`);
    }
    if (prevCursor !== null && (!isAdvancing(prevCursor, nextParts) || nextCursor === cursor)) {
      return abort(
        "cursor_stuck",
        `cursor 未前进：${JSON.stringify(cursor)} → ${JSON.stringify(nextCursor)}` +
          `（exerciseId ${prevCursor.exerciseId} → ${nextParts.exerciseId}，应严格递减）`,
      );
    }

    prevCursor = nextParts;
    cursor = nextCursor;
  }

  base.requests = pages;
  base.received = items.length;
  base.unique = seen.size;
  base.firstPageAt = firstPageAt;
  base.lastPageAt = lastPageAt;
  return { items, result: base };
}

/** 拉全量历史并写库（单事务）。 */
export async function syncHistory(
  db: DatabaseSync,
  options: SyncHistoryOptions = {},
): Promise<SyncHistoryResult> {
  const { items, result } = await fetchAllHistory(options);
  if (!result.ok) return result;

  const upsert = withTransaction(db, () => upsertHistoryRows(db, items));
  result.inserted = upsert.inserted;
  result.updated = upsert.updated;
  result.deduped = upsert.deduped;
  return result;
}

/** 打印 sesisons 表的现状（--status 与 T1.3 验收共用） */
export function printHistoryStats(db: DatabaseSync): void {
  const total = db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as unknown as { n: number };
  const range = db
    .prepare(
      `SELECT MIN(updated_time) AS min_t, MAX(updated_time) AS max_t FROM sessions`,
    )
    .get() as unknown as { min_t: number | null; max_t: number | null };

  console.log(`sessions: ${total.n}`);
  const fmt = (t: number | null) =>
    t === null
      ? "-"
      : new Date(t).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" }).slice(0, 10);
  console.log(`updated_time: ${fmt(range.min_t)} ~ ${fmt(range.max_t)}`);

  console.log("sheet_type  total  completed");
  for (const r of sheetTypeBreakdown(db)) {
    console.log(
      `${String(r.sheet_type ?? "-").padStart(9)}  ${String(r.total).padStart(5)}  ${String(r.completed).padStart(9)}`,
    );
  }
}
