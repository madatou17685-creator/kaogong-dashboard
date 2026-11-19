import test from "node:test";
import assert from "node:assert/strict";
import type { ShenlunMethodModel } from "@kg/tutorial/shenlun-method-model";
import {
  buildShenlunAssembledAnswer,
  checkShenlunWorkbenchAnswer,
  checkShenlunWorkbenchSentence,
  diffShenlunWorkbenchBuckets,
  emptyShenlunWorkbenchState,
  parseShenlunWorkbenchStore,
  shenlunLabelMaterialSupport,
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
