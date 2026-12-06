/**
 * 广东数字推理（shutui）· 课节 → keypoint_catalog 真实路径映射
 *
 * 严格对齐 fenbi.db 中「数量关系 > 数字推理」及其全部 12 个叶子考点（共 13 条真实路径），
 * 绝不伪造目录不存在的节点。
 */
export const SHUTUI_KEYPOINTS: Record<string, string[]> = {
  "shutui-c1-p1": ["数量关系 > 数字推理"],
  "shutui-c1-p2": ["数量关系 > 数字推理 > 基础数列"],
  "shutui-c2-p1": ["数量关系 > 数字推理 > 多级数列"],
  "shutui-c2-p2": [
    "数量关系 > 数字推理 > 作商数列",
    "数量关系 > 数字推理 > 作和作积数列",
  ],
  "shutui-c2-p3": ["数量关系 > 数字推理 > 递推数列"],
  "shutui-c2-p4": ["数量关系 > 数字推理 > 幂次数列"],
  "shutui-c3-p1": ["数量关系 > 数字推理 > 多重数列"],
  "shutui-c3-p2": ["数量关系 > 数字推理 > 多重数列"],
  "shutui-c3-p3": ["数量关系 > 数字推理 > 分数数列"],
  "shutui-c3-p4": ["数量关系 > 数字推理 > 分数数列"],
  "shutui-c3-p5": ["数量关系 > 数字推理 > 机械划分"],
  "shutui-c3-p6": ["数量关系 > 数字推理 > 机械划分"],
  "shutui-c4-p1": ["数量关系 > 数字推理 > 图形数阵"],
  "shutui-c4-p2": [
    "数量关系 > 数字推理 > 因数分解数列",
    "数量关系 > 数字推理 > 数字推理-其他",
  ],
};

export function resolveShutuiKeypointPaths(pageId: string): string[] {
  const exact = SHUTUI_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return SHUTUI_KEYPOINTS[`${chapter}-p1`] ?? [];
}

export function listShutuiKeypointPaths(): string[] {
  return [...new Set(Object.values(SHUTUI_KEYPOINTS).flat())];
}
