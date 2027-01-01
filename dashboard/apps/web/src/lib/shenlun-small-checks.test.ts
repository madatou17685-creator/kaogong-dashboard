import assert from "node:assert/strict";
import test from "node:test";
import {
  assembleSmallQuestionDraft,
  checkLeadingWordBasis,
  estimatePointCoverageClue,
  extractPointMatchDetails,
  inspectCountermeasureLine,
  measureMaterialVerbatimCopy,
  resolveShenlunWordLimit,
  runShenlunEssayChecks,
  runShenlunSmallChecks,
} from "./shenlun-small-checks.ts";
import {
  detectCountermeasureOverreach,
  detectEssayCliches,
  detectHollowCountermeasures,
} from "./shenlun-cliche-rules.ts";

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

test("intentional-mistake regression #1 (2025 GD Q1 summary): catches word overflow and '根据材料' empty cap", () => {
  const draft =
    "根据给定材料，广东高校在产教融合方面起到了重要作用：\n1. 进一步加强了校企合作，推动了科技成果转化落地生根，取得了显著成效。\n2. 不断优化学科专业结构，培养了大批高素质应用型技术技能人才。".repeat(2);
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 260,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "根据材料1，概括高校在产教融合中发挥的作用。",
    requirements: ["不超过200字"],
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("word-limit-over"), true);
  assert.equal(ids.has("summary-cap-warn"), true);
  assert.equal(ids.has("water-words"), true);
});

test("intentional-mistake regression #2 (2024 GD Q2 countermeasure): flags 3:1 problem-heavy ratio, hollow cliches, overreach, and avoids false green lights or false point clues", () => {
  const draft =
    "一、存在问题：目前新能源产业园区配套设施严重滞后，充电桩分布极不均衡，电网接入审批周期过长且流程繁琐，中小微配套企业融资困难、土地指标紧张、缺乏高端研发检测平台，同时产业链上下游协同不足导致产能利用率偏低，区域恶性竞争屡见不鲜。\n二、对策建议：1. 加强宣传引导，提高思想认识，完善监督机制，加大资金投入并加强人才引进。2. 建议由园区管委会修订国家法律并由国家财政全面兜底。";
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 230,
    wordLimitMax: 300,
    questionType: "提出对策",
    isShortReview: false,
    prompt: "梳理新能源产业发展中存在的问题，并提出针对性对策建议。",
    requirements: ["不超过300字"],
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("problem-countermeasure-ratio"), true);
  assert.equal(ids.has("countermeasure-hollow"), true);
  assert.equal(ids.has("countermeasure-overreach"), true);
  assert.equal(ids.has("problem-countermeasure-ok"), false);

  // 空话对策不能因含通用停用词「资金」「人才」「投入」被误判为疑似覆盖实质采分点
  const clue = estimatePointCoverageClue(
    "加强宣传引导，加大资金投入，加强人才引进，完善监督机制。",
    "设立专项基金与人才安居补贴，实行链主企业税收土地精准帮扶",
    ["共同联办。"],
  );
  assert.equal(clue, "likely-missed");
});

test("intentional-mistake regression #3 (2021 JS Q3 gongwen): catches forbidden salutation/signature, journalist voice, and skips keyword clue on format points", () => {
  const draft =
    "各位市民朋友：\n据记者调查了解，我市青年夜校课程丰富但名额紧张，建议拓展场地并优化选课机制。\n共青团市委\n2021年12月";
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 95,
    wordLimitMax: 350,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "请谈谈办好我市青年夜校的思路。",
    requirements: ["条理清晰", "不超过350字"],
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("gongwen-partial-overhead"), true);
  assert.equal(ids.has("gongwen-journalist-voice"), true);

  // 格式类采分点绝不能因短锚点字面重合误报 likely-covered
  assert.equal(
    estimatePointCoverageClue(
      draft,
      "格式：本题仅谈思路，无需称谓与落款",
      ["共同联办。"],
    ),
    "unknown",
  );
});

test("runShenlunEssayChecks micro-write scope suppresses full-essay shortfall noise while keeping opening and cliche checks", () => {
  const microOpening = runShenlunEssayChecks({
    answerText:
      "以创新实干激活产业升级新动能\n当前新一轮科技革命和产业变革加速演进，科技创新已经成为决定城市长远竞争力的核心变量。面对关键核心技术卡脖子与科技成果转化梗阻等现实痛点，我们必须坚持以继续做好创新这篇大文章为牵引，打通产学研用协同链路，激发市场主体内生动力，以扎实创新实绩推动高质量发展行稳致远。",
    gridCells: 185,
    province: "guangdong",
    paperId: "guangdong-shishi-2025",
    wordLimitMin: 950,
    wordLimitMax: 1150,
    keywords: { a: "创新" },
    scope: "opening",
    minPassChars: 120,
  });
  const ids = new Set(microOpening.map((i) => i.id));
  assert.equal(ids.has("essay-word-short"), false);
  assert.equal(ids.has("essay-para-few"), false);
  assert.equal(ids.has("essay-micro-ok"), true);
  assert.equal(ids.has("essay-opening-ok"), true);
});

