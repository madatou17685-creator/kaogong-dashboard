import test from "node:test";
import assert from "node:assert/strict";
import {
  getShenlunGuide,
  SHENLUN_GUIDES,
  type ShenlunGuideDefinition,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  buildShenlunGuidedCatalog,
  completeShenlunGuidedGuideIfDone,
  countCompletedShenlunGuides,
  createShenlunGuidedGuideState,
  emptyShenlunGuidedStore,
  emptyStepState,
  getShenlunGuidedGuideState,
  getShenlunGuidedGuideStatus,
  goToShenlunGuidedStep,
  isShenlunGuidedGuideComplete,
  isShenlunGuidedStepAttempted,
  parseShenlunGuidedStore,
  revealShenlunGuidedEvidence,
  revealShenlunGuidedHint,
  revealShenlunGuidedSample,
  resetShenlunGuidedGuide,
  sanitizeShenlunGuidedSelection,
  serializeShenlunGuidedStore,
  setShenlunGuidedDraft,
  setShenlunGuidedGuideState,
  setShenlunGuidedSelection,
  submitShenlunGuidedStep,
  summarizeShenlunGuidedPageProgress,
  SHENLUN_GUIDED_DRAFT_LIMIT,
  SHENLUN_GUIDED_STORAGE_KEY,
  type ShenlunGuidedGuideState,
  type ShenlunGuidedStore,
} from "./shenlun-guided-learning.ts";

function requireGuide(guideId: string): ShenlunGuideDefinition {
  const guide = getShenlunGuide(guideId);
  assert.ok(guide, `缺少 guide ${guideId}`);
  return guide;
}

const GUIDE = requireGuide("slm-06-q1-summary");
const OTHER_GUIDE = requireGuide("slm-03-q1-review");

function withState(
  store: ShenlunGuidedStore,
  state: ShenlunGuidedGuideState,
): ShenlunGuidedStore {
  return setShenlunGuidedGuideState(store, state);
}

test("存储 key 独立：不是正式作答、不是教程阅读 key", () => {
  assert.equal(SHENLUN_GUIDED_STORAGE_KEY, "kg:shenlun-method-guide:v1");
  assert.notEqual(SHENLUN_GUIDED_STORAGE_KEY, "kg:shenlun:v1");
  assert.notEqual(SHENLUN_GUIDED_STORAGE_KEY, "kg:tutorial:v1:shenlun-fangfa");
});

test("损坏 JSON / 错误 schema / 错误类型都回退，不抛出", () => {
  assert.deepEqual(parseShenlunGuidedStore(null), emptyShenlunGuidedStore());
  assert.deepEqual(parseShenlunGuidedStore("{bad json"), emptyShenlunGuidedStore());
  assert.deepEqual(
    parseShenlunGuidedStore(JSON.stringify({ schemaVersion: 99, guides: {} })),
    emptyShenlunGuidedStore(),
  );
  const parsed = parseShenlunGuidedStore(
    JSON.stringify({
      schemaVersion: 1,
      guides: {
        "slm-06-q1-summary": {
          guideId: "slm-06-q1-summary",
          guideVersion: "v1",
          questionKey: "jiangsu-a-2025/q1",
          stepIndex: 99,
          steps: {
            a: {
              selection: ["C", 42, "C"],
              submitted: true,
              correct: "yes",
              draft: 123,
              hintLevel: 9,
              evidenceRevealed: "no",
            },
          },
          startedAt: 1,
          updatedAt: 2,
          completedAt: null,
        },
      },
    }),
  );
  const state = parsed.guides["slm-06-q1-summary"];
  assert.ok(state);
  assert.equal(state.stepIndex, 15);
  assert.deepEqual(state.steps.a?.selection, ["C"]);
  assert.equal(state.steps.a?.correct, false);
  assert.equal(state.steps.a?.draft, "");
  assert.equal(state.steps.a?.hintLevel, 2);
  assert.equal(state.steps.a?.evidenceRevealed, false);
});

