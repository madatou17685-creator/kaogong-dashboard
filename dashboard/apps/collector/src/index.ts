#!/usr/bin/env node
/**
 * Collector CLI（T1.3 起，后续 T1.4 / T1.9 扩展）
 *
 * 用法：
 *   npm run sync -- --history
 *   npm run sync -- --history --verbose
 *   npm run sync -- --history --cursor 0_0        # 仅用于验证翻页保险
 *   npm run sync -- --status
 *
 * 约定：
 *  - 只有本进程可以写库（apps/web 只读）
 *  - 所有请求走 @kg/fenbi 的 150ms 串行队列，禁止并发
 *  - 每次运行写一条 sync_runs
 */
import type { DatabaseSync } from "node:sqlite";
import { existsSync, statSync, writeSync } from "node:fs";
import path from "node:path";
import {
  dbPath,
  openReader,
  openWriter,
  recomputeDailyRollup,
} from "@kg/db";
import { friendlyError } from "@kg/fenbi";
import { printHistoryStats, syncHistory } from "./syncHistory.ts";
import type { SyncHistoryResult } from "./syncHistory.ts";
import { parseIds, summarizeFailures, syncSession } from "./syncSession.ts";
import type { SyncSessionResult } from "./syncSession.ts";
import { summarizeDetailFailures, syncDetail } from "./syncDetail.ts";
import type { SyncDetailResult } from "./syncDetail.ts";
import { syncReport } from "./syncReport.ts";
import type { SyncReportResult } from "./syncReport.ts";
import { syncErrors } from "./syncErrors.ts";
import type { SyncErrorsResult } from "./syncErrors.ts";
import { formatIncrementalResult, syncIncremental } from "./syncIncremental.ts";
import type { SyncIncrementalResult } from "./syncIncremental.ts";
import { hasIncrementalWrites } from "./rollup-guard.ts";
import {
  LOCK_STALE_MS,
  beginRun,
  findRunningWrite,
  finishRun,
  runWithLock,
  withHeartbeat,
} from "./run-lock.ts";

