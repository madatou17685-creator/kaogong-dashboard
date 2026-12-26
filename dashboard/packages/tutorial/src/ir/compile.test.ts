import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { richTextToPlain } from "../interactive-blocks.ts";
import {
  DEDUPE_WORKED_EXAMPLE_COURSES,
  compileCourseIR,
  compileLessonIR,
} from "./compile.ts";
import { loadTuxingOptionNotes } from "./tuxing-option-notes.ts";
import { DASHBOARD_ROOT } from "../loader.ts";
import type { RawExampleRevealBlock, RawPage } from "../raw-types.ts";

function makeChoice(id: string, title: string, stem: string, answer = "A", source = "讲义"): RawExampleRevealBlock {
  return {
    id,
    type: "example-reveal",
    title,
    source,
    stem,
    options: [
      { key: "A", text: "甲选项" },
      { key: "B", text: "乙选项" },
      { key: "C", text: "丙选项" },
      { key: "D", text: "丁选项" },
    ],
    answer,
    analysis: [[{ text: "解析文本" }]],
  };
}

test("compileLessonIR: 清除单源 source-compare、step-drill、重复 arg-structure/calc-input，抽离 pdf-page，剥离申论与孤立标题", () => {
  const rawPage: RawPage = {
    id: "demo-c1-p1",
    nodeId: "n1",
    title: "测试课节",
    intro: [{ text: "看到关键词直接切入" }],
    blocks: [
      { id: "h1", type: "section-heading", title: "一、核心方法" },
      { id: "k1", type: "key-point", title: "判定规则", points: [{ content: [{ text: "先看主体再看客体" }] }] },
      {
        id: "sc-self",
        type: "source-compare",
        quotes: [{ sourceName: "讲义", sourceKind: "primary", locator: "本页", text: "自己引用自己" }],
        ourReading: [[{ text: "重复一遍" }]],
      },
      {
        id: "sc-dual",
        type: "source-compare",
        quotes: [
          { sourceName: "甲", sourceKind: "primary", page: 1, text: "看法甲" },
          { sourceName: "乙", sourceKind: "secondary", page: 2, text: "看法乙" },
        ],
        ourReading: [[{ text: "两家比较" }]],
      },
      {
        id: "arg-dup",
        type: "argument-structure",
        segments: [{ id: "s1", text: "莫高窟壁画在历史上经历了多次重绘与修补工程", role: "topic" }],
        explanation: [[{ text: "结构说明" }]],
      },
      {
        id: "arg-uniq",
        type: "argument-structure",
        segments: [{ id: "s2", text: "一段独立的背景结构句用于训练划分", role: "background" }],
        explanation: [[{ text: "结构说明" }]],
      },
      {
        id: "sd-leak",
        type: "step-drill",
        title: "补练",
        steps: [
          {
            id: "st1",
            prompt: "qq01（原题见上）",
            options: [{ key: "A", text: "选A" }, { key: "B", text: "选B" }],
            answer: "A",
            explanation: [[{ text: "步骤解析" }]],
          },
        ],
      },
      { id: "h-orphan", type: "section-heading", title: "二、下面全是真题" },
      makeChoice(
        "demo-q1",
        "例1 剧透方法标题",
        "莫高窟壁画在历史上经历了多次重绘与修补工程，题目具体数值 66949 万吨，增长 0.9%。",
        "C",
        "练习题·来源待考",
      ),
      {
        id: "ci-dup",
        type: "calc-input",
        prompt: "某产值 66949 万吨，增长 0.9%，增量多少？",
        answerValue: 597,
        tolerance: 10,
        explanation: [[{ text: "复刻题" }]],
      },
      {
        id: "ci-uniq",
        type: "calc-input",
        prompt: "新数练习：2023 年产量 48520 亿元，增长 1.2%，增量约为多少？",
        unit: "亿元",
        answerValue: 575,
        tolerance: 20,
        explanation: [[{ text: "48520 × 1.2% ≈ 582，略下修" }]],
      },
      {
        id: "sl-leak",
        type: "shenlun-guided",
        guideId: "g1",
      },
      {
        id: "pdf1",
        type: "pdf-page",
        src: "assets/p12.png",
        alt: "第12页",
        pageNumber: 12,
        ocrText: "原稿OCR",
      },
    ],
  };

  const ir = compileLessonIR(
    {
      page: rawPage,
      order: 1,
      chapterTitle: "第一章",
      groupTitle: null,
      keypoints: ["资料分析 > 增长量"],
    },
    {
      courseKey: "ziliaofenxi",
      allCourseStems: [String(rawPage.blocks[8] && "stem" in rawPage.blocks[8] ? rawPage.blocks[8].stem : "")],
    },
  );

  assert.equal(ir.cleaning.removedSourceCompare, 1);
  assert.equal(ir.cleaning.removedStepDrill, 1);
  assert.equal(ir.cleaning.removedDuplicateArgStructure, 1);
  assert.equal(ir.cleaning.removedDuplicateCalcInput, 1);
  assert.equal(ir.cleaning.convertedCalcInput, 1);
  assert.equal(ir.cleaning.extractedPdfPages, 1);
  assert.equal(ir.cleaning.normalizedSourceLabels, 1);

  // 申论与尾随悬空 heading（h-orphan）都被移除
  assert.equal(ir.teachBlocks.some((b) => b.id === "h-orphan"), false);
  assert.equal(ir.teachBlocks.some((b) => b.id === "sc-dual" && b.type === "compare"), true);
  assert.equal(ir.teachBlocks.some((b) => b.id === "arg-uniq" && b.type === "interactive-drill"), true);
  assert.equal(ir.sourcePages.length, 1);
  assert.equal(ir.sourcePages[0]?.pageNumber, 12);

  // 题目：ziliaofenxi 自动合成的母题精讲（q1）去重移出盲测，剩余 1 独立估算
  assert.equal(ir.cleaning.removedWorkedExampleDuplicates, 1);
  assert.equal(ir.practiceQuestions.length, 1);
  assert.equal(ir.practiceQuestions[0]?.kind, "numeric-estimate");
  assert.equal(ir.practiceQuestions[0]?.estimateSpec?.answerValue, 575);
  const synthWe = ir.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(synthWe && synthWe.type === "worked-example");
  assert.equal(synthWe.question.sourceLabel, "讲义练习");
});

