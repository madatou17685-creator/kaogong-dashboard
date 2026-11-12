import test from "node:test";
import assert from "node:assert/strict";
import { pickTodayAction } from "./today-action.ts";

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
