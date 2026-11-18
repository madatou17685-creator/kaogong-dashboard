"use client";

import {
  drillStorageKey,
  parseDrillProgress,
  type DrillProgress,
} from "@/lib/tutorial-drill";

/**
 * 读本机训练场记录（M61.3，导出/导入按钮用）。
 * 坏 JSON / 坏结构沿用 parseDrillProgress 的降级语义：返回空记录，不抛错。
 */
export function readStoredDrillProgress(tutorialKey: string): DrillProgress {
  if (typeof window === "undefined") return parseDrillProgress(null);
  return parseDrillProgress(
    window.localStorage.getItem(drillStorageKey(tutorialKey)),
  );
}
