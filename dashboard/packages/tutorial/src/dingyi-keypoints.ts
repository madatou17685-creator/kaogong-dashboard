/**
 * 定义判断（dingyi）· 课节 → keypoint_catalog 真实路径映射
 *
 * 严格对齐 fenbi.db 中「判断推理 > 定义判断」下的 9 个叶子考点与 3 个父节点，
 * 绝不伪造目录不存在的节点。
 */
export const DINGYI_KEYPOINTS: Record<string, string[]> = {
  "dingyi-c1-p1": [
    "判断推理 > 定义判断",
    "判断推理 > 定义判断 > 单定义",
    "判断推理 > 定义判断 > 单定义 > 主客体",
    "判断推理 > 定义判断 > 单定义 > 大前提",
  ],
  "dingyi-c2-p1": [
    "判断推理 > 定义判断 > 单定义 > 方式目的",
    "判断推理 > 定义判断 > 单定义 > 原因结果",
  ],
  "dingyi-c3-p1": [
    "判断推理 > 定义判断 > 单定义 > 单定义-其他句式",
  ],
  "dingyi-c4-p1": [
    "判断推理 > 定义判断 > 单定义 > 拆词",
    "判断推理 > 定义判断 > 单定义 > 故事类",
  ],
  "dingyi-c5-p1": [
    "判断推理 > 定义判断 > 多定义",
    "判断推理 > 定义判断 > 多定义 > 常规问法",
  ],
  "dingyi-c6-p1": [
    "判断推理 > 定义判断 > 多定义 > 特殊问法",
  ],
};

export function resolveDingyiKeypointPaths(pageId: string): string[] {
  const exact = DINGYI_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return DINGYI_KEYPOINTS[`${chapter}-p1`] ?? [];
}

export function listDingyiKeypointPaths(): string[] {
  return [...new Set(Object.values(DINGYI_KEYPOINTS).flat())];
}