test("inspectCountermeasureLine catches overreach and hollow cliches for Lesson 05 pairing board", () => {
  assert.equal(inspectCountermeasureLine("").status, "empty");
  assert.equal(
    inspectCountermeasureLine("由镇政府修订国家法律并强制关停所有商户").status,
    "overreach",
  );
  assert.equal(
    inspectCountermeasureLine("加强宣传引导，营造良好氛围").status,
    "hollow",
  );
  assert.equal(
    inspectCountermeasureLine(
      "林业部门建立古树电子档案与网格巡护责任制，依托专项维护资金定期除虫加固",
    ).status,
    "ok",
  );
});

test("blind-audit regression (jiangsu-a-2017/q1): single-line body must not falsely pass title check, and catches forbidden salutation & journalist voice", () => {
  const items = runShenlunSmallChecks({
    answerText:
      "各位亲爱的市民朋友们：记者近日采访获悉，H省通过多种方式评选出了最美基层文化人，取得了很好的效果，我省也可以学习借鉴。",
    gridCells: 60,
    wordLimitMax: 385,
    questionType: "公文写作",
    isShortReview: false,
    prompt:
      "如果你是“给定资料1”中J省文化部门的一名工作人员，请你借鉴H省评选“最美基层文化人”的成功做法，拟定一份本省开展类似活动的工作方案。（25分）",
    requirements: ["篇幅350字左右"],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 80,
      formRequirement: "工作方案：含标题、制定依据前言、分条主体及落款「J省文化厅」，350字左右。",
      waterWords: [],
      formatChecklist: [
        { label: "标题", keywords: ["方案", "最美基层文化人"], required: true },
        { label: "主承办与四大群体", keywords: ["文化厅", "主办"], required: true },
        { label: "多元推荐与四步评审", keywords: ["推举", "评审"], required: true },
        { label: "落款", keywords: ["文化厅"], required: false },
      ],
    },
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("gongwen-partial-overhead"), true);
  assert.equal(ids.has("gongwen-journalist-voice"), true);
  const checklistWarn = items.find((i) => i.id === "gongwen-checklist-warn");
  assert.ok(checklistWarn);
  assert.match(checklistWarn.label, /标题/);
  assert.doesNotMatch(checklistWarn.detail, /当前已检出「标题/);
});

test("blind-audit regression (zhejiang-a-2024/q2): catches wrong-tier salutation/closing and gapped journalist voice despite '相关报道' in prompt", () => {
  const draft = [
    "一起来见证Z省数字与乡村的精彩蝶变",
    "尊敬的各位领导、各位来宾：",
    "记者在乌镇峰会现场采访时了解到，Z省作为全国唯一数字乡村引领区，在博览会上展示了众多成果。据现场工作人员向记者介绍，当地建设了乡村大脑。受访专家表示，未来要继续加大投入力度。",
    "此致",
    "敬礼！",
    "某地宣传部门",
    "2024年11月20日",
  ].join("\n");
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 300,
    wordLimitMax: 600,
    questionType: "公文写作",
    isShortReview: false,
    prompt:
      "资料3、资料4是世界互联网大会乌镇峰会上数字乡村引领建设成果展的相关报道，现在某地宣传部门想在公众号上推介这方面的信息，请你以“一起来见证Z省数字与乡村的精彩蝶变”为题，为该公众号写一篇文章。（30分）",
    requirements: ["字数不超过600字"],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 80,
      formRequirement: "使用给定标题；开头交代宗旨，主体三段，结尾展望；不超过600字。",
      waterWords: [],
      formatChecklist: [
        { label: "给定标题", keywords: ["一起来见证Z省数字与乡村的精彩蝶变"], required: true },
        { label: "开头宗旨", keywords: ["数字乡村"], required: true },
        { label: "三段主体", keywords: ["乡村大脑", "智慧农业"], required: true },
        { label: "结尾展望", keywords: ["未来"], required: true },
      ],
    },
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("gongwen-partial-overhead"), true);
  assert.equal(ids.has("gongwen-journalist-voice"), true);
  assert.equal(ids.has("gongwen-checklist-ok"), false);
  const overhead = items.find((i) => i.id === "gongwen-partial-overhead");
  assert.ok(overhead);
  assert.match(overhead.detail, /称谓/);
  assert.match(overhead.detail, /落款/);
  const checklistWarn = items.find((i) => i.id === "gongwen-checklist-warn");
  assert.ok(!checklistWarn || !/给定标题/.test(checklistWarn.label));
});

