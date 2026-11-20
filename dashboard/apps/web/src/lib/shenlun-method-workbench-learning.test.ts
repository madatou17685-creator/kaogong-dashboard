import test from "node:test";
import assert from "node:assert/strict";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import {
  buildShenlunAssembledAnswer,
  checkShenlunWorkbenchAnswer,
  checkShenlunWorkbenchSentence,
  diffShenlunWorkbenchBuckets,
  emptyShenlunWorkbenchState,
  isShenlunWorkbenchComplete,
  makeShenlunManualPickId,
  parseShenlunWorkbenchStore,
  shenlunLabelMaterialSupport,
  shenlunManualQuoteMatches,
  shenlunQuoteOverlap,
  shenlunWorkbenchCoverageCounts,
} from "./shenlun-method-workbench-learning.ts";

const CHECKS = {
  summarySentence: "forbidden" as const,
  leadingWordChars: [4, 8] as [number, number],
  maxSentenceChars: 40,
  formRequirement: "一段话；不超过250字。",
  waterWords: ["随着", "进一步", "高度重视"],
};

test("buildShenlunAssembledAnswer：一段话用分号串起并保留一个句号", () => {
  assert.equal(
    buildShenlunAssembledAnswer(["南京：A。", "西安：B；", "", "山西：C"], "one-paragraph"),
    "南京：A；西安：B；山西：C。",
  );
  assert.equal(
    buildShenlunAssembledAnswer(["第一条", "第二条"], "bullets"),
    "第一条\n第二条",
  );
});

test("shenlunLabelMaterialSupport：压缩概括词按二字片段覆盖率判定", () => {
  const material = "小田所体验的是《大梦·红楼》沉浸式展陈空间";
  const supported = shenlunLabelMaterialSupport("沉浸展陈", [material]);
  assert.equal(supported.supported, true);
  assert.ok(supported.matched >= 2);

  const invented = shenlunLabelMaterialSupport("量子跃迁", [material]);
  assert.equal(invented.supported, false);
});

test("checkShenlunWorkbenchSentence：长度、概括词与材料依据", () => {
  const material = ["小田所体验的是《大梦·红楼》沉浸式展陈空间"];
  const ok = checkShenlunWorkbenchSentence({
    sentence: "南京以沉浸式展陈还原情节，带动年轻人重读经典。",
    label: "沉浸展陈",
    materialTexts: material,
    checks: CHECKS,
  });
  assert.equal(ok.some((issue) => issue.id === "label-source"), false);
  assert.equal(ok.some((issue) => issue.id === "sentence-length"), false);

  const long = checkShenlunWorkbenchSentence({
    sentence:
      "南京以沉浸式展陈还原情节，带动年轻人重读经典，同时吸引众多游客参与，形成城市文化品牌，提升城市竞争力。",
    label: "沉浸展陈",
    materialTexts: material,
    checks: CHECKS,
  });
  assert.equal(long.some((issue) => issue.id === "sentence-length"), true);

  const invented = checkShenlunWorkbenchSentence({
    sentence: "南京以量子跃迁带动经典。",
    label: "量子跃迁",
    materialTexts: material,
    checks: CHECKS,
  });
  assert.equal(invented.some((issue) => issue.id === "label-source"), true);
});

test("checkShenlunWorkbenchSentence：公文结构标签跳过概括词检查", () => {
  const issues = checkShenlunWorkbenchSentence({
    sentence: "在“从秦制到中国标准”专题讲座上的总结\n各位领导、各位来宾、同志们：",
    label: "格式：标题＋称谓＋分条总结＋结束语",
    materialTexts: ["为深入推进质量强市战略落地"],
    checks: CHECKS,
    form: "official-doc",
  });
  assert.equal(issues.some((issue) => issue.id === "label-length"), false);
  assert.equal(issues.some((issue) => issue.id === "label-source"), false);
});

test("checkShenlunWorkbenchAnswer：公文跳过组名缺失检查", () => {
  const issues = checkShenlunWorkbenchAnswer({
    text: "在“专题讲座上的总结”\n各位领导：\n一是回顾历史。\n谢谢大家！",
    labels: ["格式：标题＋称谓＋分条总结＋结束语", "收束：致谢＋互动"],
    checks: CHECKS,
    form: "official-doc",
    maxWords: 350,
  });
  assert.equal(issues.some((issue) => issue.id.startsWith("missing-label-")), false);
});

