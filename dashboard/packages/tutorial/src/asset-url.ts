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
  xingshi: "/tutorials/xingshi",
  lunzheng: "/tutorials/lunzheng",
  tuxing: "/tutorials/tuxing",
  shuliang: "/tutorials/shuliang",
  dingyi: "/tutorials/dingyi",
  yituowu: "/tutorials/yituowu",
  leibi: "/tutorials/leibi",
  ketui: "/tutorials/ketui",
  shutui: "/tutorials/shutui",
  shenlun: "/tutorials/shenlun",
  "shenlun-fangfa": "/shenlun/method",
};

/** 教程 key → 路由前缀（客户端组件可安全调用，不引入 registry 的 node:path） */
export function tutorialBasePath(tutorialKey: string): string {
  return TUTORIAL_BASE_PATHS[tutorialKey] ?? `/tutorials/${tutorialKey}`;
}

/** `assets/{sha}.{ext}` → `/tutorials/{key}/assets/{sha}.{ext}` */
export function toAssetUrl(
  src: string,
  tutorialKey = "ziliaofenxi",
): string {
  if (!src.startsWith("assets/")) return src;
  return `${tutorialBasePath(tutorialKey)}/assets/${src.slice("assets/".length)}`;
}
