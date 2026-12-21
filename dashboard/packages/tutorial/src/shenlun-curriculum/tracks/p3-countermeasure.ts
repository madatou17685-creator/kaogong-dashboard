import { pickReferenceBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 03 · 提出对策题（05）
 * 全流程精学：1 示范 + 1 连连看带练 + 2 纯提出对策独立实战（零公文混装、零跨讲复用）
 */
export const P3_COUNTERMEASURE_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-05-countermeasure",
    order: 5,
    code: "05",
    trackId: "countermeasure",
    title: "提出对策全流程（判问题配比 + 摘抄与围点打援）",
    shortTitle: "提出对策全流程",
    subtitle: "何时先写问题与 1:2 篇幅铁律 · 材料现成对策直抄 · 围点打援反推 + 连连看核销",
    durationMin: 13,
    mantra: "对策详细问题简，材料已给无需疑；无现成对策围点打援反推，交卷前一问一策连连看。",
    actionStrip: {
      principle: "80% 的得分对策藏在材料原话与周边细节里；先判清要不要写问题与身份权限，再按「直抄→反推→核销」落地。",
      steps: [
        "① 判开关：是否写问题+身份权限",
        "② 划痛点+材料现成专家/他地对策",
        "③ 无现成抓手时围点打援反推",
        "④ 1:2 篇幅配比 + 问题对策连连看",
      ],
      redLine: "把问题抄成半页纸（超过 45% 篇幅）、漏抄材料现成抓手，或写“加强重视/完善机制”空洞口号与越权对策。",
    },
    workedExamples: [
      {
        questionKey: "guangdong-shishi-2026/q2",
        kind: "small",
        label: "例 1 · 零碳园区问题与对策（300字）",
        provinceHint: "guangdong",
        focusNote:
          "重点看「集中写（问题:对策=1:2）」与「按板块逐条问题+对策配对」两套高分骨架，300 格零漏点核销。",
      },
    ],
    referenceBlocks: [
      {
        id: "sl05-decision-table",
        type: "table",
        title: "附表 1 · 对策题是否写问题与篇幅配比速判",
        columns: ["题干 / 要求信号", "是否写问题", "排版与篇幅配比"],
        rows: [
          ["明确写「梳理问题并提对策」或出现「有针对性」", "必写", "集中写守「问题 1 : 对策 2–3」；或按板块「问题+对策」逐条配对"],
          ["题干虚指「针对面临的诸多问题提建议」", "必写", "先 2–3 行短词集齐痛点（避写危害），再集中详写对策"],
          ["题干已给出明确问题且无「有针对性」", "不写问题", "100% 字数全写可落地对策（前置词 + 主体具体抓手）"],
        ],
      },
      pickReferenceBlock("m09-table", "附表 2 · 对策三大来源优先级（直抄 → 围点打援 → 权限内补全）"),
      pickReferenceBlock("m09-compare", "附表 3 · 空泛套话对策 vs 围点打援实策对照"),
      {
        id: "sl05-identity-table",
        type: "table",
        title: "附表 4 · 身份权限边界（防越权）",
        columns: ["作答身份", "合法可用抓手", "越权/无效红线"],
        rows: [
          ["乡镇 / 社区 / 基层专干", "入户摸排建台账、网格巡查、议事协商、宣传引导、向上争取支持", "修订法规、自行划拨省市资金、强行吊销资质"],
          ["县 / 市级职能部门", "实施细则与技术标准、联合执法抽查、搭平台、培训试点", "出台全国性法律、无限财政兜底、空喊重视"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2026/q2",
      kind: "small",
      drillMode: "countermeasure-match",
      focusNote:
        "连连看专项「2026 广东县镇 Q2 · S 市古树名木保护的问题与对策建议」：先在原文划出痛点与现成线索，在问题↔对策核销板完成逐条配对排雷后再成稿。",
      writeTaskTitle: "问题↔对策核销配对 + 300 格成稿",
      writeTaskPrompt:
        "先在配对板完成「一痛点一实招」核销（避开空洞口号与越权表述），再按「问题 1 : 对策 2」配比在 300 物理格内成稿。",
      writeTargetChars: 300,
      minPassChars: 130,
      writePlaceholder: "一、存在问题：……\n二、对策建议：\n1. ……",
    },
    practiceKeys: ["guangdong-shishi-2025/q2", "guangdong-shishi-2024/q2"],
    linkedArsenalIds: ["phrase-conv-gd-16", "phrase-conv-gd-09", "phrase-conv-gd-04"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["audit-drift", "material-miss", "word-overflow"],
    sourceNote: "聚焦对策审题篇幅铁律、围点打援与问题↔对策核销实操，2 道纯对策独立真题实战。",
  },
];
