import { REPORT_MODULE_ORDER } from "@kg/db";

/**
 * 模块路由参数（MOD-01）。
 *
 * Next 一般已经解码 dynamic segment；这里仍兼容编码值，避免
 * `/modules/%E5%88%A4%E6%96%AD%E6%8E%A8%E7%90%86` 在代理/手输场景下
 * 拿到未解码字符串。只接受六模块白名单，其余返回 null 交给 notFound()。
 */
export function resolveModuleName(raw: string): string | null {
  const candidates = [raw];
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded !== raw) candidates.push(decoded);
  } catch {
    // 非法百分号编码：只用原值匹配
  }
  return (
    REPORT_MODULE_ORDER.find((name) => candidates.includes(name)) ?? null
  );
}

/** 统一的模块详情链接；中文模块名必须编码后再进 URL。 */
export function moduleHref(module: string): string {
  return `/modules/${encodeURIComponent(module)}`;
}
