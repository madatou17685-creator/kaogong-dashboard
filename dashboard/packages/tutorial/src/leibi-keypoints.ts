/**
 * 类比推理（leibi）· 课节 → keypoint_catalog 真实路径映射
 *
 * 严格对齐 fenbi.db 中「判断推理 > 类比推理」下的全部 14 个节点，
 * 绝不伪造目录不存在的节点。
 */
export const LEIBI_KEYPOINTS: Record<string, string[]> = {
  "leibi-c1-p1": [
    "判断推理 > 类比推理",
  ],
  "leibi-c2-p1": [
    "判断推理 > 类比推理 > 逻辑关系",
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-全同关系",
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-并列关系",
  ],
  "leibi-c2-p2": [
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-包容关系",
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-交叉关系",
  ],
  "leibi-c3-p1": [
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系",
  ],
  "leibi-c4-p1": [
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-包容关系",
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系",
  ],
  "leibi-c4-p2": [
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系",
    "判断推理 > 类比推理 > 拆分思维",
  ],
  "leibi-c4-p3": [
    "判断推理 > 类比推理 > 逻辑关系 > 逻辑关系-对应关系",
  ],
  "leibi-c5-p1": [
    "判断推理 > 类比推理 > 语义关系",
    "判断推理 > 类比推理 > 语义关系 > 语义关系-近义关系",
    "判断推理 > 类比推理 > 语义关系 > 语义关系-反义关系",
  ],
  "leibi-c5-p2": [
    "判断推理 > 类比推理 > 语法关系",
    "判断推理 > 类比推理 > 拆分思维",
  ],
  "leibi-c5-p3": [
    "判断推理 > 类比推理 > 语义关系 > 语义关系-比喻象征义",
    "判断推理 > 类比推理 > 语义关系 > 语义-其他",
    "判断推理 > 类比推理 > 拆分思维",
  ],
  "leibi-c6-p1": [
    "判断推理 > 类比推理",
  ],
};

export function resolveLeibiKeypointPaths(pageId: string): string[] {
  const exact = LEIBI_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return LEIBI_KEYPOINTS[`${chapter}-p1`] ?? [];
}

export function listLeibiKeypointPaths(): string[] {
  return [...new Set(Object.values(LEIBI_KEYPOINTS).flat())];
}
