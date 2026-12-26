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
import { syncErrors } from "./syncErrors.ts";
import { syncHistory } from "./syncHistory.ts";
import { syncReport } from "./syncReport.ts";
import { syncSession } from "./syncSession.ts";
import { LOCK_STALE_MS, findRunningWrite } from "./run-lock.ts";

/** 默认预算：report 与 detail 各 40 场（详见 README / ADR） */
const DEFAULT_BUDGET = 40;
/** 增量 history 最多翻 3 页（90 条） */
const DEFAULT_MAX_PAGES = 3;
/** 报告快照与错题本在增量同步中的默认刷新周期（6 小时） */
const SNAPSHOT_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** 有新场次入库时错题本的最小重拉间隔（1 小时） */
const ERRORS_ON_NEW_DATA_MIN_INTERVAL_MS = 60 * 60 * 1000;
/** 保留最近 N 条 incremental sync_runs，防止表无限膨胀 */
const KEEP_INCREMENTAL_RUNS = 500;
/** 保留最近 N 条 report_snapshot sync_runs */
const KEEP_SNAPSHOT_RUNS = 200;

function maintainSyncRunsAndWal(db: DatabaseSync): void {
  try {
    db.prepare(
      `DELETE FROM sync_runs
        WHERE mode = 'incremental'
          AND status != 'running'
          AND id NOT IN (
            SELECT id FROM sync_runs
             WHERE mode = 'incremental'
             ORDER BY id DESC
             LIMIT ?
          )`,
    ).run(KEEP_INCREMENTAL_RUNS);
    db.prepare(
      `DELETE FROM sync_runs
        WHERE mode = 'report_snapshot'
          AND status != 'running'
          AND id NOT IN (
            SELECT id FROM sync_runs
             WHERE mode = 'report_snapshot'
             ORDER BY id DESC
             LIMIT ?
          )`,
    ).run(KEEP_SNAPSHOT_RUNS);
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  } catch {
    // 维护步骤失败不影响主同步结果
  }
}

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
  /** 仅单测注入：替换子阶段同步函数 */
  deps?: {
    syncHistory?: typeof syncHistory;
    syncSession?: typeof syncSession;
    syncDetail?: typeof syncDetail;
    syncReport?: typeof syncReport;
    syncErrors?: typeof syncErrors;
  };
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
  snapshot: {
    ran: boolean;
    ok: boolean;
    snapshotId: number | null;
    skippedReason: string | null;
    error: string | null;
  };
  errors: {
    ran: boolean;
    ok: boolean;
    present: number;
    cleared: number;
    skippedReason: string | null;
    error: string | null;
  };
  /** 实际发出的总请求数（history + report + detail + snapshot + errors） */
  totalRequests: number;
  error: string | null;
}