test("compileCourseIR: 超长 14 题页自动拆成每组 <=8 题，且保留 5 选项/GMAT 标记", () => {
  const blocks: RawExampleRevealBlock[] = [];
  for (let i = 1; i <= 14; i += 1) {
    const opts = [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
      { key: "C", text: "3" },
      { key: "D", text: "4" },
      ...(i === 1 ? [{ key: "E", text: "5" }] : []),
    ];
    blocks.push({
      id: `q-${i}`,
      type: "example-reveal",
      source: i === 1 ? "2018 管综真题" : "2024 江苏真题",
      isRealQuestion: true,
      stem: `第 ${i} 题题干测试文本`,
      options: opts,
      answer: "B",
      analysis: [[{ text: "解析" }]],
    });
  }

  const { manifest, lessons } = compileCourseIR({
    courseKey: "lunzheng",
    title: "论证",
    subtitle: null,
    moduleName: "判断推理",
    basePath: "/tutorials/lunzheng",
    sourceLabel: "测试",
    capabilities: {
      hasPdfSources: false,
      hasVisualOptions: false,
      supportsCalcEstimate: false,
      hasFiveOptionExt: true,
      externalDrillHref: null,
      externalDrillLabel: null,
    },
    pages: [
      {
        page: { id: "lz-heavy", nodeId: "n1", title: "长页", blocks },
        order: 1,
        chapterTitle: "第一讲",
        groupTitle: null,
        keypoints: ["判断推理 > 逻辑判断"],
      },
    ],
  });

  assert.equal(manifest.totals.splitPagesCount, 1);
  assert.equal(manifest.totals.fiveOptionQuestions, 1);
  assert.equal(manifest.totals.gmatExtQuestions, 1);
  assert.equal(manifest.totals.realExamQuestions, 13);

  const groups = lessons[0]!.practiceGroups;
  assert.equal(groups.length, 2);
  for (const g of groups) {
    assert.ok(g.questionIds.length <= 8, `${g.id} 题数超出 8: ${g.questionIds.length}`);
  }
});