test("草稿上限、步骤下标夹值、序列化可往返", () => {
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = setShenlunGuidedDraft(state, "s", "字".repeat(3000), 1001);
  assert.equal(state.steps.s?.draft.length, SHENLUN_GUIDED_DRAFT_LIMIT);
  state = goToShenlunGuidedStep(state, GUIDE, 99);
  assert.equal(state.stepIndex, GUIDE.steps.length - 1);
  state = goToShenlunGuidedStep(state, GUIDE, -5);
  assert.equal(state.stepIndex, 0);

  const store = withState(emptyShenlunGuidedStore(), state);
  const roundTrip = parseShenlunGuidedStore(serializeShenlunGuidedStore(store));
  assert.equal(
    roundTrip.guides[GUIDE.guideId]?.steps.s?.draft.length,
    SHENLUN_GUIDED_DRAFT_LIMIT,
  );
});

test("版本变化：旧进度不混入当前，也不被静默删除", () => {
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = setShenlunGuidedDraft(state, "s", "旧版本草稿", 2000);
  const store = withState(emptyShenlunGuidedStore(), state);
  const staleGuide: ShenlunGuideDefinition = {
    ...GUIDE,
    guideVersion: "2099-01-01.1",
  };
  const result = getShenlunGuidedGuideState(store, staleGuide);
  assert.equal(result.state, null);
  assert.equal(result.staleVersion, true);
  assert.equal(store.guides[GUIDE.guideId]?.steps.s?.draft, "旧版本草稿");
  assert.equal(getShenlunGuidedGuideStatus(store, staleGuide), "stale");
});

test("单选：错误提交保留解析状态，改选后可重提", () => {
  const step = GUIDE.steps[0];
  assert.ok(step && step.kind === "single");
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = setShenlunGuidedSelection(state, step, ["A"], 1001);
  assert.equal(state.steps[step.stepId]?.submitted, false);
  state = submitShenlunGuidedStep(state, step, ["A"], 1002);
  assert.equal(state.steps[step.stepId]?.submitted, true);
  assert.equal(state.steps[step.stepId]?.correct, false);
  state = submitShenlunGuidedStep(state, step, [step.answer], 1003);
  assert.equal(state.steps[step.stepId]?.correct, true);
});

test("多选：只保留真实选项，答案集合必须完全一致", () => {
  const step = GUIDE.steps.find(
    (entry) => entry.kind === "multiple",
  );
  const multi =
    step ??
    OTHER_GUIDE.steps.find((entry) => entry.kind === "multiple") ??
    null;
  assert.ok(multi && multi.kind === "multiple");
  let state = createShenlunGuidedGuideState(OTHER_GUIDE, 1000);
  const sanitized = sanitizeShenlunGuidedSelection(multi, [
    ...multi.answers,
    "ZZ",
    "ZZ",
  ]);
  assert.deepEqual(sanitized, multi.answers);
  state = submitShenlunGuidedStep(state, multi, [...multi.answers, "ZZ"], 1001);
  assert.equal(state.steps[multi.stepId]?.correct, true);
  state = submitShenlunGuidedStep(
    state,
    multi,
    multi.answers.slice(0, Math.max(1, multi.answers.length - 1)),
    1002,
  );
  assert.equal(state.steps[multi.stepId]?.correct, false);
});

test("排序：顺序完全一致才对，缺项判错", () => {
  const step = GUIDE.steps.find((entry) => entry.kind === "sort");
  assert.ok(step && step.kind === "sort");
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = submitShenlunGuidedStep(state, step, [...step.correctOrder].reverse(), 1001);
  assert.equal(state.steps[step.stepId]?.correct, false);
  state = submitShenlunGuidedStep(state, step, step.correctOrder.slice(1), 1002);
  assert.equal(state.steps[step.stepId]?.correct, false);
  state = submitShenlunGuidedStep(state, step, step.correctOrder, 1003);
  assert.equal(state.steps[step.stepId]?.correct, true);
});

