import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ARSENAL_CARDS,
  BAILU_THEORY_CARDS,
} from "@kg/tutorial/shenlun-arsenal";
import {
  SHENLUN_LESSONS,
  SHENLUN_TRACKS,
} from "@kg/tutorial/shenlun-curriculum";
import {
  analyzeEssayDraftYuanDong,
  analyzeSubpointOverlap,
  polishSubpointYuanDong,
} from "./shenlun-yuandong-engine.ts";

test("analyzeEssayDraftYuanDong evaluates 5-paragraph structure and detects missing title", () => {
  const p = "创新是引领发展的第一动力，推动产业升级需要多方协同发力。".repeat(8);
  const fullEssay = `以创新为笔 绘就高质量发展新篇\n\n${p}\n\n${p}\n\n${p}\n\n${p}\n\n${p}`;
  const res = analyzeEssayDraftYuanDong({
    answerText: fullEssay,
    wordLimit: { min: 1000, max: 1200, label: "1000-1200字" },
    keywords: ["创新", "高质量发展"],
  });
  assert.equal(res.hasTitle, true);
  assert.equal(res.bodyParagraphCount, 5);
  assert.equal(res.paragraphs.length, 5);
  assert.ok(res.checks.some((c) => c.id === "title" && c.level === "ok"));
});

test("polishSubpointYuanDong generates restrained genre-specific parallel subpoints without cliches", () => {
  const arg = polishSubpointYuanDong({
    thesis: "优化营商环境",
    measure: "提升政务效率",
    effect: "跑出审批加速度",
    genre: "议论文",
    style: "action",
    index: 0,
  });
  assert.equal(arg, "优化营商环境，关键在于提升政务效率，从而跑出审批加速度。");
  assert.equal(/动真格|压舱石|放在心上/u.test(arg), false);

  // Legacy style values gracefully map to restrained phrasing
  const legacyPolicy = polishSubpointYuanDong({
    thesis: "优化营商环境",
    measure: "拓宽政企沟通",
    effect: "无",
    genre: "策论文",
    style: "three-verbs",
    index: 1,
  });
  assert.equal(legacyPolicy, "优化营商环境，根本抓手在于拓宽政企沟通。");
});

test("Shenlun 6-track 15-lesson curriculum and arsenal data baselines are complete", () => {
  assert.equal(SHENLUN_TRACKS.length, 6);
  assert.equal(SHENLUN_LESSONS.length, 15);
  assert.equal(BAILU_THEORY_CARDS.length, 20);
  assert.ok(SHENLUN_ARSENAL_CARDS.length >= 150);
});

test("analyzeEssayDraftYuanDong enforces all dual-theme title keywords, allows rhetorical titles, and respects policy genre", () => {
  const body =
    "个人需要与社会需要在青年择业中彼此统一，顺应人民需要方能实现价值。".repeat(5);
  const partialTitleEssay = `青春何以不负个人需要？\n${body}\n${body}\n${body}\n${body}\n${body}`;
  const res = analyzeEssayDraftYuanDong({
    answerText: partialTitleEssay,
    wordLimit: { min: null, max: null, label: "1000字左右" },
    keywords: ["个人需要", "社会需要"],
    genre: "议论文",
  });
  assert.equal(res.hasTitle, true);
  // Missing second dual-theme keyword "社会需要" must warn
  assert.ok(res.checks.some((c) => c.id === "title" && c.level === "warn"));
  // "需要" in "个人需要/社会需要" must NOT trigger false countermeasure warning
  assert.ok(
    res.checks.some((c) => c.id === "argument-ratio" && c.level === "ok"),
  );

  // Policy essay (策论文) must NOT be penalized for high countermeasure ratio
  const policyBody =
    "政府应当完善制度保障。部门必须加大投入。社区应该加强治理服务。".repeat(6);
  const policyRes = analyzeEssayDraftYuanDong({
    answerText: `以政府新作为护航新职业发展\n${policyBody}\n${policyBody}\n${policyBody}\n${policyBody}\n${policyBody}`,
    wordLimit: { min: null, max: null, label: "1000字左右" },
    keywords: ["新职业", "政府新作为"],
    genre: "策论文",
  });
  assert.ok(
    policyRes.checks.some((c) => c.id === "argument-ratio" && c.level === "ok"),
  );
});