test("loadTuxingOptionNotes: 包含 161 题且已修复 q10/q12 极性与占位词", () => {
  const notes = loadTuxingOptionNotes(DASHBOARD_ROOT);
  assert.equal(Object.keys(notes).length, 161);
  assert.equal(notes["tuxing-c3-p2-q10"]?.B?.tone, "positive");
  assert.equal(/待复核/.test(notes["tuxing-c3-p2-q10"]?.B?.note ?? ""), false);
  assert.equal(notes["tuxing-c3-p2-q12"]?.A?.tone, "positive");
  assert.equal(notes["tuxing-c3-p2-q12"]?.D?.tone, "negative");
});

test("compileCourseIR: materialGroup 原子成组不被 6 题拆分撕裂", () => {
  const blocks: RawExampleRevealBlock[] = [];
  for (let setIdx = 1; setIdx <= 3; setIdx += 1) {
    const mgId = `set-${setIdx}`;
    for (let qIdx = 1; qIdx <= 5; qIdx += 1) {
      blocks.push({
        id: `m-${setIdx}-${qIdx}`,
        type: "example-reveal",
        source: `练习 ${setIdx}`,
        stem: `第 ${setIdx} 套第 ${qIdx} 问`,
        materialGroup: {
          id: mgId,
          title: `套题 ${setIdx}`,
          stem: `共用材料 ${setIdx}`,
          questionIndex: qIdx,
          totalInGroup: 5,
          targetSeconds: 420,
        },
        options: [
          { key: "A", text: "1" },
          { key: "B", text: "2" },
          { key: "C", text: "3" },
          { key: "D", text: "4" },
        ],
        answer: "A",
        analysis: [[{ text: "解析" }]],
      });
    }
  }

  const { lessons } = compileCourseIR({
    courseKey: "yituowu",
    title: "一拖五",
    subtitle: null,
    moduleName: "判断推理",
    basePath: "/tutorials/yituowu",
    sourceLabel: "测试",
    capabilities: {
      hasPdfSources: false,
      hasVisualOptions: false,
      supportsCalcEstimate: false,
      hasFiveOptionExt: false,
      externalDrillHref: null,
      externalDrillLabel: null,
    },
    pages: [
      {
        page: { id: "ytw-test", nodeId: "n1", title: "套题测试", blocks },
        order: 1,
        chapterTitle: "第 8 章",
        groupTitle: null,
        keypoints: ["判断推理 > 逻辑判断 > 组合排列-材料"],
      },
    ],
  });

  const groups = lessons[0]!.practiceGroups;
  assert.equal(groups.length, 3);
  for (let i = 0; i < 3; i += 1) {
    assert.equal(groups[i]!.questionIds.length, 5);
    assert.equal(groups[i]!.materialGroupId, `set-${i + 1}`);
    assert.equal(groups[i]!.targetSeconds, 420);
  }
});

test("richTextToPlain: 正确序列化纯 fraction 节点且不丢失斜杠", () => {
  const plain = richTextToPlain([
    { text: "常用基准值如 1、" },
    { fraction: { numerator: [{ text: "1" }], denominator: [{ text: "2" }] } },
    { text: "、" },
    { fraction: { numerator: [{ text: "1" }], denominator: [{ text: "10" }] } },
  ]);
  assert.equal(plain, "常用基准值如 1、1/2、1/10");
});

