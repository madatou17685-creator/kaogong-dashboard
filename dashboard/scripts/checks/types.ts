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
  /** 因前置内容缺失而跳过；默认不计通过，需 --allow-skip=<组> 显式放行 */
  skipped?: boolean;
}

/** 断言模式（M39.1）：
 *  - live：读生产库/实时接口，只断言不变量，默认；
 *  - frozen：只在 verify 创建的合成 fixture 库上跑，锁公式与口径。
 */
export type CheckMode = "frozen" | "live";

/** 一条断言 */
export interface Check {
  /** 形如 RPT-01。一旦分配永不复用 */
  id: string;
  name: string;
  /** 默认 live；frozen 只在 fixture 库上跑 */
  mode?: CheckMode;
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
  /**
   * 2026-10-30 江苏A 快照：206420 / 739815 = 27.9015699871%。
   * 旧国考基线 3.1569% 仅用于历史对照，不再参与断言。
   */
  rankPercentile: (206420 / 739815) * 100,
  /** 本地快照（SNP-04）的百分位容差：快照值不变，应精确到 0.01pt */
  rankPercentileTolerancePt: 0.01,
  /**
   * RPT-07 是 live API 检查：江苏A 池 739,815 人会随全站增长，
   * 名次/总人数同步漂移，因此只做量级校验，容差 1.0pt。
   */
  liveRankPercentileTolerancePt: 1.0,
  historyRecords: 375,
  completedSessions: 151,
  examSessions: 26,
  wrongActive: 849,
  noteCount: 3,
  collectCount: 5,
  activeDays: 98,
  maxGapDays: 326,
  coverageAnswered: 1811,
  coverageTotal: 30510,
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
