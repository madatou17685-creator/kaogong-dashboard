import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

/**
 * 篇 04 · 综合分析题（09–11）
 */
export const P4_ANALYSIS_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-09-analysis-interpret",
    order: 9,
    code: "09",
    trackId: "analysis",
    title: "词句理解题：3W「中好坏策」标准骨架",
    shortTitle: "词句理解（3W 骨架）",
    subtitle: "就近解释本质 · 中→好→坏→策依序排 · 有谁写谁不硬凑 · How 永非重点",
    durationMin: 10,
    mantra: "中好坏策，有谁写谁，不必求全，依序排列；解释去划线句前后找，对策一句封口。",
    triggerCard: {
      summary:
        "词句理解题（谈谈对“某句话/某个词”的理解）本质是「带逻辑顺序的高阶概括」：先用划线句前后半句解释含义，再顺材料正反展开，最后一句务实收束。",
      signals: [
        "中（What）：先解释划线句字面含义或本质，优先去划线句【紧邻的前后两句】找就近阐释，绝不自己硬编哲学定义。",
        "好 / 坏（Why）：严格服从材料偏向——材料全夸只写「好（意义/表现）」，全批只写「坏（问题/危害）」，正反皆有则先好后坏。",
        "策（How）：永远不是重点！材料尾段有现成对策可简抄 2 行；材料无对策时，用 1 句简短号召扣题收尾即可。",
        "分段规矩：≤200 字一般不分段连贯写完；≥250 字可按「解释段 / 分析展开段 / 结语段」清晰分段。",
      ],
      redLines: [
        "切忌把 3W 顺序写乱（如先写对策、再写意义、最后才解释句子含义），会直接丢逻辑条理分。",
        "材料压根没写问题或对策时，切忌为了凑齐 3W 强行自己编半页空洞对策。",
      ],
    },
    teachBlocks: [
      {
        id: "sl09-3w-flow",
        type: "steps",
        title: "一、词句理解「中 → 好 → 坏 → 策」四步展开流",
        steps: [
          {
            title: "中 · 定位划线句，就近解本质",
            action: "回到材料找到画线原句，扫其前后 2 句，把抽象比喻（如“桥梁”“精神资源”）翻译成直白实质含义。",
            tip: "占 2 行左右，开门见山直击本质。",
          },
          {
            title: "好 · 提炼正面意义 / 具体体现",
            action: "若材料展示积极作用或内涵维度，用分条或分号集中概括（保留材料引号专词）。",
          },
          {
            title: "坏 · 提炼问题 / 原因 / 隐忧",
            action: "若材料有转折指出不足或风险，紧接在正面之后客观概括；纯正面材料直接跳过此步。",
          },
          {
            title: "策 · 一句话收尾扣题",
            action: "材料有尾段实策简抄 1–2 句；无现成对策时只用 1 句话总结方向。",
          },
        ],
      },
      pickMethodBlock("m06-compare", "二、按材料情感偏向决定展开角度（有谁写谁，不硬凑）"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2026/q2",
      kind: "small",
      focusNote:
        "带练 2026 江苏 A Q2「从政府职能角度理解“标准是桥梁”」：重点跟学如何锁定“政府职能”限定视角，按「本质释义 → 桥梁多维作用 → 政府作为收束」有序落笔。",
      writeTaskTitle: "亲手写出 2026 江苏 A Q2 完整词句理解稿",
      writeTaskPrompt:
        "按「中（本质含义）→ 好/体现（政府如何借标准架桥联通）→ 策（一句收束）」结构，在 250 字内写出条理清晰的完整回答。",
      writeTargetChars: 250,
      writePlaceholder: "“标准是桥梁”意指……具体体现在：1. ……因此，政府应……",
    },
    practiceKeys: ["jiangsu-a-2023/q2", "zhejiang-a-2021/q2"],
    linkedArsenalIds: ["bl-m-07"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ["jiangsu-a", "guokao", "zhejiang-a"],
    errorCauses: ["grouping-weak", "audit-drift"],
    sourceNote: "融合 3W「中好坏策」十六字方针与 2026 江苏 A Q2 全步带练。",
  },
  {
    slug: "sl-10-analysis-evaluate",
    order: 10,
    code: "10",
    trackId: "analysis",
    title: "现象与观点评析题：辩证表态与正反透视",
    shortTitle: "现象与观点评析",
    subtitle: "评价题首句必亮态度 · 辩证看待有利有弊 · 避免偏激站队丢一半分",
    durationMin: 9,
    mantra: "评价题首句先表态，争论类必讲辩证看；先肯合理面、再指偏颇/隐忧，一句引导封口。",
    triggerCard: {
      summary:
        "看到「评价 / 评析 / 点评 / 看法 / 观点有无道理」，与词句理解的最大区别在于：首句必须亮明态度（支持 / 反对 / 辩证客观看待），绝不能含糊骑墙。",
      signals: [
        "网友/多方争论型（如粉丝文化、代际职业观）：90% 以上属「辩证看待 / 各自均有片面之处」，绝不可偏激一棍子打死某一方。",
        "展开顺次：「明确表态（中）→ 肯定积极/合理面（好）→ 指出隐忧/局限/片面处（坏）→ 一句话规范引导（策）」。",
        "态度词工具箱：完全支持（值得肯定/极具示范意义）；完全反对（不可取/有失偏颇）；辩证类（应理性辩证看待，其有利有弊 / 二者皆有片面之处）。",
      ],
      redLines: [
        "评价题通篇不表态，直接复述材料正反案例，会丢失核心“观点明确”分项。",
        "个人情绪上头强行一边倒批判，直接丢掉材料另一半积极面的全部采分点。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m06-subtypes", "一、综合分析三大高频子题型作战卡"),
      {
        id: "sl10-stance-table",
        type: "table",
        title: "二、评析题三种表态模式与骨架速查",
        columns: ["材料倾向", "首句表态示范", "主体展开结构", "结尾收束"],
        rows: [
          ["纯正面现象/做法", "这一做法值得肯定，体现了……", "集中展开 2–3 条积极意义/价值", "一句推广/坚持收束"],
          ["纯负面乱象/错误观点", "该观点有失偏颇（该现象亟待整治）", "点明实质危害 + 剖析深层原因", "1–2 句针对性纠偏"],
          ["正反并存 / 网友争论", "应辩证看待，其有利有弊（各有片面之处）", "一方面肯定合理/积极面；另一方面指出隐忧/局限", "一句统筹平衡、规范引导"],
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2019/q2",
      kind: "small",
      focusNote:
        "带练 2019 江苏 A Q2「评析网友对“粉丝文化”的观点」：重点跟学争论型评析如何「首句辩证定调 → 正反分栏采全点 → 一句引导收尾」。",
      writeTaskTitle: "亲手写出 2019 江苏 A Q2 辩证评析全稿",
      writeTaskPrompt:
        "按「明确辩证表态 → 肯定粉丝文化积极面 → 指出非理性乱象与偏颇 → 规范引导收束」完整作答，控制在 250 字以内。",
      writeTargetChars: 250,
      writePlaceholder: "网友观点各有片面之处，对粉丝文化应辩证看待。一方面……另一方面……因此应……",
    },
    practiceKeys: ["jiangsu-a-2025/q2", "jiangsu-a-2022/q2"],
    linkedArsenalIds: ["bl-m-07"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ["jiangsu-a", "guokao"],
    errorCauses: ["audit-drift", "grouping-weak"],
    sourceNote: "融合现象与观点辩证评析骨架及 2019 江苏 A Q2 经典网友争论真题带练。",
  },
  {
    slug: "sl-11-analysis-compare",
    order: 11,
    code: "11",
    trackId: "analysis",
    title: "对比与关系分析题：双对象立体破题",
    shortTitle: "对比与关系分析",
    subtitle: "破除两张皮割裂 · 同维度比差异 · 写清两者辩证联系与导向结论",
    durationMin: 9,
    mantra: "双对象分析切忌各写各的两张皮：先定性关系，再同维度比异同，最后亮价值导向。",
    triggerCard: {
      summary:
        "江苏 A 卷近年极爱考「双对象对比/关系题」（如两种“绣花功夫”比较、阅读推广 vs 阅读推销）：最大丢分坑是只罗列 A 和 B，却没写出「共同维度」与「深层关系」。",
      signals: [
        "黄金三步骨架：①总括定性（点明二者是本质相反/各有侧重/相辅相成）→ ②按【统一对比维度】（如目的/方式/结果/实质）成对比较 A 与 B → ③提炼价值导向或启示结论。",
        "拆找对比维度秘诀：看 A 与 B 在材料里都围绕什么展开——常见维度为「出发点/动机」「做法/手段」「实际效果」「体现的政绩观/价值观」。",
        "关系题信号词（A 与 B 的关系）：既写 A 对 B 的作用，也写 B 对 A 的反作用，再落到二者协同。",
      ],
      redLines: [
        "把对比题写成两段互不搭界的概括（上段只抄 A，下段只抄 B），没有共同维度对照，直接丢掉“比较分析”核心分。",
        "遇到正反对比题（真务实 vs 形式主义），漏写最后一句鲜明价值判断。",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m06-anatomy", "一、快速切片示意：比较分析怎么抽出统一“对比维度”"),
      pickMethodBlock("m06-table", "二、近六年江苏 A Q2 综合分析真实结构全景拆解"),
      {
        id: "sl11-compare-pattern",
        type: "compare",
        title: "三、对比题写法升级：两张皮罗列 vs 同维度立体对照",
        leftTitle: "低分两张皮写法",
        rightTitle: "高分同维度对照写法",
        leftTone: "negative",
        rightTone: "positive",
        pairs: [
          {
            label: "阅读推广 vs 阅读推销",
            left: "阅读推广是公益活动，推荐好书。阅读推销是商家卖书，想赚钱。",
            right: "二者在出发点、方式与效果上截然不同：①目的上，推广以公益惠民、涵养书香为旨，推销以商业逐利为导向；②方式上，推广重精挑好书与深度导读，推销重流量炒作与营销话术；③效果上，推广促成深度思考与终身阅读，推销易诱发功利焦虑与买而不读。",
            why: "抽出「目的 / 方式 / 效果」三大显性维度，一条对一条形成锋利对照，阅卷一目了然。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2021/q2",
      kind: "small",
      focusNote:
        "带练 2021 江苏 A Q2「两种“绣花功夫”比较」：重点跟学如何从两段故事抽出「出发点/方式/成效/实质」统一维度形成锋利对比。",
      writeTaskTitle: "亲手写出 2021 江苏 A Q2 双对象对比全稿",
      writeTaskPrompt:
        "按「总括定性（形似神异）→ 统一维度逐项对比两种绣花功夫 → 鲜明价值导向结论」在 250 字内完成作答。",
      writeTargetChars: 250,
      writePlaceholder: "两种“绣花功夫”形似神异，本质截然相反。1. 出发点不同：……2. 方式不同：……",
    },
    practiceKeys: ["jiangsu-a-2024/q2", "jiangsu-a-2020/q2"],
    linkedArsenalIds: ["bl-m-07"],
    cheatsheetTabId: "audit-reading",
    highFreqFor: ["jiangsu-a"],
    errorCauses: ["grouping-weak", "audit-drift"],
    sourceNote: "融合双对象三维度立体对比法与 2021 江苏 A Q2 经典真题全步带练。",
  },
];
