/**
 * 资料分析（小P）章节 → 考点路径（任务书 §6.7）
 *
 * 代码内静态映射，不放进 gitignored 的 content/，重抓不会丢。
 * 每个 path 必须存在于 keypoint_catalog（T9.9 验证）。
 */
export const ZILIAOFENXI_KEYPOINTS: Record<string, string[]> = {
  "ziliaofenxi-c1-p2": ["资料分析 > 基期与现期"],
  "ziliaofenxi-c1-p5": ["资料分析 > 增长率", "资料分析 > 增长量"],
  "ziliaofenxi-c2": [
    "资料分析 > 基期与现期",
    "资料分析 > 增长率",
    "资料分析 > 增长量",
    "资料分析 > 比重问题",
  ],
  "ziliaofenxi-c3": ["资料分析 > 简单计算"],
  "ziliaofenxi-c4": ["资料分析 > 简单计算"],
  "ziliaofenxi-c5": ["资料分析 > 简单计算"],
  "ziliaofenxi-c6": ["资料分析 > 简单计算"],
  "ziliaofenxi-c7": ["资料分析 > 增长量", "资料分析 > 增长率"],
  "ziliaofenxi-c9": ["资料分析 > 增长量", "资料分析 > 增长率"],
  "ziliaofenxi-c11": ["资料分析 > 增长率 > 间隔增长率"],
  "ziliaofenxi-c14": ["资料分析 > 增长率", "资料分析 > 平均数问题"],
  "ziliaofenxi-c15": ["资料分析 > 增长率", "资料分析 > 比重问题"],
  "ziliaofenxi-c17": ["资料分析 > 增长率", "资料分析 > 比重问题"],
  "ziliaofenxi-c16": [
    "资料分析 > 增长率 > 混合增长率",
    "资料分析 > 比重问题",
    "资料分析 > 平均数问题",
  ],
  "ziliaofenxi-c18": [
    "资料分析 > 增长率 > 混合增长率",
    "资料分析 > 比重问题",
  ],
  "ziliaofenxi-c19": [
    "资料分析 > 比重问题",
    "资料分析 > 平均数问题",
    "资料分析 > 综合分析",
  ],
};

/**
 * 页面 → 章节 key：
 *  - 精确命中（c1-p2 / c1-p5）
 *  - 去掉 `-pN` 后缀（c2-p1 → c2；c3-p2 → c3）
 *  - 无映射返回 []
 */
export function resolveKeypointPaths(pageId: string): string[] {
  const exact = ZILIAOFENXI_KEYPOINTS[pageId];
  if (exact) return exact;

  const chapter = pageId.replace(/-p\d+$/, "");
  return ZILIAOFENXI_KEYPOINTS[chapter] ?? [];
}

/** 多教程注册表用的显式命名；旧调用继续用 resolveKeypointPaths */
export const resolveZiliaofenxiKeypointPaths = resolveKeypointPaths;