test("两级提示只升不降；证据和参考按需揭示", () => {
  const step = GUIDE.steps[0];
  assert.ok(step);
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = revealShenlunGuidedHint(state, step.stepId, 2, 1001);
  state = revealShenlunGuidedHint(state, step.stepId, 1, 1002);
  assert.equal(state.steps[step.stepId]?.hintLevel, 2);
  assert.equal(state.steps[step.stepId]?.evidenceRevealed, false);
  state = revealShenlunGuidedEvidence(state, step.stepId, 1003);
  state = revealShenlunGuidedSample(state, step.stepId, 1004);
  assert.equal(state.steps[step.stepId]?.evidenceRevealed, true);
  assert.equal(state.steps[step.stepId]?.sampleRevealed, true);
});

test("完成判定：所有步骤都尝试过才算完成，并记录完成时间", () => {
  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  for (const step of GUIDE.steps) {
    if (step.kind === "draft") {
      state = setShenlunGuidedDraft(state, step.stepId, "草稿", 1100);
    } else if (step.kind === "sort") {
      state = submitShenlunGuidedStep(state, step, step.correctOrder, 1100);
    } else if (step.kind === "single") {
      state = submitShenlunGuidedStep(state, step, [step.answer], 1100);
    } else {
      state = submitShenlunGuidedStep(state, step, step.answers, 1100);
    }
  }
  assert.equal(isShenlunGuidedGuideComplete(GUIDE, state), true);
  state = completeShenlunGuidedGuideIfDone(state, GUIDE, 1200);
  assert.equal(state.completedAt, 1200);
  assert.equal(getShenlunGuidedGuideStatus(withState(emptyShenlunGuidedStore(), state), GUIDE), "completed");
});

test("草稿为空不算尝试，下一步会被拦住", () => {
  const draft = GUIDE.steps.find((step) => step.kind === "draft");
  assert.ok(draft);
  const empty = emptyStepState();
  assert.equal(isShenlunGuidedStepAttempted(draft, empty), false);
  const filled = { ...empty, draft: "有内容" };
  assert.equal(isShenlunGuidedStepAttempted(draft, filled), true);
  assert.equal(isShenlunGuidedGuideComplete(GUIDE, {
    ...createShenlunGuidedGuideState(GUIDE, 0),
    steps: { [draft.stepId]: filled },
  }), false);
});

test("页面带做步数：single + draft 都完成应 2/2，不是 1/2", () => {
  const steps = [
    { stepId: "s1", kind: "single" as const },
    { stepId: "d1", kind: "draft" as const },
  ];
  const state: ShenlunGuidedGuideState = {
    guideId: "fixture-guide",
    guideVersion: "v1",
    questionKey: "jiangsu-a-2025/q1",
    stepIndex: 1,
    steps: {
      s1: {
        ...emptyStepState(),
        selection: ["A"],
        submitted: true,
        correct: true,
      },
      d1: {
        ...emptyStepState(),
        draft: "这是完成的草稿步骤",
      },
    },
    startedAt: 1,
    updatedAt: 2,
    completedAt: 3,
  };
  const progress = summarizeShenlunGuidedPageProgress(steps, state);
  assert.equal(progress.completed, 2);
  assert.equal(progress.total, 2);
  assert.equal(progress.done, true);

  const withoutCompletedAt = { ...state, completedAt: null };
  const inProgress = summarizeShenlunGuidedPageProgress(
    steps,
    withoutCompletedAt,
  );
  assert.equal(inProgress.completed, 2);
  assert.equal(inProgress.done, false);
});

