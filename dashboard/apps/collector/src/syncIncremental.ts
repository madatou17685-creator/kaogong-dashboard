/**
 * 增量同步（T1.8）
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 核心设计：增量必须能自愈
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * 不记录「上次同步到哪个 id」，只用库里已有字段算差集。因此：
 *  - Ctrl-C 打断 → 下次继续（差集还在）
 *  - 连续三天没开机 → 下次一次补齐（差集变大）
 *  - 用户手动跑过 --reports → 差集自然变小，不会重复
 *  - 上一轮 report 成功、detail 失败 → 下次只补 detail
 *
 * 所有选择器都是「查库」，**不依赖「本轮 history 翻了哪几页」**。
 * 这是场景 9（一天 30 场未完成把已完成挤到第 31 名）不会永久漏数据的原因。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 执行顺序：history → reports → details
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * history 的 upsertHistoryRows 在单事务里提交，提交后 report 选择器的
 * SELECT 一定能看到新状态（含 0→1 自愈重置的 6 个字段）。
 * detail 选择器额外要求 `report_fetched_at IS NOT NULL`，
 * 所以它天然只在骨架就绪后才处理，与 report 自动串行。
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 时钟处理
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `now` 在每次运行开始时**算一次**并全程复用，避免长跑时判定漂移。
 * 选择器里的时钟兜底只兜「fetched_at 在未来」（`> now + 1d`），
 * 不做「太旧就重拉」—— 后者会让每场每轮都重拉。
 */
import type { DatabaseSync } from "node:sqlite";
import { openWriter } from "@kg/db";
import { AuthError } from "@kg/fenbi";
import { syncDetail } from "./syncDetail.ts";
import { syncHistory } from "./syncHistory.ts";
import { syncSession } from "./syncSession.ts";

/** 默认预算：report 与 detail 各 40 场（详见 README / ADR） */
const DEFAULT_BUDGET = 40;
/** 增量 history 最多翻 3 页（90 条） */
const DEFAULT_MAX_PAGES = 3;
/** 僵尸运行判定：超过 10 分钟还在 running 视为上次崩溃 */
const STALE_RUN_MS = 10 * 60 * 1000;

export interface SyncIncrementalOptions {
  /** 每类（report / detail）最多处理几场，默认 40 */
  budget?: number;
  /** history 最多翻几页，默认 3 */
  maxPages?: number;
  verbose?: boolean;
  /**
   * 调用方已插入的 sync_runs.id（用于互斥检查时排除自己）。
   * 不传则不做互斥检查（测试/单次调用场景）。
   */
  selfRunId?: number;
}

export interface SyncIncrementalResult {
  ok: boolean;
  status: "ok" | "partial" | "auth_error" | "failed" | "locked";
  /** 本次运行的基准时间（全程复用） */
  now: number;
  history: {
    requests: number;
    received: number;
    inserted: number;
    updated: number;
    /** 是否翻满了 maxPages 上限（可能还有更多新数据未进库） */
    truncated: boolean;
  };
  report: {
    requests: number;
    ok: number;
    remaining: number;
    /** 以下四个字段只做结果透传，供 CLI --json 汇总；不参与任何选择/写入逻辑 */
    absent: number;
    invalid: number;
    error: number;
    skipped: number;
  };
  detail: {
    requests: number;
    ok: number;
    remaining: number;
    absent: number;
    invalid: number;
    error: number;
    skipped: number;
  };
  /** 实际发出的总请求数（history + report + detail） */
  totalRequests: number;
  error: string | null;
}

/**
 * 检查是否有**更早开始的**增量还在跑。
 *
 * 为什么用 sync_runs 而不是文件锁：
 *  - 文件锁在 kill -9 后残留，要人工删
 *  - sync_runs 天然持久化，且有 10 分钟超时兜底
 *  - 单机单进程场景，不需要数据库级别的排他锁（会阻塞 web 读）
 *
 * ⚠️ 两个关键点：
 *
 * 1. **必须用 `id < ?` 而不是 `id != ?`**
 *    并发场景：A 先插入 id=10，B 后插入 id=11。
 *      - 用 `id != self`：A 看到 11 → 跳过；B 看到 10 → 跳过
 *        → 两个都跳过，这一轮完全没跑，日志还谎称「上一轮仍在运行」
 *      - 用 `id < self`：A（id=10）查 id<10 → 空 → 继续 ✓
 *                        B（id=11）查 id<11 → 看到 10 → 跳过 ✓
 *        → 先到先得，正确
 *
 * 2. **`selfRunId ?? -1` 的语义**：没传时用 -1，`id < -1` 恒为空，
 *    等价于「不启用互斥检查」（测试/单次调用场景）。
 */
function findRunningIncremental(
  db: DatabaseSync,
  now: number,
  selfRunId: number | null,
): number | null {
  const row = db
    .prepare(
      `SELECT id, started_at FROM sync_runs
        WHERE mode = 'incremental' AND status = 'running'
          AND started_at > ?
          AND id < ?
        ORDER BY id DESC LIMIT 1`,
    )
    .get(now - STALE_RUN_MS, selfRunId ?? -1) as unknown as
    | { id: number; started_at: number }
    | undefined;
  return row ? row.id : null;
}

/**
 * 执行一次增量同步。
 *
 * 调用方负责：创建 `sync_runs` 记录、关闭 db。
 */
