/**
 * verify 的共享类型与工具（T1.10 重构）
 *
 * 设计原则：
 *  - 每个 check 的 run() 必须**纯读**，不得写库（只用 openReader）
 *  - 失败时 repro 字段必须是一条**真的能粘贴执行**的 SQL 或命令
 *  - id 一旦分配永不复用；删掉的断言留空号并注释原因
 */

/** 单条断言的结果 */
export interface CheckResult {
  ok: boolean;
  detail: string;
  /** 失败时的可复现命令（只在 !ok 时输出） */
  repro?: string;
  /** 因前置内容缺失而跳过；不计失败，也不计 passed */
  skipped?: boolean;
}

/** 一条断言 */
export interface Check {
  /** 形如 RPT-01。一旦分配永不复用 */
  id: string;
  name: string;
  run: () => Promise<CheckResult>;
}

/** 一组断言 */
export interface CheckGroup {
  /** 组前缀，如 RPT。用于 --only=RPT */
  prefix: string;
  /** 组的可读名 */
  label: string;
  checks: Check[];
}

/** 任务书 §10 的基线值（跨组共用） */
export const BASELINE = {
  forecastScore: 68.29495193897563,
  answerCount: 3230,
  correctCount: 2305,
  exerciseCount: 225,
  exerciseDay: 59,
  /** 2026-10-18 实测快照：392913 / 12446083 = 3.156920936490621% */
  scoreRank: 392913,
  totalUsers: 12446083,
  /**
   * 排名断言的判定口径：**用百分位区间，不用绝对名次**。
   *
   * 原因：全站用户每天都在增长，绝对名次必然随日期漂移。
   * 2026-10-19 实测 393530 / 12458802，百分位 3.158650%，
   * 与基线 3.156921% 只差 0.0017pt，但绝对名次已差 617 位。
   * 用名次会天天红；用百分位才是在验「数据对不对」而不是「今天第几名」。
   */
  rankPercentile: (392913 / 12446083) * 100,
  /** 百分位容差（百分点）。任务书 §10「比率 ±0.1pt」对该值过宽，此处取 0.01pt */
  rankPercentileTolerancePt: 0.01,
  historyRecords: 375,
  completedSessions: 151,
  examSessions: 26,
  wrongActive: 849,
  noteCount: 3,
  collectCount: 5,
  activeDays: 98,
  maxGapDays: 326,
  coverageAnswered: 1699,
  coverageTotal: 28663,
  secondsPerQuestion: 69.3,
} as const;

/** 任务书 §1.3 实测的 sheetType 分布：总数 / 已完成 */
export const SHEET_TYPE_BASELINE: ReadonlyArray<readonly [number, number, number]> = [
  [1, 37, 18],
  [2, 31, 8],
  [3, 232, 64],
  [64, 2, 0],
  [151, 10, 4],
  [253, 22, 18],
  [3122, 40, 39],
  [3253, 1, 0],
];

/** 浮点近似比较 */
export function near(
  actual: number | undefined | null,
  expected: number,
  tol: number,
): boolean {
  if (actual === undefined || actual === null || Number.isNaN(actual)) return false;
  return Math.abs(actual - expected) <= tol;
}

/** 带可复现命令的 SQL 前缀（统一格式，便于复制） */
export const SQL_PREFIX = 'sqlite3 data/fenbi.db "';

/** 把一段 SQL 包成可直接执行的命令 */
export function sqlCmd(sql: string): string {
  return `${SQL_PREFIX}${sql.replace(/\s+/g, " ").trim()}"`;
}

/** 打开只读库；库不存在/不可读时返回可读错误 */
export interface OpenDbResult {
  db: import("node:sqlite").DatabaseSync | null;
  error: string | null;
}

export async function openReadOnlyDb(): Promise<OpenDbResult> {
  const { openReader } = await import("../../packages/db/src/index.ts");
  const { existsSync } = await import("node:fs");
  const { dbPath } = await import("../../packages/db/src/db.ts");

  if (!existsSync(dbPath())) {
    return { db: null, error: `未找到数据库：${dbPath()}（先跑 npm run db:migrate + npm run sync）` };
  }
  try {
    return { db: openReader(), error: null };
  } catch (e) {
    return { db: null, error: e instanceof Error ? e.message : String(e) };
  }
}
