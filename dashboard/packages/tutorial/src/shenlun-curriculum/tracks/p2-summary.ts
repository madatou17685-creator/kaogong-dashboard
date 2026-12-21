import { pickMethodDiffBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 02 · 归纳概括题（03–04）
 */
export const P2_SUMMARY_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-03-summary-single",
    order: 3,
    code: "03",
    trackId: "summary",
    title: "单一要素概括（做法 / 问题 / 原因 / 成效 / 体现）",
    shortTitle: "单一要素概括",
    subtitle: "问啥答啥绝不串台 · 零空帽直列核心维度 · 严守每条 ≤45 字高密节奏",
    durationMin: 10,
    mantra: "归纳概括不戴空帽，单要素题只留所问那一栏；问做法抓动作，问成效抓变化。",
    actionStrip: {
      principle: "单一要素概括拼的是「精准筛选 + 极致保原词」：零开场白直奔要点，一条一事、每条不超 2 行。",
      steps: [
        "① 锁死单一要素（做法/成效/体现）",
        "② 按产业链或流程顺段划点",
        "③ 剔除串台要素与举例细节",
        "④ 前置四字维度 + 原词直列",
      ],
      redLine: "把“做法举措”错抄成“成效”，或单条冗长超过 50 字掺进大量举例数字。",
    },
    workedExamples: [
      {
        questionKey: "guangdong-shishi-2026/q1",
        kind: "small",
        label: "例 1 · 问体现（200字 · 广东）",
        provinceHint: "guangdong",
        focusNote:
          "看如何沿能源、制造、设计、供应链全链条抽取“绿色工厂”之“绿”，8 行格子塞满全部硬特征。",
      },
    ],
    referenceBlocks: [
      {
        id: "sl03-element-guard",
        type: "compare",
        title: "附表 · 防串台速查：问「成效」时如何剔除「做法」水分",
        leftTitle: "失分写法（做法充成效）",
        rightTitle: "高分精准写法（结果摆主位）",
        leftTone: "negative",
        rightTone: "positive",
        pairs: [
          {
            label: "文旅成效",
            left: "引入非遗手作、国潮茶饮并开发沉浸式夜游，商户都很开心。",
            right: "消费增收显著：夜间客流大幅增长，带动周边餐饮住宿营收翻番。",
            why: "引入业态是做法，客流增长与营收翻番才是成效。",
          },
          {
            label: "生态治理",
            left: "村里关停了十几家小石矿，覆土种树并引山泉水建湿地公园。",
            right: "生态美与百姓富双赢：矿山生态修复，文旅分红带动村集体增收三倍。",
            why: "关停和种树是做法；问成效必须突出生态修复与集体增收。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2021/q1",
      kind: "small",
      focusNote:
        "换题实战「2021 浙江 A Q1 · 浙江产业创新服务综合体建设的主要做法」：亲手从多地案例材料里筛选有效做法，过滤成效背景并在 250 字内分条成稿。",
      writeTaskTitle: "在 25 格纸亲手写出 2021 浙江 A Q1 主要做法",
      writeTaskPrompt:
        "零空帽直奔要点，将综合体建设的主要做法按逻辑归并成 5–6 条（前置核心词 + 精准动宾原词），控制在 250 字内。",
      writeTargetChars: 250,
      minPassChars: 110,
      writePlaceholder: "1. 前置词：具体做法……\n2. ……",
    },
    practiceKeys: [
      "guangdong-shishi-2025/q1",
      "guangdong-xianzhen-2025/q1",
      "guangdong-shishi-2024/q1",
    ],
    linkedArsenalIds: ["phrase-conv-gd-06", "phrase-conv-ind-01", "compress-cmp-05"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["process-as-result", "material-miss"],
    sourceNote: "2026 广东真题全步示范 + 2021 浙江真题亲手自由划线带练。",
  },
  {
    slug: "sl-04-summary-compound",
    order: 4,
    code: "04",
    trackId: "summary",
    title: "复合要素与「一段话」高密概括",
    shortTitle: "复合要素与一段话",
    subtitle: "方式+成效 / 现象+收获成对闭环 · 去序号不换行 · 分号串联见骨",
    durationMin: 10,
    mantra: "双要素必须成对闭环不拆散；一段话去序号不换行，靠「前置短语 + 分号」见骨。",
    actionStrip: {
      principle: "遇到「A 与相应 B」叠合「用一段话」，必须成对闭合、全文只留 1 个自然段，用分号切出层次。",
      steps: [
        "① 识别双要素配对关系",
        "② 确认「一段话」零换行禁序号",
        "③ 逐段成对提取 A→B 闭环",
        "④ 4–6 字定类短语 + 分号串联",
      ],
      redLine: "在“一段话”题里分成 1.2.3. 四段，或前半段堆方式、后半段堆成效把对应关系拆散。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2026/q1",
        kind: "small",
        label: "例 1 · 方式+成效一段话（300字 · 江苏）",
        provinceHint: "jiangsu-a",
        focusNote:
          "看如何把多个中国品牌的“讲好故事创新方式”与“相应成效”成对绑定，去序号无缝串联成高密度一段话。",
        embeddedDiff: pickMethodDiffBlock(
          "m05-diff",
          "红笔压字实演：250 字「一段话」如何挤掉 50 字水分",
        ),
      },
    ],
    referenceBlocks: [
      {
        id: "sl04-format-compare",
        type: "table",
        title: "附表 · 江苏「一段话」vs 浙粤分条概括版式差异",
        columns: ["维度", "一段话高密概括（江苏高频）", "常规分条概括（浙粤高频）"],
        rows: [
          ["段落与序号", "全文仅 1 个自然段，不换行、不写 1.2.3.", "每条独立成行或紧凑分条，可用 1.2.3. 编号"],
          ["层次锚点", "「4–6字定类短语 + 细节 + 分号（；）」串联", "「前置提炼词：具体原词内容。」逐条清晰"],
          ["双要素组织", "每句内部完成「方式→成效 / 现象→收获」闭环", "按两大问分块或逐条成对闭环"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2024/q1",
      kind: "small",
      focusNote:
        "换题实战「2024 江苏 A Q1 · 阅读活动的新现象与群体收获」：在纯白原文上找出每一组“阅读新现象→群体收获”，严格不换行写进 250 字一段话。",
      writeTaskTitle: "在 25 格纸亲手写出 2024 江苏 A Q1「一段话」成稿",
      writeTaskPrompt:
        "严禁回车分段与数字序号！用分号串联各场景「阅读新现象 → 对应群体收获」双闭环，严控 250 格内。",
      writeTargetChars: 250,
      minPassChars: 110,
      writePlaceholder: "（仅写一个自然段，用分号隔开各阅读新现象及对应群体收获……）",
    },
    practiceKeys: [
      "jiangsu-a-2023/q1",
      "jiangsu-a-2022/q1",
      "guangdong-xianzhen-2026/q1",
    ],
    linkedArsenalIds: ["compress-cmp-05", "phrase-conv-sm-01", "phrase-conv-sm-15"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ["jiangsu-a"],
    errorCauses: ["word-overflow", "grouping-weak", "process-as-result"],
    sourceNote: "江苏复合要素一段话示范 + 2024 江苏 A Q1 官方真卷自由划线带练。",
  },
];