interface Args {
  history: boolean;
  reports: boolean;
  details: boolean;
  reportSnapshot: boolean;
  errors: boolean;
  incremental: boolean;
  rollup: boolean;
  status: boolean;
  watch: boolean;
  verbose: boolean;
  json: boolean;
  force: boolean;
  cursor?: string;
  ids?: string;
  budget?: number;
  intervalMs?: number;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    history: false,
    reports: false,
    details: false,
    reportSnapshot: false,
    errors: false,
    incremental: false,
    rollup: false,
    status: false,
    watch: false,
    verbose: false,
    json: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--history") args.history = true;
    else if (a === "--reports") args.reports = true;
    else if (a === "--details") args.details = true;
    else if (a === "--report-snapshot") args.reportSnapshot = true;
    else if (a === "--errors") args.errors = true;
    else if (a === "--incremental") args.incremental = true;
    else if (a === "--watch") args.watch = true;
    else if (a === "--rollup") args.rollup = true;
    else if (a === "--interval-ms") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--interval-ms 需要一个数字");
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) throw new Error(`--interval-ms 非法：${v}`);
      args.intervalMs = n;
      i += 1;
    }
    else if (a === "--budget") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--budget 需要一个数字");
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) throw new Error(`--budget 非法：${v}`);
      args.budget = n;
      i += 1;
    }
    else if (a === "--status") args.status = true;
    else if (a === "--json") args.json = true;
    else if (a === "--force") args.force = true;
    else if (a === "--verbose" || a === "-v") args.verbose = true;
    else if (a === "--cursor") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--cursor 需要一个值");
      args.cursor = v;
      i += 1;
    } else if (a === "--ids") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--ids 需要一个值（逗号分隔的 exerciseId）");
      args.ids = v;
      i += 1;
    } else if (a === "--help" || a === "-h") {
      console.log(
        [
          "用法：npm run sync -- <命令>",
          "",
          "采集（写库）",
          "  --history              全量回填练习历史，游标翻页到 cursor=null        [写]",
          "  --reports              补 report_fetched_at IS NULL 的场次（不刷新过期） [写]",
          "  --reports --force      全部 status=1 场次重拉（怀疑数据过期时用）      [写]",
          "  --reports --ids a,b,c  只拉指定 exerciseId（不在库的记 absent，不建行）[写]",
          "  --details              补 detail_fetched_at IS NULL 的练习明细         [写]",
          "  --details --force      全部练习重拉明细（无 report 闸门）             [写]",
          "  --details --ids a,b,c  只补指定 exerciseId 的明细                     [写]",
          "  --report-snapshot      拉一次用户报告，写快照 + 考点树（append-only） [写]",
          "  --errors               同步错题清单与生命周期（按自然日判定清除）      [写]",
          "  --incremental          日常增量：history→reports→details，可反复重入  [写]",
          "  --incremental --budget N  每类最多处理 N 场（默认 40）               [写]",
          "  --incremental --json   单行 JSON 结果（进度日志走 stderr）          [写]",
          "  --watch                常驻增量：每轮结束再睡，Ctrl-C 优雅退出       [写]",
          "  --watch --interval-ms N  轮询间隔（默认 SYNC_INTERVAL_MS 或 300000） [写]",
          "  --rollup               全量重算 daily_rollup（手动修复入口）          [写]",
          "",
          "  --history / --reports / --details / --incremental 成功后会自动重算",
          "  daily_rollup；--rollup 保留为手动修复入口。",
          "",
          "只读",
          "  --status               运维面板：库大小 / 行数 / 待处理 / 新鲜度      [只读]",
          "  --status --verbose     加上状态分布与最近 5 次同步（含 duration）     [只读]",
          "  --status --json        单行 JSON（stdout 无符号、无日志）              [只读]",
          "  --help                 本帮助                                          [只读]",
          "",
          "日常用 --incremental；--reports 只补「从没拉过」的，不刷新过期数据。",
          "常驻用 --watch；它隐含 --incremental，不支持 --json，也不与单次采集命令混用。",
          "",
          "退出码",
          "  0 = ok / 被锁跳过（--incremental / --watch；JSON 里 status=\"locked\"）",
          "  1 = failed / auth_error",
          "  2 = locked（单发写命令：--history/--reports/--details/--report-snapshot/--errors/--rollup）",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${a}`);
    }
  }
  // --ids 隐含对应命令：给了 --details 就走明细，否则默认 --reports
  if (args.ids && !args.reports && !args.details && !args.history) args.reports = true;
  return args;
}

/**
 * 采集写事务提交之后重算 daily_rollup。
 *
 * 为什么不塞进采集事务：
 *   - 重算失败不能回滚已写入的采集数据；
 *   - 全量 DELETE + INSERT 会放大单个采集事务的锁时间。
 *
 * 审计策略：
 *   - 成功不写 sync_runs。rollup 是采集的附属动作，不是独立任务；
 *     5 分钟一次增量若每次都记，会每天多 288 条，淹没真正的采集日志。
 *   - 失败才写一条 sync_runs(mode='rollup', status='failed')，并打印警告，
 *     不改变本次采集命令的 exitCode。
 *   - 需要 rollup 新鲜度时读 daily_rollup.recomputed_at（T5.1）。
 */
function recomputeRollupAfterWrite(db: DatabaseSync): void {
  const startedAt = Date.now();
  try {
    const r = recomputeDailyRollup(db);
    console.log(
      `↻ daily_rollup 重算: ${r.days} 天 / ${r.sessions} 场 / ` +
        `${r.answered} 已答 / ${r.secondsKnown} 秒 / ${r.timedSessions} 场有耗时`,
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`⚠ daily_rollup 重算失败（采集数据已保留）：${msg}`);
    try {
      db.prepare(
        `INSERT INTO sync_runs
           (mode, started_at, finished_at, status, requests, failed, error)
         VALUES ('rollup', ?, ?, 'failed', 0, 1, ?)`,
      ).run(startedAt, Date.now(), msg);
    } catch (finishError) {
      console.error(
        `⚠ 无法写入 rollup 失败记录：${
          finishError instanceof Error ? finishError.message : String(finishError)
        }`,
      );
    }
  }
}

interface SyncRunInfo {
  id: number;
  mode: string;
  startedAt: number;
  startedAtLocal: string;
  finishedAt: number | null;
  status: string;
  requests: number;
  failed: number;
  durationMs: number | null;
  error: string | null;
}

interface FreshnessInfo {
  ageMs: number | null;
  level: "ok" | "warn" | "stale" | "never";
  label: string;
}

interface StatusData {
  db: { path: string; bytes: number; walBytes: number };
  tables: {
    sessions: number;
    session_chapters: number;
    session_keypoints: number;
    answers: number;
    report_snapshots: number;
    keypoint_stats: number;
    keypoint_catalog: number;
    wrong_active: number;
  };
  pending: { report: number; detail: number };
  lastRun: SyncRunInfo | null;
  lastSuccess: SyncRunInfo | null;
  freshness: FreshnessInfo;
  verbose?: {
    reportStatus: Array<{ status: string; n: number }>;
    detailStatus: Array<{ status: string; n: number }>;
    sheetTypes: Array<{ sheet_type: number; total: number; completed: number }>;
    recentRuns: SyncRunInfo[];
  };
}

const LOCAL_TZ = "Asia/Shanghai";

function localTime(ms: number): string {
  return new Date(ms).toLocaleString("sv-SE", { timeZone: LOCAL_TZ });
}

function toRunInfo(row: {
  id: number;
  mode: string;
  started_at: number;
  finished_at: number | null;
  status: string;
  requests: number;
  failed: number;
  error: string | null;
}): SyncRunInfo {
  return {
    id: row.id,
    mode: row.mode,
    startedAt: row.started_at,
    startedAtLocal: localTime(row.started_at),
    finishedAt: row.finished_at,
    status: row.status,
    requests: row.requests,
    failed: row.failed,
    durationMs: row.finished_at === null ? null : row.finished_at - row.started_at,
    error: row.error,
  };
}

function freshnessOf(now: number, lastSuccess: SyncRunInfo | null): FreshnessInfo {
  if (!lastSuccess) {
    return { ageMs: null, level: "never", label: "从未成功同步" };
  }
  const ageMs = Math.max(0, now - lastSuccess.startedAt);
  const ageH = ageMs / 3_600_000;
  const level = ageH < 6 ? "ok" : ageH <= 24 ? "warn" : "stale";
  const label =
    level === "ok"
      ? "正常"
      : level === "warn"
        ? "超过 6 小时未同步"
        : "超过 24 小时未同步（检查定时任务）";
  return { ageMs, level, label };
}

function formatAge(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} 秒前`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} 分钟前`;
  if (ms < 86_400_000) return `${(ms / 3_600_000).toFixed(1)} 小时前`;
  return `${(ms / 86_400_000).toFixed(1)} 天前`;
}

function collectStatus(db: DatabaseSync, verbose: boolean): StatusData {
  const file = dbPath();
  let bytes = 0;
  let walBytes = 0;
  try {
    if (existsSync(file)) bytes = statSync(file).size;
    const wal = `${file}-wal`;
    if (existsSync(wal)) walBytes = statSync(wal).size;
  } catch {
    // 忽略：库可能刚被删
  }

  const count = (sql: string, ...p: Array<number | string>): number =>
    (db.prepare(sql).get(...p) as unknown as { n: number }).n;

  // 待处理队列（与增量选择器同条件，now 算一次）
  const now = Date.now();
  const guard = now + 86_400_000;
  const reportPending = count(
    `SELECT COUNT(*) AS n FROM sessions
      WHERE status = 1
        AND (report_fetched_at IS NULL OR updated_time > report_fetched_at OR report_fetched_at > ?)
        AND (report_status IS NULL OR report_status NOT IN ('absent'))
        AND report_attempts < 3`,
    guard,
  );
  const detailPending = count(
    `SELECT COUNT(*) AS n FROM sessions
      WHERE status = 1
        AND sheet_type NOT IN (1, 2)
        AND report_fetched_at IS NOT NULL
        AND (detail_fetched_at IS NULL OR updated_time > detail_fetched_at OR detail_fetched_at > ?)
        AND (detail_status IS NULL OR detail_status NOT IN ('absent', 'not_applicable'))
        AND detail_attempts < 3`,
    guard,
  );

  const runCols = "id, mode, started_at, finished_at, status, requests, failed, error";
  const lastRow = db
    .prepare(`SELECT ${runCols} FROM sync_runs ORDER BY id DESC LIMIT 1`)
    .get() as unknown as Parameters<typeof toRunInfo>[0] | undefined;
  const lastOkRow = db
    .prepare(`SELECT ${runCols} FROM sync_runs WHERE status = 'ok' ORDER BY id DESC LIMIT 1`)
    .get() as unknown as Parameters<typeof toRunInfo>[0] | undefined;

  const lastRun = lastRow ? toRunInfo(lastRow) : null;
  const lastSuccess = lastOkRow ? toRunInfo(lastOkRow) : null;

  const data: StatusData = {
    db: { path: path.relative(process.cwd(), file), bytes, walBytes },
    tables: {
      sessions: count("SELECT COUNT(*) AS n FROM sessions"),
      session_chapters: count("SELECT COUNT(*) AS n FROM session_chapters"),
      session_keypoints: count("SELECT COUNT(*) AS n FROM session_keypoints"),
      answers: count("SELECT COUNT(*) AS n FROM answers"),
      report_snapshots: count("SELECT COUNT(*) AS n FROM report_snapshots"),
      keypoint_stats: count("SELECT COUNT(*) AS n FROM keypoint_stats"),
      keypoint_catalog: count("SELECT COUNT(*) AS n FROM keypoint_catalog"),
      wrong_active: count("SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL"),
    },
    pending: { report: reportPending, detail: detailPending },
    lastRun,
    lastSuccess,
    freshness: freshnessOf(now, lastSuccess),
  };

  if (verbose) {
    const byReport = db
      .prepare(
        "SELECT COALESCE(report_status, '(未拉)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1 ORDER BY 1",
      )
      .all() as unknown as Array<{ s: string; n: number }>;
    const byDetail = db
      .prepare(
        "SELECT COALESCE(detail_status, '(未拉)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1 ORDER BY 1",
      )
      .all() as unknown as Array<{ s: string; n: number }>;
    const sheet = db
      .prepare(
        `SELECT sheet_type, COUNT(*) AS total,
                SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed
           FROM sessions GROUP BY sheet_type ORDER BY sheet_type`,
      )
      .all() as unknown as Array<{ sheet_type: number; total: number; completed: number }>;
    const runs = db
      .prepare(`SELECT ${runCols} FROM sync_runs ORDER BY id DESC LIMIT 5`)
      .all() as unknown as Array<Parameters<typeof toRunInfo>[0]>;

    data.verbose = {
      reportStatus: byReport.map((r) => ({ status: r.s, n: r.n })),
      detailStatus: byDetail.map((r) => ({ status: r.s, n: r.n })),
      sheetTypes: sheet,
      recentRuns: runs.map(toRunInfo),
    };
  }

  return data;
}

/**
 * 运维面板（T1.9）
 *
 * 分级：
 *   默认          → 库大小、各表行数、待处理队列、上次同步 / 新鲜度（≤ 25 行）
 *   --verbose     → 加采集状态分布、最近 5 次 sync_runs（含 duration）
 *
 * 符号约定：< 6h ✓ / 6–24h ⚠ / > 24h ⚠⚠
 * --json 模式只输出布尔与数值，**不带任何符号**。
 */
function showStatus(db: DatabaseSync, verbose = false, json = false): void {
  const data = collectStatus(db, verbose);

  if (json) {
    process.stdout.write(`${JSON.stringify(data)}\n`);
    return;
  }

  const fmtBytes = (n: number) => {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  };
  const mark =
    data.freshness.level === "ok"
      ? "✓"
      : data.freshness.level === "warn"
        ? "⚠"
        : "⚠⚠";

  const t = data.tables;
  console.log(`库: ${data.db.path}  ${fmtBytes(data.db.bytes)}（WAL ${fmtBytes(data.db.walBytes)}）`);
  console.log(
    `sessions ${t.sessions} | chapters ${t.session_chapters} | keypoints ${t.session_keypoints} | answers ${t.answers}`,
  );
  console.log(
    `snapshots ${t.report_snapshots} | stats ${t.keypoint_stats} | catalog ${t.keypoint_catalog} | 活跃错题 ${t.wrong_active}`,
  );
  console.log(`待处理: report ${data.pending.report} | detail ${data.pending.detail}`);

  if (!data.lastRun) {
    console.log("上次同步: （无记录）");
  } else {
    const dur =
      data.lastRun.durationMs === null ? "运行中" : `${(data.lastRun.durationMs / 1000).toFixed(1)}s`;
    console.log(
      `上次同步: ${data.lastRun.startedAtLocal}  ${data.lastRun.mode}  ${data.lastRun.status}` +
        `  requests=${data.lastRun.requests} failed=${data.lastRun.failed}  ${dur}` +
        (data.lastRun.error ? `  err=${data.lastRun.error.slice(0, 60)}` : ""),
    );
  }

  const fresh = data.freshness;
  const age = fresh.ageMs === null ? "" : `（${formatAge(fresh.ageMs)}）`;
  console.log(
    fresh.ageMs === null
      ? `新鲜度: ${mark} ${fresh.label}`
      : `新鲜度: ${data.lastSuccess?.startedAtLocal ?? "-"}${age} ${mark} ${fresh.label}`,
  );

  if (!verbose || !data.verbose) return;

  // ── 以下仅 --verbose ────────────────────────────────────────────────
  console.log("");
  console.log("report_status 分布：");
  for (const r of data.verbose.reportStatus) console.log(`  ${r.status.padEnd(14)} ${r.n}`);

  console.log("detail_status 分布：");
  for (const r of data.verbose.detailStatus) console.log(`  ${r.status.padEnd(14)} ${r.n}`);

  console.log("");
  console.log("sheet_type  total  completed");
  for (const r of data.verbose.sheetTypes) {
    console.log(
      `${String(r.sheet_type).padStart(9)}  ${String(r.total).padStart(5)}  ${String(r.completed).padStart(9)}`,
    );
  }

  console.log("");
  console.log("最近 5 次同步：");
  if (data.verbose.recentRuns.length === 0) {
    console.log("  （无记录）");
    return;
  }
  for (const r of data.verbose.recentRuns) {
    const dur = r.durationMs === null ? "—" : `${(r.durationMs / 1000).toFixed(1)}s`;
    console.log(
      `  ${r.startedAtLocal}  ${r.mode.padEnd(15)}  ${r.status.padEnd(13)}  ` +
        `requests=${String(r.requests).padStart(3)} failed=${r.failed} ${dur.padStart(6)}` +
        (r.error ? `  err=${r.error.slice(0, 60)}` : ""),
    );
  }
}

function printSessionResult(r: SyncSessionResult): void {
  console.log(
    `requests=${r.requests} ok=${r.okCount} absent=${r.absentCount}` +
      ` invalid=${r.invalidCount} error=${r.errorCount} skipped=${r.skippedCount}`,
  );
  if (r.applied.length > 0) {
    const chapters = r.applied.reduce((s, a) => s + a.chapters, 0);
    const keypoints = r.applied.reduce((s, a) => s + a.keypoints, 0);
    const sources = r.applied.reduce(
      (acc, a) => ({
        chapter: acc.chapter + a.nameSources.chapter,
        keypoint: acc.keypoint + a.nameSources.keypoint,
        missing: acc.missing + a.nameSources.missing,
      }),
      { chapter: 0, keypoint: 0, missing: 0 },
    );
    console.log(`写入 chapters=${chapters} keypoints=${keypoints}`);
    console.log(
      `name_source: chapter=${sources.chapter} keypoint=${sources.keypoint} missing=${sources.missing}`,
    );
  }
  if (r.failures.length > 0) {
    const summary = summarizeFailures(r.failures);
    if (summary) console.log(`失败明细: ${summary}`);
  }
}

interface IncrementalCounts {
  okCount: number;
  absentCount: number;
  invalidCount: number;
  errorCount: number;
  skippedCount: number;
  remaining: number;
}

/**
 * 把 report/detail 的结果汇总成 --json 的计数字段。
 *
 * 这里只读 syncIncremental 已经返回的子结果，不重新查库，也不改选择逻辑。
 * okCount 是 report + detail 两个阶段的成功操作数之和，不是去重后的场次数。
 * detail 的 notApplicable（真题永久排除）不计入 skipped：它不是「这次跳过」，
 * 而是「永远不适用」。
 */
function incrementalCounts(result: SyncIncrementalResult | null): IncrementalCounts {
  const report = result?.report;
  const detail = result?.detail;

  return {
    okCount: (report?.ok ?? 0) + (detail?.ok ?? 0),
    absentCount: (report?.absent ?? 0) + (detail?.absent ?? 0),
    invalidCount: (report?.invalid ?? 0) + (detail?.invalid ?? 0),
    errorCount: (report?.error ?? 0) + (detail?.error ?? 0),
    skippedCount: (report?.skipped ?? 0) + (detail?.skipped ?? 0),
    remaining: (report?.remaining ?? 0) + (detail?.remaining ?? 0),
  };
}

interface IncrementalRunSummary {
  ok: boolean;
  status: string;
  requests: number;
  inserted: number;
  updated: number;
  remaining: number;
  error: string | null;
  durationMs: number;
}

interface IncrementalRunOptions {
  budget?: number;
  verbose?: boolean;
  /** 单次运行用：stdout 只留一行 JSON，进度日志走 stderr */
  json?: boolean;
}

/**
 * 跑一轮增量同步（T6.1 从 main 抽出）。
 *
 * 每次调用独立开写连接、写一条 sync_runs、必要时重算 rollup，然后关闭。
 * --watch 复用这个函数，保证「单次运行」与「常驻轮询」的选择逻辑、
 * 状态判定、日志格式完全一致。
 *
 * 退出码由调用方决定：watch 模式下一轮失败不应结束进程。
 */
async function runIncrementalOnce(
  options: IncrementalRunOptions = {},
): Promise<IncrementalRunSummary> {
  const jsonMode = options.json === true;
  const startedAt = Date.now();
  const originalLog = console.log;

  let db: DatabaseSync | null = null;
  let runId: number | null = null;
  let result: SyncIncrementalResult | null = null;
  let needsRollup = false;
  let status = "failed";
  let requests = 0;
  let error: string | null = null;
  let emitted = false;

  /**
   * JSON 模式只允许 stdout 出现这一行。
   *
   * 用 writeSync 而不是 console.log / process.stdout.write：
   *  - 信号处理器里也能同步写完再退出；
   *  - 不会被其他异步日志插队。
   */
  const emitJson = (): void => {
    if (emitted) return;
    emitted = true;

    const counts = incrementalCounts(result);
    const failedCount =
      counts.absentCount + counts.invalidCount + counts.errorCount;
    const payload = {
      ok: status === "ok",
      status,
      requests,
      okCount: counts.okCount,
      absentCount: counts.absentCount,
      invalidCount: counts.invalidCount,
      errorCount: counts.errorCount,
      skippedCount: counts.skippedCount,
      remaining: counts.remaining,
      failed:
        failedCount > 0
          ? failedCount
          : status === "ok" || status === "locked"
            ? 0
            : 1,
      durationMs: Date.now() - startedAt,
      error,
    };

    try {
      writeSync(1, `${JSON.stringify(payload)}\n`);
    } catch {
      // stdout 已关闭时不再重试；退出码仍由调用方设置
    }
  };

  /**
   * SIGINT / SIGTERM 也输出一行 JSON。SIGKILL 无法捕获，由 /api/sync
   * 的超时分支返回 504。
   */
  const onSignal = (signal: NodeJS.Signals): void => {
    if (emitted) process.exit(signal === "SIGINT" ? 130 : 143);

    if (db !== null && runId !== null) {
      try {
        finishRun(
          db,
          runId,
          "failed",
          result?.totalRequests ?? 0,
          1,
          `收到 ${signal}`,
        );
      } catch {
        // 进程即将退出；sync_runs 留给下一次的 10 分钟僵尸窗口兜底
      }
    }

    status = "failed";
    requests = result?.totalRequests ?? 0;
    error = `收到 ${signal}`;
    emitJson();
    process.exit(signal === "SIGINT" ? 130 : 143);
  };

  if (jsonMode) {
    // 本分支内所有进度日志走 stderr，stdout 只留最后一行 JSON。
    console.log = (...data: unknown[]) => console.error(...data);
    process.once("SIGINT", onSignal);
    process.once("SIGTERM", onSignal);
  }

  try {
    const writer = openWriter();
    db = writer;
    const currentRunId = beginRun(writer, "incremental");
    runId = currentRunId;

    console.log("增量同步（history → reports → details，可反复重入）");
    result = await withHeartbeat(writer, currentRunId, () =>
      syncIncremental(writer, {
        budget: options.budget,
        verbose: options.verbose,
        selfRunId: currentRunId,
      }),
    );

    // 只有确实写入新数据时才重算 daily_rollup，空跑与 locked 不触发无效写事务
    if (hasIncrementalWrites(result)) needsRollup = true;

    for (const line of formatIncrementalResult(result)) console.log(line);

    if (result.status === "locked") {
      console.log(`跳过：${result.error}`);
      finishRun(db, runId, "locked", 0, 0, result.error);
      status = "locked";
      requests = 0;
      error = result.error;
    } else if (result.status === "auth_error") {
      console.error(friendlyError(new Error(result.error ?? "登录已失效")));
      finishRun(db, runId, "auth_error", result.totalRequests, 1, result.error);
      status = "auth_error";
      requests = result.totalRequests;
      error = result.error;
    } else {
      if (!result.ok && result.error) console.error(`✗ ${result.error}`);
      finishRun(
        db,
        runId,
        result.status,
        result.totalRequests,
        result.status === "ok" ? 0 : 1,
        result.error,
      );
      status = result.status;
      requests = result.totalRequests;
      error = result.error;
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(friendlyError(e));

    if (db !== null && runId !== null) {
      finishRun(db, runId, "failed", result?.totalRequests ?? 0, 1, message);
    }

    status = "failed";
    requests = result?.totalRequests ?? 0;
    error = message;
  } finally {
    if (db !== null) {
      if (needsRollup) recomputeRollupAfterWrite(db);
      try {
        db.close();
      } catch {
        // 关闭失败不覆盖真正的错误
      }
    }

    if (jsonMode) {
      process.off("SIGINT", onSignal);
      process.off("SIGTERM", onSignal);
      emitJson();
      console.log = originalLog;
    }
  }

  const counts = incrementalCounts(result);
  return {
    ok: status === "ok",
    status,
    requests,
    inserted: result?.history.inserted ?? 0,
    updated: result?.history.updated ?? 0,
    remaining: counts.remaining,
    error,
    durationMs: Date.now() - startedAt,
  };
}

interface WatchInterval {
  value: number;
  source: string;
}

/**
 * 轮询间隔优先级：--interval-ms > SYNC_INTERVAL_MS > 300000，最小 1000。
 */
function resolveWatchInterval(cliValue: number | undefined): WatchInterval {
  let value: number;
  let source: string;

  if (cliValue !== undefined) {
    value = cliValue;
    source = "--interval-ms";
  } else {
    const rawEnv = process.env.SYNC_INTERVAL_MS;
    if (rawEnv !== undefined && rawEnv.trim() !== "") {
      value = Number(rawEnv);
      source = "SYNC_INTERVAL_MS";
    } else {
      value = 300_000;
      source = "默认 300000";
    }
  }

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${source} 必须是正整数毫秒，当前为 ${String(value)}`);
  }

  if (value < 1000) {
    console.log(`⚠ ${source}=${value}ms 小于最小值，按 1000ms 执行`);
    value = 1000;
  }

  return { value, source };
}