test("页面带做步数：completedAt 非空时 completed 至少等于 total", () => {
  const steps = [
    { stepId: "s1", kind: "single" as const },
    { stepId: "d1", kind: "draft" as const },
  ];
  const inconsistent: ShenlunGuidedGuideState = {
    guideId: "fixture-guide",
    guideVersion: "v1",
    questionKey: "jiangsu-a-2025/q1",
    stepIndex: 1,
    steps: {
      s1: emptyStepState(),
      d1: { ...emptyStepState(), draft: "只完成了 draft" },
    },
    startedAt: 1,
    updatedAt: 2,
    completedAt: 3,
  };
  const progress = summarizeShenlunGuidedPageProgress(steps, inconsistent);
  assert.equal(progress.completed, 2);
  assert.equal(progress.total, 2);
});

test("完成数只统计可带做且版本匹配的 guide", () => {
  const finished = completeShenlunGuidedGuideIfDone(
    (() => {
      let state = createShenlunGuidedGuideState(OTHER_GUIDE, 1000);
      for (const step of OTHER_GUIDE.steps) {
        if (step.kind === "draft") {
          state = setShenlunGuidedDraft(state, step.stepId, "x", 1100);
        } else if (step.kind === "sort") {
          state = submitShenlunGuidedStep(state, step, step.correctOrder, 1100);
        } else if (step.kind === "single") {
          state = submitShenlunGuidedStep(state, step, [step.answer], 1100);
        } else {
          state = submitShenlunGuidedStep(state, step, step.answers, 1100);
        }
      }
      return state;
    })(),
    OTHER_GUIDE,
    1200,
  );
  let store = withState(emptyShenlunGuidedStore(), finished);
  const additional = requireGuide("slm-13-q4-opening");
  assert.equal(countCompletedShenlunGuides(store, [OTHER_GUIDE, GUIDE, additional]), 1);
  const staleGuide = { ...OTHER_GUIDE, guideVersion: "old" };
  assert.equal(countCompletedShenlunGuides(store, [staleGuide, GUIDE]), 0);
  store = resetShenlunGuidedGuide(store, OTHER_GUIDE.guideId);
  assert.equal(countCompletedShenlunGuides(store, [OTHER_GUIDE, GUIDE]), 0);
});

test("重置只清当前 guide，其他 guide 与其它 key 概念隔离", () => {  let store = emptyShenlunGuidedStore();
  store = withState(store, createShenlunGuidedGuideState(GUIDE, 1000));
  store = withState(store, createShenlunGuidedGuideState(OTHER_GUIDE, 1001));
  assert.equal(Object.keys(store.guides).length, 2);
  store = resetShenlunGuidedGuide(store, GUIDE.guideId);
  assert.equal(store.guides[GUIDE.guideId], undefined);
  assert.ok(store.guides[OTHER_GUIDE.guideId]);
});

test("目录投影：带做 0/7、七节均可用、继续带做指向真实步骤", () => {  const empty = buildShenlunGuidedCatalog(emptyShenlunGuidedStore(), SHENLUN_GUIDES);
  assert.equal(empty.total, 7);
  assert.equal(empty.available, 7);
  assert.equal(empty.completed, 0);
  assert.equal(empty.byPageId["slm-07"], "available");
  assert.equal(empty.byPageId["slm-09"], "available");
  assert.equal(empty.byPageId["slm-13"], "available");
  assert.equal(empty.byPageId["slm-14"], "available");
  assert.equal(empty.byPageId["slm-03"], "available");
  assert.equal(empty.next?.guideId, "slm-03-q1-review");
  assert.equal(empty.next?.label, "开始带做");
  assert.equal(empty.next?.stepIndex, 0);

  let state = createShenlunGuidedGuideState(GUIDE, 1000);
  state = goToShenlunGuidedStep(state, GUIDE, 2);
  let store = withState(emptyShenlunGuidedStore(), state);
  const partial = buildShenlunGuidedCatalog(store, SHENLUN_GUIDES);
  assert.equal(partial.byPageId["slm-06"], "in-progress");
  assert.equal(partial.completed, 0);
  assert.equal(partial.inProgress, 1);
  assert.equal(partial.next?.guideId, "slm-06-q1-summary");
  assert.equal(partial.next?.label, "继续带做");
  assert.equal(partial.next?.stepIndex, 2);
  assert.equal(partial.next?.blockId, "slm-06-guided");

  for (const step of GUIDE.steps) {
    if (step.kind === "draft") {
      state = setShenlunGuidedDraft(state, step.stepId, "x", 1100);
    } else if (step.kind === "sort") {
      state = submitShenlunGuidedStep(state, step, step.correctOrder, 1100);
    } else if (step.kind === "single") {
      state = submitShenlunGuidedStep(state, step, [step.answer], 1100);
    } else {
      state = submitShenlunGuidedStep(state, step, step.answers, 1100);
    }
  }
  state = completeShenlunGuidedGuideIfDone(state, GUIDE, 1200);
  store = withState(store, state);
  const done = buildShenlunGuidedCatalog(store, SHENLUN_GUIDES);
  assert.equal(done.completed, 1);
  assert.equal(done.byPageId["slm-06"], "completed");
  assert.equal(done.next?.label, "开始带做");
});

