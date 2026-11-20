import test from "node:test";
import assert from "node:assert/strict";
import {
  predictShenlunWorkbenchPoint,
  resolveShenlunWorkbenchAnswerForm,
  shenlunWorkbenchCauseLabel,
  shenlunWorkbenchSignalPresent,
  suggestShenlunWorkbenchNextActions,
  summarizeShenlunWorkbenchIndependence,
  type ShenlunWorkbenchPointPredictionInput,
} from "./shenlun-workbench-coaching.ts";
import {
  emptyShenlunWorkbenchState,
  type ShenlunWorkbenchPick,
} from "./shenlun-method-workbench-learning.ts";

function pick(candidateId: string): ShenlunWorkbenchPick {
  return {
    pickId: `pick-${candidateId}`,
    candidateId,
    role: "",
    signal: "",
    createdAt: 1,
  };
}

function predictionInput(
  overrides: Partial<ShenlunWorkbenchPointPredictionInput> = {},
): ShenlunWorkbenchPointPredictionInput {
  return {
    pointLabel: "登顶实测与冰雪国风",
    pointHasCandidates: true,
    pointCandidateIds: ["c1", "c2"],
    picks: [pick("c1")],
    bucket: { bucketId: "b1", label: "登顶实测", candidateIds: ["c1"] },
    sentence: "以登顶实测讲故事，塑造专业形象。",
    anchors: ["D品牌依托登顶珠峰实测素材讲述极限故事"],
    maxSentenceChars: 45,
    summarySentence: "forbidden",
    waterWords: ["随着", "不断"],
    formConflict: false,
    ...overrides,
  };
}

test("resolve：空值回退模型参考", () => {
  const result = resolveShenlunWorkbenchAnswerForm({
    userForm: "  ",
    expected: "one-paragraph",
  });
  assert.equal(result.form, "one-paragraph");
  assert.equal(result.source, "model");
  assert.equal(result.conflict, false);
});

test("resolve：用户填分条，与参考一段话冲突时保留用户形式", () => {
  const result = resolveShenlunWorkbenchAnswerForm({
    userForm: "分条列出",
    expected: "one-paragraph",
  });
  assert.equal(result.form, "bullets");
  assert.equal(result.source, "user");
  assert.equal(result.conflict, true);
  assert.match(result.note, /分条/u);
  assert.match(result.note, /一段话/u);
});

test("resolve：一段话优先于分条，公文文种识别为 official-doc", () => {
  const oneParagraph = resolveShenlunWorkbenchAnswerForm({
    userForm: "用一段话，不分条",
    expected: "bullets",
  });
  assert.equal(oneParagraph.form, "one-paragraph");
  assert.equal(oneParagraph.conflict, true);

  const official = resolveShenlunWorkbenchAnswerForm({
    userForm: "写一则简讯",
    expected: "bullets",
  });
  assert.equal(official.form, "official-doc");
});

test("resolve：不必考虑格式按自由形式处理", () => {
  const result = resolveShenlunWorkbenchAnswerForm({
    userForm: "不必考虑格式",
    expected: "official-doc",
  });
  assert.equal(result.form, "free");
  assert.equal(result.conflict, true);
});

test("resolve：识别不了时回退参考并说明", () => {
  const result = resolveShenlunWorkbenchAnswerForm({
    userForm: "随便写",
    expected: "free",
  });
  assert.equal(result.form, "free");
  assert.equal(result.source, "fallback");
  assert.match(result.note, /没从/u);
});

test("predict：格式点没有材料候选时返回 unknown", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({
      pointHasCandidates: false,
      pointCandidateIds: [],
      picks: [],
      bucket: null,
      sentence: "",
    }),
  );
  assert.equal(result.status, "unknown");
  assert.deepEqual(result.suggestedCauses, ["D1"]);
});

test("predict：一条证据没选，判可能遗漏并推荐找点错因", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({ picks: [], bucket: null, sentence: "" }),
  );
  assert.equal(result.status, "likely-missed");
  assert.ok(result.suggestedCauses.includes("A1"));
  assert.match(result.reasons[0] ?? "", /一条都没选/u);
});

test("predict：选了证据但没归组，推荐归并错因", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({ bucket: null, sentence: "" }),
  );
  assert.equal(result.status, "likely-missed");
  assert.ok(result.suggestedCauses.includes("B3"));
  assert.match(result.reasons[0] ?? "", /没有归到任何组/u);
});

test("predict：组里没句子，推荐结构错因", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({ sentence: "   " }),
  );
  assert.equal(result.status, "likely-missed");
  assert.ok(result.suggestedCauses.includes("C1"));
  assert.match(result.reasons[0] ?? "", /还没有写句子/u);
});

test("predict：句子高覆盖判可能覆盖", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({
      pointLabel: "文化创意与旅游深度融合的成效",
      pointCandidateIds: ["c1"],
      picks: [pick("c1")],
      bucket: { bucketId: "b1", label: "文旅融合", candidateIds: ["c1"] },
      sentence: "文化创意与旅游深度融合，带动游客增长、延伸产业链。",
    }),
  );
  assert.equal(result.status, "likely-covered");
  assert.equal(result.suggestedCauses.length, 0);
});

test("predict：中等覆盖判可能部分，推荐 A4/F1", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({
      pointLabel: "登顶实测与冰雪国风",
      sentence: "登顶实测带来专业形象。",
    }),
  );
  assert.equal(result.status, "likely-partial");
  assert.ok(result.suggestedCauses.includes("A4"));
});

test("predict：低覆盖判可能遗漏，并叠加字数/水词/总括句提示", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({
      sentence:
        "随着活动不断开展，举办了一场内容非常丰富的现场交流活动并取得圆满成功。",
      maxSentenceChars: 20,
      summarySentence: "forbidden",
      waterWords: ["随着", "不断"],
    }),
  );
  assert.equal(result.status, "likely-missed");
  assert.ok(result.suggestedCauses.includes("F2"));
  assert.ok(result.suggestedCauses.includes("C1"));
  assert.ok(result.suggestedCauses.includes("F1"));
});

test("predict：审题形式冲突会追加 F3", () => {
  const result = predictShenlunWorkbenchPoint(
    predictionInput({ formConflict: true }),
  );
  assert.ok(result.suggestedCauses.includes("F3"));
});

test("next actions：按错因去重并最多给 3 条", () => {
  const actions = suggestShenlunWorkbenchNextActions([
    "A1",
    "A1",
    "B2",
    "C1",
    "F2",
  ]);
  assert.equal(actions.length, 3);
  assert.match(actions[0] ?? "", /材料/u);
});

test("independence：找点/归并都未看提示才算独立完成", () => {
  const state = emptyShenlunWorkbenchState("p/q", "v", 1);
  assert.equal(summarizeShenlunWorkbenchIndependence(state).independent, true);

  state.group.hintLevel = 1;
  const withHint = summarizeShenlunWorkbenchIndependence(state);
  assert.equal(withHint.independent, false);
  assert.equal(withHint.label, "用提示完成");
});

test("cause label：有效代码返回中文，未知代码原样返回", () => {
  assert.equal(shenlunWorkbenchCauseLabel("A1"), "漏采分点");
  assert.equal(shenlunWorkbenchCauseLabel("ZZ"), "ZZ");
});

test("signal：能看到对应标志为真，未知类型不检查", () => {
  assert.equal(shenlunWorkbenchSignalPresent("contrast", "但成效并不明显"), true);
  assert.equal(shenlunWorkbenchSignalPresent("contrast", "成效明显提升"), false);
  assert.equal(shenlunWorkbenchSignalPresent("unknown", "任意句子"), true);
});