test("compileLessonIR: worked-example 正确关联题干快照并校验 sourceQuestionId", () => {
  const page: RawPage = {
    id: "we-demo",
    nodeId: "n1",
    title: "母题测试",
    triggerCard: {
      summary: "显式摘要",
      signals: ["信号一"],
      redLines: ["红线一"],
    },
    blocks: [
      {
        id: "we-1",
        type: "worked-example",
        title: "母题精讲 1",
        sourceQuestionId: "we-q01",
        teachingFocus: "聚焦焦点",
        steps: [
          { title: "第一步", content: [[{ text: "拆解第一步" }]] },
          { title: "第二步", content: [[{ text: "锁定答案" }]] },
        ],
        takeaway: "迁移口诀",
      },
      {
        id: "ck-1",
        type: "checklist",
        title: "自检",
        items: [{ id: "i1", checked: true, content: [{ text: "不要进信号卡" }] }],
      },
      makeChoice("we-q01", "示例题", "测试题干内容", "B", "2024 国考"),
    ],
  };

  const ir = compileLessonIR(
    {
      page,
      order: 1,
      chapterTitle: "第一章",
      groupTitle: null,
      keypoints: ["判断推理 > 组合排列"],
    },
    { courseKey: "yituowu", allCourseStems: [] },
  );

  assert.equal(ir.triggerCard?.summary, "显式摘要");
  assert.deepEqual(ir.triggerCard?.signals, ["信号一"]);
  const we = ir.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(we && we.type === "worked-example");
  assert.equal(we.sourceQuestionId, "we-q01");
  assert.equal(we.question.id, "we-q01");
  assert.equal(we.question.answer, "B");
  assert.equal(we.question.sourceLabel, "2024 国考");

  const brokenPage: RawPage = {
    ...page,
    blocks: [page.blocks[0]!],
  };
  assert.throws(
    () =>
      compileLessonIR(
        {
          page: brokenPage,
          order: 1,
          chapterTitle: "第一章",
          groupTitle: null,
          keypoints: [],
        },
        { courseKey: "yituowu", allCourseStems: [] },
      ),
    /不在本页题池中/,
  );
});

test("compileLessonIR: 自动推导 triggerCard 时跳过 checklist 块", () => {
  const page: RawPage = {
    id: "ck-skip",
    nodeId: "n1",
    title: "跳过清单",
    blocks: [
      {
        id: "ck-1",
        type: "checklist",
        title: "自检清单",
        items: [{ id: "i1", checked: true, content: [{ text: "清单项不应进入识别卡" }] }],
      },
      {
        id: "kp-1",
        type: "key-point",
        title: "要点",
        points: [{ label: "信号", content: [{ text: "核心判断标准" }] }],
      },
    ],
  };

  const ir = compileLessonIR(
    {
      page,
      order: 1,
      chapterTitle: "第一章",
      groupTitle: null,
      keypoints: [],
    },
    { courseKey: "dingyi", allCourseStems: [] },
  );

  assert.equal(ir.triggerCard?.signals.length, 1);
  assert.equal(ir.triggerCard?.signals[0], "信号：核心判断标准");
});

test("compileLessonIR: 数量关系自动在「二、例题」标题下注入 worked-example 并带 calc-steps", () => {
  const page: RawPage = {
    id: "sl-demo",
    nodeId: "n1",
    title: "利润问题",
    blocks: [
      { id: "h1", type: "section-heading", title: "一、公式" },
      { id: "p1", type: "prose", paragraphs: [[{ text: "总利润=总收入−总成本" }]] },
      { id: "h2", type: "section-heading", title: "二、例题：基础利润" },
      { id: "warn1", type: "callout", variant: "warning", title: "本页易错点", content: [[{ text: "运费别漏算" }]] },
      {
        id: "sl-q1",
        type: "example-reveal",
        title: "总利润求解",
        source: "讲义例1",
        stem: "进价 3.5，卖 5 元，共 100 件。",
        options: [
          { key: "A", text: "140", note: "漏掉运费" },
          { key: "B", text: "50", note: "计算正确", noteTone: "positive" },
          { key: "C", text: "60" },
          { key: "D", text: "70" },
        ],
        answer: "B",
        analysis: [
          [{ text: "破题点：用总收入减去总成本与运费。" }],
          [{ text: "列式：收入=5×100=500；成本=350+100=450；利润=500−450=50。" }],
          [{ text: "易错点：运费必须算入总成本。" }],
        ],
      },
    ],
  };

  const ir = compileLessonIR(
    { page, order: 1, chapterTitle: "第一章", groupTitle: null, keypoints: [] },
    { courseKey: "shuliang", allCourseStems: [] },
  );

  const h2Idx = ir.teachBlocks.findIndex((b) => b.id === "h2");
  assert.ok(h2Idx >= 0);
  const next = ir.teachBlocks[h2Idx + 1];
  assert.ok(next && next.type === "worked-example");
  assert.equal(next.sourceQuestionId, "sl-q1");
  assert.equal(next.steps.length, 3);
  assert.equal(next.steps[1]?.visual?.kind, "calc-steps");
});

