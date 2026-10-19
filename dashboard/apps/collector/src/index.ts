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

interface Args {
  history: boolean;
  status: boolean;
  verbose: boolean;
  cursor?: string;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { history: false, status: false, verbose: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--history") args.history = true;
    else if (a === "--status") args.status = true;
    else if (a === "--verbose" || a === "-v") args.verbose = true;
    else if (a === "--cursor") {
      const v = argv[i + 1];
      if (v === undefined) throw new Error("--cursor 需要一个值");
      args.cursor = v;
      i += 1;
    } else if (a === "--help" || a === "-h") {
      console.log(
        [
          "用法：npm run sync -- <命令>",
          "",
          "  --history            全量回填练习历史（游标翻页直到 cursor=null）",
          "  --history --verbose  打印每页进度",
          "  --history --cursor X 从指定游标开始（仅用于验证翻页保险）",
          "  --status             查看 sessions 现状与最近同步记录",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`未知参数：${a}`);
    }
  }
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
      `  ${at}  ${r.mode.padEnd(12)}  ${r.status.padEnd(13)}  requests=${String(r.requests).padStart(3)} failed=${r.failed}` +
        (r.error ? `  err=${r.error}` : ""),
    );
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (!args.history && !args.status) {
    console.log("没有任何命令。用 --help 查看用法。");
    return;
  }

  const db = openWriter();
  try {
    if (args.status) {
      showStatus(db);
      return;
    }

    if (!args.history) return;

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