export async function syncIncremental(
  db: DatabaseSync,
  options: SyncIncrementalOptions = {},
): Promise<SyncIncrementalResult> {
  const budget = options.budget ?? DEFAULT_BUDGET;
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  // 每次运行算一次，全程复用
  const now = Date.now();

  const result: SyncIncrementalResult = {
    ok: true,
    status: "ok",
    now,
    history: { requests: 0, received: 0, inserted: 0, updated: 0, truncated: false },
    report: {
      requests: 0,
      ok: 0,
      remaining: 0,
      absent: 0,
      invalid: 0,
      error: 0,
      skipped: 0,
    },
    detail: {
      requests: 0,
      ok: 0,
      remaining: 0,
      absent: 0,
      invalid: 0,
      error: 0,
      skipped: 0,
    },
    totalRequests: 0,
    error: null,
  };

  // ── 并发防护：上一轮还在跑就跳过（排除本次运行自己）────────────────
  const runningId = findRunningIncremental(db, now, options.selfRunId ?? null);
  if (runningId !== null) {
    result.ok = false;
    result.status = "locked";
    result.error = `上一轮增量仍在运行（sync_runs.id=${runningId}），本次跳过`;
    return result;
  }

  // ── 1. history：翻到旧数据区即停 ────────────────────────────────────
  const newestInDb = (
    db.prepare("SELECT MAX(updated_time) AS t FROM sessions").get() as unknown as {
      t: number | null;
    }
  ).t;

  const hist = await (async () => {
    try {
      return await syncHistory(db, {
        incremental: true,
        maxPages,
        newestInDb,
        verbose: options.verbose,
      });
    } catch (e) {
      // history 是三种采集里唯一没有自己吞异常的阶段：cookie 失效会直接
      // 抛 AuthError。必须在增量编排层把它翻译成 auth_error，否则
      // sync_runs 会落成 failed，页面无法提示「更新 cookie」。
      if (e instanceof AuthError) {
        result.ok = false;
        result.status = "auth_error";
        result.error = e.message;
        return null;
      }
      throw e;
    }
  })();

  if (hist === null) return result;

  result.history = {
    requests: hist.requests,
    received: hist.received,
    inserted: hist.inserted,
    updated: hist.updated,
    // 翻满 maxPages 说明可能还有更多新数据（正常增量 1 页就够）
    truncated: hist.requests >= maxPages,
  };
  result.totalRequests += hist.requests;

  if (!hist.ok) {
    result.ok = false;
    result.status = "failed";
    result.error = `history 中止：${hist.error}`;
    return result;
  }

  // ── 2. report：查库算差集，预算内处理 ──────────────────────────────
  const rep = await syncSession(db, {
    incremental: true,
    limit: budget,
    now,
    verbose: options.verbose,
  });

  result.report = {
    requests: rep.requests,
    ok: rep.okCount,
    remaining: rep.remaining,
    absent: rep.absentCount,
    invalid: rep.invalidCount,
    error: rep.errorCount,
    skipped: rep.skippedCount,
  };
  result.totalRequests += rep.requests;

  if (rep.status === "auth_error") {
    result.ok = false;
    result.status = "auth_error";
    result.error = rep.error;
    return result;
  }

  // ── 3. detail：只在 report 骨架就绪的场次上补 ──────────────────────
  const det = await syncDetail(db, {
    incremental: true,
    limit: budget,
    now,
    verbose: options.verbose,
  });

  result.detail = {
    requests: det.requests,
    ok: det.okCount,
    remaining: det.remaining,
    absent: det.absentCount,
    invalid: det.invalidCount,
    error: det.errorCount,
    skipped: det.skippedCount,
  };
  result.totalRequests += det.requests;

  if (det.status === "auth_error") {
    result.ok = false;
    result.status = "auth_error";
    result.error = det.error;
    return result;
  }

  // ── 4. 汇总状态 ────────────────────────────────────────────────────
  const failed =
    rep.absentCount +
    rep.invalidCount +
    rep.errorCount +
    det.absentCount +
    det.invalidCount +
    det.errorCount;

  if (failed > 0) {
    result.status = "partial";
    result.ok = false;
    result.error = `report 失败 ${rep.absentCount + rep.invalidCount + rep.errorCount} 场，` +
      `detail 失败 ${det.absentCount + det.invalidCount + det.errorCount} 场`;
  }

  return result;
}

/** 便于 CLI 打印：一次性把结果格式化好 */
export function formatIncrementalResult(r: SyncIncrementalResult): string[] {
  const lines: string[] = [];
  lines.push(
    `history: requests=${r.history.requests} received=${r.history.received} ` +
      `inserted=${r.history.inserted} updated=${r.history.updated}`,
  );
  lines.push(
    `report:  requests=${r.report.requests} ok=${r.report.ok} remaining=${r.report.remaining}`,
  );
  lines.push(
    `detail:  requests=${r.detail.requests} ok=${r.detail.ok} remaining=${r.detail.remaining}`,
  );
  lines.push(`total requests=${r.totalRequests}`);
  if (r.history.truncated) {
    lines.push(
      `⚠ history 已翻满上限（可能还有更多新数据）；如需补齐请跑 npm run sync -- --history`,
    );
  }
  if (r.report.remaining > 0) {
    lines.push(`⚠ report 剩余 ${r.report.remaining} 场待处理，下次继续`);
  }
  if (r.detail.remaining > 0) {
    lines.push(`⚠ detail 剩余 ${r.detail.remaining} 场待处理，下次继续`);
  }
  return lines;
}

/** 供 CLI 直接开写连接（单进程内用完即关） */
export function openIncrementalDb(): DatabaseSync {
  return openWriter();
}