/**
 * 常驻增量同步（--watch）。
 *
 * 串行：上一轮结束后才 sleep，sleep 结束再开下一轮，绝不叠加。
 * 信号：
 *  - 睡眠中收到 SIGINT/SIGTERM → 立即退出；
 *  - 运行中收到 → 记下信号，跑完当前轮再退出；
 *  - 第二次信号 → 立即退出（130/143）。
 */
async function runWatch(options: {
  intervalMs: number;
  budget?: number;
  verbose?: boolean;
}): Promise<void> {
  let stopSignal: NodeJS.Signals | null = null;
  let inRound = false;
  let wakeSleep: (() => void) | null = null;
  /** 信号在「本轮结束」与「sleep 安装 wakeSleep」之间到达时的暂存位 */
  let wakePending = false;
  let rounds = 0;

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        wakeSleep = null;
        resolve();
      }, ms);
      wakeSleep = () => {
        clearTimeout(timer);
        wakeSleep = null;
        resolve();
      };
      // 先检查暂存位：信号早于 wakeSleep 安装时立即醒来，不丢唤醒
      if (wakePending) {
        wakePending = false;
        wakeSleep();
      }
    });

  const wakeSignal = (): void => {
    if (wakeSleep !== null) wakeSleep();
    else wakePending = true;
  };

  const onSignal = (signal: NodeJS.Signals): void => {
    if (stopSignal !== null) {
      console.error(`\n再次收到 ${signal}，立即退出`);
      process.exit(signal === "SIGINT" ? 130 : 143);
    }

    stopSignal = signal;
    if (inRound) {
      console.log(`\n收到 ${signal}：当前轮结束后退出（不中断写入）`);
    } else {
      console.log(`\n收到 ${signal}：退出 watch`);
      wakeSignal();
    }
  };

  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  console.log(
    `watch 模式：每 ${Math.round(options.intervalMs / 1000)} 秒一轮增量` +
      `（history → reports → details）；Ctrl-C 退出`,
  );

  try {
    while (stopSignal === null) {
      rounds += 1;
      inRound = true;
      const roundStartedAt = Date.now();
      const summary = await runIncrementalOnce({
        budget: options.budget,
        verbose: options.verbose,
      });
      inRound = false;

      const duration = ((Date.now() - roundStartedAt) / 1000).toFixed(1);
      console.log(
        `[watch ${localTime(roundStartedAt)}] 第 ${rounds} 轮 ${summary.status}` +
          ` requests=${summary.requests} inserted=${summary.inserted}` +
          ` updated=${summary.updated} remaining=${summary.remaining} ${duration}s`,
      );
      if (summary.status !== "ok") {
        console.error(`  ✗ ${summary.status}${summary.error ? `: ${summary.error}` : ""}`);
      }

      if (stopSignal !== null) break;

      const nextAt = localTime(Date.now() + options.intervalMs);
      console.log(`  下次轮询：${nextAt}（${options.intervalMs}ms 后）`);
      await sleep(options.intervalMs);
    }
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }

  console.log(`watch 已退出（共 ${rounds} 轮）`);
}

