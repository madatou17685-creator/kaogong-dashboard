/**
 * 模块考点的 ?path= 过滤（M34.3）
 *
 * 纯函数：只对现有只读 leaves 做内存过滤，不新增 DB 查询。
 * 规则（任务书 §6 M34.3）：
 *   1. 精确匹配优先（path 就是某个叶子）；
 *   2. 否则按 `path > ` 前缀匹配（path 是二级/中间节点）；
 *   3. 都无匹配 → 回退全部，并标记 fallback 供页面提示。
 * path 与 branch 同时存在时，调用方以 path 优先（本函数不处理 branch）。
 */

export type ModulePathMatchMode = "none" | "exact" | "prefix" | "fallback";

export interface ModulePathFilterResult<T> {
  rows: T[];
  mode: ModulePathMatchMode;
  /** 规范化后的 path；无筛选时为 null */
  path: string | null;
}

function normalizePath(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  let value = raw.trim();
  if (value.length === 0) return null;
  // Next 一般已解码；兼容手输/代理传入的编码值，不重复解码普通文本。
  if (value.includes("%")) {
    try {
      const decoded = decodeURIComponent(value);
      if (decoded !== value) value = decoded;
    } catch {
      // 非法百分号编码：按原值匹配
    }
  }
  return value.length > 0 ? value : null;
}

export function isWithinKeypointPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix} > `);
}

export function filterKeypointRowsByPath<T extends { path: string }>(
  rows: readonly T[],
  rawPath: string | null | undefined,
): ModulePathFilterResult<T> {
  const path = normalizePath(rawPath);
  if (path === null) {
    return { rows: [...rows], mode: "none", path: null };
  }

  const exact = rows.filter((row) => row.path === path);
  if (exact.length > 0) {
    return { rows: exact, mode: "exact", path };
  }

  const prefix = rows.filter((row) => row.path.startsWith(`${path} > `));
  if (prefix.length > 0) {
    return { rows: prefix, mode: "prefix", path };
  }

  return { rows: [...rows], mode: "fallback", path };
}
