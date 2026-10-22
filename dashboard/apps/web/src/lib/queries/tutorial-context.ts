import "server-only";

import { getTutorialContext } from "@kg/db";
import type { TutorialContext } from "@kg/db";
import { withReader } from "@/lib/db";

/**
 * 教程页的只读报告上下文。
 * 数据库不可用时返回 null，教程正文仍可阅读。
 */
export function loadTutorialContext(
  paths: readonly string[],
  moduleName = "资料分析",
): TutorialContext | null {
  try {
    return withReader((db) => getTutorialContext(db, paths, moduleName));
  } catch {
    return null;
  }
}
