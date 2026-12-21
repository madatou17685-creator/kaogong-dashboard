import { pickMethodDiffBlock, pickReferenceBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 05 · 公文与应用文写作（09–11）
 * 配套「5 档公文 25 格视觉格式图鉴」：记 5 套版式通吃所有文种
 */
export const P5_GONGWEN_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-09-gongwen-format-structure",
    order: 9,
    code: "09",
    trackId: "gongwen",
    title: "公文五档 25 格格式与正文分层（含视角转换）",
    shortTitle: "公文五档格式与分层",
    subtitle: "5 套 25 格版式通吃全部文种 · 正文分段五把钥匙 · 记者采访口吻转第一人称",
    durationMin: 12,
    mantra: "动笔先定五档格式不丢格，正文分段讲逻辑层次，书信发言必换第一人称去采访腔。",
    actionStrip: {
      principle: "公文只需牢记 5 档 25 格标准版式（全格式/三要素/半格式/仅标题/免头尾），占分 80% 的正文靠清晰分段与视角转换拿满。",
      steps: [
        "① 15 秒锁定 5 档格式与身份受众",
        "② 划清材料核心事迹/要素",
        "③ 切换第一人称 + 分段分层",
        "④ 按 25 格标尺核对居中/顶格/落款",
      ],
      redLine: "居中标题加《》、现场发言写右下落款日期，或照抄“据记者采访得知”忘换视角。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2018/q3",
        kind: "small",
        label: "例 1 · 全格式《感谢信》（400字 · 江苏）",
        provinceHint: "jiangsu-a",
        focusNote:
          "一档全格式标杆样题：看 25 格占格规矩（居中标题、顶格称谓、此致敬礼、先署名后日期）与第一人称视角改写。",
        gongwenTierId: "full-4",
        embeddedDiff: pickMethodDiffBlock(
          "m07-diff",
          "红笔视角转换对照：如何把「记者采访摘抄」改成真挚第一人称感谢信",
        ),
      },
      {
        questionKey: "zhejiang-a-2023/q1",
        kind: "small",
        label: "例 2 · 半格式《座谈会发言》（350字 · 浙江）",
        provinceHint: "zhejiang-a",
        focusNote:
          "三档半格式示范：现场即席口头总结发言有称谓、有现场互动感、结尾口语致谢，绝不写右下落款与日期。",
        gongwenTierId: "half-2",
      },
    ],
    gongwenSpecimensDefaultTier: "full-4",
    referenceBlocks: [
      {
        id: "sl09-five-keys",
        type: "rule-cards",
        title: "附表 · 正文分段「五把钥匙」速查",
        columns: 3,
        items: [
          { label: "① 讲逻辑", title: "3W 中好坏策", detail: "背景意义 → 问题原因 → 具体举措，最万能常规分层。" },
          { label: "② 讲顺序", title: "前—中—后时间轴", detail: "方案、活动筹备、历程回顾首选。" },
          { label: "③ 讲过渡", title: "承启句自然切段", detail: "如“成绩固然可喜，但短板不容忽视”“现提出建议如下”。" },
          { label: "④ 讲故事", title: "背景→大条经验→成效", detail: "发言稿、事迹汇报最常用，中间对策/经验必前置提炼。" },
          { label: "⑤ 讲规矩", title: "题干几问分几段", detail: "题干明示哪几个板块就严格按那几个板块分写。" },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2023/q3",
      kind: "small",
      gongwenTierId: "three-elem",
      focusNote:
        "换题实战「2023 江苏 A Q3 · “清风廉韵”微视频征集启事」：二档三要素（免称谓！）实战，亲手划全主办/时间/对象/要求/参考/投稿全部要素并按 25 格成稿。",
      writeTaskTitle: "在 25 格纸亲手写出《微视频征集启事》全稿",
      writeTaskPrompt:
        "触发「二档 · 免称谓」版式：居中标题 + 导语 + 分条写清全部实用要素（主办单位、时间、对象、作品要求、参考范例、投稿方式），控制在 350 字左右。",
      writeTargetChars: 350,
      minPassChars: 150,
      writePlaceholder: "Y市“清风廉韵”微视频大赛作品征集启事\n    ……\n    一、主办单位：……",
    },
    practiceKeys: ["jiangsu-a-2026/q3", "jiangsu-a-2022/q3", "jiangsu-a-2020/q3"],
    linkedArsenalIds: ["phrase-conv-gw-01", "phrase-conv-gw-05", "phrase-conv-gw-10"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["format-defect", "tone-mismatch", "grouping-weak"],
    sourceNote: "整合公文 5 档 25 格视觉格式、正文五把钥匙与江苏/浙江双真题示范。",
  },
  {
    slug: "sl-10-gongwen-practical",
    order: 10,
    code: "10",
    trackId: "gongwen",
    title: "高频事务应用文（简讯 / 简报 / 方案 / 广东局部汇报）",
    shortTitle: "简讯方案与局部汇报",
    subtitle: "四档仅标题省格高密写简讯 · 五档免头尾精准写广东 300 字调研汇报 · 受众口吻筛选",
    durationMin: 12,
    mantra: "简讯方案仅留居中标题重干货，局部主要内容免头尾直入问题对策，同一材料看受众做取舍。",
    actionStrip: {
      principle: "江浙粤实考最多的不是正式红头文件，而是「四档仅标题（简讯/简报/方案/公众号）」与「五档免头尾（主要内容）」。",
      steps: [
        "① 判受众目的与省格开关",
        "② 按受众筛留利好或痛点",
        "③ 导语/板块高密组织要点",
        "④ 25 格核对不塞多余头尾",
      ],
      redLine: "在“仅写主要内容”或“简讯/简报”里硬塞称谓落款浪费 50 格，或写宣传单时把内部负面吐槽抄进去。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2025/q3",
        kind: "small",
        label: "例 1 · 四档仅标题《简讯》（350字 · 江苏）",
        provinceHint: "jiangsu-a",
        focusNote:
          "四档仅标题标杆：看新闻简讯如何用「居中标题 + 导语一句话交代主体事件 + 核心亮点 + 意义收束」高密成文。",
        gongwenTierId: "title-only",
      },
      {
        questionKey: "guangdong-xianzhen-2024/q2",
        kind: "small",
        label: "例 2 · 五档免头尾《调研汇报主要内容》（300字 · 广东）",
        provinceHint: "guangdong",
        focusNote:
          "五档免头尾标杆：看广东 300 字「主要内容」如何果断砍掉头尾与成绩背景，把 5 组镇街问题与对策全塞进红线。",
        gongwenTierId: "content-only",
        embeddedDiff: pickMethodDiffBlock(
          "m15-diff-300",
          "红笔省格改写对照：砍掉头尾与客套，300 格装满 5 组问题对策",
        ),
      },
    ],
    gongwenSpecimensDefaultTier: "title-only",
    referenceBlocks: [
      {
        id: "sl10-audience-table",
        type: "table",
        title: "附表 · 「受众—目的—口吻—信息取舍」速查",
        columns: ["事务文种", "受众与口吻", "留什么 / 删什么"],
        rows: [
          ["简讯 / 简报（四档）", "读者/上级 · 客观平实高密度", "留：时间地点主体、核心做法亮点与成效；删：称谓落款与抒情空话"],
          ["宣传单 / 公众号（四档/一档）", "潜在群众 · 亲切有吸引力", "留：核心利好、特色亮点、参与方式；删：内部经费紧张等负能量"],
          ["广东调研汇报主要内容（五档）", "上级领导 · 直指症结零客套", "留：真实痛点 + 可落地整改对策；删：标题称谓落款与冗长成绩吹捧"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2026/q1",
      kind: "small",
      gongwenTierId: "title-only",
      focusNote:
        "换题实战「2026 浙江 A Q1 · 浙江电力蝶变简报」：题干已给标题直接居中照抄，免称谓落款，在纯白材料上划出“蝶变轨迹 + 现今结构”并压进 350 格。",
      writeTaskTitle: "在 25 格纸亲手写出 2026 浙江 A Q1《政务简报》",
      writeTaskPrompt:
        "居中照抄给定标题（免称谓与落款），正文清晰写明浙江“缺电大省”的蝶变过程与现今电力结构亮点，控制在 350 字内。",
      writeTargetChars: 350,
      minPassChars: 150,
      writePlaceholder: "“缺电大省”不再缺电 电力结构面貌一新\n    ……",
    },
    practiceKeys: [
      "jiangsu-a-2021/q3",
      "jiangsu-a-2017/q1",
      "zhejiang-a-2024/q2",
      "guangdong-xianzhen-2025/q2",
      "zhejiang-a-2025/q1",
    ],
    linkedArsenalIds: ["phrase-conv-gd-15", "phrase-conv-gw-22", "compress-cmp-04"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["format-defect", "word-overflow", "tone-mismatch"],
    sourceNote: "江苏简讯 + 广东局部调研汇报双示范，2026 浙江简报自由划线带练。",
  },
  {
    slug: "sl-11-zhejiang-short-review",
    order: 11,
    code: "11",
    trackId: "gongwen",
    title: "新闻短评与微评论专项（去编号 · 叙议结合）",
    shortTitle: "新闻短评与微评论",
    subtitle: "600 字四段短评 vs 200 字单段微评论 · 彻底砍掉一二三清单体 · 亮观点+叙事实+评本质",
    durationMin: 12,
    mantra: "短评不是概括清单：去一二三死编号，用流畅自然段「段首亮观点 + 压缩硬事实 + 一句评本质」。",
    actionStrip: {
      principle: "浙江 A 卷重仓题型：踩全 60%+ 材料硬事实，同时彻底摆脱“1.2.3.”清单体，写出新闻评论的观点锐度。",
      steps: [
        "① 判规格：600字4段 vs 200字单段",
        "② 划全材料主体、案例与硬数据",
        "③ 去编号，每段「小论点+叙+议」",
        "④ 仅留居中锐利短题控红线",
      ],
      redLine: "写成“一、做法：1…2… 二、成效：1…2…”归纳概括清单体（直扣 6–10 分），或脱离材料空喊口号。",
    },
    workedExamples: [
      {
        questionKey: "zhejiang-a-2026/q2",
        kind: "small",
        label: "例 1 · 600字新闻短评（浙江 A Q2）",
        provinceHint: "zhejiang-a",
        focusNote:
          "看如何把中国电力“扬帆出海”的民生、发展、绿色、共享四维硬事实织进 4 个无编号自然段，夹叙夹议成篇。",
        gongwenTierId: "title-only",
        embeddedDiff: pickMethodDiffBlock(
          "m08-diff",
          "红笔升格对照：从「干巴巴一二三清单体」改成「夹叙夹议新闻短评」",
        ),
      },
      {
        questionKey: "zhejiang-a-2024/q1",
        kind: "small",
        label: "例 2 · 200字微评论（浙江 A Q1）",
        provinceHint: "zhejiang-a",
        focusNote:
          "对照 200 字极限规格：看如何用极简居中短题 + 1 个自然段装满杭州亚运开幕式/赛场内/赛场外全部硬亮点。",
        gongwenTierId: "title-only",
      },
    ],
    gongwenSpecimensDefaultTier: "title-only",
    referenceBlocks: [
      pickReferenceBlock("m08-table", "附表 · 200 字微评论 vs 600 字新闻短评规格速查"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2025/q2",
      kind: "small",
      gongwenTierId: "title-only",
      focusNote:
        "换题实战「2025 浙江 A Q2 · 服务型制造的浙江实践 600 字新闻短评」：亲手在材料划出企业转型硬事实，彻底去编号写成 4 段夹叙夹议新闻短评。",
      writeTaskTitle: "在 25 格纸亲手写出 2025 浙江 A Q2《新闻短评》",
      writeTaskPrompt:
        "仅写一行居中锐利标题（免称谓落款），严禁出现“1.2.3.”编号，用 4 个自然段完成「亮观点 → 夹叙夹议展开企业实践与机理 → 务实展望」（550–600 字）。",
      writeTargetChars: 600,
      minPassChars: 260,
      writePlaceholder: "（锐利居中短评标题）\n    （第1段破题亮明观点……）\n    （第2段小论点 + 压缩企业硬事实 + 本质评析……）",
    },
    practiceKeys: ["zhejiang-a-2023/q2", "jiangsu-a-2024/q3"],
    linkedArsenalIds: ["phrase-conv-gw-17", "phrase-conv-gw-21", "phrase-conv-ind-02"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ["zhejiang-a"],
    errorCauses: ["format-defect", "grouping-weak", "tone-mismatch"],
    sourceNote: "2026 浙江 600 字短评 + 2024 浙江 200 字微评双示范，2025 浙江短评自由划线带练。",
  },
];
