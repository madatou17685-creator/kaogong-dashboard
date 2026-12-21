import { pickMethodDiffBlock, pickReferenceBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 01 · 小题底层硬功（01–02）
 */
export const P1_FOUNDATION_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-01-audit-reading",
    order: 1,
    code: "01",
    trackId: "foundation",
    title: "审题定界与材料精准找点",
    shortTitle: "审题定界与找点",
    subtitle: "动词锁题型 · 25格估句数 · 8类信号词与总分并列精准留点砍噪",
    durationMin: 12,
    mantra: "先拆题干四边界再进材料：总分留总不留分，并列全留不漏项，问成效狠砍过程。",
    actionStrip: {
      principle: "申论小题是按题干指令提取材料硬事实——先划清范围、对象与字数，再顺着信号词留点砍噪。",
      steps: [
        "① 圈范围+动词+对象+字数",
        "② 按 25 格/行预判采分句数",
        "③ 扫首尾/转折/结论信号词",
        "④ 留采分句、砍过程与举例",
      ],
      redLine: "把“筹备过程/具体做法”抄进只问“成效”的题里，或跨材料范围抄无关段落。",
    },
    workedExamples: [
      {
        questionKey: "guangdong-shishi-2025/q1",
        kind: "small",
        label: "例 1 · 问做法（200字 · 广东）",
        provinceHint: "guangdong",
        focusNote:
          "看如何把 200 字折算成 8 行 4–5 句，在企业科创故事里只抓主体动作、砍掉背景与细碎数据。",
      },
      {
        questionKey: "jiangsu-a-2025/q1",
        kind: "small",
        label: "例 2 · 问成效防串台（250字 · 江苏）",
        provinceHint: "jiangsu-a",
        focusNote:
          "重点对照：题干只问“显著成效”，看名师如何从长篇文旅报道中狠砍筹备做法、只留客观结果与变化。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m01-table", "附表 1 · 题干四要素与作答要求速判"),
      pickReferenceBlock("m02-table", "附表 2 · 8 类高频出分信号词速查"),
      pickReferenceBlock("m02-compare", "附表 3 · 总分 vs 并列段落取舍法则"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2022/q1",
      kind: "small",
      focusNote:
        "换题实战「2022 江苏 A Q1 · 新职业的积极作用」：先审题锁死“积极作用”+“一段话”，再在纯白原文上亲手划出全部采分点并压进 250 格。",
      writeTaskTitle: "在 25 格纸亲手写出 2022 江苏 A Q1 完整答案",
      writeTaskPrompt:
        "严格遵循本题「一段话」要求，保留你划出的积极作用硬核词、砍掉职业故事与做法过程，控制在 250 字内。",
      writeTargetChars: 250,
      minPassChars: 100,
      writePlaceholder: "（直奔核心积极作用，一段话用分号串联，不加空帽与序号……）",
    },
    practiceKeys: ["zhejiang-a-2021/q1", "guangdong-shishi-2024/q1"],
    linkedArsenalIds: ["phrase-conv-sm-01", "phrase-conv-gov-04", "compress-cmp-01"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["audit-drift", "material-miss", "process-as-result"],
    sourceNote: "整合审题四要素、行数句数预判与信号词逻辑阅读，双省真题逐刀演示。",
  },
  {
    slug: "sl-02-refine-compress",
    order: 2,
    code: "02",
    trackId: "foundation",
    title: "规范词转化、归并分类与四刀压字",
    shortTitle: "规范转化与四刀压字",
    subtitle: "大白话变采分规范词 · 就近合并前置提炼 · 四刀法把水分挤干塞进 25 格",
    durationMin: 11,
    mantra: "就近合并最稳妥，前置词先抄首尾次择原词；四刀砍空帽、删过程、去虚词、用分号。",
    actionStrip: {
      principle: "找全要点只拿 60% 分数，把口语转成规范动宾词、合理合并归类并严丝合缝控格，才能冲 80%+。",
      steps: [
        "① 同段/邻段就近合并",
        "② 首尾原词前置提炼",
        "③ 口语压缩为动宾规范词",
        "④ 四刀挤干水分控红线",
      ],
      redLine: "开头写“根据材料取得了以下成效：”空帽白废 15 格，或跨全篇乱套万能框架拆散原意。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2023/q1",
        kind: "small",
        label: "例 1 · 四刀压字示范（250字 · 江苏）",
        provinceHint: "jiangsu-a",
        focusNote:
          "看如何砍掉“六尺巷”古今故事细节与水词，把多地传统文化赋能社会治理的散点归并压进 250 格。",
        embeddedDiff: pickMethodDiffBlock(
          "m04-diff",
          "红笔四刀压字对照：如何净挤 50+ 字水分而不丢 1 个采分点",
        ),
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m03-compare", "附表 1 · 口语冗长 vs 高分规范词转化对照"),
      pickReferenceBlock("m04-compare", "附表 2 · 何时就近合并 vs 何时跨段重分类"),
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2025/q1",
      kind: "small",
      focusNote:
        "换题实战「2025 广东县镇 Q1 · A 县做好荔枝“土特产”文章的主要做法」：在极窄 200 字格子内，亲手把鲜活农产产销故事压成高密度前置提炼清单。",
      writeTaskTitle: "在 25 格纸亲手完成 2025 广东县镇 Q1 200 字极限压字",
      writeTaskPrompt:
        "不写空总括句，用「4–8 字前置规范词 + 材料硬做法」把保鲜科技、精深加工、品牌营销与联农带农全部塞进 200 格内。",
      writeTargetChars: 200,
      minPassChars: 90,
      writePlaceholder: "1. 前置规范词：具体做法……\n2. ……",
    },
    practiceKeys: ["guangdong-xianzhen-2024/q1", "guangdong-shishi-2026/q1"],
    linkedArsenalIds: [
      "compress-cmp-01",
      "compress-cmp-03",
      "phrase-conv-gd-11",
      "phrase-conv-ind-02",
    ],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["grouping-weak", "word-overflow"],
    sourceNote: "整合口语规范转化、就近合并前置提炼与四刀压字实操。",
  },
];
