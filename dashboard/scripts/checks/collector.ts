/**
 * COL — 采集完整性闸门（M36 6 条 + M37 6 条，共 12 条）
 *
 * 全部是**行为断言**：要么查库，要么真的调用一次纯函数/写函数看它是否拒绝，
 * 不写 `source.includes("...")` 这类字符串检查。
 *
 * COL-03 用 `:memory:` + 最小 DDL，不碰生产库。
 */
import { DatabaseSync } from "node:sqlite";
import {
  beginRun,
  findRunningWrite,
  heartbeatRun,
} from "../../apps/collector/src/run-lock.ts";
import {
  guardReportTree,
  guardWrongTree,
  inspectReportTree,
  parseHistoryPage,
} from "../../apps/collector/src/payload-guards.ts";
import { openTestDb } from "../../packages/db/src/testing.ts";
import {
  getCoverageTotals,
  getSpeedSummary,
  getTutorialContext,
  listPendingDetails,
  listPendingReports,
} from "../../packages/db/src/index.ts";
import { openReadOnlyDb, sqlCmd } from "./types.ts";
import type { CheckGroup } from "./types.ts";

const reproOf = (id: string): string => `npm run verify -- --only=${id}`;

export const collectorGroup: CheckGroup = {
  prefix: "COL",
  label: "采集载荷完整性闸门",
  checks: [
    {
      id: "COL-01",
      name: "catalog 六模块齐备",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT COUNT(*) AS n,
                      SUM(CASE WHEN depth = 0 THEN 1 ELSE 0 END) AS depth0
                 FROM keypoint_catalog`,
            )
            .get() as { n: number; depth0: number | null };
          const depth0 = r.depth0 ?? 0;
          return {
            ok: r.n > 0 && depth0 === 6,
            detail: `catalog ${r.n} 行 / depth=0 共 ${depth0} 个（期望 >0 且 =6）`,
            repro: sqlCmd(
              "SELECT COUNT(*), SUM(CASE WHEN depth=0 THEN 1 ELSE 0 END) FROM keypoint_catalog",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-02",
      name: "最新快照 stats 非空",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const r = db
            .prepare(
              `SELECT COUNT(*) AS n FROM keypoint_stats
                WHERE snapshot_id = (
                  SELECT id FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1
                )`,
            )
            .get() as { n: number };
          return {
            ok: r.n > 0,
            detail: `最新快照 keypoint_stats ${r.n} 行（期望 >0；0 行说明残缺快照被写进了库）`,
            repro: sqlCmd(
              "SELECT COUNT(*) FROM keypoint_stats WHERE snapshot_id=(SELECT id FROM report_snapshots ORDER BY captured_at DESC, id DESC LIMIT 1)",
            ),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-03",
      name: "空 flat 拒绝写 catalog",
      run: async () => {
        const { upsertKeypointCatalog } = await import("../../packages/db/src/index.ts");
        const db = new DatabaseSync(":memory:");
        try {
          db.exec(`
            CREATE TABLE keypoint_catalog (
              keypoint_id    INTEGER PRIMARY KEY,
              parent_id      INTEGER,
              name           TEXT NOT NULL,
              path           TEXT NOT NULL,
              depth          INTEGER NOT NULL,
              question_count INTEGER
            );
            INSERT INTO keypoint_catalog (keypoint_id, parent_id, name, path, depth, question_count)
            VALUES (1, NULL, '政治理论', '政治理论', 0, 8);
          `);
          let threw = false;
          let message = "";
          try {
            upsertKeypointCatalog(db, []);
          } catch (e) {
            threw = true;
            message = e instanceof Error ? e.message : String(e);
          }
          const after = (
            db.prepare("SELECT COUNT(*) AS n FROM keypoint_catalog").get() as { n: number }
          ).n;
          return {
            ok: threw && after === 1,
            detail: threw
              ? `已抛错、catalog 仍 ${after} 行（${message}）`
              : `未抛错，catalog 剩 ${after} 行（空输入到达了 DELETE NOT IN ()）`,
            repro: reproOf("COL-03"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-04",
      name: "残缺报告树必须失败",
      run: async () => {
        // 自相矛盾的 fixture 已按 M36 约定改掉：2 个一级节点 + 200 节点旧 catalog
        const stats = inspectReportTree([
          { id: 1, name: "政治理论" },
          { id: 2, name: "常识判断" },
        ]);
        const verdict = guardReportTree(stats, 200);
        const reason = verdict.ok ? "" : verdict.reason;
        return {
          ok: !verdict.ok && reason.includes("一级节点只有 2 个"),
          detail: `flat=${stats.flatCount} depth0=${stats.depth0Count} prev=200 → ${
            verdict.ok ? "通过（不应通过）" : `失败：${reason}`
          }`,
          repro: reproOf("COL-04"),
        };
      },
    },
    {
      id: "COL-05",
      name: "缺 cursor 的 history 必须失败",
      run: async () => {
        // 行为断言：真的调一次纯函数，不看源码字符串。
        const parsed = parseHistoryPage({ historyItems: [] });
        return {
          ok: !parsed.ok && parsed.reason.includes("cursor 字段缺失"),
          detail: parsed.ok
            ? "通过（不应通过：漏字段被当成翻到底）"
            : `失败：${parsed.reason}`,
          repro: reproOf("COL-05"),
        };
      },
    },
    {
      id: "COL-06",
      name: "错题树交叉校验必须失败",
      run: async () => {
        // 848 唯一题 vs 接口 849：一旦放行，未出现的那 1 道会被 miss+1，
        // 连续两天就 cleared_at（错题生命周期不可逆）。
        const verdict = guardWrongTree({
          flatCount: 848,
          tagCount: 3451,
          apiCount: 849,
          previousActiveCount: 849,
        });
        const reason = verdict.ok ? "" : verdict.reason;
        return {
          ok: !verdict.ok && reason.includes("不一致") && reason.includes("apiCount=849"),
          detail: verdict.ok
            ? "通过（不应通过）"
            : `失败：${reason}`,
          repro: reproOf("COL-06"),
        };
      },
    },
    {
      id: "COL-07",
      name: "absent 冷却 24h 边界（1h 排除 / 25h 放行）",
      run: async () => {
        const now = 1_900_000_000_000;
        const hour = 3_600_000;
        const day = 24 * hour;

        const reportDb = openTestDb();
        const detailDb = openTestDb();
        try {
          const seed = (
            db: DatabaseSync,
            id: number,
            statusField: "report" | "detail",
            lastTriedAt: number,
          ): void => {
            db.prepare(
              `INSERT INTO sessions (exercise_id, name, sheet_type, status, updated_time)
               VALUES (?, ?, 3, 1, ?)`,
            ).run(id, `s${id}`, now - day);
            db.prepare(
              `UPDATE sessions
                  SET ${statusField}_status = 'absent',
                      ${statusField}_attempts = 0,
                      ${statusField}_last_tried_at = ?
                WHERE exercise_id = ?`,
            ).run(lastTriedAt, id);
          };

          seed(reportDb, 1, "report", now - hour);
          seed(reportDb, 2, "report", now - (day + hour));
          seed(detailDb, 1, "detail", now - hour);
          seed(detailDb, 2, "detail", now - (day + hour));

          const reportIds = listPendingReports(reportDb, { now }).map(
            (r) => r.exercise_id,
          );
          const detailIds = listPendingDetails(detailDb, { now }).map(
            (r) => r.exercise_id,
          );
          const ok =
            reportIds.length === 1 &&
            reportIds[0] === 2 &&
            detailIds.length === 1 &&
            detailIds[0] === 2;
          return {
            ok,
            detail:
              `report=[${reportIds.join(",")}] detail=[${detailIds.join(",")}]` +
              `（期望都只有 25h 的 id=2）`,
            repro: reproOf("COL-07"),
          };
        } finally {
          reportDb.close();
          detailDb.close();
        }
      },
    },
    {
      id: "COL-08",
      name: "updated_time 相同时按 exercise_id DESC",
      run: async () => {
        const now = 1_900_000_000_000;
        const db = openTestDb();
        try {
          const insert = db.prepare(
            `INSERT INTO sessions
               (exercise_id, name, sheet_type, status, updated_time,
                question_count, answer_count, correct_count, elapsed_time)
             VALUES (?, ?, 3, 1, ?, 1, 1, 1, 60)`,
          );
          insert.run(10, "a", now);
          insert.run(20, "b", now);
          db.prepare(
            `INSERT INTO answers (session_id, question_id, correct, answer_status, time_sec)
             VALUES (?, ?, 1, 1, 10)`,
          ).run(10, 101);
          db.prepare(
            `INSERT INTO answers (session_id, question_id, correct, answer_status, time_sec)
             VALUES (?, ?, 1, 1, 10)`,
          ).run(20, 201);

          const speedIds = getSpeedSummary(db, "all").sessions.map(
            (s) => s.exerciseId,
          );
          const pendingIds = listPendingReports(db, { now }).map(
            (r) => r.exercise_id,
          );
          const ok =
            speedIds.length === 2 &&
            speedIds[0] === 20 &&
            speedIds[1] === 10 &&
            pendingIds.length === 2 &&
            pendingIds[0] === 20 &&
            pendingIds[1] === 10;
          return {
            ok,
            detail: `speed=[${speedIds.join(",")}] pending=[${pendingIds.join(",")}]（期望 20,10）`,
            repro: reproOf("COL-08"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-09",
      name: "tutorial overall 无正确率时返回 null",
      run: async () => {
        const db = openTestDb();
        try {
          db.prepare(
            `INSERT INTO report_snapshots (id, captured_at, answer_count, correct_count)
             VALUES (1, ?, NULL, NULL)`,
          ).run(1_900_000_000_000);
          db.prepare(
            `INSERT INTO keypoint_stats
               (snapshot_id, keypoint_id, path, answer_count, correct_count,
                question_count, correct_ratio, target_ratio)
             VALUES (1, 1, '资料分析', NULL, NULL, NULL, NULL, NULL)`,
          ).run();

          const overall = getTutorialContext(db, []).overall;
          const ok =
            overall !== null &&
            overall.accuracy === null &&
            overall.gap === null &&
            overall.n === null &&
            overall.correct === null;
          return {
            ok,
            detail:
              overall === null
                ? "overall=null（不应为 null）"
                : `accuracy=${String(overall.accuracy)} gap=${String(overall.gap)} ` +
                  `n=${String(overall.n)} correct=${String(overall.correct)}（期望全 null）`,
            repro: reproOf("COL-09"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-10",
      name: "有快照但无大纲数据时 coverage 为 null",
      run: async () => {
        const db = openTestDb();
        try {
          db.prepare(
            `INSERT INTO report_snapshots (captured_at, answer_count, correct_count)
             VALUES (?, 10, 5)`,
          ).run(1_900_000_000_000);

          const totals = getCoverageTotals(db);
          const ok =
            totals !== null &&
            totals.coverage === null &&
            totals.outlineBank === 0 &&
            totals.outlineAnswered === 0;
          return {
            ok,
            detail:
              totals === null
                ? "无快照（不应为 null）"
                : `coverage=${String(totals.coverage)} bank=${totals.outlineBank} ` +
                  `answered=${totals.outlineAnswered}（期望 coverage=null / bank=0）`,
            repro: reproOf("COL-10"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-11",
      name: "sync_runs 有 heartbeat_at 列",
      run: async () => {
        const { db, error } = await openReadOnlyDb();
        if (!db) return { ok: false, detail: error ?? "库不可读" };
        try {
          const cols = (
            db.prepare("PRAGMA table_info(sync_runs)").all() as unknown as Array<{
              name: string;
            }>
          ).map((c) => c.name);
          const ok = cols.includes("heartbeat_at");
          return {
            ok,
            detail: `${ok ? "已存在" : "缺失"}；列：${cols.join(", ")}（先跑 npm run db:migrate）`,
            repro: sqlCmd("PRAGMA table_info(sync_runs)"),
          };
        } finally {
          db.close();
        }
      },
    },
    {
      id: "COL-12",
      name: "运行锁：新鲜心跳拦截 / 过期放行",
      run: async () => {
        const now = 1_900_000_000_000;
        const db = openTestDb();
        try {
          const blocker = beginRun(db, "incremental", now);
          const self = beginRun(db, "history", now);
          const fresh = findRunningWrite(db, now, self);
          // 心跳推到 4 分钟前 → 视为进程已被杀，应放行
          heartbeatRun(db, blocker, now - 4 * 60 * 1000);
          const stale = findRunningWrite(db, now, self);
          const ok = fresh === blocker && stale === null;
          return {
            ok,
            detail: `fresh=${String(fresh)} stale=${String(stale)} ` +
              `（期望 fresh=${blocker}, stale=null）`,
            repro: reproOf("COL-12"),
          };
        } finally {
          db.close();
        }
      },
    },
  ],
};
