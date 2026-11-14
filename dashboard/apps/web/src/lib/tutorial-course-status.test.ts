import test from "node:test";
import assert from "node:assert/strict";
import {
  countReviewItemsForKeys,
  formatEstimatedMinutes,
  groupTutorialsByModule,
  resolveTutorialCourseStatus,
  TUTORIAL_COURSE_STATUS_LABEL,
  type TutorialCourseStatusInput,
} from "./tutorial-course-status.ts";

const BASE: TutorialCourseStatusInput = {
  available: true,
  importedPages: 10,
  exampleCount: 20,
  readPages: 0,
  answeredExamples: 0,
  dueReviews: 0,
};

test("状态：未导入优先于一切（即使有历史数字）", () => {
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      available: false,
      readPages: 10,
      answeredExamples: 20,
      dueReviews: 3,
    }),
    "unimported",
  );
  assert.equal(TUTORIAL_COURSE_STATUS_LABEL.unimported, "未导入");
});

test("状态：未开始 = 已读 0 且已答 0", () => {
  assert.equal(resolveTutorialCourseStatus(BASE), "not-started");
  // 只有书签/笔记不算开始：统计口径按 readPages/answeredExamples。
  assert.equal(
    resolveTutorialCourseStatus({ ...BASE, dueReviews: 99 }),
    "not-started",
  );
});

test("状态：待复习优先于进行中与已学完", () => {
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      readPages: 3,
      answeredExamples: 2,
      dueReviews: 1,
    }),
    "review-due",
  );
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      readPages: 10,
      answeredExamples: 20,
      dueReviews: 2,
    }),
    "review-due",
  );
});

test("状态：已学完要求页与题都达标，否则进行中", () => {
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      readPages: 10,
      answeredExamples: 20,
    }),
    "completed",
  );
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      readPages: 10,
      answeredExamples: 19,
    }),
    "in-progress",
  );
  assert.equal(
    resolveTutorialCourseStatus({
      ...BASE,
      readPages: 9,
      answeredExamples: 20,
    }),
    "in-progress",
  );
});

test("分组：固定模块顺序，判断推理三门同组，申论(null)不进入首页", () => {
  const tutorials = [
    { tutorialKey: "shuliang", moduleName: "数量关系" },
    { tutorialKey: "shenlun", moduleName: null },
    { tutorialKey: "xingshi", moduleName: "判断推理" },
    { tutorialKey: "yanyu", moduleName: "言语理解与表达" },
    { tutorialKey: "lunzheng", moduleName: "判断推理" },
    { tutorialKey: "ziliaofenxi", moduleName: "资料分析" },
    { tutorialKey: "tuxing", moduleName: "判断推理" },
  ];
  const groups = groupTutorialsByModule(tutorials);
  assert.deepEqual(
    groups.map((group) => group.moduleName),
    ["资料分析", "言语理解与表达", "判断推理", "数量关系"],
  );
  assert.deepEqual(
    groups[2]?.tutorials.map((tutorial) => tutorial.tutorialKey),
    ["xingshi", "lunzheng", "tuxing"],
  );
  assert.equal(
    groups.flatMap((group) => group.tutorials).some(
      (tutorial) => tutorial.tutorialKey === "shenlun",
    ),
    false,
  );
});

test("分组：未知模块排在已知模块之后且不丢课", () => {
  const groups = groupTutorialsByModule([
    { tutorialKey: "other", moduleName: "常识判断" },
    { tutorialKey: "yanyu", moduleName: "言语理解与表达" },
  ]);
  assert.deepEqual(
    groups.map((group) => group.moduleName),
    ["言语理解与表达", "常识判断"],
  );
});

test("预计时长：null/0/负数/NaN 不显示，正数显示约 N 分钟", () => {
  assert.equal(formatEstimatedMinutes(null), null);
  assert.equal(formatEstimatedMinutes(undefined), null);
  assert.equal(formatEstimatedMinutes(0), null);
  assert.equal(formatEstimatedMinutes(-30), null);
  assert.equal(formatEstimatedMinutes(Number.NaN), null);
  assert.equal(formatEstimatedMinutes(45), "约 45 分钟");
  assert.equal(formatEstimatedMinutes(44.6), "约 45 分钟");
});

test("首页 footer：申论的待复习/收藏/笔记/书签不计入 6 门行测", () => {
  const visibleKeys = new Set(["ziliaofenxi", "yanyu"]);
  const counts = countReviewItemsForKeys(
    {
      due: [
        { tutorialKey: "yanyu" },
        { tutorialKey: "shenlun" },
        { tutorialKey: "shenlun-fangfa" },
      ],
      scheduled: [{ tutorialKey: "shenlun" }, { tutorialKey: "ziliaofenxi" }],
      favorites: [{ tutorialKey: "shenlun" }],
      notes: [{ tutorialKey: "yanyu" }, { tutorialKey: "shenlun" }],
      bookmarks: [{ tutorialKey: "shenlun" }],
    },
    visibleKeys,
  );
  assert.deepEqual(counts, {
    due: 1,
    scheduled: 1,
    favorites: 0,
    notes: 1,
    bookmarks: 0,
  });
});
