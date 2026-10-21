/**
 * 本地图片 URL 映射（纯函数，无 node:fs）
 *
 * 单独成模块并作为 `@kg/tutorial/asset-url` 导出，
 * 让客户端组件也能安全导入，不会把 loader 的 node:fs 带进浏览器包。
 */
export const ASSET_ROUTE_BASE = "/tutorials/ziliaofenxi/assets";

/** `assets/{sha}.{ext}` → `/tutorials/ziliaofenxi/assets/{sha}.{ext}` */
export function toAssetUrl(src: string): string {
  if (src.startsWith("assets/")) {
    return `${ASSET_ROUTE_BASE}/${src.slice("assets/".length)}`;
  }
  return src;
}
