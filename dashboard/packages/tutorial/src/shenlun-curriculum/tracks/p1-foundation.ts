import { pickReferenceBlock } from "../helpers.ts";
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
        label: "例 1 · 单材料问做法（200字）",
        provinceHint: "guangdong",
        focusNote:
          "看如何把 200 字折算成 8 行 4–5 句，在企业科创故事里只抓主体动作、砍掉背景与细碎数据。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m01-table", "附表 1 · 题干四要素与作答要求速判"),
      pickReferenceBlock("m02-table", "附表 2 · 8 类高频出分信号词速查"),
      pickReferenceBlock("m02-compare", "附表 3 · 总分 vs 并列段落取舍法则"),
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2025/q1",
      kind: "small",
      focusNote:
        "入门新题「2025 广东县镇 Q1 · A 县做好荔枝“土特产”文章的主要做法」：单篇给定资料、常规分条作答，先审题锁死“主要做法”，再在纯白原文上划出全部举措并压进 200 格。",
      writeTaskTitle: "在 25 格纸亲手写出 2025 广东县镇 Q1 完整答案",
      writeTaskPrompt:
        "零空帽直奔要点，分条写出品种改良、数字种植、保鲜技术、精深加工与农旅融合等硬做法，砍掉故事铺垫，严控 200 格内。",
      writeTargetChars: 200,
      minPassChars: 90,
      writePlaceholder: "1. 前置规范词：具体做法……\n2. ……",
    },
    practiceKeys: ["guangdong-xianzhen-2026/q1"],
    linkedArsenalIds: ["phrase-conv-sm-01", "phrase-conv-gov-04", "compress-cmp-01"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["audit-drift", "material-miss", "process-as-result"],
    sourceNote: "整合审题四要素、行数句数预判与信号词逻辑阅读；第 1 讲采用单材料常规分条题平滑起步。",
  },
  {
    slug: "sl-02-refine-compress",
    order: 2,
    code: "02",
    trackId: "foundation",
    title: "规范词转化、归并分类与四刀压字",
    shortTitle: "规范转化与四刀压字",
    subtitle: "大白话变采分规范词 · 就近合并前置提炼 · 四刀法+25格换行换算控红线",
    durationMin: 11,
    mantra: "就近合并最稳妥，前置词先抄首尾次择原词；四刀砍空帽、删过程、去虚词、算清换行吃格。",
    actionStrip: {
      principle: "找全要点只拿 60% 分数，把口语转成规范动宾词、合理合并归类并严丝合缝控 25 格物理红线，才能冲 80%+。",
      steps: [
        "① 同段/邻段就近合并",
        "② 首尾原词前置提炼",
        "③ 口语压缩为动宾规范词",
        "④ 四刀挤水 + 核算换行吃格",
      ],
      redLine: "开头写“根据材料如下：”空帽白废 15 格，或忽略分条换行吃掉尾行空格导致纯字数 190 却占 240+ 格爆线。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2020/q3",
        kind: "small",
        label: "例 1 · 归并分类与四刀压字示范（350字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "看如何把 7 段 1700 字社区治理故事按「内涵—传统—新一代—结语」归并提炼，并动四刀删掉对话流水账稳控 350 格。",
        embeddedDiff: {
          id: "sl02-diff-jiangsu-2020-q3",
          questionKey: "jiangsu-a-2020/q3",
          type: "draft-diff",
          title: "红笔四刀压字对照：如何把「人物故事流水账」净压 90+ 字塞进 350 格",
          subtitle: "严格对应本讲例题（2020 江苏 A Q3 · “小巷总理”在基层展览提纲），示范删细节、留机制、前置分类。",
          wordLimitNote: "题目要求：篇幅 350 字左右（提纲重层次与硬核机制词）",
          beforeLabel: "常见超限初稿（逐段抄黄大妈顺口溜、小高 30 人拆违对话，局部已超 220 字）",
          afterLabel: "四刀压缩稿（前置单元词 + 动宾硬机制，同段信息净压至 125 字且 0 漏点）",
          beforeText:
            "78岁的黄大妈嗓门大走路快，2002年朱镕基同志来S市考察时，她用一套又一套顺口溜讲了自己通过走家串户集思广益研究出来的下岗职工再就业土办法。80后小高当了10年书记，只要拿出手机就是一呼百应的网红，他在网上设立了民生议事厅，议出了退休老干部带队巡逻的方案，还建了党员代办中心帮老人办证、交水电费甚至理发修鞋；他还建了25个网格微信群和小程序推送暴雨预警，建30多人的群两个月拆了违章小卖部，老板还成了朋友。",
          afterText:
            "一、传统风采：黄大妈走家串户、集思广益，以“土办法”为群众办实事。二、新一代实践：小高依托网络创新治理，设网上“民生议事厅”议出巡逻防控队与“党员代办中心”便民服务；推“一网一格多功能”建网格微信群、开发小程序实时推送预警，多方线上协商高效化解拆违等治理难题。",
          cuts: [
            {
              step: "刀 1：砍人物外貌与叙事修饰",
              detail: "删掉“78岁嗓门大走路快”“80后当了10年网红”等零采分描写，直接亮出「黄大妈」「小高」核心主体。",
            },
            {
              step: "刀 2：合并细碎举例为规范动宾词",
              detail: "把“帮老人办老年证、交水电费、理发修鞋”压成「便民服务」；把“建30多人的群、老板成朋友”压成「多方线上协商高效化解拆违难题」。",
            },
            {
              step: "刀 3：前置分类词 + 紧缩换行省格",
              detail: "每多回车换行 1 次平均白吃 10–15 个尾行空格；用「一、传统风采」「二、新一代实践」紧贴正文不空行，把 25 格留给实分关键词。",
            },
          ],
        },
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m03-compare", "附表 1 · 口语冗长 vs 高分规范词转化对照"),
      pickReferenceBlock("m04-compare", "附表 2 · 何时就近合并 vs 何时跨段重分类"),
      {
        id: "sl02-grid-newline-rule",
        type: "table",
        title: "附表 3 · 25 格物理换行吃格换算（防纯字数达标却爆格）",
        columns: ["作答方式", "纯字数", "实占 25 格数", "控格建议"],
        rows: [
          ["分 5 条各独立换行（每条 38 字）", "190 字", "约 250 格（爆 200 格红线！）", "每条换行平均吃掉 12 格尾空，5 条白耗 60 格"],
          ["分 5 条控在每条 34 字以内", "170 字", "约 200 格（刚好卡线）", "200 字分条题纯字数应控在 165–175 字，或改 4 条"],
          ["合并为一段话用分号串联", "192 字", "194 格（几乎零浪费）", "题干允许连写或要求「一段话」时，分号最省格"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2026/q1",
      kind: "small",
      drillMode: "compression",
      focusNote:
        "四刀压字专项「2026 广东省市 Q1 · “绿色工厂”的“绿”体现在哪些方面」：先在原文找全 5 维硬事实，再把内置的 268 字超限流水账初稿动四刀压进 200 格（物理格 ≤200）！",
      writeTaskTitle: "四刀压字实操：把超限初稿压进 200 格内（零漏点）",
      writeTaskPrompt:
        "可点击载入下方 268 字超限流水账原稿直接删改，或结合划线独立重写：砍空帽、删人物对话与多余换行，把绿色环境、能源、产品、办公与供应链 5 维全塞进 200 物理格内。",
      writeTargetChars: 200,
      minPassChars: 95,
      writePlaceholder: "1.绿色环境：……\n2.绿色能源：……（注意 25 格物理占格 ≤200）",
      flawedDraftLabel: "超限流水账初稿（268 实字 / 约 318 物理格 · 严重超 200 格红线，点击载入动四刀压缩）",
      flawedDraftForRevision:
        "根据材料3，H电子作为D县的智能耳机生产企业，其绿色工厂的“绿”主要体现在以下几个方面：\n1.厂区环境方面，董事长陈先生从小认为房前屋后要多种树，所以工厂种了5000多株乡土阔叶树并搭配灌木花草和垂直绿墙，利用光合作用吸收二氧化碳，园区比外面凉快好多。\n2.能源方面，生产大楼屋顶排满了光伏板，年均发电91万千瓦时，满足自用还能把多余绿电送进电网。\n3.产品方面，研发工程师介绍第三代耳机开发了纳米涂层替代喷胶，方便拆解维修与配件循环利用，单只耳机还减重了2克，佩戴舒适又节能减碳。\n4.办公管理方面，不提供一次性纸杯和其他一次性用品，全流程网上无纸化办公，一年省几百万张A4纸。\n5.供应链方面，要求数百家供应商提供环保数据保证原料绿色低碳，鼓励回收利用包材和线圈。",
    },
    practiceKeys: ["guangdong-xianzhen-2024/q1"],
    linkedArsenalIds: [
      "compress-cmp-01",
      "compress-cmp-03",
      "phrase-conv-gd-11",
      "phrase-conv-ind-02",
    ],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["grouping-weak", "word-overflow"],
    sourceNote: "整合口语规范转化、就近合并前置提炼、四刀压字与 25 格物理换行换算实操。",
  },
];
