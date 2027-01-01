const AUTO_REFRESH_ALLOWED_PATHS = new Set<string>([
  "/overview",
  "/sessions",
  "/modules",
  "/errors",
  "/plan",
  "/speed",
  "/trend",
]);

const AUTO_REFRESH_ALLOWED_PATTERNS: readonly RegExp[] = [
  /^\/sessions\/[^/]+$/,
  /^\/modules\/[^/]+$/,
];

function normalizePathname(pathname: string): string {
  const trimmed = pathname.trim();
  if (trimmed.length > 1) {
    return trimmed.replace(/\/+$/, "");
  }
  return trimmed;
}

/**
 * 显式白名单策略：仅纯展示型粉笔数据看板页允许 60 秒自动 router.refresh()。
 * 所有学习/刷题/模考/申论/速算/配置以及未来新增页面默认跳过，
 * 彻底杜绝后台刷新打断模考计时、草稿板笔画、阅读进度或作答状态。
 */
export function shouldSkipAutoRefreshPath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  if (AUTO_REFRESH_ALLOWED_PATHS.has(normalized)) {
    return false;
  }
  if (AUTO_REFRESH_ALLOWED_PATTERNS.some((pattern) => pattern.test(normalized))) {
    return false;
  }
  return true;
}
