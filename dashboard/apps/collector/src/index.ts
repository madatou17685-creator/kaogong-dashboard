#!/usr/bin/env node
/**
 * Collector CLI（T1.3 起，后续 T1.4 / T1.9 扩展）
 *
 * 约定：
 *  - 只有本进程可以写库（apps/web 只读）
 *  - 所有请求走 @kg/fenbi 的串行队列，禁止并发
 *  - 每次运行写一条 sync_runs
 */
import { openReader, openWriter, recomputeDailyRollup } from "@kg/db";
import { AuthError, friendlyError } from "@kg/fenbi";
import { parseArgs, resolveWatchInterval } from "./cli-args.ts";
import { finishRun, runWithLock, withHeartbeat } from "./run-lock.ts";
import { printSessionResult, showStatus } from "./status.ts";
import { summarizeDetailFailures, syncDetail } from "./syncDetail.ts";
import type { SyncDetailResult } from "./syncDetail.ts";
import { syncErrors } from "./syncErrors.ts";
import type { SyncErrorsResult } from "./syncErrors.ts";
import { printHistoryStats, syncHistory } from "./syncHistory.ts";
import type { SyncHistoryResult } from "./syncHistory.ts";
import { syncReport } from "./syncReport.ts";
import type { SyncReportResult } from "./syncReport.ts";
import { parseIds, summarizeFailures, syncSession } from "./syncSession.ts";
import type { SyncSessionResult } from "./syncSession.ts";
import {
  recomputeRollupAfterWrite,
  runIncrementalOnce,
  runLockedPhase,
  runWatch,
} from "./watch.ts";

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
      throw new Error(
        "--watch 不支持 --json（--json 仅用于单次 --status/--incremental）",
      );
    }
    args.incremental = true;
  }

  if (args.intervalMs !== undefined && !args.watch) {
    throw new Error("--interval-ms 只能与 --watch 一起使用");
  }

  if (
    !args.history &&
    !args.reports &&
    !args.details &&
    !args.reportSnapshot &&
    !args.errors &&
    !args.incremental &&
    !args.status &&
    !args.rollup
  ) {
    console.log("没有任何命令。用 --help 查看用法。");
    return;
  }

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

  if (args.incremental) {
    const summary = await runIncrementalOnce({
      budget: args.budget,
      verbose: args.verbose,
      json: args.json,
    });
    if (summary.status === "failed" || summary.status === "auth_error") {
      process.exitCode = 1;
    }
    return;
  }

  if (args.status) {
    const db = openReader();
    try {
      showStatus(db, args.verbose, args.json);
    } finally {
      db.close();
    }
    return;
  }

  if (args.json) {
    throw new Error("--json 目前仅支持 --status 与 --incremental");
  }

  const db = openWriter();
  let dataWritten = false;
  const rollupState = { runExplicitRollup: args.rollup };
  try {
    if (args.history) {
      const outcome = await runLockedPhase(
        db,
        "history",
        rollupState,
        async (runId) => {
          let result: SyncHistoryResult | null = null;
          try {
            console.log(
              "拉取练习历史（每页 30 条，游标翻页直到 cursor=null）",
            );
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
              console.log(
                "拉取待补 report 的会话（断点判据：report_fetched_at IS NULL）",
              );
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

            const failed =
              result.absentCount + result.invalidCount + result.errorCount;
            finishRun(
              db,
              runId,
              result.status,
              result.requests,
              failed,
              summarizeFailures(result.failures),
            );

            if (result.status === "auth_error") {
              console.error(
                friendlyError(new AuthError(result.error ?? "登录已失效")),
              );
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
              console.log(
                "补逐题明细（断点判据：detail_fetched_at IS NULL；真题永久排除）",
              );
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
              detailResult.absentCount +
              detailResult.invalidCount +
              detailResult.errorCount;
            finishRun(
              db,
              detailRunId,
              detailResult.status,
              detailResult.requests,
              detailFailed,
              detailFailures,
            );

            if (detailResult.status === "auth_error") {
              console.error(
                friendlyError(
                  new AuthError(detailResult.error ?? "登录已失效"),
                ),
              );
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
              console.log(
                `depth 分布: ${JSON.stringify(snapResult.depthHistogram)}`,
              );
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

    if (args.errors) {
      const outcome = await runLockedPhase(
        db,
        "wrong_questions",
        rollupState,
        async (errRunId) => {
          let errResult: SyncErrorsResult | null = null;
          try {
            console.log(
              "同步错题清单（父子重复按 questionId 去重；空树视为失败）",
            );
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
      recomputeRollupAfterWrite(db);
    } else if (shouldExplicitRollup) {
      try {
        const outcome = runWithLock(db, "rollup", () => {
          const r = recomputeDailyRollup(db);
          console.log(
            `↻ daily_rollup 重算: ${r.days} 天 / ${r.sessions} 场 / ` +
              `${r.answered} 已答 / ${r.secondsKnown} 秒 / ${r.timedSessions} 场有耗时`,
          );
          return r;
        });
        if (!outcome.ok) {
          console.log(outcome.message ?? "daily_rollup 重算已跳过");
          if (process.exitCode !== 1) process.exitCode = 2;
        }
      } catch (e) {
        console.error(
          `✗ daily_rollup 重算失败：${e instanceof Error ? e.message : String(e)}`,
        );
        process.exitCode = 1;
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