test("blind-audit regression (zhejiang-a-2023/q1): live speech forbids closing signature/date while allowing salutation", () => {
  const draft = [
    "在应届毕业生线上座谈会上的发言",
    "各位同学：",
    "感谢大家积极参与本次线上座谈，希望大家保持平实之心，到基层建功立业。谢谢大家！",
    "A市团市委",
    "2023年5月4日",
  ].join("\n");
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 140,
    wordLimitMax: 350,
    questionType: "公文写作",
    isShortReview: false,
    prompt:
      "假如你是A市团市委工作人员，负责主持这次线上座谈会，需要对在线参加座谈会的应届毕业生做一个简短的发言。",
    requirements: ["不超过350字"],
    checks: {
      summarySentence: "optional",
      leadingWordChars: [4, 8],
      maxSentenceChars: 80,
      formRequirement: "发言稿：称谓＋开场感谢＋三点主体＋结尾号召/致谢；不超过350字。",
      waterWords: [],
      formatChecklist: [
        { label: "标题", keywords: ["发言"], required: false },
        { label: "称谓", keywords: ["各位同学", "毕业生"], required: true },
        { label: "主体", keywords: ["基层"], required: true },
        { label: "结尾致谢", keywords: ["谢谢"], required: true },
      ],
    },
  });
  const overhead = items.find((i) => i.id === "gongwen-partial-overhead");
  assert.ok(overhead);
  assert.match(overhead.label, /落款/);
  assert.doesNotMatch(overhead.label, /称谓/);
});

test("blind-audit regression (guangdong-shishi-2025/q2): catches grassroots overreach, expanded hollow cliches, and downgrades problem-only point hit", () => {
  const draft =
    "存在的问题：一是当前科研成果转化与市场实际需求严重脱节；二是高校评价考核偏重论文；三是缺乏既懂技术又懂市场的专业技术经理人队伍；四是存在国有资产流失风险顾虑。\n对策建议：一是加强顶层设计，提高思想认识，完善体制机制，形成工作合力；二是建议立即修改国家科学技术进步法，由国务院统一取消高校论文考核，并强制要求所有科研人员必须辞职创业。";
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 220,
    wordLimitMax: 300,
    questionType: "提出对策",
    isShortReview: false,
    prompt:
      "如果你是G市科技局的工作人员，请根据材料5梳理G市科研成果转化中存在的问题，并提出对策建议。（30分）",
    requirements: ["不超过300字"],
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("countermeasure-overreach"), true);
  const hollow = items.find((i) => i.id === "countermeasure-hollow");
  assert.ok(hollow);
  assert.match(hollow.label, /4 处/);

  const detail = extractPointMatchDetails(
    draft,
    "q2-p3",
    "03 中介服务薄弱：缺乏专业技术经理人队伍；对策：壮大专业技术经理人队伍，完善中试熟化平台",
    ["专业技术经理人队伍"],
    {
      questionType: "提出对策",
      prompt: "梳理G市科研成果转化中存在的问题，并提出对策建议。",
    },
  );
  assert.equal(detail.clue, "likely-partial");
  assert.equal(detail.clueNote, "仅问题段提及");
});

test("blind-audit regression (guangdong-shishi-2024/q1): catches bullet empty caps, effect drift on measures prompt, and hides green spans on likely-missed", () => {
  const draft = [
    "一、关于全面贯彻落实新质生产力战略部署与人才工作方面：广东高度重视科技创新发展，取得了区域创新能力连续七年位居全国第一的辉煌成效，充分展现了高质量发展新格局，要继续做好人才工作。",
    "二、关于大力推动各类企业持续健康稳定发展方面：要进一步重视企业在经济发展中的重要地位，推动企业越做越大越做越强，实现产业高质量发展新跨越。",
  ].join("\n");
  const items = runShenlunSmallChecks({
    answerText: draft,
    gridCells: 220,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt:
      "请根据材料2，概括2024年全省高质量发展大会上，广东就“推进产业科技创新、发展新质生产力”提出的主要举措。（20分）",
    requirements: ["不超过200字"],
  });
  const ids = new Set(items.map((i) => i.id));
  assert.equal(ids.has("word-limit-over"), true);
  assert.equal(ids.has("summary-cap-warn"), true);
  assert.equal(ids.has("summary-element-drift"), true);

  const missedDetail = extractPointMatchDetails(
    draft,
    "q1-p1",
    "人才举措：视人才为珍宝，实施百万英才汇南粤行动，营造近悦远来人才生态",
    ["视人才为珍宝，真心爱才、悉心育才、倾心引才、精心用才"],
  );
  assert.equal(missedDetail.clue, "likely-missed");
  assert.deepEqual(missedDetail.spans, []);
});

