import type { CourseLearningSnapshot } from "@kg/db";

/**
 * 同步外层 initialSnapshot 时，对同一课程的 annotations 按 updatedAt 取新合并，
 * 避免外层提交题目/收藏/笔记重建 snapshot 时覆盖掉刚写入的手写草稿笔迹。
 */
export function mergeLearningSnapshotOnSync(
  prev: CourseLearningSnapshot,
  next: CourseLearningSnapshot,
): CourseLearningSnapshot {
  if (prev.courseKey !== next.courseKey) {
    return next;
  }

  const prevEntries = Object.entries(prev.annotations);
  if (prevEntries.length === 0) {
    return next;
  }

  const mergedAnnotations = { ...next.annotations };
  let changed = false;

  for (const [targetId, prevRec] of prevEntries) {
    const incoming = mergedAnnotations[targetId];
    if (!incoming || prevRec.updatedAt >= incoming.updatedAt) {
      if (incoming !== prevRec) {
        mergedAnnotations[targetId] = prevRec;
        changed = true;
      }
    }
  }

  if (!changed) {
    return next;
  }

  return {
    ...next,
    annotations: mergedAnnotations,
  };
}
