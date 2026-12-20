import assert from "node:assert/strict";
import test from "node:test";
import {
  assembleSmallQuestionDraft,
  checkLeadingWordBasis,
  estimatePointCoverageClue,
  extractPointMatchDetails,
  resolveShenlunWordLimit,
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "./shenlun-small-checks.ts";

test("runShenlunSmallChecks flags one-paragraph violation, summary cap, and water words", () => {
  const items = runShenlunSmallChecks({
    answerText:
      "综上所述，各地取得成效：\n1. 不断推进南京《大梦·红楼》沉浸展陈，进一步吸引年轻人重读原著。",
    gridCells: 45,
    wordLimitMax: 250,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "请用一段话归纳概括显著成效。（20分）",
    requirements: ["不超过250字"],
    checks: null,
  });

  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("one-paragraph"), true);
  assert.equal(ids.has("summary-cap-warn"), true);
  assert.equal(ids.has("water-words"), true);
});

test("runShenlunSmallChecks detects short-review numbering and gongwen checklist", () => {
  const shortReview = runShenlunSmallChecks({
    answerText: "1. 为人类点亮民生福祉。\n2. 为全球驱动绿色转型。",
    gridCells: 26,
    wordLimitMax: 600,
    questionType: "公文写作",
    isShortReview: true,
    prompt: "围绕中国电力扬帆出海写一则短评",
    requirements: ["不超过600字"],
  });
  assert.equal(shortReview.some((i) => i.id === "short-review-list"), true);

  const gongwen = runShenlunSmallChecks({
    answerText: "电力出海新篇章\n中国电力行业为人类点亮民生福祉，人类命运共同体。",
    gridCells: 30,
    wordLimitMax: 600,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "写简报",
    requirements: [],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 80,
      formRequirement: "标题+正文",
      waterWords: ["进一步"],
      formatChecklist: [
        { label: "自拟标题", keywords: ["电力", "出海"], required: true },
        { label: "称谓", keywords: ["各位："], required: true },
      ],
    },
  });
  const warn = gongwen.find((i) => i.id === "gongwen-checklist-warn");
  assert.ok(warn);
  assert.match(warn.detail, /称谓/);
});

test("checkLeadingWordBasis and estimatePointCoverageClue evaluate bigram coverage", () => {
  const grounded = checkLeadingWordBasis(
    "沉浸展陈",
    "南京打造《大梦·红楼》全沉浸式展陈，还原原著。",
  );
  assert.equal(grounded.grounded, true);

  const ungrounded = checkLeadingWordBasis(
    "量子跃迁赋能",
    "南京打造《大梦·红楼》全沉浸式展陈，还原原著。",
  );
  assert.equal(ungrounded.grounded, false);

  assert.equal(
    estimatePointCoverageClue(
      "南京打造沉浸展陈，吸引年轻人重读原著。",
      "南京：沉浸展陈、带动重读经典",
    ),
    "likely-covered",
  );
  assert.equal(
    estimatePointCoverageClue(
      "南京打造沉浸展陈。",
      "自贡：恐龙超级IP延伸产业链",
    ),
    "likely-missed",
  );

  const detail = extractPointMatchDetails(
    "南京打造《大梦·红楼》沉浸展陈，吸引年轻人重读原著。",
    "p1",
    "南京：沉浸展陈、带动重读原著",
  );
  assert.equal(detail.clue, "likely-covered");
  assert.ok(detail.spans.length > 0);
  assert.ok(detail.matchedTerms.some((t) => t.includes("沉浸") || t.includes("重读")));
});

test("assembleSmallQuestionDraft formats one-paragraph and bullets cleanly", () => {
  const onePara = assembleSmallQuestionDraft({
    format: "one-paragraph",
    groups: [
      { label: "沉浸展陈", content: "1. 南京带动重读原著。" },
      { label: "对诗潮玩", content: "西安增强情感共鸣；" },
    ],
  });
  assert.equal(onePara, "沉浸展陈：南京带动重读原著；对诗潮玩：西安增强情感共鸣。");

  const bullets = assembleSmallQuestionDraft({
    format: "bullets",
    analysisSummary: "统筹发展与安全需把握三方面",
    groups: [
      { label: "技术转化", content: "推动标准引领" },
      { label: "市场规范", content: "打击假冒伪劣" },
    ],
  });
  assert.equal(
    bullets,
    "统筹发展与安全需把握三方面\n1. 技术转化：推动标准引领。\n2. 市场规范：打击假冒伪劣。",
  );
});

