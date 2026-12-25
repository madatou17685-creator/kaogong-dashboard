import assert from "node:assert/strict";
import test from "node:test";
import {
  computeText4GramRepetitionRatio,
  evaluateGuidedPassGate,
} from "./shenlun-guided-pass.ts";

const SAMPLE_POINTS = [
  {
    label: "1. 顶层设计与政策引领：落实八八战略，出台专项扶持政策推动产业创新服务综合体建设",
    anchorQuotes: ["深入践行八八战略，顶层谋划产业创新服务综合体"],
  },
  {
    label: "2. 市场化运行机制：坚持政府引导、企业主体、市场化专业运营，激发内生动力",
    anchorQuotes: ["政府引导与市场化运营相结合"],
  },
  {
    label: "3. 聚焦特色产业集群：围绕诸暨珍珠、乐清电气、杭州钱塘生物医药等优势产业精准布局",
    anchorQuotes: ["诸暨珍珠、乐清电气、钱塘生物医药"],
  },
  {
    label: "4. 数字赋能与一站式服务：搭建数字化协同平台，集成检验检测、知识产权与科技金融服务",
    anchorQuotes: ["数字赋能一站式营商与科创服务"],
  },
  {
    label: "5. 产学研深度融合：引入高校院所与科研团队共建实验室，打通科技成果转化链路",
    anchorQuotes: ["高校院所共建实验室推动成果转化"],
  },
  {
    label: "6. 人才引育与要素保障：完善高端人才激励与研发补贴政策，夯实创新支撑",
    anchorQuotes: ["引育高端创新人才强化要素保障"],
  },
];

test("computeText4GramRepetitionRatio flags pasted spam and accepts normal writing", () => {
  const spam =
    "这是一段用于测试过关门槛防绕过的纯占位无关文字，未包含任何材料中的浙江产业创新服务综合体做法要点。".repeat(
      4,
    );
  assert.ok(computeText4GramRepetitionRatio(spam) > 0.5);

  const genuine =
    "一、强化顶层谋划与政策引领，践行八八战略出台专项扶持方案；二、坚持市场化专业运营，明确政府引导与企业主体协同；三、聚焦诸暨珍珠、乐清电气及钱塘生物医药等特色集群精准布局；四、推行数字赋能一站式服务，集成检验检测与知识产权；五、深化产学研合作共建实验室，加速科技成果落地转化。";
  assert.ok(computeText4GramRepetitionRatio(genuine) < 0.2);
});

test("evaluateGuidedPassGate blocks sl-03 4x repeated off-topic spam even when all 6 self-check boxes are ticked", () => {
  const spam =
    "这是一段用于测试过关门槛防绕过的纯占位无关文字，未包含任何材料中的浙江产业创新服务综合体做法要点。".repeat(
      4,
    );
  const res = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText: spam,
    effectiveSubmittedChars: spam.length,
    minPassChars: 110,
    isSmallOverRedLine: false,
    checkedCount: 6,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(res.canPass, false);
  assert.equal(res.notRepetitiveSpam, false);
  assert.ok(res.blockingReasons.some((r) => r.includes("重复")));
});

test("evaluateGuidedPassGate blocks non-repeating off-topic filler and requires >= 60% self-check items", () => {
  const offTopic =
    "今天天气晴朗微风和煦，公园里有很多市民在慢跑散步和打太极拳，湖面波光粼粼柳树随风摇曳，大家在周末享受着悠闲惬意的户外时光，傍晚时分夕阳映红了天边，孩子们在草坪上追逐嬉戏放风筝，处处洋溢着欢声笑语和温馨氛围。";
  const blockedOffTopic = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText: offTopic,
    effectiveSubmittedChars: offTopic.length,
    minPassChars: 110,
    isSmallOverRedLine: false,
    checkedCount: 6,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(blockedOffTopic.notRepetitiveSpam, true);
  assert.equal(blockedOffTopic.meetsPointCoverage, false);
  assert.equal(blockedOffTopic.canPass, false);

  const genuine =
    "一、坚持顶层谋划，践行八八战略出台专项扶持方案推动综合体建设；二、推行市场化专业运营，强化政府引导与企业主体协同；三、聚焦诸暨珍珠、乐清电气与钱塘生物医药等特色产业集群布局；四、依托数字赋能提供检验检测与知识产权一站式服务。";
  const onlyOneChecked = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText: genuine,
    effectiveSubmittedChars: genuine.length,
    minPassChars: 110,
    isSmallOverRedLine: false,
    checkedCount: 1,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(onlyOneChecked.meetsPointCoverage, true);
  assert.equal(onlyOneChecked.meetsSelfCheck, false);
  assert.equal(onlyOneChecked.requiredSelfCheckCount, 4);
  assert.equal(onlyOneChecked.canPass, false);

  const passed = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText: genuine,
    effectiveSubmittedChars: genuine.length,
    minPassChars: 110,
    isSmallOverRedLine: false,
    checkedCount: 4,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(passed.canPass, true);
  assert.equal(passed.blockingReasons.length, 0);
});

test("evaluateGuidedPassGate supports paper medium without keyboard repetition false block", () => {
  const res = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "paper",
    draftText: "",
    effectiveSubmittedChars: 180,
    minPassChars: 110,
    isSmallOverRedLine: false,
    checkedCount: 4,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(res.canPass, true);
});
