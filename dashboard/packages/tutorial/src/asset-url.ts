/**
 * 本地图片 URL 映射（纯函数，无 node:fs）
 *
 * 单独成模块并作为 `@kg/tutorial/asset-url` 导出，
 * 让客户端组件也能安全导入，不会把 loader 的 node:fs 带进浏览器包。
 *
 * 注意：这里不能 import registry.ts（它带 node:path / node:url）。
 * basePath 必须与 registry 保持一致，新增教程时两处一起改。
 */
export const ASSET_ROUTE_BASE = "/tutorials/ziliaofenxi/assets";

const TUTORIAL_BASE_PATHS: Record<string, string> = {
  ziliaofenxi: "/tutorials/ziliaofenxi",
  yanyu: "/tutorials/yanyu",
};

/** `assets/{sha}.{ext}` → `/tutorials/{key}/assets/{sha}.{ext}` */
export function toAssetUrl(
  src: string,
  tutorialKey = "ziliaofenxi",
): string {
  if (!src.startsWith("assets/")) return src;
  const basePath =
    TUTORIAL_BASE_PATHS[tutorialKey] ?? TUTORIAL_BASE_PATHS.ziliaofenxi;
  return `${basePath}/assets/${src.slice("assets/".length)}`;
}