test("compileLessonIR: 形式逻辑生成 logic-chain、论证逻辑生成 argument-xray", () => {
  const xsPage: RawPage = {
    id: "xs-demo",
    nodeId: "n1",
    title: "推理测试",
    blocks: [
      { id: "h1", type: "section-heading", title: "一、方法" },
      { id: "p1", type: "prose", paragraphs: [[{ text: "逆否等价" }]] },
      {
        id: "xs-q1",
        type: "example-reveal",
        title: "茶叶推理",
        source: "2017 江苏",
        stem: "白茶在 3 号，黑茶在哪？",
        options: [
          { key: "A", text: "1号" },
          { key: "B", text: "2号" },
          { key: "C", text: "4号" },
          { key: "D", text: "5号" },
        ],
        answer: "A",
        analysis: [
          [{ text: "白3 → 绿5 → 黑≠5。" }],
          [{ text: "红4 → 黄2 → 黑1。" }],
        ],
      },
    ],
  };
  const xsIr = compileLessonIR(
    { page: xsPage, order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "xingshi", allCourseStems: [] },
  );
  const xsWe = xsIr.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(xsWe && xsWe.type === "worked-example");
  assert.equal(xsWe.steps.length, 2);
  assert.equal(xsWe.steps[0]?.visual?.kind, "logic-chain");

  const lzPage: RawPage = {
    id: "lz-demo",
    nodeId: "n2",
    title: "论证测试",
    blocks: [
      { id: "h1", type: "section-heading", title: "一、搭桥" },
      { id: "p1", type: "prose", paragraphs: [[{ text: "补缺口" }]] },
      {
        id: "lz-q1",
        type: "example-reveal",
        title: "气候变暖",
        source: "2024 联考",
        stem: "支持项是？",
        options: [
          { key: "A", text: "A" },
          { key: "B", text: "B" },
          { key: "C", text: "C" },
          { key: "D", text: "D" },
        ],
        answer: "C",
        analysis: [
          [{ text: "论据：浮游植物增多导致海水变绿；结论：气候变暖导致海水变绿，支持需要搭桥。" }],
          [{ text: "C 项直接建立气候变暖到浮游植物增多的联系。" }],
        ],
      },
    ],
  };
  const lzIr = compileLessonIR(
    { page: lzPage, order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "lunzheng", allCourseStems: [] },
  );
  const lzWe = lzIr.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(lzWe && lzWe.type === "worked-example");
  assert.equal(lzWe.steps.length, 2);
  assert.equal(lzWe.steps[0]?.visual?.kind, "argument-xray");
});

test("compileLessonIR: 图形推理拆解【标签】步骤并透传 analysisSupplements 与图形选项", () => {
  const txPage: RawPage = {
    id: "tx-demo",
    nodeId: "n1",
    title: "面数量",
    blocks: [
      { id: "kp", type: "key-point", title: "要点", points: [{ content: [{ text: "白色封闭区域" }] }] },
      {
        id: "tx-q1",
        type: "example-reveal",
        title: "例1 面数量",
        source: "2023 安徽",
        stem: "问号处应选？",
        stemMedia: { src: "assets/stem.png", alt: "题干图" },
        options: [
          { key: "A", media: { src: "assets/a.png", alt: "A" }, note: "3个面" },
          { key: "B", media: { src: "assets/b.png", alt: "B" }, note: "5个面" },
          { key: "C", media: { src: "assets/c.png", alt: "C" }, note: "6个面" },
          { key: "D", media: { src: "assets/d.png", alt: "D" }, note: "7个面" },
        ],
        answer: "D",
        analysis: [
          [{ text: "【识别入口】图案不同先看属性，排除对称。" }],
          [{ text: "【计数】面数量依次为 3、4、5、6，应选 7 个面。" }],
          [{ text: "【答案】选 D。" }],
        ],
        analysisSupplements: [
          { id: "s1", layout: "float-right", embeddedMedia: { src: "assets/sup.png", alt: "标注图" } },
        ],
      },
    ],
  };

  const ir = compileLessonIR(
    { page: txPage, order: 1, chapterTitle: "四", groupTitle: null, keypoints: [] },
    { courseKey: "tuxing", allCourseStems: [] },
  );

  const we = ir.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(we && we.type === "worked-example");
  assert.equal(we.steps.length, 2);
  assert.equal(we.steps[0]?.ruleTag, "识别入口");
  assert.equal(we.steps[1]?.ruleTag, "计数");
  assert.equal(we.question.options[0]?.media?.src, "assets/a.png");
  assert.equal(we.question.analysisSupplements?.length, 1);
});

