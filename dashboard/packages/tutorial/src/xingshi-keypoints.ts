/**
 * 形式逻辑（薛睿）· 页面 → 考点路径
 *
 * 对应粉笔大纲：判断推理 > 逻辑判断 > 翻译推理 / 真假推理 / 组合排列-*。
 * 每个 path 必须存在于 keypoint_catalog；XSL-18 会在 verify 里逐条核对。
 * 不在页面里写死正确率/目标，全部从 DB 读。
 *
 * 第 2 章（本轮）：代入事实真进行推理 → 翻译推理。
 * 第 3–8 章按 docs/tutorial-module.md §18 的映射补齐。
 */
export const XINGSHI_KEYPOINTS: Record<string, string[]> = {
  "xingshi-c2-p1": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c2-p2": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c2-p3": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c2-p4": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c2-p5": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c2-p6": ["判断推理 > 逻辑判断 > 翻译推理"],
};

export function resolveXingshiKeypointPaths(pageId: string): string[] {
  const exact = XINGSHI_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return XINGSHI_KEYPOINTS[chapter] ?? [];
}

/** 全部映射路径（verify 校验与阅读页 RSC 一次查询用） */
export function listXingshiKeypointPaths(): string[] {
  return [...new Set(Object.values(XINGSHI_KEYPOINTS).flat())];
}
