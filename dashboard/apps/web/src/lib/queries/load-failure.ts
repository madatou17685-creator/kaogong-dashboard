/**
 * 读库失败的分类。
 *
 * 页面层要区分三种情况：
 * - 库文件不存在/打不开：真的不可用，给建库/同步命令；
 * - active 蓝图缺失：数据未初始化，给 db:migrate 引导；
 * - 其他查询错误：代码/数据契约问题，不伪装成空态。
 *
 * 用 code + name 而不是 instanceof：RSC/打包边界上同一个类
 * 可能来自不同模块实例，code 更稳；name 兼容旧实例。
 */
export type LoadFailureKind =
  | "db-unavailable"
  | "blueprint-missing"
  | "query-error";

export interface LoadFailure {
  ok: false;
  kind: LoadFailureKind;
  detail: string;
}

function readCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

export function toLoadFailure(error: unknown): LoadFailure {
  const detail = error instanceof Error ? error.message : String(error);
  const code = readCode(error);
  const name = error instanceof Error ? error.name : "";

  if (code === "NO_ACTIVE_BLUEPRINT" || name === "NoActiveBlueprintError") {
    return blueprintMissingFailure(detail);
  }
  if (code === "DB_UNAVAILABLE" || name === "DbUnavailableError") {
    return { ok: false, kind: "db-unavailable", detail };
  }
  return { ok: false, kind: "query-error", detail };
}

/** 蓝图缺失的固定文案；loader 的存在性检查也用它。 */
export function blueprintMissingFailure(
  detail = "未找到 active 蓝图；先跑 npm run db:migrate",
): LoadFailure {
  return {
    ok: false,
    kind: "blueprint-missing",
    detail,
  };
}