/**
 * 执行一次增量同步。
 *
 * 调用方负责：创建 `sync_runs` 记录、关闭 db。
 *
 * 互斥检查（M37.4）：与所有写命令共用 `findRunningWrite`（任意 mode），
 * 判定为 `id < selfRunId` + 心跳新鲜度，详见 run-lock.ts 的注释。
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
    snapshot: {
      ran: false,
      ok: false,
      snapshotId: null,
      skippedReason: null,
      error: null,
    },
    errors: {
      ran: false,
      ok: false,
      present: 0,
      cleared: 0,
      skippedReason: null,
      error: null,
    },
    totalRequests: 0,
    error: null,
  };

  // ── 并发防护：上一轮还在跑就跳过（排除本次运行自己）────────────────
  const runningId = findRunningWrite(
    db,
    now,
    options.selfRunId ?? null,
    LOCK_STALE_MS,
  );
  if (runningId !== null) {
    result.ok = false;
    result.status = "locked";
    result.error = `上一轮增量仍在运行（sync_runs.id=${runningId}），本次跳过`;
    return result;
  }

  try {
  const runHistory = options.deps?.syncHistory ?? syncHistory;
  const runSession = options.deps?.syncSession ?? syncSession;
  const runDetail = options.deps?.syncDetail ?? syncDetail;
  const runReport = options.deps?.syncReport ?? syncReport;
  const runErrors = options.deps?.syncErrors ?? syncErrors;

  // ── 1. history：翻到旧数据区即停 ────────────────────────────────────
  const newestInDb = (
    db.prepare("SELECT MAX(updated_time) AS t FROM sessions").get() as unknown as {
      t: number | null;
    }
  ).t;

  const hist = await (async () => {
    try {
      return await runHistory(db, {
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
  const rep = await runSession(db, {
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
  const det = await runDetail(db, {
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

  const hasNewPractice =
    hist.inserted > 0 || hist.updated > 0 || rep.okCount > 0;

  // ── 4. report_snapshot：有新练习或距上次超 6 小时即拉 1 次 ─────────
  const latestSnapshotAt = (
    db
      .prepare("SELECT MAX(captured_at) AS t FROM report_snapshots")
      .get() as unknown as { t: number | null }
  ).t;
  const shouldSyncSnapshot =
    hasNewPractice ||
    latestSnapshotAt === null ||
    now - latestSnapshotAt >= SNAPSHOT_INTERVAL_MS;

  if (shouldSyncSnapshot) {
    result.snapshot.ran = true;
    const snapStartedAt = Date.now();
    try {
      const snapRes = await runReport(db, { verbose: options.verbose });
      result.totalRequests += 1;
      result.snapshot.ok = snapRes.ok;
      result.snapshot.snapshotId = snapRes.snapshotId;
      result.snapshot.error = snapRes.error;
      if (snapRes.ok) {
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('report_snapshot', ?, ?, 'ok', 1, 0, NULL)`,
        ).run(snapStartedAt, Date.now());
      } else {
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('report_snapshot', ?, ?, 'failed', 1, 1, ?)`,
        ).run(snapStartedAt, Date.now(), snapRes.error);
      }
    } catch (e) {
      result.totalRequests += 1;
      if (e instanceof AuthError) {
        result.ok = false;
        result.status = "auth_error";
        result.snapshot.error = e.message;
        result.error = e.message;
        return result;
      }
      const errMsg = e instanceof Error ? e.message : String(e);
      result.snapshot.ok = false;
      result.snapshot.error = errMsg;
      try {
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('report_snapshot', ?, ?, 'failed', 1, 1, ?)`,
        ).run(snapStartedAt, Date.now(), errMsg);
      } catch {
        // 写失败日志出错不覆盖原始结果
      }
    }
  } else {
    result.snapshot.skippedReason = "距上次快照不足 6 小时且无新练习";
  }

  // ── 5. wrong_questions：按 6h 节流（有新练习时 1h 节流）拉取并留痕 ─
  const latestWrongAt = (
    db
      .prepare(
        `SELECT MAX(finished_at) AS t
           FROM sync_runs
          WHERE mode = 'wrong_questions' AND status = 'ok' AND finished_at IS NOT NULL`,
      )
      .get() as unknown as { t: number | null }
  ).t;
  const wrongInterval = hasNewPractice
    ? ERRORS_ON_NEW_DATA_MIN_INTERVAL_MS
    : SNAPSHOT_INTERVAL_MS;
  const shouldSyncErrors =
    latestWrongAt === null || now - latestWrongAt >= wrongInterval;

  if (shouldSyncErrors) {
    result.errors.ran = true;
    const errStartedAt = Date.now();
    try {
      const errRes = await runErrors(db, { verbose: options.verbose });
      result.totalRequests += 2;
      result.errors.ok = errRes.ok;
      result.errors.present = errRes.present;
      result.errors.cleared = errRes.cleared;
      result.errors.error = errRes.error;
      if (errRes.ok) {
        // 写入独立 wrong_questions 成功记录，使 getWrongDebt 的 observationCount 真实累加
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('wrong_questions', ?, ?, 'ok', 2, 0, ?)`,
        ).run(errStartedAt, Date.now(), errRes.error);
      } else {
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('wrong_questions', ?, ?, 'failed', 2, 1, ?)`,
        ).run(errStartedAt, Date.now(), errRes.error);
      }
    } catch (e) {
      result.totalRequests += 2;
      if (e instanceof AuthError) {
        result.ok = false;
        result.status = "auth_error";
        result.errors.error = e.message;
        result.error = e.message;
        return result;
      }
      const errMsg = e instanceof Error ? e.message : String(e);
      result.errors.ok = false;
      result.errors.error = errMsg;
      try {
        db.prepare(
          `INSERT INTO sync_runs (mode, started_at, finished_at, status, requests, failed, error)
           VALUES ('wrong_questions', ?, ?, 'failed', 2, 1, ?)`,
        ).run(errStartedAt, Date.now(), errMsg);
      } catch {
        // 写失败日志出错不覆盖原始结果
      }
    }
  } else {
    result.errors.skippedReason = "距上次错题本同步未到节流窗口";
  }

  // ── 6. 汇总状态 ────────────────────────────────────────────────────
  const failed =
    rep.absentCount +
    rep.invalidCount +
    rep.errorCount +
    det.absentCount +
    det.invalidCount +
    det.errorCount +
    (result.snapshot.ran && !result.snapshot.ok ? 1 : 0) +
    (result.errors.ran && !result.errors.ok ? 1 : 0);

  if (failed > 0) {
    result.status = "partial";
    result.ok = false;
    const parts: string[] = [];
    const repFail = rep.absentCount + rep.invalidCount + rep.errorCount;
    const detFail = det.absentCount + det.invalidCount + det.errorCount;
    if (repFail > 0) parts.push(`report 失败 ${repFail} 场`);
    if (detFail > 0) parts.push(`detail 失败 ${detFail} 场`);
    if (result.snapshot.ran && !result.snapshot.ok) {
      parts.push(`snapshot 失败（${result.snapshot.error ?? "未知"}）`);
    }
    if (result.errors.ran && !result.errors.ok) {
      parts.push(`wrong_questions 失败（${result.errors.error ?? "未知"}）`);
    }
    result.error = parts.join("，");
  }

  return result;
  } finally {
    // ── 7. 清理过期日志并做 WAL 截断检查点（即使 history/auth 失败也执行）─
    maintainSyncRunsAndWal(db);
  }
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
  if (r.snapshot.ran) {
    lines.push(
      `snapshot: ${r.snapshot.ok ? `ok id=${r.snapshot.snapshotId}` : `failed (${r.snapshot.error})`}`,
    );
  } else if (r.snapshot.skippedReason) {
    lines.push(`snapshot: skipped (${r.snapshot.skippedReason})`);
  }
  if (r.errors.ran) {
    lines.push(
      `errors:   ${r.errors.ok ? `ok present=${r.errors.present} cleared=${r.errors.cleared}` : `failed (${r.errors.error})`}`,
    );
  } else if (r.errors.skippedReason) {
    lines.push(`errors:   skipped (${r.errors.skippedReason})`);
  }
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
