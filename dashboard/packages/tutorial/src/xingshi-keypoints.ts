/**
 * 形式逻辑（薛睿）· 页面 → 考点路径
 *
 * 对应粉笔大纲：判断推理 > 逻辑判断 > 翻译推理 / 真假推理 / 组合排列-*。
 * 每个 path 必须存在于 keypoint_catalog；XSL-18 会在 verify 里逐条核对。
 * 不在页面里写死正确率/目标，全部从 DB 读。
 *
 * 按章映射；resolveXingshiKeypointPaths 先查页级、再回退到章级。
 */
export const XINGSHI_KEYPOINTS: Record<string, string[]> = {
  "xingshi-c2": ["判断推理 > 逻辑判断 > 翻译推理"],
  "xingshi-c3": ["判断推理 > 逻辑判断 > 真假推理"],
  "xingshi-c4": ["判断推理 > 逻辑判断 > 真假推理 > 两真两假"],
  "xingshi-c5": ["判断推理 > 逻辑判断 > 真假推理 > 真假推理-其他"],
  "xingshi-c6": [
    "判断推理 > 逻辑判断 > 真假推理",
    "判断推理 > 逻辑判断 > 真假推理 > 只有一真/一假",
    "判断推理 > 逻辑判断 > 真假推理 > 两真两假",
  ],
  "xingshi-c7": [
    "判断推理 > 逻辑判断 > 组合排列-单题",
    "判断推理 > 逻辑判断 > 组合排列-材料",
  ],
  "xingshi-c8": ["判断推理 > 逻辑判断 > 翻译推理 > 集合推理"],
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
