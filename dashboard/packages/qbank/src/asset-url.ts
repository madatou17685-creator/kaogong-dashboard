/**
 * 题库静态资源 URL 映射（纯函数，无 Node 依赖，客户端可安全导入）
 */
export function toQbankAssetUrl(bankKey: string, src: string): string {
  if (!src.startsWith("assets/")) return src;
  return `/qbank/${encodeURIComponent(bankKey)}/assets/${src.slice("assets/".length)}`;
}
