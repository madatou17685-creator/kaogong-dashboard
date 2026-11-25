import test from "node:test";
import assert from "node:assert/strict";
import { compileCourseIR, compileLessonIR } from "./compile.ts";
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

  // 题目：1 选择 + 1 独立估算
  assert.equal(ir.practiceQuestions.length, 2);
  assert.equal(ir.practiceQuestions[0]?.methodHintTitle, "例1 剧透方法标题");
  assert.equal(ir.practiceQuestions[0]?.sourceLabel, "讲义练习");
  assert.equal(ir.practiceQuestions[0]?.sourceTier, "handout-drill");
  assert.equal(ir.practiceQuestions[1]?.kind, "numeric-estimate");
  assert.equal(ir.practiceQuestions[1]?.estimateSpec?.answerValue, 575);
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
