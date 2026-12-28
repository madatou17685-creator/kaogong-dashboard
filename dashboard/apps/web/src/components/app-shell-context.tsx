"use client";

import { createContext, useContext } from "react";

export interface AppShellContextValue {
  /** 在移动端 / 平板窄屏下打开左侧主导航抽屉 */
  openMobileNav: () => void;
  /** 当前是否处于沉浸工作台路由（自动收起全站「数据截至」顶栏，由页面自管 52–56px 单行合并栏） */
  isFocusedRoute: boolean;
}

const DEFAULT_VALUE: AppShellContextValue = {
  openMobileNav: () => undefined,
  isFocusedRoute: false,
};

export const AppShellContext = createContext<AppShellContextValue>(DEFAULT_VALUE);

export function useAppShell(): AppShellContextValue {
  return useContext(AppShellContext);
}

/**
 * 判断某路由是否启用「沉浸工作台」模式：
 * - 行测课节精学与盲测练：/tutorials/<course>/<lesson>
 * - 申论单主战区作答：/shenlun/q/<paperId>/<questionId>
 * - 申论题型精学单课：/shenlun/learn/<slug>
 * - 速算实战训练：/suansuan/drill、/suansuan/infinite
 */
export function isFocusedWorkbenchRoute(pathname: string): boolean {
  if (pathname.startsWith("/shenlun/q/")) return true;
  if (pathname.startsWith("/suansuan/drill")) return true;
  if (pathname.startsWith("/suansuan/infinite")) return true;
  if (/^\/shenlun\/learn\/[^/]+$/u.test(pathname)) return true;
  if (/^\/tutorials\/[^/]+\/[^/]+$/u.test(pathname)) {
    return true;
  }
  if (/^\/qbank\/[^/]+\/set\/\d+$/u.test(pathname)) return true;
  if (/^\/qbank\/[^/]+\/drill$/u.test(pathname)) return true;
  return false;
}
