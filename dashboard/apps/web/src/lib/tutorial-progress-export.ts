import type {
  DrillProgress,
} from "@/lib/tutorial-drill";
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
 *
 * M61.3：schemaVersion 1 → 2，新增 drills 字段（训练场记录，
 * key 为 kg:tutorial-drill:v1:{tutorialKey} 对应的 DrillProgress）。
 * v1 旧文件没有 drills 字段，导入端按空处理。
 */
export function buildTutorialProgressExport({
  tutorials,
  drills,
  shenlun,
  exportedAt,
}: {
  tutorials: Record<string, unknown>;
  drills: Record<string, DrillProgress>;
  shenlun: ShenlunExportPayload | null;
  exportedAt: string;
}): Record<string, unknown> {
  return {
    schemaVersion: 2,
    exportedAt,
    tutorials,
    drills,
    shenlun,
  };
}
