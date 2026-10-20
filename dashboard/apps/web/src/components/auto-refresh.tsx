"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const REFRESH_INTERVAL_MS = 60_000;

function shouldSkip(): boolean {
  if (document.visibilityState !== "visible") return true;

  if (document.querySelector('[role="dialog"]') !== null) return true;

  const active = document.activeElement;
  if (active instanceof HTMLElement) {
    if (
      active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      active.isContentEditable
    ) {
      return true;
    }
  }

  return false;
}

/**
 * 60 秒自动刷新。
 *
 * 只调用 router.refresh() 重新拉取当前页的 RSC 数据；绝不触发采集接口，
 * 采集只能由用户点击 RefreshButton 触发。
 */
export function AutoRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  const lastRefreshAtRef = useRef(0);

  useEffect(() => {
    // 不能在 render 阶段调用 Date.now()：Client Component 也会参与预渲染。
    // 初始化到 1 秒前，既避免首个 interval 因 59999ms 被跳过，
    // 也避免挂载时的 visibilitychange 立刻刷新。
    lastRefreshAtRef.current = Date.now() - 1_000;

    const maybeRefresh = (): void => {
      if (pathname.startsWith("/settings")) return;
      if (shouldSkip()) return;

      const now = Date.now();
      if (now - lastRefreshAtRef.current < REFRESH_INTERVAL_MS) return;

      lastRefreshAtRef.current = now;
      router.refresh();
    };

    const timer = setInterval(maybeRefresh, REFRESH_INTERVAL_MS);

    const onVisibilityChange = (): void => {
      if (document.visibilityState === "visible") maybeRefresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname, router]);

  return null;
}
