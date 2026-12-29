import assert from "node:assert/strict";
import test from "node:test";
import { buildShenlunAiGradingPrompt } from "./shenlun2-prompt.ts";
import {
  resolveEffectiveWordLimit,
  type ShenlunUnifiedQuestionProjection,
} from "./shenlun2-types.ts";

function makeProjection(
  overrides: Partial<ShenlunUnifiedQuestionProjection> = {},
): ShenlunUnifiedQuestionProjection {
  return {
    questionKey: "zhejiang-a-2026/q2",
    paperId: "zhejiang-a-2026",
    paperTitle: "2026年浙江省考申论（A卷）",
    province: "zhejiang-a",
    provinceLabel: "浙江 A",
    year: 2026,
    questionId: "q2",
    ordinal: 2,
    questionType: "公文写作",
    isEssay: false,
    isShortReview: true,
    title: "公文写作：中国电力“扬帆出海”短评",
    prompt: "请结合给定资料，围绕中国电力“扬帆出海”写一篇短评。",
    requirements: ["观点鲜明", "不超过600字"],
    wordLimit: { min: null, max: 600, label: "不超过600字" },
    maxScore: 30,
    questionHash: "abc123",
    rubricVersion: "2026.1",
    reviewMode: "coverage",
    questionMaterialIds: ["m1"],
    paperMaterials: [],
    references: [
      {
        referenceId: "r1",
        organization: "粉笔参考",
        answerText: "参考短评全文示例。",
        sourceName: "粉笔",
        sourceUrl: null,
        sourceKind: "institution",
        independence: "same-source",
        referenceGroup: "fenbi",
        reviewed: true,
        notes: null,
      },
    ],
    points: [
      {
        pointId: "p1",
        label: "特高压技术标准走出去",
        materialEvidence: [
          {
            materialId: "m1",
            paragraphId: "m1-p1",
            quote: "中国特高压标准成为国际标准",
            occurrence: null,
          },
        ],
        referenceIds: ["r1"],
        note: null,
      },
    ],
    essayCriteria: [],
    answerNote: null,
    sourceLabel: "浙江省考真题",
    isRecollection: false,
    methodModel: null,
    essayDrill: null,
    neighbors: { previousQuestionId: "q1", nextQuestionId: "q3", index: 1, total: 3 },
    ...overrides,
  };
}

test("buildShenlunAiGradingPrompt tailors short-review upgrade prompt", () => {
  const prompt = buildShenlunAiGradingPrompt({
    question: makeProjection(),
    answerText: "中国电力正从装备出口迈向标准出海。",
    inputMedium: "keyboard",
    charCount: 18,
    gridCells: 18,
    style: "upgrade",
  });
  assert.match(prompt, /浙江省考申论 A 卷/);
  assert.match(prompt, /新闻短评 \/ 微评论/);
  assert.match(prompt, /短评文体与破题诊断/);
  assert.match(prompt, /高分改写示范/);
  assert.match(prompt, /特高压技术标准走出去/);
});

test("buildShenlunAiGradingPrompt handles paper mode essay prompt", () => {
  const prompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "jiangsu-a-2025/q4",
      province: "jiangsu-a",
      provinceLabel: "江苏 A",
      questionType: "综合写作",
      isEssay: true,
      isShortReview: false,
    }),
    answerText: "",
    inputMedium: "paper",
    charCount: 1050,
    gridCells: 1100,
    style: "standard",
  });
  assert.match(prompt, /纸笔手写作答/);
  assert.match(prompt, /立意与档位预判/);
  assert.match(prompt, /总分论点逻辑诊断/);
});

test("buildShenlunAiGradingPrompt includes associated materials and resolveEffectiveWordLimit parses 左右", () => {
  const prompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      paperMaterials: [
        {
          materialId: "m1",
          ordinal: 1,
          label: "给定资料 1",
          title: "电力出海",
          paragraphs: [
            { paragraphId: "m1-p1", text: "中国特高压标准成为国际标准，推动全产业链出海。" },
          ],
        },
        {
          materialId: "m2",
          ordinal: 2,
          label: "给定资料 2",
          title: "无关材料",
          paragraphs: [
            { paragraphId: "m2-p1", text: "这段材料仅用于另一题。" },
          ],
        },
      ],
    }),
    answerText: "测试作答。",
    inputMedium: "keyboard",
    charCount: 5,
    gridCells: 5,
    style: "standard",
  });
  assert.match(prompt, /给定资料原文/);
  assert.match(prompt, /推动全产业链出海/);
  assert.doesNotMatch(prompt, /这段材料仅用于另一题/);

  assert.deepEqual(
    resolveEffectiveWordLimit({ min: null, max: null, label: "250字左右" }),
    { min: 225, max: 275, label: "250字左右" },
  );
  assert.deepEqual(
    resolveEffectiveWordLimit({ min: null, max: null, label: "1000字左右" }, true),
    { min: 900, max: 1100, label: "1000字左右" },
  );
});

