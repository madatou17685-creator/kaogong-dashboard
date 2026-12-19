import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_EXAMS = ["guokao", "jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 05 · 公文与应用文写作（12–15）
 */
export const P5_GONGWEN_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-12-gongwen-format",
    order: 12,
    code: "12",
    trackId: "gongwen",
    title: "公文标题三法、四点全格式与「免格式」红线",
    shortTitle: "公文标题与格式红线",
    subtitle: "标题居中三法 · 四点全格式 vs 仅留标题 · 切忌在免格式题里浪费 50 格",
    durationMin: 9,
    mantra: "写明格式规范必全四要素，标明提纲/主要内容只留标题；不管考不考格式，标题通常必写。",
    triggerCard: {
      summary:
        "公文题往往自带 2–4 分格式硬门槛，但另一端也埋着「提纲/主要内容免格式」的省格陷阱——动笔前 15 秒判清文种与格式开关，既不丢格式分也不浪费格子。",
      signals: [
        "标题三法（均居中书写、不加书名号）：①题干已给出完整名字《A》→ 直接照抄；②未给名字 → 《关于……的[文种]》；③实在拟不出 → 直接写文种名。",
        "四点全格式（标题 + 顶格称谓 + 右下发文单位 + 日期）：适用于倡议书、公开信、感谢信、通知、通告、征集启事、报告等正式文种且要求「格式规范」。",
        "半格式（标题 + 称谓，无落款日期）：适用于发言稿、讲话稿、座谈会总结、推介词（结尾口语致谢即可）。",
        "免格式（仅留居中标题，直入正文）：题干明确写「不考虑格式 / 只写要点 / 草拟汇报的主要内容 / 提纲 / 简讯 / 短评 / 公众号文章」。",
      ],
      redLines: [
        "在居中标题外面加上书名号《》是常见低级格式扣分错误。",
        "广东「草拟调研汇报的主要内容」或国考「发言提纲」里硬塞繁琐称谓与落款日期，白白损失 40–60 个采分格子。",
        "称谓未顶格、发文单位与日期顺序颠倒（应先单位、下一行日期）。",
      ],
    },
    teachBlocks: [
      {
        id: "sl12-format-table",
        type: "table",
        title: "一、考场公文四要素格式速判表",
        columns: ["格式档位", "必备要素", "典型高频文种", "落款与结尾要点"],
        rows: [
          ["全格式（4 要素）", "标题 + 顶格称谓 + 单位 + 日期", "倡议书、公开信、感谢信、通知、启事、报告", "右下角先单位、下行日期；倡议书结尾带号召"],
          ["半格式（2 要素）", "标题 + 顶格称谓", "发言稿、讲话稿、致辞、座谈会总结", "无落款日期；开头亮身份，结尾“谢谢大家”或展望"],
          ["仅标题（1 要素）", "居中标题（正文直入）", "简报、简讯、新闻短评、公众号文章、发言提纲", "把 95% 字数全部留给材料要点与逻辑层次"],
          ["局部免头尾", "极简短标题或直接分板块", "题干明示「仅主要内容 / 不必考虑格式」（如广东 Q2）", "严禁客套寒暄与落款，直接写“一、问题 二、对策”"],
        ],
      },
      {
        id: "sl12-title-rules",
        type: "rule-cards",
        title: "二、标题拟定三法与语言风格开关",
        columns: 2,
        items: [
          {
            label: "标题三法",
            title: "①照抄原名 → ②关于…的文种 → ③双行/宣传风",
            detail: "正式公文首选「关于 + 事由 + 的 + 文种」；宣传单、短评、公众号文章则宜用凝练吸引人的正标题。",
          },
          {
            label: "要求词触发",
            title: "得体 = 亮身份语气 ｜ 有号召力 = 结尾呼吁",
            detail: "题干出现「语言得体」开头必须契合身份称呼与定位；出现「有感染力/号召力」则在开头简背景、结尾补一句凝练号召。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2018/q3",
      kind: "small",
      focusNote:
        "带练 2018 江苏 A Q3「致 W 市第一人民医院的感谢信」：全格式标杆样题，重点跟学四要素格式 + 称谓得体 + 第一人称视角转换。",
      writeTaskTitle: "亲手写出完整四点全格式《感谢信》",
      writeTaskPrompt:
        "按「居中标题（无书名号）+ 顶格称谓 + 分段写清感谢事由与具体事迹 + 致谢敬语 + 右下先署名后日期」完整作答。",
      writeTargetChars: 400,
      writePlaceholder: "致W市第一人民医院的感谢信\n尊敬的……：\n    ……\n此致\n敬礼！\n署名\n20XX年X月X日",
    },
    practiceKeys: ["jiangsu-a-2023/q3", "jiangsu-a-2022/q3"],
    linkedArsenalIds: ["bl-m-08"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["format-defect", "audit-drift"],
    sourceNote: "融合公文标题三法、四点格式红线与 2018 江苏 A Q3 感谢信全步带练。",
  },
  {
    slug: "sl-13-gongwen-structure",
    order: 13,
    code: "13",
    trackId: "gongwen",
    title: "正文分段「五把钥匙」与语言得体度",
    shortTitle: "公文分段五把钥匙",
    subtitle: "前提要点聚段 · 对策大条必分段 · 视角转换去流水账 · 提纲实战",
    durationMin: 10,
    mantra: "前提要点聚段，点齐逻辑自现；对策写成大条，答题务必分段。",
    triggerCard: {
      summary:
        "公文题占分 80% 以上的是「正文内容 + 逻辑层次」：先用「分段五把钥匙」决定怎么切段，再把对策/经验用前置提炼写成醒目大条，同时切换成题干指定身份视角。",
      signals: [
        "五把分段钥匙按需选用：①讲逻辑（3W 中好坏策）；②讲顺序（规划→实施→保障时间轴）；③讲过渡（一句承启切段）；④讲故事（背景引入 → 核心对策/经验大条 → 成果展望）；⑤讲规矩（题干明确问了几问就直接分几段）。",
        "视角转换铁律：材料通常是第三方记者采访口吻，写进发言稿/感谢信/汇报时必须切换成第一人称。",
        "对策大条规矩：公文正文里的经验、措施、建议部分，优先用「一、前置提炼词。具体做法」做成清晰层次，让阅卷人 3 秒扫清得分点。",
      ],
      redLines: [
        "把 400–500 字公文写成一整坨不分段的文字块，会严重拉低条理分与卷面印象。",
        "在感谢信或发言稿里照抄“据记者采访得知……”，暴露未做身份视角转换的生硬搬运。",
      ],
    },
    teachBlocks: [
      {
        id: "sl13-five-keys",
        type: "rule-cards",
        title: "一、公文正文分段「五把钥匙」速查",
        columns: 3,
        items: [
          {
            label: "钥匙 ① 讲逻辑",
            title: "3W 中好坏策",
            detail: "最万能的常规分层：先交代主题/背景意义，再析问题原因，最后落具体举措。",
          },
          {
            label: "钥匙 ② 讲顺序",
            title: "前—中—后时间轴",
            detail: "工作方案、筹备总结、活动流程题首选：筹备规划 → 组织实施 → 后续保障。",
          },
          {
            label: "钥匙 ③ 讲过渡",
            title: "承启句自然切段",
            detail: "如“成绩固然可喜，但短板不容忽视”“为此，现提出以下建议”，丝滑衔接两段。",
          },
          {
            label: "钥匙 ④ 讲故事",
            title: "背景 → 大条经验 → 成效",
            detail: "经验交流发言、事迹汇报最常用：2 行背景破题 + 3–4 条前置提炼经验 + 2 行成效展望。",
          },
          {
            label: "钥匙 ⑤ 讲规矩",
            title: "题干几问就分几段",
            detail: "如题干问“总结背景、做法与下一步打算”，严格按这三问分三大块，零偏差。",
          },
        ],
      },
      pickMethodBlock("m07-diff", "二、视角转换与去流水账：如何避免把公文写成「采访摘抄」"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2020/q3",
      kind: "small",
      focusNote:
        "带练 2020 江苏 A Q3「“小巷总理”在基层展览提纲」：重点跟学提纲类如何仅留标题省格、并用清晰的板块小标题把整篇事迹排成逻辑层次。",
      writeTaskTitle: "亲手写出 2020 江苏 A Q3《展览提纲》全稿",
      writeTaskPrompt:
        "仅留居中标题免落款，用「展板板块小标题 + 核心基层事迹要点」在 400 字内写出层次分明、条理清晰的展览提纲。",
      writeTargetChars: 400,
      writePlaceholder: "“小巷总理”在基层主题展览提纲\n一、……\n二、……",
    },
    practiceKeys: ["jiangsu-a-2026/q3", "zhejiang-a-2026/q1", "zhejiang-a-2023/q1"],
    linkedArsenalIds: ["bl-m-08"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["format-defect", "grouping-weak"],
    sourceNote: "融合公文分段五把钥匙、视角转换示范与 2020 江苏 A Q3 展览提纲带练。",
  },
  {
    slug: "sl-14-gongwen-matrix",
    order: 14,
    code: "14",
    trackId: "gongwen",
    title: "高频 9 大文种实战图谱（含广东局部公文）",
    shortTitle: "9 大高频文种图谱",
    subtitle: "简报/简讯/方案/宣传/信函/发言/调研汇报一键速查 · 广东局部公文防雷",
    durationMin: 10,
    mantra: "文种万变不离目的：告知类重准全、宣传类重生动、方案类重落地、汇报类重问题对策。",
    triggerCard: {
      summary:
        "江浙粤与国考高频考过的公文文种超 15 种，死背范文背不完——按「四大功能族（简报汇总 / 发言点评 / 倡议献策 / 宣传评论）」记清 9 大文种骨架，考场遇冷门文种也能秒推结构。",
      signals: [
        "简报 / 简讯类：强调事实密度与时效（导语一句话交代时间主体事件成效 → 核心做法/亮点 → 影响收束），仅写标题免落款。",
        "方案 / 建议 / 献策类：重可执行抓手（目标原则 → 分条硬举措 → 预期效果），绝不空谈大道理。",
        "宣传单 / 公众号文章：重对象感与亲和力（亮眼标题 + 痛点/场景切入 + 核心利好分条 + 参与方式/呼吁），去掉官僚腔。",
        "广东局部公文（调研汇报主要内容）：不写成绩客套与繁琐头尾，把篇幅全部给「存在问题（简）+ 针对性对策（详）」。",
      ],
      redLines: [
        "写「简讯」写成带称谓和“特此通知”的正式红头文件，文风与格式全错。",
        "写「招新宣传单」时把材料里的内部管理痛点、负能量吐槽原封不动抄进去，违背宣传吸引受众的核心目的。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m07-matrix", "一、考场 9 大高频公文版式与结构速查器（点击切换文种）"),
      pickMethodBlock("m15-diff-300", "二、广东局部公文压字示范：300 字免头尾调研汇报"),
      pickMethodBlock("m09-callout", "三、实战提醒：先校准文种目的，别把所有公文写成千篇一律对策单"),
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2024/q2",
      kind: "small",
      focusNote:
        "带练 2024 广东县镇 Q2「Z 市推进“百千万工程”调研汇报主要内容」：重点掌握“主要内容”免头尾省格开关，300 字高密写清问题与对策。",
      writeTaskTitle: "亲手写出 2024 广东县镇 Q2 局部调研汇报全稿",
      writeTaskPrompt:
        "省去繁琐称谓与落款日期，直入「一、存在问题 二、对策建议」核心板块，在 300 字内完整写出可核对要点。",
      writeTargetChars: 300,
      writePlaceholder: "一、存在问题：……\n二、对策建议：\n1. ……",
    },
    practiceKeys: [
      "guangdong-xianzhen-2025/q2",
      "jiangsu-a-2025/q3",
      "jiangsu-a-2021/q3",
      "zhejiang-a-2024/q2",
    ],
    linkedArsenalIds: ["bl-m-08", "phrase-conv-gd-15", "phrase-conv-gw-22"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ["jiangsu-a", "zhejiang-a", "guangdong"],
    errorCauses: ["format-defect", "word-overflow"],
    sourceNote: "融合江浙 9 大高频公文图谱矩阵与 2024 广东县镇局部汇报全步带练。",
  },
  {
    slug: "sl-15-zhejiang-short-review",
    order: 15,
    code: "15",
    trackId: "gongwen",
    title: "新闻短评与微评论专项（去编号 · 叙议结合）",
    shortTitle: "新闻短评与微评论",
    subtitle: "600 字短评 vs 200 字微评论 · 砍掉一二三清单体 · 亮观点+叙事实+评本质+瞻未来",
    durationMin: 10,
    mantra: "新闻短评不是概括清单：去一二三死编号，用四段流畅「夹叙夹议」写出评论锐度。",
    triggerCard: {
      summary:
        "浙江 A 卷几乎年年重仓考查「新闻短评（30 分 / 600 字）」或「微评论（200 字）」：既要踩全 60% 以上材料硬事实，又要彻底摆脱“1.2.3.”僵硬条列，写出新闻评论的观点锐度。",
      signals: [
        "600 字新闻短评四段黄金骨架：克制锐利标题 → ①破题亮观点（80 字）→ ②③夹叙夹议 2–3 层（每段先小论点 + 压缩材料事实数据 + 1–2 句本质评析，380 字）→ ④务实收束展望（100 字）。",
        "200 字微评论规格：一般 1 个自然段成篇（可加极简短题），结构 = 一句话鲜明立场 + 2–3 个压缩材料硬事实 + 一句点睛升华。",
        "去编号秘诀：删掉“一、二、三、1. 2. 3.”，改用段首过渡句与小论点自然切层。",
      ],
      redLines: [
        "把 600 字短评写成“一、做法：1…2…3… 二、成效：1…2…”的归纳概括清单体，直接扣 6–10 分文体分！",
        "脱离材料空发议论（大段堆名言古诗却不提材料中的真实主体与具体实践），同样丢掉过半采分点。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m08-prose", "一、痛点剖析：为什么考生容易在短评题上丢 8–10 分？"),
      pickMethodBlock("m08-table", "二、200 字微评论 vs 600 字新闻短评规格速查"),
      pickMethodBlock("m08-diff", "三、实战升格 Diff：从「干巴巴清单体」改成「夹叙夹议新闻短评」"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2026/q2",
      kind: "small",
      focusNote:
        "带练 2026 浙江 A Q2「中国电力“扬帆出海”600 字新闻短评」：看如何把电力出海的技术、标准、运维与共赢事实织进 4 个流畅的叙议结合自然段。",
      writeTaskTitle: "亲手写出 2026 浙江 A Q2《新闻短评》完整成稿",
      writeTaskPrompt:
        "仅写一行有观点锐度的居中标题（免称谓落款），彻底去掉一二三编号，用 4 个自然段「亮观点 → 叙事实+评本质 → 务实收束」完成 550–600 字短评。",
      writeTargetChars: 600,
      writePlaceholder: "（锐利短评标题）\n    （第一段亮明核心观点……）\n    （第二段夹叙夹议……）",
    },
    practiceKeys: [
      "zhejiang-a-2025/q2",
      "zhejiang-a-2024/q1",
      "zhejiang-a-2023/q2",
      "jiangsu-a-2024/q3",
    ],
    linkedArsenalIds: ["bl-m-08", "phrase-conv-gw-17", "phrase-conv-gw-21"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ["zhejiang-a"],
    errorCauses: ["format-defect", "grouping-weak"],
    sourceNote: "融合浙江 A 高频新闻短评规格、去清单化改写与 2026 浙江 A Q2 全步带练。",
  },
];
