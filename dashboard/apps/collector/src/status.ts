import type { DatabaseSync } from "node:sqlite";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { dbPath } from "@kg/db";
import { summarizeFailures, type SyncSessionResult } from "./syncSession.ts";

export interface SyncRunInfo {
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

export interface FreshnessInfo {
  ageMs: number | null;
  level: "ok" | "warn" | "stale" | "never";
  label: string;
}

export interface StatusData {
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

export function localTime(ms: number): string {
  return new Date(ms).toLocaleString("sv-SE", { timeZone: LOCAL_TZ });
}

export function toRunInfo(row: {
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

export function freshnessOf(
  now: number,
  lastSuccess: SyncRunInfo | null,
): FreshnessInfo {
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

export function formatAge(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)} 秒前`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} 分钟前`;
  if (ms < 86_400_000) return `${(ms / 3_600_000).toFixed(1)} 小时前`;
  return `${(ms / 86_400_000).toFixed(1)} 天前`;
}

export function collectStatus(db: DatabaseSync, verbose: boolean): StatusData {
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

  const runCols =
    "id, mode, started_at, finished_at, status, requests, failed, error";
  const lastRow = db
    .prepare(`SELECT ${runCols} FROM sync_runs ORDER BY id DESC LIMIT 1`)
    .get() as unknown as Parameters<typeof toRunInfo>[0] | undefined;
  const lastOkRow = db
    .prepare(
      `SELECT ${runCols} FROM sync_runs WHERE status = 'ok' ORDER BY id DESC LIMIT 1`,
    )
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
      wrong_active: count(
        "SELECT COUNT(*) AS n FROM wrong_questions WHERE cleared_at IS NULL",
      ),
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
      .all() as unknown as Array<{
      sheet_type: number;
      total: number;
      completed: number;
    }>;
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
export function showStatus(
  db: DatabaseSync,
  verbose = false,
  json = false,
): void {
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
  console.log(
    `库: ${data.db.path}  ${fmtBytes(data.db.bytes)}（WAL ${fmtBytes(data.db.walBytes)}）`,
  );
  console.log(
    `sessions ${t.sessions} | chapters ${t.session_chapters} | keypoints ${t.session_keypoints} | answers ${t.answers}`,
  );
  console.log(
    `snapshots ${t.report_snapshots} | stats ${t.keypoint_stats} | catalog ${t.keypoint_catalog} | 活跃错题 ${t.wrong_active}`,
  );
  console.log(
    `待处理: report ${data.pending.report} | detail ${data.pending.detail}`,
  );

  if (!data.lastRun) {
    console.log("上次同步: （无记录）");
  } else {
    const dur =
      data.lastRun.durationMs === null
        ? "运行中"
        : `${(data.lastRun.durationMs / 1000).toFixed(1)}s`;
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

  console.log("");
  console.log("report_status 分布：");
  for (const r of data.verbose.reportStatus) {
    console.log(`  ${r.status.padEnd(14)} ${r.n}`);
  }

  console.log("detail_status 分布：");
  for (const r of data.verbose.detailStatus) {
    console.log(`  ${r.status.padEnd(14)} ${r.n}`);
  }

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
    const dur =
      r.durationMs === null ? "—" : `${(r.durationMs / 1000).toFixed(1)}s`;
    console.log(
      `  ${r.startedAtLocal}  ${r.mode.padEnd(15)}  ${r.status.padEnd(13)}  ` +
        `requests=${String(r.requests).padStart(3)} failed=${r.failed} ${dur.padStart(6)}` +
        (r.error ? `  err=${r.error.slice(0, 60)}` : ""),
    );
  }
}

export function printSessionResult(r: SyncSessionResult): void {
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
