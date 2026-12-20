import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_EXAMS = ["guokao", "jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 07 · 整卷配速与考场闭环（22–23）
 */
export const P7_EXAM_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-22-exam-pacing",
    order: 22,
    code: "22",
    trackId: "exam",
    title: "四考区考情差异与 150/180 分钟黄金配速",
    shortTitle: "四考区考情与配速",
    subtitle: "国考 / 江苏 A / 浙江 A / 广东（省市·县镇）卷面权重、地方红线与分钟级时间切分",
    durationMin: 9,
    mantra: "小题守时保要点，大作文稳留 60–75 分钟；先看懂本省地方特色开关，绝不因惯性失分。",
    triggerCard: {
      summary:
        "多考区联考备考最怕“一套惯性打天下”：底层方法相通，但江苏、浙江、广东、国考的题量、大作文权重与地方特色开关截然不同，考前必须把时间表刻进肌肉记忆。",
      signals: [
        "江苏 A（150 分钟 / 4 题）：Q1–Q3 小题每题死守 25 分钟，Q4 大作文稳留 60 分钟；警惕「一段话」与「双对象对比」（注：江苏官卷不公布单题分值，20+20+20+40 为机构主流估算）。",
        "浙江 A（150 分钟 / 3 题）：Q1 25 分钟、Q2（600 字短评）40–45 分钟、Q3（50 分大作文）稳留 70 分钟。",
        "广东（150 分钟 / 3 题）：2024 年起官方称《申论一》（省市）/《申论二》（县镇），Q1（≤200 字）25 分钟、Q2（≤300 字）35 分钟、Q3（50 分大作文）稳留 75 分钟；行政执法/公安专业合卷考小申论不含大作文。",
        "国考（180 分钟 / 5 题，通用方法参照）：前 4 道小题合计 110 分钟，第 5 题大作文稳留 65 分钟，最后 5 分钟核查格数与格式。",
      ],
      redLines: [
        "前两道小题反复雕琢拖到 90 分钟以上，导致 50 分大作文只剩 45 分钟写不完 1000 字——直接崩盘！",
        "把平时练江苏/国考的习惯照搬到广东 Q2 局部汇报里，白写 60 字称谓落款挤掉采分点。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m14-table-diff", "一、江苏 A vs 浙江 A 考情全景对比"),
      pickMethodBlock("m14-table-pace", "二、江浙 150 分钟黄金配速表"),
      pickMethodBlock("m15-table-track", "三、广东省考《申论一/二》（省市 / 县镇）全景对比"),
      pickMethodBlock("m15-table-pace", "四、广东省考 150 分钟黄金配速表"),
      pickMethodBlock("m15-essay-rules", "五、广东大作文抓手：省市政论策论 vs 县镇实干策论"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2025/q1",
      kind: "small",
      focusNote:
        "带练 2025 浙江 A Q1「以旧换新献策约稿」：体验考场 Q1 守时 25 分钟快速审题→抓点→分条落笔的精准控时手感。",
      writeTaskTitle: "第 4 步控时演练：在目标字数内高效写完 2025 浙江 A Q1",
      writeTaskPrompt:
        "模拟考场 Q1 节奏，不纠结过度辞藻，看着前 3 步拆出的献策归并骨架快速写出条理清晰、抓手落地的完整成稿。",
      writeTargetChars: 350,
      writePlaceholder: "（按考场 Q1 控时节奏直入核心献策要点……）",
    },
    practiceKeys: [
      "guangdong-shishi-2026/q1",
      "jiangsu-a-2026/q1",
      "zhejiang-a-2026/q1",
    ],
    practiceCta: {
      label: "前往整卷模考（150 / 180 分钟全真计时）",
      href: "/shenlun/practice?view=papers",
      note: "模考期间自动锁定辅助条与武器库，交卷统一解锁 10 秒快评与红笔二稿。",
    },
    linkedArsenalIds: ["bl-m-02", "yd-t-01"],
    cheatsheetTabId: "exam-pace",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["word-overflow", "format-defect"],
    sourceNote: "融合国考、江苏 A、浙江 A 与广东双卷考情权重、配速与 2025 浙江 A Q1 控时带练。",
  },
  {
    slug: "sl-23-revision-loop",
    order: 23,
    code: "23",
    trackId: "exam",
    title: "10 秒快评、AI 精批回填与红笔二稿提分法",
    shortTitle: "快评与红笔二稿闭环",
    subtitle: "写 10 题不如改透 1 题 · 逐点诊断标错因 · 红笔二稿逐字 Diff · 沉淀个人母版",
    durationMin: 8,
    mantra: "限时写一稿，10 秒标漏点，红笔改二稿，好句入武器库——改透 1 道旧题胜刷 10 道新题。",
    triggerCard: {
      summary:
        "申论提分最慢的方式是“写完对一眼参考答案就扔掉”，最快的方式是「一稿限时写 → 10 秒逐点快评标错因 → 必要时回填外部 AI 精批 → 红笔改透二稿看 Diff」，把每一次丢分真正修补掉。",
      signals: [
        "动作 ① 限时一稿：在双栏工作台严格计时写完，暴露真实的找点盲区与超字毛病。",
        "动作 ② 10 秒快评：交卷趁记忆最鲜活，逐条勾选「命中 / 偏差 / 漏点」并打上错因标签。",
        "动作 ③ 外部 AI 精批回填：一键复制含本省考情与参考依据的精批 Prompt，粘贴回填与逐点清单对照。",
        "动作 ④ 红笔二稿 + Diff：针对漏点与水词重写二稿，用逐字 Diff 确认删掉了哪些废话、补进了哪些原词。",
      ],
      redLines: [
        "只看不改：看完参考答案心里说“哦我懂了”就跳下一题，下次考场照样漏同样的点。",
        "二稿直接照抄参考答案：真正的二稿是在自己一稿基础上「删虚词、调逻辑、补漏点」。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m14-steps", "一、申论高分提分四步闭环作业流"),
      {
        id: "sl23-revision-rules",
        type: "rule-cards",
        title: "二、小题二稿 vs 大作文二稿：重点改什么？",
        columns: 2,
        items: [
          {
            label: "小题二稿重点",
            title: "删水词 + 换原词 + 补漏点",
            detail: "红笔划掉「随着/大力/故事细节」，把 10 秒快评标红的 1–2 个漏点原词严丝合缝塞回限字格内。",
          },
          {
            label: "大作文二稿重点",
            title: "校标题 + 齐分论点 + 压例补理",
            detail: "重点检查标题与总论点是否完全吻合、3 条分论点是否同一维度排比、主体段例子是否压到 3 行内并补足深度分析。",
          },
        ],
      },
      {
        id: "sl23-error-table",
        type: "table",
        title: "三、12 类小题与大作文错因精准对症回炉表",
        columns: ["复盘高频错因", "典型症状", "优先回炉课节"],
        rows: [
          ["审题偏差（通用）", "答非所问、看错材料范围、漏写「一段话」或问题问", "第 01 讲 审题四要素 / 第 07 讲 对策审题"],
          ["材料漏读（小题）", "跳过并列项、没看懂首尾总括或转折后核心句", "第 02 讲 信号词与逻辑速读"],
          ["要素混淆（小题）", "问成效却写了一堆建平台、搞活动的筹备流程", "第 04 讲 单一要素概括"],
          ["归并失序（小题）", "跨段乱分类、缺少前置提炼词、综合分析顺序颠倒", "第 03 讲 压字归并 / 第 09 讲 3W 骨架"],
          ["表达冗余/超字", "空帽废话多、抄故事细节导致装不下全部采分点", "第 03 讲 四刀压字 / 第 05 讲 一段话概括"],
          ["格式/结构缺漏", "公文缺要素、标题加书名号、免格式题硬塞头尾", "第 12 讲 格式红线 / 第 15 讲 新闻短评"],
          ["立意偏差（大作文）", "双主题漏一端、偏离题干核心关系或无明确总论点", "第 16 讲 大作文审题立意"],
          ["论证空泛（大作文）", "以例代议、口号排比堆砌、议论文写成纯对策清单", "第 19 讲 主体段深度论证 / 第 21 讲 病文诊改"],
          ["分论点交叉（大作文）", "维度重叠、层级错位、与总论点断层或段尾未回扣", "第 18 讲 分论点拆解与润色"],
          ["过度照抄材料", "大段照搬给定资料原句或流水账复述、缺少转化", "第 19 讲 压缩例证 / 第 03 讲 规范转化"],
          ["字数不足（大作文）", "正文低于下限（如 1000 字题少于 800 字）触发硬降档", "第 20 讲 五段配重与结尾收束"],
          ["文体/语境失当", "身份口吻不符、短评写成普通概括、策论/议论错位", "第 14 讲 公文语境 / 第 16 讲 文体识别"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2022/q1",
      kind: "small",
      focusNote:
        "带练 2022 江苏 A Q1 完整真卷「新职业的积极作用」：完整走一遍「写一稿 → 看实时水词/空帽体检 → 对照逐采分点清单补漏打磨精修稿」的提分闭环。",
      writeTaskTitle: "第 4 步闭环实操：写完并自检打磨 2022 江苏 A Q1 精修稿",
      writeTaskPrompt:
        "先写完初稿，对照下方实时体检提醒删掉水词与空帽，再点开参考答案逐采分点打勾复盘、顺手把漏点改回成稿里。",
      writeTargetChars: 250,
      writePlaceholder: "（写出初稿后，根据实时体检与逐点清单直接原地精修打磨……）",
    },
    practiceKeys: ["jiangsu-a-2025/q1", "guangdong-shishi-2025/q2"],
    practiceCta: {
      label: "前往「精修复盘中心」查看二稿档案与错因处方",
      href: "/shenlun/review",
      note: "把每一道写过的真题完成 10 秒快评 → 红笔二稿 → 错因归档，见证真实提分轨迹。",
    },
    linkedArsenalIds: ["bl-m-05", "yd-e-01"],
    cheatsheetTabId: "exam-pace",
    highFreqFor: ALL_EXAMS,
    errorCauses: [
      "audit-drift",
      "material-miss",
      "process-as-result",
      "grouping-weak",
      "word-overflow",
      "format-defect",
    ],
    sourceNote: "融合双栏真题工作台 10 秒快评、AI 精批回填与 2022 江苏 A Q1 完整真卷红笔精修带练。",
  },
];