test("P1-4: single-source rules catch vacuous sub-caps, verbatim copying, hollow/overreach variants, detached gongwen voice, and distinguish net vs layout overflow", () => {
  // 1. 空洞小帽识别
  const vacuousCaps = runShenlunSmallChecks({
    answerText: "一、加强建设。推动本地发展进步。\n二、推进发展。做好各项基础事务。\n三、制度方面：落实规章要求。",
    gridCells: 60,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "概括A市推进乡村建设的主要做法。",
    requirements: ["不超过200字"],
  });
  assert.ok(vacuousCaps.some((i) => i.id === "summary-cap-warn" && i.label.includes("空泛小帽")));

  // 2. 原文连续照抄度预警（≥28 字连续重合且 >45%）
  const corpus =
    "近年来该市依托工业互联网平台整合上下游三百余家中小制造企业订单数据，建立了覆盖原料采购、排产调度、质检溯源与物流配送的全链路协同体系，帮助企业平均缩短交付周期十二天并降低库存资金占用率百分之十八。同时园区设立了公共中试验证实验室。";
  const copyDraft =
    "一、近年来该市依托工业互联网平台整合上下游三百余家中小制造企业订单数据，建立了覆盖原料采购、排产调度、质检溯源与物流配送的全链路协同体系，帮助企业平均缩短交付周期十二天并降低库存资金占用率百分之十八。";
  const copyStats = measureMaterialVerbatimCopy(copyDraft, corpus, 28);
  assert.ok(copyStats.maxRunLen >= 28);
  assert.ok(copyStats.copyRatio > 0.45);
  const copyChecks = runShenlunSmallChecks({
    answerText: copyDraft,
    gridCells: 110,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "概括该市赋能中小企业转型的做法。",
    requirements: ["不超过200字"],
    materialCorpus: corpus,
  });
  assert.ok(copyChecks.some((i) => i.id === "material-copy-heavy"));

  // 3. 对策套话变体 & 越权变体（免征增值税 / 撤职处分 / 没收财产）
  assert.ok(
    detectHollowCountermeasures("要完善制度体系，建立健全长效机制。").length >= 2,
  );
  assert.ok(detectCountermeasureOverreach("直接免除企业增值税并给予补贴"));
  assert.ok(detectCountermeasureOverreach("对涉事负责人直接撤职处分"));
  assert.ok(detectCountermeasureOverreach("由街道办立即没收财产"));

  // 4. 公文主体抽离提示（题干指派工作人员身份但正文写「该局应当…」「广大群众对此表示满意」）
  const detachedGongwen = runShenlunSmallChecks({
    answerText:
      "关于优化政务服务的工作汇报\n各位领导：\n前期该局开展了多轮窗口调研，广大群众对此表示满意。下一步该部门应当继续压缩审批时限，政府应当统筹数据共享平台建设。",
    gridCells: 120,
    wordLimitMax: 350,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "假如你是S市行政审批局的一名工作人员，请起草一份工作汇报。",
    requirements: ["不超过350字"],
  });
  assert.ok(detachedGongwen.some((i) => i.id === "gongwen-detached-voice"));

  // 5. 超格提示区分「净字超限」vs「换行缩进吃格」
  const layoutOver = runShenlunSmallChecks({
    answerText: "一、搭建数字化对接平台。\n二、设立专项中试实验室。\n三、引育专业技术经理人。\n四、优化知识产权质押融资。".repeat(3),
    gridCells: 235,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "概括主要举措。",
    requirements: ["不超过200字"],
  });
  const layoutWarn = layoutOver.find((i) => i.id === "word-limit-over");
  assert.ok(layoutWarn);
  assert.match(layoutWarn.label, /换行吃格/);
  assert.match(layoutWarn.detail, /净字未超限/);

  const netOver = runShenlunSmallChecks({
    answerText: "搭建工业互联网协同平台整合订单数据并设立公共中试验证实验室引育技术经理人优化知识产权质押融资服务赋能制造企业降本增效。".repeat(4),
    gridCells: 260,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "概括主要举措。",
    requirements: ["不超过200字"],
  });
  const netWarn = netOver.find((i) => i.id === "word-limit-over");
  assert.ok(netWarn);
  assert.match(netWarn.label, /纸面超红线/);
  assert.match(netWarn.detail, /净字已超上限/);

  // 6. 单一事实源大作文套壳检测
  assert.ok(detectEssayCliches("以实干为笔绘就时代画卷，答好民生答卷。").length >= 2);
});

