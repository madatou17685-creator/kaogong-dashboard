import test from "node:test";
import assert from "node:assert/strict";
import { pickTodayAction, pickTodayActions } from "./today-action.ts";

const TOP = {
  name: "和差倍比",
  gap: 0.2,
  n: 50,
  rawAccuracy: 0.55,
};

const INCOMPLETE = {
  exerciseId: 4285605784,
  name: "专项智能练习（资料分析）",
  updatedTime: Date.parse("2026-11-13T00:35:00+08:00"),
};

test("today action: Top1 优先，即使存在未完成场次", () => {
  const action = pickTodayAction({
    topRoi: [TOP],
    latestIncomplete: INCOMPLETE,
  });

  assert.equal(action?.kind, "keypoint");
  assert.equal(action?.href, "/modules#keypoints");
  assert.equal(action?.eyebrow, "今天先做");
  assert.match(action?.title ?? "", /和差倍比/);
  assert.equal(action?.cta, "看考点");
});

test("today action: 只有 Top1", () => {
  const action = pickTodayAction({
    topRoi: [TOP],
    latestIncomplete: null,
  });

  assert.equal(action?.kind, "keypoint");
  assert.equal(action?.href, "/modules#keypoints");
});

test("today action: Top1 缺失时才回退到未完成场次，且只写查看", () => {
  const action = pickTodayAction({
    topRoi: [],
    latestIncomplete: INCOMPLETE,
  });

  assert.equal(action?.kind, "incomplete-session");
  assert.equal(action?.href, "/sessions/4285605784");
  assert.equal(action?.title, "查看未完成场次");
  assert.equal(action?.cta, "查看场次");
  assert.doesNotMatch(action?.title ?? "", /继续做|去完成|继续这场/);
});

test("today action: Top1 与未完成场次都为空 → 不渲染", () => {
  const action = pickTodayAction({
    topRoi: [],
    latestIncomplete: null,
  });

  assert.equal(action, null);
});

test("today action: 带 module/keypointId 时直达模块抽屉链接", () => {
  const action = pickTodayAction({
    topRoi: [{ ...TOP, module: "资料分析", keypointId: 901 }],
    latestIncomplete: null,
  });

  assert.equal(
    action?.href,
    "/modules/%E8%B5%84%E6%96%99%E5%88%86%E6%9E%90?kp=901",
  );
});

test("today action: 冲刺期且有到期复习 ≥5 题时优先推复习清零，并输出多信号建议", () => {
  const input = {
    topRoi: [{ ...TOP, module: "数量关系", keypointId: 42 }],
    latestIncomplete: INCOMPLETE,
    daysLeft: 12,
    dueReviewCount: 7,
    pendingShenlunDiagnosis: 2,
    dataAnalysisPaceRatio: 1.25,
  };
  const primary = pickTodayAction(input);
  assert.equal(primary?.kind, "due-reviews");
  assert.equal(primary?.href, "/tutorials/practice?mode=due");

  const list = pickTodayActions(input);
  assert.equal(list.length, 3);
  assert.deepEqual(
    list.map((item) => item.kind),
    ["due-reviews", "keypoint", "shenlun-diagnosis"],
  );
});

test("today action: 按考情预设过滤非本考区模块（如浙江/国考跳过科学推理）", () => {
  const input = {
    topRoi: [
      {
        ...TOP,
        name: "力学与运动图像",
        module: "判断推理",
        keypointId: 501,
        path: "判断推理 > 科学推理 > 科学推理-物理 > 运动图像",
      },
      {
        ...TOP,
        name: "混合增长率",
        module: "资料分析",
        keypointId: 502,
        path: "资料分析 > 增长率 > 混合增长率",
      },
    ],
    latestIncomplete: null,
    nonExamCourseKeys: ["ketui", "shutui", "yituowu"],
  };
  const primary = pickTodayAction(input);
  assert.equal(primary?.kind, "keypoint");
  assert.match(primary?.title ?? "", /混合增长率/);

  const list = pickTodayActions(input);
  assert.equal(list.length, 1);
  assert.match(list[0]?.title ?? "", /混合增长率/);
});

test("today action: 申论积压待二稿或连续 ≥5 天未练时浮现双核联动提醒", () => {
  const revList = pickTodayActions({
    topRoi: [TOP],
    latestIncomplete: null,
    pendingShenlunRevision: 2,
  });
  assert.ok(revList.some((a) => a.kind === "shenlun-revision"));

  const gapList = pickTodayActions({
    topRoi: [TOP],
    latestIncomplete: null,
    daysSinceLastShenlun: 6,
  });
  assert.ok(gapList.some((a) => a.kind === "shenlun-rhythm"));
});