function finishGuide(
  store: ShenlunGuidedStore,
  guide: ShenlunGuideDefinition,
  base: number,
): ShenlunGuidedStore {
  let state = createShenlunGuidedGuideState(guide, base);
  for (const step of guide.steps) {
    if (step.kind === "draft") {
      state = setShenlunGuidedDraft(state, step.stepId, "草稿", base + 1);
    } else if (step.kind === "sort") {
      state = submitShenlunGuidedStep(state, step, step.correctOrder, base + 1);
    } else if (step.kind === "single") {
      state = submitShenlunGuidedStep(state, step, [step.answer], base + 1);
    } else {
      state = submitShenlunGuidedStep(state, step, step.answers, base + 1);
    }
  }
  state = completeShenlunGuidedGuideIfDone(state, guide, base + 2);
  return withState(store, state);
}

test("Q4 两节共享 questionKey，但 guideId 状态互不覆盖", () => {
  const opening = requireGuide("slm-13-q4-opening");
  const argument = requireGuide("slm-14-q4-argument");
  assert.equal(opening.questionKey, argument.questionKey);

  let store = emptyShenlunGuidedStore();
  let openingState = createShenlunGuidedGuideState(opening, 1000);
  openingState = goToShenlunGuidedStep(openingState, opening, 3);
  let argumentState = createShenlunGuidedGuideState(argument, 2000);
  argumentState = setShenlunGuidedDraft(
    argumentState,
    argument.steps[0]!.stepId,
    "论证草稿",
    2001,
  );
  store = withState(store, openingState);
  store = withState(store, argumentState);

  const openingRead = getShenlunGuidedGuideState(store, opening);
  const argumentRead = getShenlunGuidedGuideState(store, argument);
  assert.equal(openingRead.state?.stepIndex, 3);
  assert.equal(argumentRead.state?.stepIndex, 0);
  assert.equal(
    argumentRead.state?.steps[argument.steps[0]!.stepId]?.draft,
    "论证草稿",
  );
  assert.equal(
    openingRead.state?.steps[argument.steps[0]!.stepId]?.draft,
    undefined,
  );
});

test("目录 7/7：全部 guide 完成后 completed=7、next=null", () => {
  let store = emptyShenlunGuidedStore();
  let base = 1000;
  for (const guide of SHENLUN_GUIDES) {
    store = finishGuide(store, guide, base);
    base += 10;
  }
  const catalog = buildShenlunGuidedCatalog(store, SHENLUN_GUIDES);
  assert.equal(catalog.total, 7);
  assert.equal(catalog.available, 7);
  assert.equal(catalog.completed, 7);
  assert.equal(catalog.inProgress, 0);
  assert.equal(catalog.next, null);
  assert.deepEqual(
    Object.values(catalog.byPageId).filter((flag) => flag === "completed"),
    ["completed", "completed", "completed", "completed", "completed", "completed", "completed"],
  );
});
