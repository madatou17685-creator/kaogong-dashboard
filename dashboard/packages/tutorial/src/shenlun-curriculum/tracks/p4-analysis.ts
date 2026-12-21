import { pickReferenceBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_PROVINCES = ["jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 04 · 综合分析题（06–08）
 * 严格零回忆卷、零剧透、零跨讲复用
 */
export const P4_ANALYSIS_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-06-analysis-interpret",
    order: 6,
    code: "06",
    trackId: "analysis",
    title: "词句理解题（拆词释义 + 3W 顺材脚手架）",
    shortTitle: "词句理解（拆词+3W）",
    subtitle: "多意象先拆词就近释义 · 忠于材料骨架按「中→好→坏→策」依序排布 · 一句收口",
    durationMin: 10,
    mantra: "遇多意象先拆词就近解本质，再顺材料骨架按「中好坏策」有谁写谁，绝不硬编对策。",
    actionStrip: {
      principle: "词句理解 = 先把抽象比喻/古语翻译成直白实质含义，再忠于材料层次展开意义/表现/问题，一句收尾。",
      steps: [
        "① 拆清句中全部关键词",
        "② 回划线句前后 2 句解本质",
        "③ 顺材料展开表现/好/坏",
        "④ 尾句简抄现成对策或一句扣题",
      ],
      redLine: "只解半句话漏掉另一意象，或在纯正面材料里生硬套 3W 硬编问题与半页对策。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2023/q2",
        kind: "small",
        label: "例 1 · 拆解古语“游必有方”（250字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "看如何先拆解“游”与“有方”的当代新义，再沿材料多重维度清晰展开，最后一句收束不啰嗦。",
      },
    ],
    referenceBlocks: [
      pickReferenceBlock("m06-compare", "附表 · 按材料情感倾向决定展开维度（有谁写谁，不硬凑）"),
    ],
    guidedExample: {
      questionKey: "zhejiang-a-2021/q2",
      kind: "small",
      focusNote:
        "换题实战「2021 浙江 A Q2 · 对新型举国体制的理解」：在纯白材料上亲手划出本质内涵、运行优势与落地路径，完成 500 字深度阐释。",
      writeTaskTitle: "在 25 格纸亲手写出 2021 浙江 A Q2 完整阐释",
      writeTaskPrompt:
        "先用 2 行总括“新型举国体制”的本质内涵，再按材料逻辑分层次展开其优势、机制与现实意义，结尾一句务实收束（≤500 格）。",
      writeTargetChars: 500,
      minPassChars: 180,
      writePlaceholder: "新型举国体制本质上是指……具体体现在：……因此，……",
    },
    practiceKeys: ["jiangsu-a-2025/q2"],
    linkedArsenalIds: ["phrase-conv-gov-04", "phrase-conv-ind-04", "bl-e-07"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["grouping-weak", "audit-drift"],
    sourceNote: "2023 江苏 A Q2 完整示范 + 2021 浙江 A Q2 官方真卷带练 + 2025 江苏 A Q2 独立实战。",
  },
  {
    slug: "sl-07-analysis-evaluate",
    order: 7,
    code: "07",
    trackId: "analysis",
    title: "现象与观点评析题（首句亮态 + 正反辩证）",
    shortTitle: "现象与观点评析",
    subtitle: "评析题首句必先亮明态度 · 争论类坚持辩证看待 · 既肯合理面也指隐忧偏颇",
    durationMin: 10,
    mantra: "评价题首句先表态，争论类必讲辩证看；先肯积极合理面、再指隐忧偏颇，一句规范引导封口。",
    actionStrip: {
      principle: "看到「评价 / 评析 / 看法 / 观点」，第一句必须亮明鲜明态度（支持/反对/辩证），绝不含糊骑墙或偏激一边倒。",
      steps: [
        "① 扫材料倾向定首句表态",
        "② 划出积极合理面依据",
        "③ 划出隐忧/片面/原因依据",
        "④ 一句统筹引导务实收口",
      ],
      redLine: "通篇不表态直接复述案例，或情绪化站队一边倒丢掉材料另一半采分点。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2019/q2",
        kind: "small",
        label: "例 1 · 评析“粉丝文化”网友争论（250字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "经典多方观点争论题：看如何首句定调“各有片面、辩证看待”，正反剖析再四方协同收尾。",
      },
    ],
    referenceBlocks: [
      {
        id: "sl07-stance-table",
        type: "table",
        title: "附表 · 评析题三种倾向表态与骨架速查",
        columns: ["材料倾向", "首句表态示范", "主体展开", "结尾收束"],
        rows: [
          ["纯正面现象/做法", "这一做法值得肯定，体现了……", "集中展开 2–3 条积极意义/价值", "一句推广坚持收束"],
          ["纯负面乱象/偏见", "该观点有失偏颇 / 该乱象亟待整治", "点明实质危害 + 剖析深层原因", "1–2 句针对性纠偏"],
          ["正反并存/多方争论", "应理性辩证看待，各有片面之处", "一方面肯定积极面；另一方面指出隐忧/局限", "一句统筹规范引导"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2020/q2",
      kind: "small",
      focusNote:
        "正宗观点评析新题「2020 江苏 A Q2 · 分别评析张先生与小胡的职业观」：先判断两人职业观各自的合理处与局限处，再结合材料逐一辩证评析。",
      writeTaskTitle: "在 25 格纸亲手写出 2020 江苏 A Q2 观点评析稿",
      writeTaskPrompt:
        "分别对张先生与小胡的职业观亮明辩证评价（既肯定合理内核，又指明认知局限），结尾一句树立正确择业观收束（250 字左右）。",
      writeTargetChars: 250,
      minPassChars: 110,
      writePlaceholder: "张先生的职业观……（肯定与局限）；小胡的职业观……（肯定与局限）。因此……",
    },
    practiceKeys: ["jiangsu-a-2024/q3"],
    linkedArsenalIds: ["bl-p-04", "bl-e-08", "phrase-conv-sm-16"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["audit-drift", "grouping-weak"],
    sourceNote: "2019 江苏网友争论示范 + 2020 江苏人物职业观评析带练 + 2024 案例点评迁移实战。",
  },
  {
    slug: "sl-08-analysis-compare",
    order: 8,
    code: "08",
    trackId: "analysis",
    title: "对比与关系分析题（双对象同维度立体破题）",
    shortTitle: "对比与关系分析",
    subtitle: "破除 A/B 两张皮割裂 · 抽出统一对比维度成对比较 · 亮明价值导向或辩证关系",
    durationMin: 10,
    mantra: "双对象切忌各写各的两张皮：先定性关系，再按统一维度成对比较，最后亮价值导向。",
    actionStrip: {
      principle: "双对象比较/关系题的得分密码是「显性公共维度」（出发点/方式/效果/实质），逐项成对对照而非上下两段各抄各的。",
      steps: [
        "① 首句定性（相反/互补/相辅）",
        "② 抽出 3–4 个公共对比维度",
        "③ 同维度成对摆出 A vs B",
        "④ 尾句亮价值导向或协同启示",
      ],
      redLine: "上段只抄 A、下段只抄 B 写成互不搭界的两张皮，丢失“比较分析”核心分。",
    },
    workedExamples: [
      {
        questionKey: "jiangsu-a-2021/q2",
        kind: "small",
        label: "例 1 · 两种“绣花功夫”比较（250字）",
        provinceHint: "jiangsu-a",
        focusNote:
          "看如何从两段基层治理故事里抽出「出发点 / 方式 / 成效 / 实质」统一维度，打出锋利立体对比。",
      },
    ],
    referenceBlocks: [
      {
        id: "sl08-compare-demo",
        type: "compare",
        title: "附表 1 · 两张皮罗列 vs 同维度立体对照（以“盆景式示范 vs 长效式治理”为例）",
        leftTitle: "低分两张皮写法（各抄各的）",
        rightTitle: "高分同维度对照写法（显性公共维度）",
        leftTone: "negative",
        rightTone: "positive",
        pairs: [
          {
            label: "政绩观对比短例（独立方法示范）",
            left: "甲地为了迎检突击刷墙种花，花了不少钱，检查走后就荒废了。乙地平时持续修管网、清沟渠，群众一直很满意。",
            right: "二者政绩观与治理实效截然不同：①出发点上，前者重向上造景迎检，后者重解决群众急难愁盼；②方式上，前者突击投入搞形象工程，后者着眼地下管网等长效机制；③成效上，前者劳民伤财难以持久，后者惠民利民口碑长存。",
            why: "抽出「出发点 / 方式 / 成效」三大显性维度成对摆出 A vs B，阅卷一眼看见对比骨架（不剧透本讲带练真题）。",
          },
        ],
      },
      pickReferenceBlock("m06-table", "附表 2 · 综合分析高频题型结构全景"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2024/q2",
      kind: "small",
      focusNote:
        "换题实战「2024 江苏 A Q2 · 阅读推广与阅读推销」：亲手在材料里划出二者在目的、方式、效果上的对应线索，按统一维度写出锋利对比。",
      writeTaskTitle: "在 25 格纸亲手写出 2024 江苏 A Q2 立体对比稿",
      writeTaskPrompt:
        "按「总括定性 → 同维度成对比较阅读推广与阅读推销 → 价值导向结语」结构完成，控制在 300 格左右。",
      writeTargetChars: 300,
      minPassChars: 130,
      writePlaceholder: "“阅读推广”与“阅读推销”本质不同：1.出发点不同……2.方式不同……",
    },
    practiceKeys: ["jiangsu-a-2022/q2"],
    linkedArsenalIds: ["bl-p-02", "bl-p-04", "phrase-conv-sm-15"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ALL_PROVINCES,
    errorCauses: ["grouping-weak", "audit-drift"],
    sourceNote: "2021 江苏两种绣花功夫示范 + 2024 江苏阅读推广/推销带练 + 2022 江苏代际关系分析实战。",
  },
];