test("buildShenlunAiGradingPrompt keeps late-paper materials for scoped small questions without truncation", () => {
  const filler = "背景材料无关内容。".repeat(250);
  const materials = Array.from({ length: 9 }, (_, i) => ({
    materialId: `m${i + 1}`,
    ordinal: i + 1,
    label: `给定资料 ${i + 1}`,
    title: `材料 ${i + 1}`,
    paragraphs: [
      {
        paragraphId: `m${i + 1}-p1`,
        text: i >= 7 ? `第${i + 1}份核心采分材料：中国电力出海点亮民生福祉。` : filler,
      },
    ],
  }));

  const prompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionMaterialIds: ["m8", "m9"],
      paperMaterials: materials,
    }),
    answerText: "中国电力扬帆出海。",
    inputMedium: "keyboard",
    charCount: 9,
    gridCells: 9,
    style: "standard",
  });

  assert.match(prompt, /给定资料 8/);
  assert.match(prompt, /给定资料 9/);
  assert.match(prompt, /中国电力出海点亮民生福祉/);
  assert.doesNotMatch(prompt, /给定资料 1\n/);
});

test("buildShenlunAiGradingPrompt labels Guangdong shishi and xianzhen papers accurately", () => {
  const shishiPrompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-shishi-2026/q1",
      paperId: "guangdong-shishi-2026",
      paperTitle: "2026年广东省考申论（省市卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "归纳概括",
      isEssay: false,
      isShortReview: false,
    }),
    answerText: "要点一：聚焦企业诉求。",
    inputMedium: "keyboard",
    charCount: 11,
    gridCells: 11,
    style: "standard",
  });
  assert.match(shishiPrompt, /广东省考申论省市卷/);

  const xianzhenPrompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-xianzhen-2025/q2",
      paperId: "guangdong-xianzhen-2025",
      paperTitle: "2025年广东省考申论（县镇卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "提出对策",
      isEssay: false,
      isShortReview: false,
    }),
    answerText: "对策一：完善镇域产业配套。",
    inputMedium: "keyboard",
    charCount: 13,
    gridCells: 13,
    style: "standard",
  });
  assert.match(xianzhenPrompt, /广东省考申论县镇卷/);
});

test("buildShenlunAiGradingPrompt specializes Guangdong Q1/Q2/partial-gongwen and Q3 tracks", () => {
  const gdQ1 = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-shishi-2026/q1",
      paperId: "guangdong-shishi-2026",
      paperTitle: "2026年广东省考申论（省市卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "归纳概括",
      isEssay: false,
      isShortReview: false,
    }),
    answerText: "绿色发展体现为节能减排。",
    inputMedium: "keyboard",
    charCount: 12,
    gridCells: 12,
    style: "standard",
  });
  assert.match(gdQ1, /200 字极限删冗压字/);

  const gdQ2Countermeasure = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-shishi-2025/q2",
      paperId: "guangdong-shishi-2025",
      paperTitle: "2025年广东省考申论（省市卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "提出对策",
      isEssay: false,
      isShortReview: false,
    }),
    answerText: "推行科技特派员制度。",
    inputMedium: "keyboard",
    charCount: 11,
    gridCells: 11,
    style: "standard",
  });
  assert.match(gdQ2Countermeasure, /问题与对策一一对应诊断/);

  const gdPartialGw = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-xianzhen-2024/q2",
      paperId: "guangdong-xianzhen-2024",
      paperTitle: "2024年广东省考申论（县镇卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "公文写作",
      prompt: "请草拟汇报的主要内容（问题与对策建议）。",
      isEssay: false,
      isShortReview: false,
    }),
    answerText: "存在问题及对策如下：",
    inputMedium: "keyboard",
    charCount: 10,
    gridCells: 10,
    style: "standard",
  });
  assert.match(gdPartialGw, /局部公文格式与双板块诊断/);
  assert.match(gdPartialGw, /免称谓、落款与日期/);

  const gdShishiEssay = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-shishi-2025/q3",
      paperId: "guangdong-shishi-2025",
      paperTitle: "2025年广东省考申论（省市卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "综合写作",
      isEssay: true,
      isShortReview: false,
    }),
    answerText: "继续做好创新这篇大文章。",
    inputMedium: "keyboard",
    charCount: 12,
    gridCells: 12,
    style: "upgrade",
  });
  assert.match(gdShishiEssay, /广东省市卷专项校验/);
  assert.match(gdShishiEssay, /1000 字左右/);

  const gdXianzhenEssay = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-xianzhen-2024/q3",
      paperId: "guangdong-xianzhen-2024",
      paperTitle: "2024年广东省考申论（县镇卷）",
      province: "guangdong",
      provinceLabel: "广东",
      questionType: "综合写作",
      isEssay: true,
      isShortReview: false,
    }),
    answerText: "百千万工程推动乡村蝶变。",
    inputMedium: "keyboard",
    charCount: 13,
    gridCells: 13,
    style: "standard",
  });
  assert.match(gdXianzhenEssay, /广东县镇卷专项校验/);
  assert.match(gdXianzhenEssay, /800–1000 字/);
});

