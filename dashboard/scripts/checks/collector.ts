/**
 * COL — 采集完整性闸门（M36，6 条）
 *
 * 全部是**行为断言**：要么查库，要么真的调用一次纯函数/写函数看它是否拒绝，
 * 不写 `source.includes("...")` 这类字符串检查。
 *
 * COL-03 用 `:memory:` + 最小 DDL，不碰生产库。
 */
import { DatabaseSync } from "node:sqlite";
import {
  guardReportTree,
  guardWrongTree,
  inspectReportTree,
  parseHistoryPage,
} from "../../apps/collector/src/payload-guards.ts";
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
  ],
};
