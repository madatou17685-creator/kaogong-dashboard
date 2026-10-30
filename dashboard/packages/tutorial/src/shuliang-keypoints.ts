/**
 * 数量关系（小P）· 页面 → 考点路径
 *
 * M17.1 只写第 1–4 讲 15 个试点页的精确映射；其余 33 页在 M17.3/M17.4
 * 开工前按章回退，页面 id 不改。
 * 每个 path 必须存在于 keypoint_catalog；SL-18 逐条校验，不伪造节点。
 * 不在页面里写死正确率/目标，全部从 DB 读。
 */
export const SHULIANG_KEYPOINTS: Record<string, string[]> = {
  "shuliang-c1-p0": ["数量关系", "数量关系 > 数学运算"],
  "shuliang-c1-p1": ["数量关系 > 数学运算"],
  "shuliang-c1-p2": ["数量关系 > 数学运算"],
  "shuliang-c1-p3": [
    "数量关系 > 数学运算 > 不定方程问题 > 普通不定方程",
  ],
  "shuliang-c1-p4": [
    "数量关系 > 数学运算 > 不定方程问题 > 不定方程组",
  ],
  "shuliang-c2-p1": ["数量关系 > 数学运算 > 和差倍比问题"],
  "shuliang-c2-p2": ["数量关系 > 数学运算 > 和差倍比问题"],
  "shuliang-c2-p3": ["数量关系 > 数学运算 > 和差倍比问题"],
  "shuliang-c3-p1": ["数量关系 > 数学运算 > 经济利润问题"],
  "shuliang-c3-p2": ["数量关系 > 数学运算 > 经济利润问题"],
  "shuliang-c3-p3": [
    "数量关系 > 数学运算 > 统筹规划问题",
    "数量关系 > 数学运算 > 经济利润问题",
  ],
  "shuliang-c4-p1": [
    "数量关系 > 数学运算 > 工程问题 > 工程问题-其他",
  ],
  "shuliang-c4-p2": ["数量关系 > 数学运算 > 统筹规划问题"],
  "shuliang-c4-p3": ["数量关系 > 数学运算 > 工程问题"],
  "shuliang-c4-p4": ["数量关系 > 数学运算 > 工程问题"],
};

/** 后续章先按章回退；M17.3/M17.4 再细化到叶子 */
const SHULIANG_CHAPTER_KEYPOINTS: Record<string, string[]> = {
  "shuliang-c1": ["数量关系 > 数学运算"],
  "shuliang-c2": ["数量关系 > 数学运算 > 和差倍比问题"],
  "shuliang-c3": ["数量关系 > 数学运算 > 经济利润问题"],
  "shuliang-c4": ["数量关系 > 数学运算 > 工程问题"],
  "shuliang-c5": ["数量关系 > 数学运算 > 行程问题"],
  "shuliang-c6": ["数量关系 > 数学运算 > 行程问题"],
  "shuliang-c7": ["数量关系 > 数学运算 > 溶液问题"],
  "shuliang-c8": ["数量关系 > 数学运算 > 最值问题"],
  "shuliang-c9": ["数量关系 > 数学运算 > 排列组合问题"],
  "shuliang-c10": ["数量关系 > 数学运算 > 排列组合问题"],
  "shuliang-c11": ["数量关系 > 数学运算 > 排列组合问题"],
  "shuliang-c12": ["数量关系 > 数学运算 > 概率问题"],
  "shuliang-c13": ["数量关系 > 数学运算 > 周期问题"],
};

export function resolveShuliangKeypointPaths(pageId: string): string[] {
  const exact = SHULIANG_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return SHULIANG_CHAPTER_KEYPOINTS[chapter] ?? [];
}

/** 全部映射路径（verify 校验与阅读页 RSC 一次查询用） */
export function listShuliangKeypointPaths(): string[] {
  return [...new Set(Object.values(SHULIANG_KEYPOINTS).flat())];
}