test("runShenlunSmallChecks checks problem-countermeasure balance and Guangdong partial gongwen", () => {
  const missingCountermeasure = runShenlunSmallChecks({
    answerText:
      "一、当前存在的主要问题包括产业集聚度不高、研发人才紧缺以及数据端口存在隐形壁垒，影响后续高质量发展。",
    gridCells: 48,
    wordLimitMax: 300,
    questionType: "提出对策",
    isShortReview: false,
    prompt: "梳理存在的问题并提出相应对策建议。",
    requirements: ["不超过300字"],
  });
  assert.equal(
    missingCountermeasure.some((i) => i.id === "problem-countermeasure-balance"),
    true,
  );

  const partialGongwenWarn = runShenlunSmallChecks({
    answerText:
      "各位领导：\n一、存在问题：缺乏加工装备。\n二、对策建议：加大研发投入。\nG市调研组\n2025年3月",
    gridCells: 45,
    wordLimitMax: 300,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "拟写报告中“存在问题”和“对策建议”两部分的主要内容。",
    requirements: ["不超过300字"],
  });
  const ids = new Set(partialGongwenWarn.map((i) => i.id));
  assert.equal(ids.has("gongwen-partial-overhead"), true);
  assert.equal(ids.has("gongwen-generic-warn"), false);
  assert.equal(ids.has("problem-countermeasure-balance"), false);

  // Regression: partial-content gongwen overhead must STILL warn even when method model checks.formatChecklist is populated
  const withChecklist = runShenlunSmallChecks({
    answerText:
      "各位领导：\n一、存在问题：缺乏加工装备。\n二、对策建议：加大研发投入。\nG市调研组\n2025年3月",
    gridCells: 45,
    wordLimitMax: 300,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "拟写报告中“存在问题”和“对策建议”两部分的主要内容。",
    requirements: ["不超过300字"],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 65,
      formRequirement: "免头尾",
      waterWords: ["进一步"],
      formatChecklist: [
        { label: "存在问题", keywords: ["问题", "缺乏"], required: true },
        { label: "对策建议", keywords: ["对策", "建议"], required: true },
      ],
    },
  });
  assert.equal(
    withChecklist.some((i) => i.id === "gongwen-partial-overhead"),
    true,
  );
});

test("runShenlunSmallChecks reports true longest sentence and merges default waterWords", () => {
  const shortSentence = "随着时代变化，第一句稍长但是不算最长的一句话，这里刚好三十五个字左右吧。";
  const longerSentence = "第二句明显更长更复杂且包含大量冗余修饰语与过程描写导致单句远远超出六十个字的长度限制。";
  const items = runShenlunSmallChecks({
    answerText: `${shortSentence}\n${longerSentence}`,
    gridCells: 90,
    wordLimitMax: 250,
    questionType: "综合分析",
    isShortReview: false,
    prompt: "谈谈理解",
    requirements: [],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 30,
      formRequirement: "自由",
      waterWords: ["自定义水词"],
    },
  });
  const longItem = items.find((i) => i.id === "long-sentence");
  assert.ok(longItem);
  assert.match(longItem.detail, /第二句明显更长/);
  assert.equal(items.some((i) => i.id === "water-words"), true);
});

test("runShenlunEssayChecks checks province word band, keywords, and cliches", () => {
  const items = runShenlunEssayChecks({
    answerText:
      "以生态为笔，绘就高质量发展新画卷\n\n第一段只谈环境美化与种树护林的具体举措，全程展开生态建设意义，却始终没有回到题目要求的核心主题词与民生落点上，导致论证出现明显的偏题风险。\n\n第二段依然在重复生态建设的好处，没有扣紧材料事实进行深入论证分析，也没有对案例作出机理回扣。",
    gridCells: 420,
    province: "guangdong",
    paperId: "guangdong-xianzhen-2026",
    wordLimitMin: 800,
    wordLimitMax: 1000,
    keywords: { a: "绿美广东", b: "长远发展 / 民生福祉" },
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("essay-word-short"), true);
  assert.equal(ids.has("essay-para-few"), true);
  assert.equal(ids.has("essay-keyword-miss"), true);
  assert.equal(ids.has("essay-cliche-warn"), true);
});

test("resolveShenlunWordLimit parses approx labels and fixes null max silent bypass", () => {
  const smallApprox = resolveShenlunWordLimit({
    min: null,
    max: null,
    label: "250字左右",
  });
  assert.equal(smallApprox.target, 250);
  assert.equal(smallApprox.min, 225);
  assert.equal(smallApprox.max, 275);

  const essayApprox = resolveShenlunWordLimit(
    { min: null, max: null, label: "1000字左右" },
    { isEssay: true, province: "jiangsu-a", paperId: "jiangsu-a-2025" },
  );
  assert.equal(essayApprox.min, 950);
  assert.equal(essayApprox.max, 1150);

  const checks = runShenlunSmallChecks({
    answerText: "这是一段超过字数要求的江苏小题作答文本。".repeat(20),
    gridCells: 360,
    wordLimitMax: null,
    wordLimitLabel: "250字左右",
    questionType: "综合分析",
    isShortReview: false,
    prompt: "谈谈你的理解",
    requirements: ["250字左右"],
  });
  assert.equal(checks.some((c) => c.id === "word-limit-over"), true);
});

test("gongwen salutation/date detection avoids false positives on section headers and body years", () => {
  const partialClean = runShenlunSmallChecks({
    answerText:
      "存在问题：\n1. 2024年以来部分园区配套滞后。\n对策建议：\n1. 完善绿电基础设施。",
    gridCells: 40,
    wordLimitMax: 300,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "拟写调研汇报中“存在问题”和“对策建议”两部分的主要内容。",
    requirements: ["不超过300字"],
  });
  assert.equal(
    partialClean.some((c) => c.id === "gongwen-partial-overhead"),
    false,
  );

  const formalMissingClosing = runShenlunSmallChecks({
    answerText:
      "关于加强社区志愿服务的倡议书\n广大市民朋友们：\n2024年以来，我市志愿服务蓬勃发展，现倡议大家积极参与社区共建。",
    gridCells: 60,
    wordLimitMax: 400,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "草拟一份倡议书。",
    requirements: ["格式规范", "不超过400字"],
  });
  const warn = formalMissingClosing.find((c) => c.id === "gongwen-generic-warn");
  assert.ok(warn);
  assert.match(warn.detail, /落款/);
});
