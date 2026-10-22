/**
 * 张弓言语十二箭 · 页面 → 考点路径（T10.1）
 *
 * 第 1 箭三页都先映射到「片段阅读 > 中心理解题」；
 * 后续箭（T10.5）再补细节判断、语句填空、语句排序、逻辑填空等。
 * 每个 path 必须存在于 keypoint_catalog（由 T9.9 的 YAN 校验兜底）。
 *
 * 不在页面里写死正确率/目标，全部从 DB 读。
 */
export const YANYU_KEYPOINTS: Record<string, string[]> = {
  "yanyu-c1-p1": ["言语理解与表达 > 片段阅读 > 中心理解题"],
  "yanyu-c1-p2": ["言语理解与表达 > 片段阅读 > 中心理解题"],
  "yanyu-c1-p3": ["言语理解与表达 > 片段阅读 > 中心理解题"],
};

export function resolveYanyuKeypointPaths(pageId: string): string[] {
  return YANYU_KEYPOINTS[pageId] ?? [];
}
