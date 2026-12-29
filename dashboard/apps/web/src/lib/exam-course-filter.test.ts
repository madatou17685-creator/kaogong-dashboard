import assert from "node:assert/strict";
import test from "node:test";
import {
  XINGCE_NON_EXAM_COURSES_BY_PRESET,
  filterCoreCourseKeys,
  filterExamRelevantKeypoints,
  getNonExamCourseKeys,
  isCourseIncludedInPreset,
} from "./exam-course-filter.ts";

test("exam-course-filter: 五套考情预设非考课程映射准确", () => {
  assert.deepEqual(getNonExamCourseKeys("guangdong"), []);
  assert.deepEqual(getNonExamCourseKeys("jiangsu-a"), ["ketui"]);
  assert.deepEqual(getNonExamCourseKeys("zhejiang-a"), ["ketui", "shutui"]);
  assert.deepEqual(getNonExamCourseKeys("guokao"), ["ketui", "shutui"]);
  assert.deepEqual(getNonExamCourseKeys("yunnan"), ["ketui", "shutui"]);
  assert.deepEqual(getNonExamCourseKeys(null), []);
  assert.deepEqual(
    XINGCE_NON_EXAM_COURSES_BY_PRESET["zhejiang-a"],
    ["ketui", "shutui"],
  );
  assert.deepEqual(
    XINGCE_NON_EXAM_COURSES_BY_PRESET.yunnan,
    ["ketui", "shutui"],
  );
});

test("exam-course-filter: filterExamRelevantKeypoints 按预设剔除非考区考点", () => {
  const rows = [
    { name: "受力分析", path: "判断推理 > 科学推理 > 科学推理-物理 > 受力分析" },
    { name: "多级数列", path: "数量关系 > 数字推理 > 多级数列" },
    { name: "工程问题", path: "数量关系 > 数学运算 > 工程问题" },
    { name: "重要会议讲话", path: "政治理论 > 马克思主义" },
  ];

  // 广东全考
  assert.equal(
    filterExamRelevantKeypoints(rows, getNonExamCourseKeys("guangdong")).length,
    4,
  );
  // 江苏 A 排除科学推理，保留数字推理
  assert.deepEqual(
    filterExamRelevantKeypoints(rows, getNonExamCourseKeys("jiangsu-a")).map(
      (r) => r.name,
    ),
    ["多级数列", "工程问题", "重要会议讲话"],
  );
  // 浙江 A / 国考排除科学推理与数字推理
  assert.deepEqual(
    filterExamRelevantKeypoints(rows, getNonExamCourseKeys("zhejiang-a")).map(
      (r) => r.name,
    ),
    ["工程问题", "重要会议讲话"],
  );
  assert.deepEqual(
    filterExamRelevantKeypoints(rows, getNonExamCourseKeys("guokao")).map(
      (r) => r.name,
    ),
    ["工程问题", "重要会议讲话"],
  );
  assert.deepEqual(
    filterExamRelevantKeypoints(rows, getNonExamCourseKeys("yunnan")).map(
      (r) => r.name,
    ),
    ["工程问题", "重要会议讲话"],
  );
});

test("exam-course-filter: filterCoreCourseKeys 与 isCourseIncludedInPreset 口径一致", () => {
  const all = [
    "ziliaofenxi",
    "yanyu",
    "panduan",
    "tuxing",
    "shuliang",
    "ketui",
    "shutui",
  ];
  assert.deepEqual(filterCoreCourseKeys(all, "guangdong"), all);
  assert.deepEqual(filterCoreCourseKeys(all, "jiangsu-a"), [
    "ziliaofenxi",
    "yanyu",
    "panduan",
    "tuxing",
    "shuliang",
    "shutui",
  ]);
  assert.deepEqual(filterCoreCourseKeys(all, "guokao"), [
    "ziliaofenxi",
    "yanyu",
    "panduan",
    "tuxing",
    "shuliang",
  ]);
  assert.deepEqual(filterCoreCourseKeys(all, "yunnan"), [
    "ziliaofenxi",
    "yanyu",
    "panduan",
    "tuxing",
    "shuliang",
  ]);
  assert.equal(isCourseIncludedInPreset("ketui", "guangdong"), true);
  assert.equal(isCourseIncludedInPreset("ketui", "jiangsu-a"), false);
  assert.equal(isCourseIncludedInPreset("shutui", "jiangsu-a"), true);
  assert.equal(isCourseIncludedInPreset("shutui", "zhejiang-a"), false);
  assert.equal(isCourseIncludedInPreset("ketui", "yunnan"), false);
  assert.equal(isCourseIncludedInPreset("shutui", "yunnan"), false);
});
