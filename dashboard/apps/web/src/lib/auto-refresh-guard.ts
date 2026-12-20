const AUTO_REFRESH_SKIP_PREFIXES = [
  "/settings",
  "/tutorials",
  "/shenlun/q/",
  "/shenlun/learn",
  "/shenlun/drills",
  "/shenlun/arsenal",
  "/shenlun/essay",
  "/shenlun/xiaoti",
  "/shenlun/method",
  "/suansuan",
] as const;

/**
 * 专注学习/作答/计时页面跳过 60 秒自动 router.refresh()，
 * 避免后台刷新打断阅读进度、草稿板笔画、申论写作或速算计时。
 */
export function shouldSkipAutoRefreshPath(pathname: string): boolean {
  return AUTO_REFRESH_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