test("intentional-mistake regression #4 (2026 ZJ Q3 essay): off-topic cliche short slogan essay gets zero false green lights", () => {
  const badEssay = [
    "以奋斗为笔 绘就时代新画卷",
    "随着时代发展，我们要大力弘扬奋斗精神，共同努力谱写新篇，答好新时代答卷，开启崭新征程，迈向更加灿烂的未来。",
    "首先，政府要大力推进改革创新。其次，企业要积极承担社会责任。大家要努力拼搏，共同努力建设美好家园。",
    "一方面，我们要不断提升治理水平。另一方面，部门要切实落实政策举措。必须加强组织领导，坚持实干担当。",
    "因此，我们要积极顺应时代潮流。社会各界要高度重视，要不断优化营商环境，要大力营造良好社会氛围。",
    "综上所述，只要我们共同努力，就一定能共创美好未来，谱写时代新篇！",
  ].join("\n");

  const res = analyzeEssayDraftYuanDong({
    answerText: badEssay,
    wordLimit: { min: 1000, max: 1200, label: "1000-1200字" },
    keywords: ["电力自由", "产业竞争优势"],
    genre: "议论文",
    province: "zhejiang-a",
    paperId: "zhejiang-a-2026",
  });

  // 绝不能对 260 字跑题空口号发出“结构完整”或“说理与对策比例合理”的绿灯
  assert.equal(
    res.checks.some((c) => c.id === "structure" && c.level === "ok"),
    false,
  );
  assert.equal(
    res.checks.some((c) => c.id === "argument-ratio" && c.level === "ok"),
    false,
  );
  assert.equal(
    res.checks.some((c) => c.id === "title" && c.level === "warn"),
    true,
  );
  assert.equal(
    res.checks.some((c) => c.id === "wordcount" && c.level === "danger"),
    true,
  );
  assert.equal(
    res.checks.some((c) => c.id === "cliche" && c.level === "warn"),
    true,
  );
  // 开头 50 余字与 108 字口径统一：均报 opening warn，无表格 short vs 检查 ok 矛盾
  assert.equal(
    res.checks.some((c) => c.id === "opening" && c.level === "warn"),
    true,
  );
});

test("P0-2: 0-keyword 1100-char off-topic essay, dual-theme one-sided drop, and +100 grid overflow trigger danger", () => {
  const offPara =
    "农村人居环境整治关系农民切身利益。各地通过垃圾分类清运、污水管网改造、村容村貌美化，持续提升乡村宜居水平，增强群众获得感与幸福感。".repeat(
      4,
    );
  const offTopicFull = `推进美丽乡村人居环境整治\n\n${offPara}\n\n${offPara}\n\n${offPara}\n\n${offPara}\n\n${offPara}`;
  const resZero = analyzeEssayDraftYuanDong({
    answerText: offTopicFull,
    gridCells: 1425,
    wordLimit: { min: 1000, max: 1200, label: "1000-1200字" },
    keywords: ["生产性服务业", "新质生产力", "现代化产业体系"],
    genre: "议论文",
  });
  assert.ok(
    resZero.checks.some((c) => c.id === "topic-drift" && c.level === "danger"),
  );
  assert.ok(
    resZero.checks.some((c) => c.id === "wordcount" && c.level === "danger"),
  );
  assert.ok(resZero.estimatedTierHint.includes("严重跑题"));
  assert.equal(resZero.estimatedTierHint.includes("基本齐备"), false);

  // Dual-theme essay missing one side across whole text must also be danger
  const oneSidePara =
    "生产性服务业涵盖研发设计、检验检测与现代物流，对制造强国建设具有关键支撑作用，必须持续扩大高水平对外开放。".repeat(
      4,
    );
  const oneSideFull = `加快发展生产性服务业\n\n${oneSidePara}\n\n${oneSidePara}\n\n${oneSidePara}\n\n${oneSidePara}\n\n${oneSidePara}`;
  const resHalf = analyzeEssayDraftYuanDong({
    answerText: oneSideFull,
    wordLimit: { min: 1000, max: 1200, label: "1000-1200字" },
    keywords: ["生产性服务业", "新质生产力"],
    genre: "议论文",
  });
  assert.ok(
    resHalf.checks.some((c) => c.id === "topic-drift" && c.level === "danger"),
  );
  assert.ok(resHalf.estimatedTierHint.includes("漏双主题一端"));
});

test("analyzeSubpointOverlap flags >40% redundant subpoints while ignoring shared topic keywords", () => {
  const high = analyzeSubpointOverlap(
    [
      "一、赋能乡村产业振兴，必须强化冷链仓储物流与电商直播带货渠道。",
      "二、激活乡村产业振兴，必须依托冷链仓储物流及电商直播带货平台。",
      "三、夯实乡村文化底蕴，注重非遗技艺传承与公共文化服务供给。",
    ],
    ["乡村产业"],
  );
  assert.equal(high.hasHighOverlap, true);
  assert.ok(high.maxOverlapRatio > 0.4);
  assert.equal(high.pairs.length, 1);
  assert.equal(high.pairs[0]?.indexA, 0);
  assert.equal(high.pairs[0]?.indexB, 1);
  assert.ok(high.pairs[0]?.sharedBigrams.includes("冷链"));

  const distinct = analyzeSubpointOverlap(
    [
      "新质生产力要求打通基础研究与中试转化链条。",
      "新质生产力需要构建耐心资本投早投小金融生态。",
      "新质生产力离不开高技能工匠培育与产教深度融合。",
    ],
    ["新质生产力"],
  );
  assert.equal(distinct.hasHighOverlap, false);
  assert.equal(distinct.pairs.length, 0);
});