test("checkShenlunWorkbenchAnswer：超字数、一段话形式与总括句提醒", () => {
  const over = checkShenlunWorkbenchAnswer({
    text: "文化创意与旅游融合取得了显著成效。" + "南京：A；".repeat(80),
    labels: ["南京"],
    checks: CHECKS,
    form: "one-paragraph",
    maxWords: 250,
  });
  assert.equal(over.some((issue) => issue.id === "total-over"), true);
  assert.equal(over.some((issue) => issue.id === "summary-forbidden"), true);

  const lineBreak = checkShenlunWorkbenchAnswer({
    text: "南京：A。\n西安：B。",
    labels: ["南京", "西安"],
    checks: CHECKS,
    form: "one-paragraph",
    maxWords: 250,
  });
  assert.equal(lineBreak.some((issue) => issue.id === "form-newline"), true);
});

test("parseShenlunWorkbenchStore：坏 JSON / 版本不匹配 / 正常读取", () => {
  assert.equal(parseShenlunWorkbenchStore("{").status, "unreadable");
  assert.equal(
    parseShenlunWorkbenchStore('{"schemaVersion":2,"workbenches":{}}').status,
    "version-mismatch",
  );

  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.1",
    1_000,
  );
  const raw = JSON.stringify({
    schemaVersion: 1,
    workbenches: { [state.questionKey]: state },
  });
  const parsed = parseShenlunWorkbenchStore(raw);
  assert.equal(parsed.status, "ok");
  assert.equal(parsed.store.workbenches[state.questionKey]?.stage, "audit");
});

test("diffShenlunWorkbenchBuckets：拆分、对上与多余候选", () => {
  const model = {
    candidates: [
      { candidateId: "c1", pointId: "p1" },
      { candidateId: "c2", pointId: "p1" },
      { candidateId: "c3", pointId: "p2" },
      { candidateId: "t1", pointId: null, trap: "process" },
    ],
    buckets: [
      {
        bucketId: "b1",
        pointId: "p1",
        label: "南京",
        labelSource: "material",
        rationale: "",
        candidateIds: ["c1", "c2"],
        order: 1,
      },
      {
        bucketId: "b2",
        pointId: "p2",
        label: "西安",
        labelSource: "material",
        rationale: "",
        candidateIds: ["c3"],
        order: 2,
      },
    ],
  } as unknown as ShenlunMethodModel;

  const diffs = diffShenlunWorkbenchBuckets(model, [
    { bucketId: "u1", label: "南京", candidateIds: ["c1"] },
    { bucketId: "u2", label: "西安", candidateIds: ["c2"] },
    { bucketId: "u3", label: "其他", candidateIds: ["c3", "t1"] },
  ]);
  const p1 = diffs.find((diff) => diff.pointId === "p1");
  assert.equal(p1?.kind, "split");
  assert.deepEqual(p1?.matchedCandidateIds.sort(), ["c1", "c2"]);
  const p2 = diffs.find((diff) => diff.pointId === "p2");
  assert.equal(p2?.kind, "matched");
  assert.deepEqual(p2?.extraCandidateIds, ["t1"]);
});

test("diffShenlunWorkbenchBuckets：自选要点不参与参考 diff", () => {
  const model = {
    candidates: [{ candidateId: "c1", pointId: "p1" }],
    buckets: [
      {
        bucketId: "b1",
        pointId: "p1",
        label: "南京",
        labelSource: "material",
        rationale: "",
        candidateIds: ["c1"],
        order: 1,
      },
    ],
  } as unknown as ShenlunMethodModel;
  const diffs = diffShenlunWorkbenchBuckets(model, [
    { bucketId: "u1", label: "南京", candidateIds: ["c1", "manual:m1:123"] },
    { bucketId: "u2", label: "自选补充", candidateIds: ["manual:m2:456"] },
  ]);
  const p1 = diffs.find((diff) => diff.pointId === "p1");
  assert.deepEqual(p1?.extraCandidateIds, []);
  assert.equal(
    diffs.some((diff) => diff.userBucketIds.includes("u2")),
    false,
    "纯自选桶不生成“未对应参考点”",
  );
});

test("diffShenlunWorkbenchBuckets：公文格式空桶按组名匹配", () => {
  const model = {
    candidates: [],
    buckets: [
      {
        bucketId: "b-format",
        pointId: "p-format",
        label: "格式：标题＋称谓＋分条总结＋结束语",
        labelSource: "derived",
        rationale: "",
        candidateIds: [],
        order: 1,
      },
    ],
  } as unknown as ShenlunMethodModel;
  const matched = diffShenlunWorkbenchBuckets(model, [
    { bucketId: "u-format", label: "格式", candidateIds: [] },
  ]);
  assert.equal(matched[0]?.kind, "matched");
  assert.deepEqual(matched[0]?.userBucketIds, ["u-format"]);
  const missing = diffShenlunWorkbenchBuckets(model, []);
  assert.equal(missing[0]?.kind, "missing");
});

