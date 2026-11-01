import type {
  ShenlunProgressV1,
} from "@/lib/shenlun-learning";

export interface ShenlunExportPayload {
  storageKey: "kg:shenlun:v1";
  progress: ShenlunProgressV1;
  error: string | null;
}

/**
 * 教程进度导出信封。
 *
 * 教程与申论分开命名空间：申论草稿、attempt、人工复盘都包含在内；
 * exportedAt 只记录导出时刻，不改写任何本机时间。
 */
export function buildTutorialProgressExport({
  tutorials,
  shenlun,
  exportedAt,
}: {
  tutorials: Record<string, unknown>;
  shenlun: ShenlunExportPayload | null;
  exportedAt: string;
}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    exportedAt,
    tutorials,
    shenlun,
  };
}