test("P1-4 zero-false-positive regression: high-score reference answers across all 4 small types & essay trigger 0 false defect warnings", () => {
  const highScoreSummary = [
    "一、建强农技推广队伍：推行科技特派员驻村机制，定向培养本土农技骨干。",
    "二、完善冷链物流体系：布局产地预冷库与镇村集配中心，降低生鲜损耗率。",
    "三、打造区域公共品牌：统一品控分级标准，依托电商直播拓宽直供销路。",
  ].join("\n");
  const summaryCorpus =
    "该县近年来选派了两百名农业科技特派员长期驻村指导种植技术，并依托职校定向培养本土农技骨干；同时投入资金在田间地头建成三十座产地预冷库和镇村集配中心，使果蔬损耗率下降十个百分点；还统一制定果品分级品控标准，借助电商直播间实现产销直供。";
  const sChecks = runShenlunSmallChecks({
    answerText: highScoreSummary,
    gridCells: 145,
    wordLimitMax: 200,
    questionType: "归纳概括",
    isShortReview: false,
    prompt: "根据给定资料，概括该县推进农业提质增效的主要做法。",
    requirements: ["不超过200字"],
    materialCorpus: summaryCorpus,
  });
  assert.equal(sChecks.some((c) => c.id === "summary-cap-warn"), false);
  assert.equal(sChecks.some((c) => c.id === "material-copy-heavy"), false);
  assert.equal(sChecks.some((c) => c.id === "water-words"), false);

  const highScoreCountermeasure = [
    "一、存在问题：冷链预冷设施不足导致果蔬损耗高；技术经理人短缺使成果转化慢；小微企业缺乏抵押物融资难。",
    "二、对策建议：",
    "1. 农业农村局统筹布局产地预冷库与镇村集配点，补贴合作社购置移动预冷设备，把采后损耗率压至合理区间。",
    "2. 科技局联合高校组建技术经理人协会，设立中试熟化专项券并推行转化收益向研发团队倾斜分配。",
    "3. 金融监管与财政部门设立知识产权质押风险补偿池，引导农商行开发纯信用产业链订单贷，缓解小微企业周转压力。",
  ].join("\n");
  const cChecks = runShenlunSmallChecks({
    answerText: highScoreCountermeasure,
    gridCells: 270,
    wordLimitMax: 300,
    questionType: "提出对策",
    isShortReview: false,
    prompt: "梳理存在的问题，并提出针对性对策建议。",
    requirements: ["不超过300字"],
  });
  assert.equal(cChecks.some((c) => c.id === "countermeasure-hollow"), false);
  assert.equal(cChecks.some((c) => c.id === "countermeasure-overreach"), false);
  assert.equal(cChecks.some((c) => c.id === "problem-countermeasure-ratio"), false);

  const highScoreGongwen = [
    "关于推进社区嵌入式养老服务的工作汇报",
    "各位领导：",
    "今年以来，我局聚焦老旧小区养老设施短板，盘活闲置物业建成十二处社区助餐与日间照料站点，并联动卫健部门推行家庭医生签约巡诊。下一步，我局将依托智慧养老调度平台精准匹配助浴护理需求，引入专业机构微利运营，确保服务可持续惠及辖区老人。",
    "市民政局",
    "2026年5月10日",
  ].join("\n");
  const gChecks = runShenlunSmallChecks({
    answerText: highScoreGongwen,
    gridCells: 195,
    wordLimitMax: 350,
    questionType: "公文写作",
    isShortReview: false,
    prompt: "假如你是市民政局工作人员，请起草一份推进社区嵌入式养老服务的工作汇报。",
    requirements: ["不超过350字"],
  });
  assert.equal(gChecks.some((c) => c.id === "gongwen-detached-voice"), false);
  assert.equal(gChecks.some((c) => c.id === "gongwen-journalist-voice"), false);

  const highScoreEssay =
    "做强生产性服务业 赋能新质生产力\n\n制造业迈向全球价值链中高端，离不开研发设计、中试验证、检验检测与现代物流等生产性服务业的深度耦合。唯有补齐生产性服务业短板，方能为培育新质生产力提供持久动能。";
  assert.deepEqual(detectEssayCliches(highScoreEssay), []);
});
