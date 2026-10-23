/**
 * 论证逻辑（薛睿）· 页面 → 考点路径
 *
 * 对应粉笔大纲：判断推理 > 逻辑判断 > 加强题型 / 削弱题型 / 论证结构 …
 * 每个 path 必须存在于 keypoint_catalog；LUN-18 会在 verify 里逐条核对。
 * 不在页面里写死正确率/目标，全部从 DB 读。
 *
 * 映射按任务书 §7.2：章 key（lunzheng-c0 … lunzheng-c10）；
 * resolveLunzhengKeypointPaths 先查精确页，再退到章。
 */
export const LUNZHENG_KEYPOINTS: Record<string, string[]> = {
  "lunzheng-c0": ["判断推理 > 逻辑判断"],
  "lunzheng-c1": ["判断推理 > 逻辑判断 > 论证结构"],
  "lunzheng-c2": [
    "判断推理 > 逻辑判断 > 加强题型 > 补充论据",
    "判断推理 > 逻辑判断 > 加强题型 > 搭桥",
  ],
  "lunzheng-c3": [
    "判断推理 > 逻辑判断 > 削弱题型 > 他因削弱",
    "判断推理 > 逻辑判断 > 削弱题型 > 因果倒置",
    "判断推理 > 逻辑判断 > 加强题型 > 加强-实验类",
  ],
  "lunzheng-c4": [
    "判断推理 > 逻辑判断 > 削弱题型 > 因果倒置",
    "判断推理 > 逻辑判断 > 削弱题型 > 他因削弱",
  ],
  "lunzheng-c5": [
    "判断推理 > 逻辑判断 > 加强题型 > 搭桥",
    "判断推理 > 逻辑判断 > 加强题型 > 必要条件",
    "判断推理 > 逻辑判断 > 削弱题型 > 拆桥",
  ],
  "lunzheng-c6": ["判断推理 > 逻辑判断 > 原因解释"],
  "lunzheng-c7": [
    "判断推理 > 逻辑判断 > 加强题型 > 加强选非题",
    "判断推理 > 逻辑判断 > 削弱题型 > 削弱选非题",
  ],
  "lunzheng-c8": ["判断推理 > 逻辑判断 > 加强题型 > 必要条件"],
  "lunzheng-c9": ["判断推理 > 逻辑判断 > 日常结论"],
  "lunzheng-c10": ["判断推理 > 逻辑判断 > 论证结构"],
};

export function resolveLunzhengKeypointPaths(pageId: string): string[] {
  const exact = LUNZHENG_KEYPOINTS[pageId];
  if (exact) return exact;
  const chapter = pageId.replace(/-p\d+$/u, "");
  return LUNZHENG_KEYPOINTS[chapter] ?? [];
}

/** 全部映射路径（verify 校验与阅读页 RSC 一次查询用） */
export function listLunzhengKeypointPaths(): string[] {
  return [...new Set(Object.values(LUNZHENG_KEYPOINTS).flat())];
}