async function runLockedPhase(
  db: DatabaseSync,
  mode: string,
  state: { runExplicitRollup: boolean },
  execute: (runId: number) => Promise<"continue" | "stop">,
): Promise<"continue" | "stop"> {
  const runId = beginRun(db, mode);
  const blockedBy = findRunningWrite(db, Date.now(), runId, LOCK_STALE_MS);
  if (blockedBy !== null) {
    const message = `上一轮写任务仍在运行（sync_runs.id=${blockedBy}），本次跳过`;
    console.log(message);
    finishRun(db, runId, "locked", 0, 0, message);
    state.runExplicitRollup = false;
    process.exitCode = 2;
    return "stop";
  }
  return execute(runId);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.watch) {
    const conflicts = [
      args.history ? "--history" : null,
      args.reports ? "--reports" : null,
      args.details ? "--details" : null,
      args.reportSnapshot ? "--report-snapshot" : null,
      args.errors ? "--errors" : null,
      args.status ? "--status" : null,
      args.rollup ? "--rollup" : null,
      args.ids ? "--ids" : null,
      args.cursor ? "--cursor" : null,
      args.force ? "--force" : null,
    ].filter((v): v is string => v !== null);

    if (conflicts.length > 0) {
      throw new Error(`--watch 不能与 ${conflicts.join(" / ")} 混用`);
    }
    if (args.json) {
      throw new Error("--watch 不支持 --json（--json 仅用于单次 --status/--incremental）");
    }
    // --watch 隐含 --incremental
    args.incremental = true;
  }

  if (args.intervalMs !== undefined && !args.watch) {
    throw new Error("--interval-ms 只能与 --watch 一起使用");
  }

  if (!args.history && !args.reports && !args.details && !args.reportSnapshot && !args.errors && !args.incremental && !args.status && !args.rollup) {
    console.log("没有任何命令。用 --help 查看用法。");
    return;
  }

  // --watch 是常驻编排：单轮逻辑复用 runIncrementalOnce
  if (args.watch) {
    const interval = resolveWatchInterval(args.intervalMs);
    console.log(`轮询间隔：${interval.value}ms（来源：${interval.source}）`);
    await runWatch({
      intervalMs: interval.value,
      budget: args.budget,
      verbose: args.verbose,
    });
    return;
  }

  // --incremental 是独立编排，不与其它命令混用
  if (args.incremental) {
    const summary = await runIncrementalOnce({
      budget: args.budget,
      verbose: args.verbose,
      json: args.json,
    });

    // 保持原有退出码语义：locked / partial 不算失败，failed / auth_error 算。
    if (summary.status === "failed" || summary.status === "auth_error") {
      process.exitCode = 1;
    }
    return;
  }

  // --status 是纯读命令：用只读连接，绝不写库
  if (args.status) {
    const db = openReader();
    try {
      showStatus(db, args.verbose, args.json);
    } finally {
      db.close();
    }
    return;
  }

  // 写库命令的进度日志走 stdout；--json 目前仅支持 --status 与 --incremental
  if (args.json) {
    throw new Error("--json 目前仅支持 --status 与 --incremental");
  }

  const db = openWriter();
  // 区分「本次已有业务写入」与「显式 --rollup」：locked 只跳过显式 rollup，绝不抹掉前序阶段已写数据。
  let dataWritten = false;
  const rollupState = { runExplicitRollup: args.rollup };
  try {
    // --history 与 --reports 可同时执行：先建/更新 sessions，再拉 report
    if (args.history) {
      const outcome = await runLockedPhase(
        db,
        "history",
        rollupState,
        async (runId) => {
          let result: SyncHistoryResult | null = null;
          try {
            console.log("拉取练习历史（每页 30 条，游标翻页直到 cursor=null）");
            result = await withHeartbeat(db, runId, () =>
              syncHistory(db, {
                startCursor: args.cursor,
                verbose: args.verbose || Boolean(args.cursor),
              }),
            );
            if (result.inserted > 0 || result.updated > 0) {
              dataWritten = true;
            }

            if (!result.ok) {
              console.error(`✗ 中止：${result.error}`);
              console.error(
                `  requests=${result.requests} received=${result.received} unique=${result.unique}（未写库）`,
              );
              finishRun(db, runId, result.status, result.requests, 1, result.error);
              process.exitCode = 1;
              return "stop";
            }

            console.log(
              `✓ requests=${result.requests} received=${result.received} unique=${result.unique}` +
                ` inserted=${result.inserted} updated=${result.updated} deduped=${result.deduped}`,
            );
            finishRun(db, runId, "ok", result.requests, 0, null);
            printHistoryStats(db);
            return "continue";
          } catch (e) {
            console.error(friendlyError(e));
            finishRun(
              db,
              runId,
              "failed",
              result?.requests ?? 0,
              1,
              e instanceof Error ? e.message : String(e),
            );
            process.exitCode = 1;
            return "stop";
          }
        },
      );
      if (outcome === "stop") return;

      if (!args.reports) {
        if (args.details) console.log("");
      } else {
        console.log("");
      }
    }
    if (args.reports) {
      const outcome = await runLockedPhase(
        db,
        "session_report",
        rollupState,
        async (runId) => {
          let result: SyncSessionResult | null = null;
          try {
            const ids = parseIds(args.ids);
            if (ids) {
              console.log(`拉取指定会话的 report：${ids.join(", ")}`);
            } else if (args.force) {
              console.log("强制重拉全部 status=1 会话的 report（忽略断点）");
            } else {
              console.log("拉取待补 report 的会话（断点判据：report_fetched_at IS NULL）");
            }

            result = await withHeartbeat(db, runId, () =>
              syncSession(db, {
                ids,
                force: args.force,
                verbose: args.verbose,
              }),
            );
            if (result.okCount > 0) {
              dataWritten = true;
            }

            printSessionResult(result);

            const failed = result.absentCount + result.invalidCount + result.errorCount;
            finishRun(db, runId, result.status, result.requests, failed, summarizeFailures(result.failures));

            if (result.status === "auth_error") {
              console.error(friendlyError(new Error(result.error ?? "登录已失效")));
              console.error("已成功的场次已保留；更新 cookie 后重跑即可续跑。");
              process.exitCode = 1;
              return "stop";
            }

            if (result.status === "failed") process.exitCode = 1;
            return "continue";
          } catch (e) {
            console.error(friendlyError(e));
            finishRun(
              db,
              runId,
              "failed",
              result?.requests ?? 0,
              1,
              e instanceof Error ? e.message : String(e),
            );
            process.exitCode = 1;
            return "continue";
          }
        },
      );
      if (outcome === "stop") return;
    }

    if (args.details) {
      console.log("");

      // ── T1.5 逐题明细 ──────────────────────────────────────────────────
      const outcome = await runLockedPhase(
        db,
        "session_detail",
        rollupState,
        async (detailRunId) => {
          let detailResult: SyncDetailResult | null = null;
          try {
            const ids = parseIds(args.ids);
            if (ids) {
              console.log(`补指定会话的逐题明细：${ids.join(", ")}`);
            } else if (args.force) {
              console.log("强制重拉全部练习的逐题明细（忽略断点）");
            } else {
              console.log("补逐题明细（断点判据：detail_fetched_at IS NULL；真题永久排除）");
            }

            detailResult = await withHeartbeat(db, detailRunId, () =>
              syncDetail(db, {
                ids,
                force: args.force,
                verbose: args.verbose,
              }),
            );
            if (detailResult.okCount > 0 || detailResult.updatedRows > 0) {
              dataWritten = true;
            }

            console.log(
              `requests=${detailResult.requests} ok=${detailResult.okCount}` +
                ` absent=${detailResult.absentCount} invalid=${detailResult.invalidCount}` +
                ` error=${detailResult.errorCount} skipped=${detailResult.skippedCount}` +
                ` not_applicable=${detailResult.notApplicableCount}`,
            );
            if (detailResult.missingSkeletonCount > 0) {
              console.log(
                `⚠ ${detailResult.missingSkeletonCount} 场缺 answers 骨架，请先跑 ` +
                  `npm run sync -- --reports --force 再重试`,
              );
            }
            console.log(
              `updated=${detailResult.updatedRows} timed=${detailResult.timedRows}` +
                ` orphan=${detailResult.orphanEntries}`,
            );
            const detailFailures = summarizeDetailFailures(detailResult.failures);
            if (detailFailures) console.log(`失败明细: ${detailFailures}`);

            const detailFailed =
              detailResult.absentCount + detailResult.invalidCount + detailResult.errorCount;
            finishRun(
              db,
              detailRunId,
              detailResult.status,
              detailResult.requests,
              detailFailed,
              detailFailures,
            );

            if (detailResult.status === "auth_error") {
              console.error(friendlyError(new Error(detailResult.error ?? "登录已失效")));
              process.exitCode = 1;
              return "stop";
            }
            if (detailResult.status === "failed") process.exitCode = 1;
            return "continue";
          } catch (e) {
            console.error(friendlyError(e));
            finishRun(
              db,
              detailRunId,
              "failed",
              detailResult?.requests ?? 0,
              1,
              e instanceof Error ? e.message : String(e),
            );
            process.exitCode = 1;
            return "continue";
          }
        },
      );
      if (outcome === "stop") return;
    }

    // ── T1.6 报告快照 ──────────────────────────────────────────────────
    if (args.reportSnapshot) {
      const outcome = await runLockedPhase(
        db,
        "report_snapshot",
        rollupState,
        async (snapRunId) => {
          let snapResult: SyncReportResult | null = null;
          try {
            console.log("拉取用户报告，写快照 + 考点树（append-only）");
            snapResult = await withHeartbeat(db, snapRunId, () =>
              syncReport(db, { verbose: args.verbose }),
            );

            if (!snapResult.ok) {
              console.error(`✗ ${snapResult.error ?? "快照写入失败"}`);
              finishRun(db, snapRunId, "failed", 1, 1, snapResult.error);
              process.exitCode = 1;
            } else {
              const m = snapResult.metrics;
              console.log(
                `snapshot_id=${snapResult.snapshotId} stats=${snapResult.statRows} 行 ` +
                  `catalog=${snapResult.catalogRows} 行（清理 ${snapResult.catalogDeleted}）`,
              );
              console.log(`depth 分布: ${JSON.stringify(snapResult.depthHistogram)}`);
              console.log(
                `口径: ${m?.quizName ?? "-"} | 预测分 ${m?.forecastScore?.toFixed(4) ?? "-"} | ` +
                  `答题 ${m?.answerCount ?? "-"}/${m?.correctCount ?? "-"} | ` +
                  `套数 ${m?.exerciseCount ?? "-"} | 天数 ${m?.exerciseDay ?? "-"}`,
              );
              finishRun(db, snapRunId, "ok", 1, 0, null);
            }
          } catch (e) {
            console.error(friendlyError(e));
            finishRun(
              db,
              snapRunId,
              "failed",
              1,
              1,
              e instanceof Error ? e.message : String(e),
            );
            process.exitCode = 1;
          }
          return "continue";
        },
      );
      if (outcome === "stop") return;
    }

    // ── T1.7 错题清单 ──────────────────────────────────────────────────
    if (args.errors) {
      const outcome = await runLockedPhase(
        db,
        "wrong_questions",
        rollupState,
        async (errRunId) => {
          let errResult: SyncErrorsResult | null = null;
          try {
            console.log("同步错题清单（父子重复按 questionId 去重；空树视为失败）");
            errResult = await withHeartbeat(db, errRunId, () =>
              syncErrors(db, { verbose: args.verbose }),
            );

            if (!errResult.ok) {
              console.error(`✗ ${errResult.error ?? "错题同步失败"}`);
              finishRun(db, errRunId, "failed", 2, 1, errResult.error);
              process.exitCode = 1;
            } else {
              console.log(
                `出现 ${errResult.present} 道 | 多标签 ${errResult.tags} 条 | ` +
                  `未出现累计 ${errResult.missed} 道 | 清除 ${errResult.cleared} 道 | ` +
                  `接口总数 ${errResult.apiCount ?? "-"}`,
              );
              console.log(
                `模块分布: ${errResult.byModule.map((m) => `${m.module}:${m.n}`).join(" | ")}`,
              );
              if (errResult.error) console.log(`⚠ ${errResult.error}`);
              finishRun(db, errRunId, "ok", 2, 0, errResult.error);
            }
          } catch (e) {
            console.error(friendlyError(e));
            finishRun(
              db,
              errRunId,
              "failed",
              2,
              1,
              e instanceof Error ? e.message : String(e),
            );
            process.exitCode = 1;
          }
          return "continue";
        },
      );
      if (outcome === "stop") return;
    }
  } finally {
    const shouldImplicitRollup = dataWritten;
    const shouldExplicitRollup = !dataWritten && rollupState.runExplicitRollup;
    dataWritten = false;
    rollupState.runExplicitRollup = false;
    if (shouldImplicitRollup) {
      // 隐式 rollup（前序采集实际写库后触发）：写锁已由本次采集承担
      recomputeRollupAfterWrite(db);
    } else if (shouldExplicitRollup) {
      // 显式 --rollup 是独立写命令：与采集共用同一把锁，拿不到就完全不写
      const outcome = runWithLock(db, "rollup", () =>
        recomputeRollupAfterWrite(db),
      );
      if (!outcome.ok) {
        console.log(outcome.message ?? "daily_rollup 重算已跳过");
        if (process.exitCode !== 1) process.exitCode = 2;
      }
    }
    db.close();
  }
}

try {
  await main();
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
