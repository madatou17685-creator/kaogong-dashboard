import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTodayStudyFlow,
  pickTodayAction,
  pickTodayActions,
} from "./today-action.ts";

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

test("today action & study flow: 接入 qbank 模考续做、统一到期复习、申论与速算热身（冷态与有数态均可 3-5 步）", () => {
  // 1) 有进行中模考 + 教程/题库合流到期 + 申论规范词 + 速算错题
  const activeFlow = buildTodayStudyFlow({
    topRoi: [{ ...TOP, module: "资料分析", keypointId: 901 }],
    latestIncomplete: null,
    dueReviewCount: 3,
    qbankDueReviewCount: 4,
    activeQbankMockBankKey: "ziliaofenxi-600",
    activeQbankMockSetNo: 2,
    shenlunArsenalSrsDue: 6,
    suansuanWrongCount: 5,
  });
  assert.ok(activeFlow.length >= 4 && activeFlow.length <= 5);
  assert.equal(activeFlow[0]?.id, "qbank-mock");
  assert.match(activeFlow[0]?.href ?? "", /\/qbank\/ziliaofenxi-600\/set\/2\?mode=mock/);
  assert.equal(activeFlow[1]?.id, "unified-due");
  assert.match(activeFlow[1]?.title ?? "", /7 道/);
  assert.equal(activeFlow[2]?.id, "shenlun-arsenal");
  assert.equal(activeFlow[3]?.id, "suansuan-warmup");
  assert.equal(activeFlow[3]?.href, "/suansuan/infinite?mode=review");
  assert.equal(activeFlow[4]?.id, "weak-keypoint");

  // 主推也会优先续做进行中模考
  const primaryMock = pickTodayAction({
    topRoi: [TOP],
    latestIncomplete: null,
    activeQbankMockBankKey: "tuxing-700",
    activeQbankMockSetNo: 3,
  });
  assert.equal(primaryMock?.kind, "qbank-mock");
  assert.equal(primaryMock?.href, "/qbank/tuxing-700/set/3?mode=mock");

  // 2) 全新冷启动（无 fenbi、无任何历史作答）也能编排 4 步可开练闭环
  const coldFlow = buildTodayStudyFlow({
    topRoi: [],
    latestIncomplete: null,
  });
  assert.ok(coldFlow.length >= 3 && coldFlow.length <= 5);
  assert.deepEqual(
    coldFlow.map((s) => s.stepNo),
    coldFlow.map((_, idx) => idx + 1),
  );
  assert.ok(coldFlow.some((s) => s.id === "starter-course"));
  assert.ok(coldFlow.some((s) => s.id === "suansuan-warmup"));

  // 3) 零背卡新用户（reviewedCount === 0 且 arsenalSrsDue === 98）不显示「98 张到期」焦虑，改为温和「入门默写 10 张」
  const coldArsenalActions = pickTodayActions({
    topRoi: [TOP],
    latestIncomplete: null,
    shenlunArsenalSrsDue: 98,
    shenlunArsenalReviewedCount: 0,
  });
  const arsenalAct = coldArsenalActions.find((a) => a.kind === "shenlun-arsenal");
  assert.equal(arsenalAct?.title, "入门默写 10 张申论规范词");
  assert.match(arsenalAct?.detail ?? "", /98 张/);

  const coldArsenalFlow = buildTodayStudyFlow({
    topRoi: [TOP],
    latestIncomplete: null,
    shenlunArsenalSrsDue: 98,
    shenlunArsenalReviewedCount: 0,
  });
  const arsenalStep = coldArsenalFlow.find((s) => s.id === "shenlun-arsenal");
  assert.equal(arsenalStep?.title, "入门默写 10 张申论规范词");
});
