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
import { openWriter, withTransaction } from "@kg/db";
import { friendlyError } from "@kg/fenbi";
import { printHistoryStats, syncHistory } from "./syncHistory.ts";
import type { SyncHistoryResult } from "./syncHistory.ts";
import { parseIds, summarizeFailures, syncSession } from "./syncSession.ts";
import type { SyncSessionResult } from "./syncSession.ts";
import { summarizeDetailFailures, syncDetail } from "./syncDetail.ts";
import type { SyncDetailResult } from "./syncDetail.ts";

interface Args {
  history: boolean;
  reports: boolean;
  details: boolean;
  status: boolean;
  verbose: boolean;
  force: boolean;
  cursor?: string;
  ids?: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    history: false,
    reports: false,
    details: false,
    status: false,
    verbose: false,
    force: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--history") args.history = true;
    else if (a === "--reports") args.reports = true;
    else if (a === "--details") args.details = true;
    else if (a === "--status") args.status = true;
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
          "  --history              全量回填练习历史（游标翻页直到 cursor=null）",
          "  --history --verbose    打印每页进度",
          "  --history --cursor X   从指定游标开始（仅用于验证翻页保险）",
          "  --reports              拉取所有 status=1 会话的单场 report（断点续跑）",
          "  --reports --force      忽略断点重拉全部 status=1 会话",
          "  --reports --ids a,b,c  只拉指定 exerciseId（不在库的记 absent，不建行）",
          "  --details              为 125 场练习补逐题明细（真题跳过，标 not_applicable）",
          "  --details --force      忽略断点重拉全部练习明细",
          "  --details --ids a,b,c  只补指定 exerciseId 的明细",
          "  --status               查看 sessions 现状与最近同步记录",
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

function beginRun(db: DatabaseSync, mode: string): number {
  const res = db
    .prepare("INSERT INTO sync_runs (mode, started_at, status) VALUES (?, ?, 'running')")
    .run(mode, Date.now());
  return Number(res.lastInsertRowid);
}

function finishRun(
  db: DatabaseSync,
  id: number,
  status: string,
  requests: number,
  failed: number,
  error: string | null,
): void {
  withTransaction(db, () => {
    db.prepare(
      `UPDATE sync_runs
          SET finished_at = ?, status = ?, requests = ?, failed = ?, error = ?
        WHERE id = ?`,
    ).run(Date.now(), status, requests, failed, error, id);
  });
}

function showStatus(db: DatabaseSync): void {
  printHistoryStats(db);

  const fetched = db
    .prepare("SELECT COUNT(*) AS n FROM sessions WHERE report_fetched_at IS NOT NULL")
    .get() as unknown as { n: number };
  const papers = db
    .prepare("SELECT COUNT(*) AS n FROM sessions WHERE paper_id IS NOT NULL")
    .get() as unknown as { n: number };
  const chapters = db
    .prepare("SELECT COUNT(*) AS n FROM session_chapters")
    .get() as unknown as { n: number };
  const keypoints = db
    .prepare("SELECT COUNT(*) AS n FROM session_keypoints")
    .get() as unknown as { n: number };

  console.log("");
  console.log(`report 已拉: ${fetched.n} / 151（sessions）`);
  console.log(`真题套数（paper_id 非空）: ${papers.n} / 26`);
  console.log(`session_chapters: ${chapters.n} / 263`);
  console.log(`session_keypoints: ${keypoints.n} / 4772`);

  const byStatus = db
    .prepare(
      "SELECT COALESCE(report_status, '(未拉)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1 ORDER BY 1",
    )
    .all() as unknown as Array<{ s: string; n: number }>;
  console.log("report_status 分布：");
  for (const r of byStatus) console.log(`  ${r.s.padEnd(12)} ${r.n}`);

  const answers = db.prepare("SELECT COUNT(*) AS n FROM answers").get() as unknown as {
    n: number;
  };
  const detailFetched = db
    .prepare("SELECT COUNT(*) AS n FROM sessions WHERE detail_fetched_at IS NOT NULL")
    .get() as unknown as { n: number };
  console.log("");
  console.log(`answers 行数: ${answers.n} / 4109`);
  console.log(`detail 已拉: ${detailFetched.n} / 125`);
  const byDetail = db
    .prepare(
      "SELECT COALESCE(detail_status, '(未拉)') AS s, COUNT(*) AS n FROM sessions GROUP BY 1 ORDER BY 1",
    )
    .all() as unknown as Array<{ s: string; n: number }>;
  console.log("detail_status 分布：");
  for (const r of byDetail) console.log(`  ${r.s.padEnd(15)} ${r.n}`);

  const last = db
    .prepare(
      `SELECT mode, started_at, status, requests, failed, error
         FROM sync_runs ORDER BY id DESC LIMIT 5`,
    )
    .all() as unknown as Array<{
    mode: string;
    started_at: number;
    status: string;
    requests: number;
    failed: number;
    error: string | null;
  }>;

  console.log("");
  console.log("最近 5 次同步：");
  if (last.length === 0) {
    console.log("  （无记录）");
    return;
  }
  for (const r of last) {
    const at = new Date(r.started_at).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai" });
    console.log(
      `  ${at}  ${r.mode.padEnd(14)}  ${r.status.padEnd(13)}  requests=${String(r.requests).padStart(3)} failed=${r.failed}` +
        (r.error ? `  err=${r.error.slice(0, 100)}` : ""),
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

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (!args.history && !args.reports && !args.details && !args.status) {
    console.log("没有任何命令。用 --help 查看用法。");
    return;
  }

  const db = openWriter();
  try {
    if (args.status) {
      showStatus(db);
      return;
    }

    // --history 与 --reports 可同时执行：先建/更新 sessions，再拉 report
    if (args.history) {
      const runId = beginRun(db, "history");
      let result: SyncHistoryResult | null = null;

      try {
        console.log("拉取练习历史（每页 30 条，游标翻页直到 cursor=null）");
        result = await syncHistory(db, {
          startCursor: args.cursor,
          verbose: args.verbose || Boolean(args.cursor),
        });

        if (!result.ok) {
          console.error(`✗ 中止：${result.error}`);
          console.error(
            `  requests=${result.requests} received=${result.received} unique=${result.unique}（未写库）`,
          );
          finishRun(db, runId, result.status, result.requests, 1, result.error);
          process.exitCode = 1;
          return;
        }

        console.log(
          `✓ requests=${result.requests} received=${result.received} unique=${result.unique}` +
            ` inserted=${result.inserted} updated=${result.updated} deduped=${result.deduped}`,
        );
        finishRun(db, runId, "ok", result.requests, 0, null);
        printHistoryStats(db);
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
        return;
      }

      if (!args.reports) {
        if (args.details) console.log("");
      } else {
        console.log("");
      }
    }

    if (args.reports) {
      const runId = beginRun(db, "session_report");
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

      result = await syncSession(db, {
        ids,
        force: args.force,
        verbose: args.verbose,
      });

      printSessionResult(result);

      const failed = result.absentCount + result.invalidCount + result.errorCount;
      finishRun(db, runId, result.status, result.requests, failed, summarizeFailures(result.failures));

      if (result.status === "auth_error") {
        console.error(friendlyError(new Error(result.error ?? "登录已失效")));
        console.error("已成功的场次已保留；更新 cookie 后重跑即可续跑。");
        process.exitCode = 1;
        return;
      }

      if (result.status === "failed") process.exitCode = 1;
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
    }
    }

    if (!args.details) return;
    console.log("");

    // ── T1.5 逐题明细 ──────────────────────────────────────────────────
    const detailRunId = beginRun(db, "session_detail");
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

      detailResult = await syncDetail(db, {
        ids,
        force: args.force,
        verbose: args.verbose,
      });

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
        return;
      }
      if (detailResult.status === "failed") process.exitCode = 1;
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
    }
  } finally {
    db.close();
  }
}

try {
  await main();
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