test("buildShenlunAiGradingPrompt outputs multi-references, essayCriteria, paper outlineSummary, and json contract", () => {
  const essayPrompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "jiangsu-a-2025/q4",
      province: "jiangsu-a",
      provinceLabel: "江苏 A",
      questionType: "综合写作",
      isEssay: true,
      isShortReview: false,
      maxScore: 40,
      references: [
        {
          referenceId: "r1",
          organization: "粉笔参考",
          answerText: "范文一内容",
          sourceName: "粉笔",
          sourceUrl: null,
          sourceKind: "institution",
          independence: "same-source",
          referenceGroup: "fenbi",
          reviewed: true,
          notes: null,
        },
        {
          referenceId: "r2",
          organization: "袁东体系",
          answerText: "范文二内容",
          sourceName: "袁东",
          sourceUrl: null,
          sourceKind: "teacher",
          independence: "independent",
          referenceGroup: null,
          reviewed: true,
          notes: null,
        },
      ],
      essayCriteria: [
        {
          criterionId: "q4-e1",
          label: "审题与立意",
          description: "回应双主题核心词",
          prompts: [],
          referenceIds: ["r1", "r2"],
        },
      ],
    }),
    answerText: "",
    inputMedium: "paper",
    charCount: 1020,
    gridCells: 1050,
    style: "standard",
    outlineSummary: "总论点：测试总论点",
  });
  assert.match(essayPrompt, /范文一内容/);
  assert.match(essayPrompt, /范文二内容/);
  assert.match(essayPrompt, /q4-e1/);
  assert.match(essayPrompt, /测试总论点/);
  assert.match(essayPrompt, /shenlun-grading-json/);
  assert.match(essayPrompt, /一类 33–40/);
  assert.match(essayPrompt, /无标题扣 2 分/);
  assert.doesNotMatch(essayPrompt, /\[p1\]/);
  assert.doesNotMatch(essayPrompt, /200×5/);
  assert.match(essayPrompt, /thesis-drift:立意偏差/);
});

test("buildShenlunAiGradingPrompt provides dedicated gongwen and countermeasure branches", () => {
  const gwPrompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "jiangsu-a-2023/q3",
      province: "jiangsu-a",
      questionType: "公文写作",
      isEssay: false,
      isShortReview: false,
      prompt: "请拟写一则微视频作品征集启事。",
    }),
    answerText: "征集启事内容",
    inputMedium: "keyboard",
    charCount: 6,
    gridCells: 6,
    style: "standard",
  });
  assert.match(gwPrompt, /公文格式（2–4 分）与受众语境逻辑（2–4 分）/);
  assert.match(gwPrompt, /items 数组必须完整包含下方全部 1 个待评项 ID/);
});

test("buildShenlunAiGradingPrompt builds revision-audit comparison prompt (P2-10)", () => {
  const prompt = buildShenlunAiGradingPrompt({
    question: makeProjection({
      questionKey: "guangdong-shishi-2026/q1",
      paperId: "guangdong-shishi-2026",
      province: "guangdong",
      questionType: "归纳概括",
      isShortReview: false,
      maxScore: 20,
      wordLimit: { min: null, max: 200, label: "不超过200字" },
    }),
    answerText: "绿色工厂推进光伏供电、绿色设计与供应链低碳追溯，实现降碳增效。",
    inputMedium: "keyboard",
    charCount: 30,
    gridCells: 30,
    style: "revision-audit",
    previousAnswerText: "工厂自己在屋顶装了光伏板，还管了上游的供货商提交很多环保数据，总体来说取得了比较显著的成效。",
    previousCharCount: 45,
    previousGridCells: 50,
    missedPointTargets: ["绿色产品设计", "供应链低碳追溯"],
  });
  assert.match(prompt, /一稿 vs 二稿对照与精修目标/);
  assert.match(prompt, /绿色产品设计/);
  assert.match(prompt, /供应链低碳追溯/);
  assert.match(prompt, /-15 字 \/ -20 格/);
  assert.match(prompt, /工厂自己在屋顶装了光伏板/);
  assert.match(prompt, /绿色工厂推进光伏供电/);
  assert.match(prompt, /漏点实质补齐核验/);
  assert.match(prompt, /压字刀法与防误删校验/);
  assert.match(prompt, /shenlun-grading-json/);
});
