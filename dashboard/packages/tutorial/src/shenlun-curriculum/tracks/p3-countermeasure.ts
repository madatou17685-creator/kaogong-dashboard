import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

/**
 * 篇 03 · 提出对策题（07–08）
 */
export const P3_COUNTERMEASURE_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-07-countermeasure-audit",
    order: 7,
    code: "07",
    trackId: "countermeasure",
    title: "对策题审题：何时先写问题与篇幅铁律",
    shortTitle: "写不写问题与篇幅配比",
    subtitle: "触发先写问题的 2 大开关 · 问题:对策 = 1:2~1:3 · 集中写 vs 一一对应",
    durationMin: 8,
    mantra: "对策详细问题简，形式要求别走眼；写问题只写短词，绝不展开写危害挤格子。",
    triggerCard: {
      summary:
        "提出对策题最容易在审题第一步就丢 5–8 分：该写问题没写直接漏一大问，或者问题抄了半页纸导致对策写不展开。",
      signals: [
        "必须先写问题的 2 种开关：①题干明确写「先指出/梳理问题再提建议」或要求出现「有针对性」；②材料全是具体问题而题干完全虚指（如“针对面临的诸多问题提建议”）。除此之外一律不写问题！",
        "篇幅铁律：常规集中写法遵守「问题 : 对策 = 1 : 2 或 1 : 3」（300 字题问题压 3–4 行、对策占 8 行）；若采用逐条配对写法，则每条保持「短痛点定性 + 具体实策抓手」。",
        "排版两式：常规集中写（先集中简写问题，再集中详写对策）；若题干写明「分别指出问题并提出相应对策 / 一一对应」，或广东 Q2 材料按明显板块/主体分述痛点时，按板块「前置词。问题：……对策：……」逐条配对同样清晰高分。",
      ],
      redLines: [
        "写问题时切忌大段展开写“原因”和“危害”，只写「主语+病症短词」。",
        "忘记看「身份限定」：基层岗位绝不能提“修订国家法律/划拨省级财政十亿元”等越权对策。",
      ],
    },
    teachBlocks: [
      {
        id: "sl07-decision-table",
        type: "table",
        title: "一、对策题审题四大开关速查表",
        columns: ["题干 / 要求信号", "是否写问题", "排版方式", "篇幅配比"],
        rows: [
          ["明确要求「梳理问题并提出对策」", "必写", "先简问题、后详对策（或按要求一一对应）", "问题 1 : 对策 2–3"],
          ["作答要求出现「有针对性」", "必写", "先用 2–3 行小词集齐痛点，再分条详写对策", "问题 ≤ 1/3 篇幅"],
          ["题干虚指「针对材料反映的诸多问题提建议」", "必写", "先 2–3 行提炼具体问题，再集中写对策", "问题 ≤ 1/3 篇幅"],
          ["题干已明确具体问题且无「针对性」", "不写问题", "100% 字数直接分条写对策（前置词+具体抓手）", "对策 100%"],
        ],
      },
      {
        id: "sl07-identity",
        type: "callout",
        tone: "warning",
        title: "二、别踩「身份越权」与「对策不可行」红线",
        points: [
          "先圈定「拟出台意见的主体」：省/市政府可提规划、立法、财政扶持、行业标准；乡镇/社区/基层单位则落到摸排走访、协商议事、向上反映争取支持、宣传引导。",
          "可行性检验：每条对策都要回答「谁来做 + 用什么具体抓手做」，绝不停留在“加强重视、加大力度”的空话层面。",
        ],
      },
      pickMethodBlock("m15-anatomy-q2", "三、快速切片示意：广东 Q2「问题 + 对策」如何控篇幅不写虚"),
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2026/q2",
      kind: "small",
      focusNote:
        "重点带练 2026 广东省市 Q2「S 市零碳园区建设的问题梳理与对策建议」：对比「集中写（问题:对策 1:2）」与广东高频「按板块问题+对策一一配对」两套高分骨架，严守 300 字零漏点。",
      writeTaskTitle: "亲手写出 2026 广东省市 Q2「问题 + 对策」全稿",
      writeTaskPrompt:
        "可选「一、问题（简）二、对策（详）」（1:2 篇幅）或「按板块逐条问题+对策一一配对」，在 300 字内完整核销零碳园区全部痛点并给出可落地抓手。",
      writeTargetChars: 300,
      writePlaceholder: "方式A（集中写）：一、存在问题：…… 二、对策建议：1. ……\n方式B（板块配对）：1. 绿电直连：问题……；对策……",
    },
    practiceKeys: ["guangdong-shishi-2024/q2", "guangdong-xianzhen-2025/q2"],
    linkedArsenalIds: ["bl-m-06", "phrase-conv-gd-16"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ["guangdong", "guokao"],
    errorCauses: ["audit-drift", "word-overflow"],
    sourceNote: "融合对策题审题四开关、篇幅配比铁律与 2026 广东省市 Q2 全步带练。",
  },
  {
    slug: "sl-08-countermeasure-craft",
    order: 8,
    code: "08",
    trackId: "countermeasure",
    title: "直接摘抄与「围点打援」反推实操",
    shortTitle: "直接摘抄与围点打援",
    subtitle: "材料原对策照抄 · 问题周边细节丰满反推 · 交卷前问题-对策连连看",
    durationMin: 10,
    mantra: "材料已给无需疑，围点打援不冒险；一问一策连连看，空洞口号绝不写。",
    triggerCard: {
      summary:
        "对策题绝不是“自己拍脑袋想办法”：80% 的得分对策都藏在材料里（专家/群众原话、他地经验、问题周边细节），反推只是补齐最后一块拼图。",
      signals: [
        "来源 ① 直接摘抄（最高优先级）：专家建议、政策研究室观点、群众吐槽“要是能像XX那样就好了”——材料已给，无需怀疑直接提炼！",
        "来源 ② 围点打援反推：遇到材料只给问题没给现成对策时，绝不只写“加强监管”四字空话，而是去扫问题段周边的具体做法/他地经验来丰满抓手。",
        "来源 ③ 交卷前「连连看核销」：把草稿里列出的每一个问题，与你的对策逐一连线核对，确保没有哪个问题成了“漏网之鱼”。",
      ],
      redLines: [
        "只写抽象反推（如「加强保护、完善制度」），漏抄材料里现成的具体技术规范、资金机制与他地成熟经验。",
        "照搬他地成功经验时生搬硬套外地专名，未结合本地痛点转化为可执行方案。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m09-table", "一、对策三大来源优先级与落地改写"),
      pickMethodBlock("m09-compare", "二、高分分水岭：空泛套话对策 vs 围点打援实策"),
      {
        id: "sl08-boundary-table",
        type: "table",
        title: "三、无现成做法时的合法自创边界与身份权限红线",
        caption: "当材料只摆痛点、周边也无现成举措时，按「主体 + 具体手段 + 预期落点」合理补全，严守行政层级权限。",
        columns: ["作答身份", "合法可用抓手（写实得分）", "越权/无效红线（严禁触碰）"],
        rows: [
          [
            "乡镇 / 社区 / 基层专干",
            "入户摸排建台账、网格巡查、村民议事协商、宣传引导、对接帮扶资源、向上级主管部门汇报争取政策/资金",
            "自行修订法规、直接划拨省市专项资金、强行吊销企业资质、单方面强制拆迁罚款",
          ],
          [
            "县 / 市级职能部门（如科技局/市场监管局）",
            "制定行业实施细则与技术标准、联合执法与抽查公示、搭建政产学研/数据共享平台、组织专项培训与试点示范",
            "越权出台全国性法律、脱离财政现实承诺无限补贴、用“高度重视/加大力度”代替具体机制",
          ],
          [
            "省级 / 宏观政策统筹部门",
            "顶层规划布局、跨区域协同机制（如产业有序转移主平台）、省级专项资金引导、绩效考核指挥棒与容错机制",
            "只喊宏观口号不回应材料基层堵点、无视材料中已给出的专家/他地具体方案",
          ],
        ],
      },
      pickMethodBlock("m09-anatomy", "四、快速切片示意：从「人物一句话反馈」里挖出落地对策"),
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2026/q2",
      kind: "small",
      focusNote:
        "带练 2026 广东县镇 Q2「S 市古树名木保护的问题与对策建议」：看如何从“保护性破坏”“应急审批慢”周边细节里围点打援写出硬核实策。",
      writeTaskTitle: "亲手写出 2026 广东县镇 Q2 完整答案",
      writeTaskPrompt:
        "对照第 2–3 步拆出的痛点与围点打援抓手，在 300 字内完整写出问题与可核对的落地建议（做一遍问题-对策连连看，杜绝空洞口号）。",
      writeTargetChars: 300,
      writePlaceholder: "一、存在问题：……\n二、对策建议：\n1. ……",
    },
    practiceKeys: ["guangdong-shishi-2025/q2", "guangdong-shishi-2024/q2"],
    linkedArsenalIds: ["bl-m-06", "phrase-conv-gd-09", "phrase-conv-gd-04"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ["guangdong", "guokao"],
    errorCauses: ["material-miss", "grouping-weak"],
    sourceNote: "融合对策三来源优先级、围点打援连连看法与 2026 广东县镇 Q2 带练。",
  },
];