test("compileLessonIR: preserveInTeach=true 的 step-drill 保留在 teachBlocks，且 calc-input 不跨题误杀并自动与选择题分流", () => {
  const page: RawPage = {
    id: "zlx-demo",
    nodeId: "n1",
    title: "混合练习",
    sectionNav: {
      title: "导航",
      items: [
        { id: "n-keep", label: "核心方法", targetBlockId: "h-keep" },
        { id: "n-orphan", label: "空壳小节", targetBlockId: "h-orphan-mid" },
      ],
    },
    blocks: [
      { id: "h-keep", type: "section-heading", title: "一、核心方法" },
      { id: "p1", type: "prose", paragraphs: [[{ text: "方法说明" }]] },
      {
        id: "sd-keep",
        type: "step-drill",
        preserveInTeach: true,
        title: "随堂微练",
        steps: [
          {
            id: "s1",
            prompt: "同比与环比怎么区分？",
            options: [
              { key: "A", text: "同比看上年同期，环比看上期" },
              { key: "B", text: "都看上年同期" },
            ],
            answer: "A",
            explanation: [[{ text: "正确区分。" }]],
          },
        ],
      },
      { id: "h-orphan-mid", type: "section-heading", title: "二、空壳示例标题" },
      { id: "h-orphan-end", type: "section-heading", title: "三、只有隐藏CTA" },
      {
        id: "cta-next",
        type: "cta-panel",
        title: "下一讲",
        content: [[{ text: "去下一讲" }]],
        actions: [{ label: "下一讲", targetPageId: "zlx-c1-p2" }],
      },
      makeChoice("q-a", "例1", "某市 2024 年产值为 14286 亿元。", "A", "2024 联考"),
      makeChoice("q-b", "例2", "另一省 2024 年零售额为 21543 亿元。", "B", "2024 国考"),
      {
        id: "ci-cross",
        type: "calc-input",
        prompt: "计算精确和：14286 + 21543",
        answerValue: 35829,
        tolerance: 1,
        explanation: [[{ text: "两数来自不同题干，不应被判重。" }]],
      },
    ],
  };

  const ir = compileLessonIR(
    {
      page,
      order: 1,
      chapterTitle: "第一章",
      groupTitle: null,
      keypoints: [],
    },
    {
      courseKey: "ziliaofenxi",
      allCourseStems: ["某市 2024 年产值为 14286 亿元。", "另一省 2024 年零售额为 21543 亿元。"],
    },
  );

  // step-drill 保留进 teachBlocks
  assert.equal(ir.cleaning.removedStepDrill, 0);
  assert.equal(
    ir.teachBlocks.some((b) => b.type === "interactive-drill" && b.drillKind === "step-drill" && b.id === "sd-keep"),
    true,
  );

  // calc-input 不因跨题数字碰撞被误杀
  assert.equal(ir.cleaning.removedDuplicateCalcInput, 0);
  assert.equal(ir.cleaning.convertedCalcInput, 1);

  // 空壳标题被剔除，且 sectionNav 同步去掉悬空锚点
  assert.equal(ir.teachBlocks.some((b) => b.id === "h-orphan-mid"), false);
  assert.equal(ir.teachBlocks.some((b) => b.id === "h-orphan-end"), false);
  assert.equal(ir.sectionNav?.some((n) => n.targetBlockId === "h-orphan-mid"), false);

  // choice 与 numeric-estimate 分组隔离，且「速算热身」排在「真题与精编实战」之前
  // ziliaofenxi 开启母题去重：被自动合成为 worked-example 的 q-a 从盲测题池移出，q-b 留作盲测
  assert.equal(ir.cleaning.removedWorkedExampleDuplicates, 1);
  assert.equal(ir.practiceGroups.length, 2);
  assert.deepEqual(ir.practiceGroups[0]?.questionIds, ["ci-cross"]);
  assert.deepEqual(ir.practiceGroups[1]?.questionIds, ["q-b"]);
});

