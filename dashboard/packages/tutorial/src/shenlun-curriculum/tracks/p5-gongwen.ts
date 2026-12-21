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
        label: "例 1 · 全格式《感谢信》（400字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "一档全格式标杆样题：看 25 格占格规矩（居中标题、顶格称谓、此致敬礼、先署名后日期）与第一人称视角改写。",
        gongwenTierId: "full-4",
        embeddedDiff: pickMethodDiffBlock(
          "m07-diff",
          "jiangsu-a-2018/q3",
          "红笔视角转换对照：如何把「记者采访摘抄」改成真挚第一人称感谢信",
        ),
      },
      {
        questionKey: "zhejiang-a-2023/q1",
        kind: "small",
        label: "例 2 · 半格式《座谈会发言》（350字）",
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
      drillMode: "gongwen-tier",
      gongwenTierId: "three-elem",
      focusNote:
        "盲判档位+成稿「2023 江苏 A Q3 · “清风廉韵”微视频征集启事」：先自己盲判 5 档格式（提交后才揭晓图鉴），再修正记者第三人称病句并按 25 格写完启事。",
      writeTaskTitle: "先盲判 5 档格式，再写出《微视频征集启事》全稿",
      writeTaskPrompt:
        "先完成上方 5 档盲判与视角纠错，再按对应 25 格版式写清全部实用要素（主办单位、时间、对象、作品要求、参考范例、投稿方式），控制在 350 字左右。",
      writeTargetChars: 350,
      minPassChars: 150,
      writePlaceholder: "（按你判定的格式档位起草《微视频征集启事》……）",
      flawedDraftLabel: "第三人称采访腔病句（练手参考：先看破其中“据记者采访/据悉”和错加称谓的毛病）",
      flawedDraftForRevision:
        "尊敬的各位市民朋友们：\n据记者采访Y市纪委监委工作人员获悉，为弘扬廉洁文化，Y市即将举办“清风廉韵”微视频大赛。据悉，大家可以把拍好的廉洁故事发过去参加评选，希望群众高度重视、积极参与。",
    },
    practiceKeys: ["jiangsu-a-2017/q1", "zhejiang-a-2024/q2"],
    linkedArsenalIds: ["phrase-conv-gw-01", "phrase-conv-gw-05", "phrase-conv-gw-10"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["format-defect", "tone-mismatch", "grouping-weak"],
    sourceNote: "整合公文 5 档 25 格视觉格式、正文五把钥匙、盲判格式与视角纠错实战。",
  },
  {
    slug: "sl-10-gongwen-practical",
    order: 10,
    code: "10",
    trackId: "gongwen",
    title: "高频事务应用文（简讯 / 简报 / 方案 / 局部调研汇报）",
    shortTitle: "简讯方案与局部汇报",
    subtitle: "四档仅标题省格高密写简讯 · 五档免头尾精准写调研汇报与工作思路 · 受众口吻筛选",
    durationMin: 12,
    mantra: "简讯方案仅留居中标题重干货，局部主要内容与开展思路免头尾直入要点，同一材料看受众做取舍。",
    actionStrip: {
      principle: "实考最高频的不是正式红头文件，而是「四档仅标题（简讯/简报/方案/公众号）」与「五档免头尾（主要内容/开展思路）」。",
      steps: [
        "① 判受众目的与省格开关",
        "② 按受众筛留利好或痛点",
        "③ 导语/板块高密组织要点",
        "④ 25 格核对不塞多余头尾",
      ],
      redLine: "在“仅写主要内容/谈谈开展思路”或“简讯/简报”里硬塞称谓落款浪费 50 格，或写宣传单时把内部负面吐槽抄进去。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2025/q3",
        kind: "small",
        label: "例 1 · 四档仅标题《简讯》（350字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "四档仅标题标杆：看新闻简讯如何用「居中标题 + 导语一句话交代主体事件 + 核心亮点 + 意义收束」高密成文。",
        gongwenTierId: "title-only",
      },
      {
        questionKey: "guangdong-xianzhen-2024/q2",
        kind: "small",
        label: "例 2 · 五档免头尾《调研汇报主要内容》（300字）",
        provinceHint: "guangdong",
        focusNote:
          "五档免头尾标杆：看 300 字「主要内容」如何果断砍掉头尾与成绩背景，把 5 组镇街问题与对策全塞进红线。",
        gongwenTierId: "content-only",
        embeddedDiff: pickMethodDiffBlock(
          "m15-diff-300",
          "guangdong-xianzhen-2024/q2",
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
          ["调研汇报主要内容 / 活动思路（五档）", "上级领导 · 直指症结零客套", "留：真实痛点 + 可落地整改对策或分块落实思路；删：称谓落款与记者腔"],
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
        "居中照抄给定标题（免称谓与落款），正文清晰写明浙江“缺电大省”的蝶变过程与现今电力结构亮点，控制在 350 格内。",
      writeTargetChars: 350,
      minPassChars: 150,
      writePlaceholder: "“缺电大省”不再缺电 电力结构面貌一新\n    ……",
    },
    practiceKeys: ["guangdong-xianzhen-2025/q2", "jiangsu-a-2021/q3"],
    linkedArsenalIds: ["phrase-conv-gd-15", "phrase-conv-gw-22", "compress-cmp-04"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["format-defect", "word-overflow", "tone-mismatch"],
    sourceNote: "简讯 + 局部调研汇报双示范，2026 政务简报自由划线带练；明确区分“无格式谈思路”与正式公文边界。",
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
      principle: "新闻评论类高频题型：踩全 60%+ 材料硬事实，同时彻底摆脱“1.2.3.”清单体，写出新闻评论的观点锐度。",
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
        label: "例 1 · 600字新闻短评",
        provinceHint: "zhejiang-a",
        focusNote:
          "看如何把中国电力“扬帆出海”的民生、发展、绿色、共享四维硬事实织进无编号自然段，夹叙夹议成篇。",
        gongwenTierId: "title-only",
        embeddedDiff: {
          id: "sl11-diff-zhejiang-2026-q2",
          questionKey: "zhejiang-a-2026/q2",
          type: "draft-diff",
          title: "红笔升格对照：从「一二三清单体」改成「夹叙夹议新闻短评」（2026 浙江 A Q2）",
          subtitle: "严格对应本讲例 1（中国电力“扬帆出海”短评），演示如何去掉机械编号、立住评论视角且不丢事实采分点。",
          wordLimitNote: "题目要求：自拟标题，观点鲜明，语言流畅，不超过 600 字",
          beforeLabel: "失分清单体初稿（用一二三列点罗列案例，像归纳概括毫无评论味）",
          afterLabel: "高分短评升格稿（去编号自然段 + 段首亮明评论观点 + 叙议结合）",
          beforeText:
            "中国电力出海成效如下：\n1.民生方面：国家电网在巴西建美丽山特高压，2200万人受益；南方电网在秘鲁搞“万家灯火”工程，改善照明和治安。\n2.发展方面：中企在苏里南建微电网光伏项目促进旅游，在柬埔寨建水电站缓解缺电。\n3.绿色方面：中国电建在卡塔尔建阿尔卡萨光伏电站，支持“碳平衡”世界杯。",
          afterText:
            "电力“扬帆出海” 点亮“一带一路”\n中国电力“扬帆出海”，为人类点亮民生福祉。国家电网建设巴西美丽山特高压工程惠及2200万人，秘鲁“万家灯火”工程既照亮社区更点旺生意与治安，让中国电力的温度可感可及。\n中国电力“扬帆出海”，为世界注入发展与绿色动能。苏里南微电网激活热带雨林旅游，柬埔寨水电打破能源瓶颈，卡塔尔阿尔卡萨光伏电站为“碳平衡”世界杯输送绿电，以硬核技术铺就共同繁荣与低碳转型之路。",
          cuts: [
            {
              step: "改 1：砍掉“成效如下 + 1.2.3.”死编号",
              detail: "新闻短评严忌归纳概括式清单编号；改用独立自然段推进，文章立刻具备媒体评论质感。",
            },
            {
              step: "改 2：每段首句立住锐利评论小观点",
              detail: "用「为人类点亮民生福祉」「为世界注入发展与绿色动能」替代干瘪的“民生方面/发展方面”。",
            },
            {
              step: "改 3：叙事后必接一句评本质收束",
              detail: "压缩巴西/秘鲁/苏里南/柬埔寨/卡塔尔硬核案例后，补一句「温度可感可及」「铺就低碳转型之路」完成夹叙夹议闭环。",
            },
          ],
        },
      },
      {
        questionKey: "zhejiang-a-2024/q1",
        kind: "small",
        label: "例 2 · 200字微评论",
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
        "仅写一行居中锐利标题（免称谓落款），严禁出现“1.2.3.”编号，用 4 个自然段完成「亮观点 → 夹叙夹议展开企业实践与机理 → 务实展望」（550–600 格）。",
      writeTargetChars: 600,
      minPassChars: 260,
      writePlaceholder: "（锐利居中短评标题）\n    （第1段破题亮明观点……）\n    （第2段小论点 + 压缩企业硬事实 + 本质评析……）",
    },
    practiceKeys: ["zhejiang-a-2023/q2"],
    linkedArsenalIds: ["phrase-conv-gw-17", "phrase-conv-gw-21", "phrase-conv-ind-02"],
    cheatsheetTabId: "gongwen-format",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["format-defect", "grouping-weak", "tone-mismatch"],
    sourceNote: "600 字新闻短评 + 200 字微评论双示范（同题红笔对照零剧透），2025 短评自由划线带练。",
  },
];
