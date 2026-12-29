import type { ExamPresetId } from "@kg/db/exam-presets";
import { resolveKeypointTutorialLink } from "@kg/tutorial/keypoint-links";

/**
 * 各考情预设不考查的行测专项教程 key。
 * 全站（/overview、/plan、/tutorials、/tutorials/practice）唯一事实源。
 */
export const XINGCE_NON_EXAM_COURSES_BY_PRESET: Record<
  ExamPresetId,
  readonly string[]
> = {
  guangdong: [],
  "jiangsu-a": ["ketui"],
  "zhejiang-a": ["ketui", "shutui"],
  guokao: ["ketui", "shutui"],
  yunnan: ["ketui", "shutui"],
};

/** 返回指定考情预设不考查的课程 key 列表；未知/缺失预设时返回空数组。 */
export function getNonExamCourseKeys(
  presetId: ExamPresetId | null | undefined,
): readonly string[] {
  if (!presetId) return [];
  return XINGCE_NON_EXAM_COURSES_BY_PRESET[presetId] ?? [];
}

/** 判断某门行测课程是否属于当前考情预设的核心考查范围。 */
export function isCourseIncludedInPreset(
  courseKey: string,
  presetId: ExamPresetId | null | undefined,
): boolean {
  const excluded = getNonExamCourseKeys(presetId);
  return !excluded.includes(courseKey);
}

/** 按考情预设过滤掉映射到非本考区专项课程的粉笔高 ROI 考点行。 */
export function filterExamRelevantKeypoints<
  T extends { path?: string | null },
>(rows: readonly T[], nonExamCourseKeys?: readonly string[]): T[] {
  if (!nonExamCourseKeys || nonExamCourseKeys.length === 0) {
    return [...rows];
  }
  const excluded = new Set(nonExamCourseKeys);
  return rows.filter((row) => {
    if (!row.path) return true;
    const link = resolveKeypointTutorialLink(row.path);
    return !link || !excluded.has(link.courseKey);
  });
}

/** 从课程 key 列表中筛出当前考情预设的核心考查课程。 */
export function filterCoreCourseKeys(
  courseKeys: readonly string[],
  presetId: ExamPresetId | null | undefined,
): string[] {
  const excluded = new Set(getNonExamCourseKeys(presetId));
  if (excluded.size === 0) return [...courseKeys];
  return courseKeys.filter((key) => !excluded.has(key));
}