test("compileLessonIR: ziliaofenxi 显式 worked-example 与盲测题严格零交集，其他课程保持原行为", () => {
  const mkPage = (id: string): RawPage => ({
    id,
    nodeId: "n1",
    title: "防剧透测试",
    blocks: [
      { id: "h1", type: "section-heading", title: "一、方法" },
      {
        id: "we1",
        type: "worked-example",
        title: "母题精讲",
        sourceQuestionId: "q1",
        teachingFocus: "核心公式",
        steps: [
          { title: "第一步", content: [[{ text: "识别题型。" }]] },
          { title: "第二步", content: [[{ text: "代入计算。" }]] },
        ],
        takeaway: "先判再算",
      },
      makeChoice("q1", "母题", "2024 年产值 1200 亿元，增 20%。", "A", "2024 联考"),
      makeChoice("q2", "盲测1", "2024 年产值 2400 亿元，增 15%。", "B", "2024 国考"),
    ],
  });

  const zlxIr = compileLessonIR(
    { page: mkPage("zlx-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "ziliaofenxi", allCourseStems: [] },
  );
  assert.equal(zlxIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    zlxIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );
  const we = zlxIr.teachBlocks.find((b) => b.type === "worked-example");
  assert.ok(we && we.type === "worked-example");
  assert.equal(we.question.id, "q1");

  const txIr = compileLessonIR(
    { page: mkPage("tx-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "tuxing", allCourseStems: [] },
  );
  assert.equal(txIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    txIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );

  const yyIr = compileLessonIR(
    { page: mkPage("yy-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "yanyu", allCourseStems: [] },
  );
  assert.equal(yyIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    yyIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );

  const slIr = compileLessonIR(
    { page: mkPage("sl-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "shuliang", allCourseStems: [] },
  );
  assert.equal(slIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    slIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );

  const ktIr = compileLessonIR(
    { page: mkPage("kt-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "ketui", allCourseStems: [] },
  );
  assert.equal(ktIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    ktIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );

  const stIr = compileLessonIR(
    { page: mkPage("st-dedup-demo"), order: 1, chapterTitle: "一", groupTitle: null, keypoints: [] },
    { courseKey: "shutui", allCourseStems: [] },
  );
  assert.equal(stIr.cleaning.removedWorkedExampleDuplicates, 1);
  assert.deepEqual(
    stIr.practiceQuestions.map((q) => q.id),
    ["q2"],
  );
});

test("loadTuxingOptionNotes: 全量 161 题零占位词、零 2奇点=2笔 矛盾、零分组注错组", () => {
  const notes = loadTuxingOptionNotes(DASHBOARD_ROOT);
  const srcDir = path.join(DASHBOARD_ROOT, "content", "tuxing", "src");
  const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".json"));
  const plain = (v: unknown): string => {
    if (!v) return "";
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return v.map(plain).join("");
    if (typeof v === "object" && "text" in v && typeof (v as { text: unknown }).text === "string") {
      return (v as { text: string }).text;
    }
    return "";
  };

  for (const f of files) {
    const page = JSON.parse(fs.readFileSync(path.join(srcDir, f), "utf8")) as {
      blocks?: Array<{
        id?: string;
        type?: string;
        answer?: string;
        options?: Array<{ key: string; text?: unknown }>;
        analysis?: unknown[];
      }>;
    };
    for (const b of page.blocks ?? []) {
      if (b.type !== "example-reveal" || !b.id) continue;
      const optMap = notes[b.id];
      if (!optMap) continue;
      const opts = b.options ?? [];
      const isGrouping =
        opts.length === 4 &&
        opts.every((o) => /[①②③④⑤⑥]{3}[，,][①②③④⑤⑥]{3}/u.test(plain(o.text)));
      const analysisText = (b.analysis ?? []).map(plain).join("\n");
      for (const o of opts) {
        const optEntry: { note: string; tone: string } | undefined = optMap[o.key];
        if (!optEntry) continue;
        assert.equal(/待复核|暂缺|TODO/u.test(optEntry.note), false, `${b.id}.${o.key} 含占位词`);
        assert.equal(
          o.key === b.answer ? optEntry.tone === "positive" : optEntry.tone !== "positive",
          true,
          `${b.id}.${o.key} tone 与 answer 不一致`,
        );
        assert.equal(
          /有2奇点/.test(optEntry.note) && /[2两]笔/.test(analysisText),
          false,
          `${b.id}.${o.key} 存在 2 奇点=2 笔公式矛盾`,
        );
        if (isGrouping && o.key !== b.answer) {
          const m: RegExpMatchArray | null = plain(o.text).match(/([①②③④⑤⑥]{3})[，,]([①②③④⑤⑥]{3})/u);
          const nm: RegExpMatchArray | null = optEntry.note.match(
            /([①②③④⑤⑥]+).{0,20}[与和]([①②③④⑤⑥]+).{0,20}(?:混组|同组|不能同组|归为一|放一组)/u,
          );
          if (m && nm) {
            const g1: string = m[1] ?? "";
            const g2: string = m[2] ?? "";
            const left: string[] = Array.from(nm[1] ?? "");
            const right: string[] = Array.from(nm[2] ?? "");
            const inG1: boolean =
              left.every((c: string) => g1.includes(c)) &&
              right.some((c: string) => g1.includes(c));
            const inG2: boolean =
              left.every((c: string) => g2.includes(c)) &&
              right.some((c: string) => g2.includes(c));
            assert.equal(
              inG1 || inG2,
              true,
              `${b.id}.${o.key}(${plain(o.text)}) 分组注错组: ${optEntry.note}`,
            );
          }
        }
      }
    }
  }
});

test("compileLessonIR: panduan/shuliang/ketui/shutui 启用母题去重且 triggerCard 截断不留未闭合左括号", () => {
  assert.equal(DEDUPE_WORKED_EXAMPLE_COURSES.has("panduan"), true);
  assert.equal(DEDUPE_WORKED_EXAMPLE_COURSES.has("shuliang"), true);
  assert.equal(DEDUPE_WORKED_EXAMPLE_COURSES.has("ketui"), true);
  assert.equal(DEDUPE_WORKED_EXAMPLE_COURSES.has("shutui"), true);

  const page: RawPage = {
    id: "pd-trunc-check",
    nodeId: "n1",
    title: "截断检查",
    blocks: [
      {
        id: "kp-1",
        type: "key-point",
        title: "核心要点",
        points: [
          {
            label: "条件",
            content: [
              {
                text: "若有后勤，必成 [后勤 法务] 2 连块 ⇒ 第 1 天前无第 0 天，第 6 天后无第 7 天，且 2、4 非法务 ⇒ 一步锁定：后勤 ∈ {2, 4, 5}（绝不能在 1、3、6）。",
              },
            ],
          },
        ],
      },
    ],
  };

  const ir = compileLessonIR(
    {
      page,
      order: 1,
      chapterTitle: "第 6 篇",
      groupTitle: null,
      keypoints: [],
    },
    { courseKey: "panduan", allCourseStems: [] },
  );

  const sig = ir.triggerCard?.signals[0] ?? "";
  assert.equal(/（[^）]*$/u.test(sig), false, `不应残留未闭合左括号: ${sig}`);
  assert.equal(/\([^)]*$/u.test(sig), false, `不应残留未闭合英文左括号: ${sig}`);
});
