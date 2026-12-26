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
