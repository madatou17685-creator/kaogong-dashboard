import assert from "node:assert/strict";
import test from "node:test";
import { buildUnifiedQuestionFromGuidedData } from "./shenlun-guided-projection.ts";
import { buildShenlunAiGradingPrompt } from "./shenlun2-prompt.ts";
import { parseShenlunAiFeedback } from "./shenlun2-ai-parser.ts";
import {
  computeText4GramRepetitionRatio,
  decodeGuidedDraftPayload,
  encodeGuidedDraftPayload,
  evaluateGuidedBlindGate,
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

test("P0-2: evaluateGuidedPassGate blocks off-topic 0-keyword and single-side dual-theme guided essays", () => {
  const offTopicEssay =
    "农村垃圾分类是改善人居环境的重要举措。近年来各地通过推广分类垃圾桶、建立保洁员巡查队伍、开展村民宣传教育等方式，有效减少了白色污染和露天焚烧现象，让乡村面貌焕然一新，也为美丽乡村建设筑牢生态底色。";
  const blockedZero = evaluateGuidedPassGate({
    kind: "essay",
    inputMedium: "keyboard",
    draftText: offTopicEssay,
    effectiveSubmittedChars: offTopicEssay.length,
    minPassChars: 100,
    isSmallOverRedLine: false,
    checkedCount: 5,
    totalCheckItems: 5,
    essayKeywords: ["生产性服务业", "新质生产力"],
  });
  assert.equal(blockedZero.meetsPointCoverage, false);
  assert.equal(blockedZero.canPass, false);
  assert.ok(
    blockedZero.blockingReasons.some((r) => r.includes("生产性服务业")),
  );

  // Dual-theme essay hitting only one side must still be blocked
  const halfTopicEssay =
    "发展生产性服务业是推动制造业迈向高端化的重要依托。当前研发设计、现代物流、检验检测等环节不断完善，为企业降本增效提供了有力支撑，推动产业链供应链韧性持续增强。";
  const blockedHalf = evaluateGuidedPassGate({
    kind: "essay",
    inputMedium: "keyboard",
    draftText: halfTopicEssay,
    effectiveSubmittedChars: halfTopicEssay.length,
    minPassChars: 80,
    isSmallOverRedLine: false,
    checkedCount: 5,
    totalCheckItems: 5,
    essayKeywords: ["生产性服务业", "新质生产力"],
  });
  assert.equal(blockedHalf.meetsPointCoverage, false);
  assert.equal(blockedHalf.canPass, false);
  assert.ok(blockedHalf.blockingReasons.some((r) => r.includes("新质生产力")));

  // On-topic essay covering both keywords passes
  const onTopicEssay =
    "以生产性服务业升级赋能新质生产力发展。通过补齐研发设计、中试验证与科技金融短板，打通科技成果向现实生产力转化的堵点，既能提升制造业附加值，也能为新质生产力培育源源不断的内生动能。";
  const passed = evaluateGuidedPassGate({
    kind: "essay",
    inputMedium: "keyboard",
    draftText: onTopicEssay,
    effectiveSubmittedChars: onTopicEssay.length,
    minPassChars: 80,
    isSmallOverRedLine: false,
    checkedCount: 4,
    totalCheckItems: 5,
    essayKeywords: ["生产性服务业", "新质生产力"],
  });
  assert.equal(passed.meetsPointCoverage, true);
  assert.equal(passed.canPass, true);
});

test("P1-3 (Scheme A): evaluateGuidedBlindGate locks reference on off-topic/spam first attempt and prevents same-day fake pass after abandon", () => {
  // 1. 首答跑题未命中要点 → 不解锁参考答案
  const offTopicGate = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText:
      "今天天气晴朗微风和煦，公园里市民慢跑散步打太极，湖面波光粼粼柳树摇曳，周末时光惬意温馨。",
    effectiveSubmittedChars: 42,
    minPassChars: 30,
    isSmallOverRedLine: false,
    checkedCount: 6,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  const firstAttemptDecision = evaluateGuidedBlindGate({
    passGate: offTopicGate,
    blindAbandonedDate: null,
    practicedBankCount: 0,
    todayDateKey: "2026-12-29",
  });
  assert.equal(firstAttemptDecision.canUnlockReference, false);
  assert.equal(firstAttemptDecision.canMarkMastered, false);

  // 2. 用户主动点「放弃盲测，直接看示范复盘」后当日即使改抄参考答案，无独立真题仍不可标已过关
  const afterCopyGate = evaluateGuidedPassGate({
    kind: "small",
    inputMedium: "keyboard",
    draftText:
      "一、强化顶层谋划与政策引领，践行八八战略出台专项扶持方案；二、坚持市场化专业运营，明确政府引导与企业主体协同；三、聚焦诸暨珍珠、乐清电气与钱塘生物医药集群布局；四、推行数字赋能一站式服务。",
    effectiveSubmittedChars: 92,
    minPassChars: 30,
    isSmallOverRedLine: false,
    checkedCount: 6,
    totalCheckItems: 6,
    points: SAMPLE_POINTS,
  });
  assert.equal(afterCopyGate.canPass, true);
  const sameDayLocked = evaluateGuidedBlindGate({
    passGate: afterCopyGate,
    blindAbandonedDate: "2026-12-29",
    practicedBankCount: 0,
    todayDateKey: "2026-12-29",
  });
  assert.equal(sameDayLocked.canUnlockReference, true);
  assert.equal(sameDayLocked.canMarkMastered, false);
  assert.ok(sameDayLocked.reason?.includes("已学方法（对照复盘）"));

  // 3. 完成本讲 Tab 3 任意 1 道独立真题 → 立刻解锁过关
  const unlockedByBank = evaluateGuidedBlindGate({
    passGate: afterCopyGate,
    blindAbandonedDate: "2026-12-29",
    practicedBankCount: 1,
    todayDateKey: "2026-12-29",
  });
  assert.equal(unlockedByBank.canMarkMastered, true);

  // 4. 隔日再写 → 解锁过关
  const unlockedNextDay = evaluateGuidedBlindGate({
    passGate: afterCopyGate,
    blindAbandonedDate: "2026-12-29",
    practicedBankCount: 0,
    todayDateKey: "2026-12-30",
  });
  assert.equal(unlockedNextDay.canMarkMastered, true);

  // 5. Draft payload 编解码完整保留 blindAbandonedDate 且兼容旧纯文本
  const encoded = encodeGuidedDraftPayload("测试草稿", ["p1", "p2"], "2026-12-29");
  const decoded = decodeGuidedDraftPayload(encoded);
  assert.deepEqual(decoded, {
    text: "测试草稿",
    checkedPoints: ["p1", "p2"],
    blindAbandonedDate: "2026-12-29",
  });
  assert.deepEqual(decodeGuidedDraftPayload("纯文本旧草稿"), {
    text: "纯文本旧草稿",
    checkedPoints: [],
    blindAbandonedDate: null,
  });
});

test("Batch 3: buildUnifiedQuestionFromGuidedData 零双份 RSC 也能生成合法 AI 精批 Prompt 并解析反馈", () => {
  const smallProjection = buildUnifiedQuestionFromGuidedData({
    kind: "small",
    questionKey: "zhejiang-a-2025/q1",
    paperId: "zhejiang-a-2025",
    paperTitle: "2025年浙江省考申论（A卷）",
    questionId: "q1",
    year: 2025,
    province: "zhejiang-a",
    provinceDisplay: "浙江 A",
    questionType: "归纳概括",
    isShortReview: false,
    maxScore: 20,
    title: "概括产业创新做法",
    prompt: "根据给定资料1，概括做法。",
    requirements: ["不超过250字"],
    wordLimit: { min: null, max: 250, label: "不超过250字" },
    materials: [
      {
        materialId: "m1",
        label: "给定资料1",
        title: null,
        paragraphs: [{ paragraphId: "m1-p1", text: "推动产学研深度融合。" }],
      },
    ],
    points: [
      {
        pointId: "p1",
        label: "深化产学研融合",
        materialEvidence: [{ paragraphId: "m1-p1", quote: "推动产学研深度融合。" }],
      },
    ],
    references: [
      {
        referenceId: "r1",
        label: "参考示范",
        organization: "参考机构",
        answerText: "一、深化产学研融合。",
      },
    ],
    model: {
      schemaVersion: 1,
      methodVersion: "2026-11-19.1",
      questionKey: "zhejiang-a-2025/q1",
      questionType: "归纳概括",
      audit: {
        chunks: [],
        expected: {
          questionType: "归纳概括",
          scopeMaterialIds: ["m1"],
          object: "做法",
          answerForm: "bullets",
          pointCountRange: [4, 5],
          sentenceRange: [4, 5],
        },
        traps: [],
      },
      candidates: [],
      buckets: [],
      shapes: [],
      referenceAnchors: [],
      checks: {
        summarySentence: "forbidden",
        leadingWordChars: [4, 8],
        maxSentenceChars: 45,
        formRequirement: "分条",
        waterWords: [],
      },
      commonTraps: [],
      nextQuestions: [],
    },
  });

  const prompt = buildShenlunAiGradingPrompt({
    question: smallProjection,
    answerText: "一、深化产学研融合。",
    inputMedium: "keyboard",
    charCount: 10,
    gridCells: 10,
    style: "standard",
  });
  assert.ok(prompt.includes("2025年浙江省考申论（A卷）"));
  assert.ok(prompt.includes("推动产学研深度融合"));
  assert.ok(prompt.includes("[p1] 深化产学研融合"));

  const parsed = parseShenlunAiFeedback({
    rawText: [
      "评阅完成。",
      "```shenlun-grading-json",
      JSON.stringify({
        estimatedScore: 17,
        tier: "优秀",
        summary: "核心命中。",
        topActions: ["补全其余要点"],
        items: [{ itemId: "p1", status: "covered", errorCauses: [], note: "精准" }],
      }),
      "```",
    ].join("\n"),
    question: smallProjection,
  });
  assert.equal(parsed.hasStructured, true);
  assert.equal(parsed.estimatedScore, 17);
  assert.equal(parsed.items[0]?.status, "covered");
});