test("shenlunWorkbenchCoverageCounts：未判定按总点数补齐", () => {
  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.1",
    1_000,
  );
  state.review.statuses = { "p1": "covered", "p2": "partial" };
  assert.deepEqual(shenlunWorkbenchCoverageCounts(state, 5), {
    covered: 1,
    partial: 1,
    missed: 0,
    pending: 3,
  });
});

test("shenlunManualQuoteMatches：忽略空白，但必须是连续原文", () => {
  const paragraph = "南京以沉浸式展陈还原情节，带动年轻人重读经典。";
  assert.equal(
    shenlunManualQuoteMatches(paragraph, "沉浸式展陈 还原情节"),
    true,
  );
  assert.equal(shenlunManualQuoteMatches(paragraph, "南京带动经典"), false);
  assert.equal(shenlunManualQuoteMatches(paragraph, "  "), false);
});

test("makeShenlunManualPickId：同段同句稳定，不同句不同", () => {
  const a = makeShenlunManualPickId("m1-p1", "南京以沉浸式展陈还原情节");
  const b = makeShenlunManualPickId("m1-p1", "南京以 沉浸式展陈 还原情节");
  const c = makeShenlunManualPickId("m1-p1", "西安以唐风市集吸引游客");
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("shenlunQuoteOverlap：包含关系为 1，近似句按二字片段计", () => {
  assert.equal(
    shenlunQuoteOverlap("南京以沉浸式展陈还原情节", "沉浸式展陈"),
    1,
  );
  const partial = shenlunQuoteOverlap(
    "南京以沉浸式展陈还原情节",
    "南京以沉浸式展陈带动年轻人",
  );
  assert.ok(partial > 0.3 && partial < 1);
  assert.equal(shenlunQuoteOverlap("", "x"), 0);
});

test("parseShenlunWorkbenchStore：自选要点可回读，坏 manual 只丢字段", () => {
  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.1",
    1_000,
  );
  state.find.picks = [
    {
      pickId: "pick-manual",
      candidateId: "manual:m1-p1:abc",
      role: "measure",
      signal: "",
      createdAt: 1,
      manual: { paragraphId: "m1-p1", quote: "南京以沉浸式展陈还原情节" },
    },
    {
      pickId: "pick-bad-manual",
      candidateId: "manual:m1-p2:def",
      role: "",
      signal: "",
      createdAt: 2,
      manual: { paragraphId: "", quote: "" },
    },
  ];
  const raw = JSON.stringify({
    schemaVersion: 1,
    workbenches: { [state.questionKey]: state },
  });
  const parsed = parseShenlunWorkbenchStore(raw);
  assert.equal(parsed.status, "ok");
  const picks = parsed.store.workbenches[state.questionKey]?.find.picks ?? [];
  assert.equal(picks[0]?.manual?.paragraphId, "m1-p1");
  assert.equal(picks[1]?.manual, undefined);
  assert.equal(picks[1]?.candidateId, "manual:m1-p2:def");
});

test("isShenlunWorkbenchComplete：五阶段全完成才算完成，completedAt 单独不算", () => {
  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.1",
    1_000,
  );
  state.completedAt = 2_000;
  assert.equal(isShenlunWorkbenchComplete(state), false);

  state.audit.submitted = true;
  state.find.submitted = true;
  state.group.submitted = true;
  state.write.assembled = "南京：A。";
  state.review.submitted = true;
  assert.equal(isShenlunWorkbenchComplete(state), true);
});

test("parseShenlunWorkbenchStore：recurrenceMarks 可回读", () => {
  const state = emptyShenlunWorkbenchState(
    "jiangsu-a-2025/q1",
    "2026-11-19.1",
    1_000,
  );
  state.review.recurrenceMarks = { A1: 1, B2: 1 };
  const raw = JSON.stringify({
    schemaVersion: 1,
    workbenches: { [state.questionKey]: state },
  });
  const parsed = parseShenlunWorkbenchStore(raw);
  assert.deepEqual(parsed.store.workbenches[state.questionKey]?.review.recurrenceMarks, {
    A1: 1,
    B2: 1,
  });
});
