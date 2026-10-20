#!/usr/bin/env node
/**
 * T5.4 查询计划基线。
 *
 * 用法：
 *   npm run explain -- --label=baseline
 *   npm run explain -- --label=final --append
 *
 * 只读：openReader() + 本地 withReader；不写业务表。
 * 输出：docs/evidence/m5/t54/explain.txt
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openReader, PROJECT_ROOT } from "@kg/db";

interface QueryDef {
  id: number;
  name: string;
  sql: string;
  params?: Array<string | number | null>;
  tables: string[];
  note?: string;
}

const QUERIES: QueryDef[] = [
  {
    id: 1,
    name: "最近 5 场",
    sql: `SELECT exercise_id, name, status, score, updated_time
            FROM sessions
           ORDER BY updated_time DESC, exercise_id DESC
           LIMIT 5`,
    tables: ["sessions"],
  },
  {
    id: 2,
    name: "慢题 Top10",
    sql: `SELECT a.question_id, a.time_sec, a.session_id, s.name, s.sheet_type
            FROM answers a
            JOIN sessions s ON s.exercise_id = a.session_id
           WHERE a.time_sec > 0
           ORDER BY a.time_sec DESC, a.session_id DESC, a.question_id DESC
           LIMIT 10`,
    tables: ["answers", "sessions"],
  },
  {
    id: 3,
    name: "慢题计数 / 按场次过滤",
    sql: `WITH target AS (
            SELECT exercise_id
              FROM sessions
             WHERE status = 1
               AND sheet_type IN (3, 151, 253, 3122)
             ORDER BY updated_time DESC
             LIMIT 60
          )
          SELECT COUNT(*) AS count
            FROM answers
           WHERE session_id IN (SELECT exercise_id FROM target)
             AND time_sec > 120`,
    tables: ["sessions", "answers"],
  },
  {
    id: 4,
    name: "session_keypoints WHERE name = ?",
    sql: `SELECT COUNT(DISTINCT session_id) AS sessions,
                 COALESCE(SUM(question_count), 0) AS questions,
                 COALESCE(SUM(correct_count), 0) AS correct
            FROM session_keypoints
           WHERE name = ?`,
    params: ["数字推理"],
    tables: ["session_keypoints"],
  },
  {
    id: 5,
    name: "wrong_questions 按模块",
    sql: `SELECT module, COUNT(*) AS n
            FROM wrong_questions
           WHERE cleared_at IS NULL
           GROUP BY module`,
    tables: ["wrong_questions"],
  },
  {
    id: 6,
    name: "daily_rollup 窗口",
    sql: `SELECT date, answered, correct
            FROM daily_rollup
           WHERE date BETWEEN ? AND ?
           ORDER BY date`,
    params: ["2026-03-22", "2026-04-20"],
    tables: ["daily_rollup"],
  },
  {
    id: 7,
    name: "getWrongClusters CTE（wrong_question_tags + active）",
    sql: `WITH active AS (
            SELECT question_id FROM wrong_questions WHERE cleared_at IS NULL
          )
          SELECT t.keypoint_id AS keypointId,
                 t.name AS leafName,
                 t.path AS path,
                 t.module AS module,
                 COUNT(DISTINCT t.question_id) AS n
            FROM wrong_question_tags t
            JOIN active a ON a.question_id = t.question_id
           WHERE t.is_leaf = 1
           GROUP BY t.keypoint_id, t.name, t.path, t.module
           ORDER BY n DESC, t.name ASC, t.keypoint_id ASC
           LIMIT ?`,
    params: [10],
    tables: ["wrong_question_tags", "wrong_questions"],
  },
  {
    id: 8,
    name: "plan Top3 ROI 数据源（最新 keypoint_stats）",
    sql: `WITH latest AS (
            SELECT id FROM report_snapshots
             ORDER BY captured_at DESC, id DESC LIMIT 1
          )
          SELECT ks.keypoint_id, ks.name, ks.path, ks.depth,
                 ks.answer_count, ks.correct_count, ks.question_count
            FROM keypoint_stats ks
            JOIN latest ON ks.snapshot_id = latest.id
           WHERE ks.answer_count > 0
           ORDER BY ks.correct_ratio ASC, ks.keypoint_id ASC
           LIMIT 3`,
    tables: ["keypoint_stats", "report_snapshots"],
    note: "ROI 排序在 JS 侧计算；这里测最新快照的 SQL 数据源。",
  },
];

function parseArgs(argv: string[]): { label: string; append: boolean } {
  let label = "baseline";
  let append = false;
  for (const arg of argv) {
    if (arg.startsWith("--label=")) label = arg.slice("--label=".length);
    else if (arg === "--append") append = true;
    else if (arg === "--help" || arg === "-h") {
      console.log("用法：npm run explain -- --label=baseline [--append]");
      process.exit(0);
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return { label, append };
}

function withReader<T>(fn: (db: DatabaseSync) => T): T {
  const db = openReader();
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function fmtMs(value: number): string {
  return value < 1 ? value.toFixed(3) : value.toFixed(2);
}

function run(): void {
  const args = parseArgs(process.argv.slice(2));
  const sections: string[] = [];
  const dbPath = process.env.DB_PATH ?? "data/fenbi.db";

  withReader((db) => {
    const tableCounts = new Map<string, number>();
    const allTables = [
      "sessions",
      "answers",
      "session_keypoints",
      "wrong_questions",
      "wrong_question_tags",
      "daily_rollup",
      "keypoint_stats",
      "report_snapshots",
    ];
    for (const table of allTables) {
      const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
        n: number;
      };
      tableCounts.set(table, row.n);
    }

    sections.push(
      `# T5.4 EXPLAIN QUERY PLAN — ${args.label}`,
      "",
      `generated: ${new Date().toISOString()}`,
      `db: ${dbPath}`,
      "method: 1 warm-up + 3 measured runs, median of 3",
      "",
    );

    for (const query of QUERIES) {
      const explainRows = db
        .prepare(`EXPLAIN QUERY PLAN ${query.sql}`)
        .all(...(query.params ?? [])) as unknown as Array<{
        id: number;
        parent: number;
        detail: string;
      }>;

      const runOnce = (): { ms: number; rows: number } => {
        const start = performance.now();
        const rows = db
          .prepare(query.sql)
          .all(...(query.params ?? [])) as unknown[];
        return { ms: performance.now() - start, rows: rows.length };
      };

      runOnce(); // warm-up
      const samples = [runOnce(), runOnce(), runOnce()];
      const med = median(samples.map((sample) => sample.ms));
      const rows = samples[0]?.rows ?? 0;

      const planText = explainRows
        .map((row) => `  ${String(row.id).padStart(2)} ${String(row.parent).padStart(2)}  ${row.detail}`)
        .join("\n");
      const flags = explainRows
        .map((row) => row.detail)
        .filter((detail) => /SCAN|TEMP B-TREE|SEARCH/.test(detail));

      sections.push(
        `## ${query.id}. ${query.name}`,
        "",
        "SQL:",
        "```sql",
        query.sql.trim(),
        "```",
        "",
        "PLAN:",
        "```text",
        planText,
        "```",
        "",
        `median_ms: ${fmtMs(med)}  (runs: ${samples.map((s) => fmtMs(s.ms)).join(" / ")})`,
        `rows: ${rows}`,
        `plan_flags: ${flags.length > 0 ? flags.join(" | ") : "(none)"}`,
        `tables: ${query.tables.map((t) => `${t}=${tableCounts.get(t) ?? "?"}`).join(", ")}`,
        ...(query.note ? [`note: ${query.note}`] : []),
        "",
      );
    }
  });

  const outDir = path.join(PROJECT_ROOT, "docs/evidence/m5/t54");
  mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "explain.txt");
  const text = `${sections.join("\n")}\n`;

  if (args.append) appendFileSync(outFile, `\n\n${text}`);
  else writeFileSync(outFile, text);

  process.stdout.write(text);
}

try {
  run();
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
