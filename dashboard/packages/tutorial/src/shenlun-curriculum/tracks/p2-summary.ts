import { pickMethodBlock } from "../helpers.ts";
import type { ShenlunLesson } from "../types.ts";

const ALL_EXAMS = ["guokao", "jiangsu-a", "zhejiang-a", "guangdong"] as const;

/**
 * 篇 02 · 归纳概括题（04–06）
 */
export const P2_SUMMARY_LESSONS: readonly ShenlunLesson[] = [
  {
    slug: "sl-04-summary-single",
    order: 4,
    code: "04",
    trackId: "summary",
    title: "单一要素概括（做法 / 问题 / 原因 / 成效）",
    shortTitle: "单一要素概括",
    subtitle: "问啥答啥不串台 · 零空帽直列要点 · 严防把做法抄成成效",
    durationMin: 9,
    mantra: "归纳概括不戴空帽，单要素题只留所问那一栏，问成效狠砍筹备过程。",
    triggerCard: {
      summary:
        "单一要素题（只问做法、只问问题、只问原因或只问成效）考的就是「精准筛选 + 极致保原词」：绝不写开场白，直奔要点一条一事。",
      signals: [
        "问「做法/举措/经验」：抓主体的具体动作（搭建、出台、推行、完善），把背景与结果压到最短。",
        "问「成效/作用/变化」：抓动作之后的客观改变（增长、提速、满意、焕新、增收），动作只留极简定语甚至全删。",
        "问「体现/特点/方面」：顺着材料产业链或流程维度逐层抽取（如能源→制造→设计→供应链）。",
      ],
      redLines: [
        "开头写“根据给定材料，主要做法有以下几点：”纯属浪费 15 个字数格，阅卷零分。",
        "单条超过 45–50 字时立刻自查：大概率是掺了例子细节，或者把两件事揉成了一条。",
        "不要把「举措」当「成效」：举办非遗集市是做法，带动营收翻番、青年回流才是成效！",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m05-steps", "一、归纳概括五步标准作战流程"),
      {
        id: "sl04-element-guard",
        type: "compare",
        title: "二、防串台对照：问「成效」时如何剔除「做法」水分",
        leftTitle: "常见失分写法（做法充成效）",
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
            label: "数字服务",
            left: "依托数字文旅平台，游客扫码可预约门票并收听语音导览。",
            right: "服务口碑提质：预约导览更便捷，投诉响应提速，游客满意度跃升。",
            why: "建平台是手段，便捷、提速、满意度跃升才是结果。",
          },
          {
            label: "生态治理",
            left: "村里关停了十几家小石矿，覆土种树并引山泉水建湿地公园。",
            right: "实现生态美与百姓富双赢：矿山生态修复，文旅分红带动村集体增收三倍。",
            why: "关停和种树是做法；若问成效必须突出生态修复与集体增收。",
          },
        ],
      },
    ],
    guidedExample: {
      questionKey: "guangdong-shishi-2026/q1",
      kind: "small",
      focusNote:
        "带练 2026 广东真题「“绿色工厂”的“绿”体现在哪些方面」：跟学如何沿着能源、制造、设计、供应链全链条提取单一要素特征。",
      writeTaskTitle: "亲手写出 2026 广东 Q1 完整答案",
      writeTaskPrompt:
        "参考第 3 步归并骨架，用前置四字特征词 + 材料硬核表现，在 200 字内完整写清“绿色工厂”的“绿”体现在哪些方面。",
      writeTargetChars: 200,
      writePlaceholder: "1. 能源绿色化：……\n2. ……",
    },
    practiceKeys: ["guangdong-shishi-2024/q1", "zhejiang-a-2021/q1"],
    linkedArsenalIds: ["bl-m-01", "bl-m-05", "phrase-conv-gd-06"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ALL_EXAMS,
    errorCauses: ["process-as-result", "material-miss"],
    sourceNote: "融合归纳概括五步法、防串台对照与 2026 广东真题全步带练。",
  },
  {
    slug: "sl-05-summary-compound",
    order: 5,
    code: "05",
    trackId: "summary",
    title: "复合要素与「一段话」高密概括",
    shortTitle: "复合要素与一段话",
    subtitle: "方式+成效成对闭环 · 去序号分号串联 · 250–300 字挤掉水分",
    durationMin: 9,
    mantra: "双要素必须成对闭环不拆散；一段话去序号不换行，靠「前置短语 + 分号」见骨。",
    triggerCard: {
      summary:
        "江苏 A 等省考最爱把「双要素（如方式+成效、现象+收获）」和「请用一段话」叠加在一起，既考成对逻辑，又考极限控字。",
      signals: [
        "看到「A 与相应 B」（如创新方式与相应成效）：每条内部必须「方式 + 成效」成对写全，不能前一半全写方式、后一半全堆成效。",
        "看到「用一段话」：全文只能有 1 个自然段（绝不回车换行、绝不写 1. 2. 3. 或小标题）。",
        "节奏控制：一段话里用「分号（；）」串联 4–5 组核心句，每组开头用 4–6 字定类短语让阅卷人一眼看清分层。",
      ],
      redLines: [
        "在要求「一段话」的题目里分成 1. 2. 3. 四段书写，直接触发形式扣分。",
        "遇到 3 个品牌/案例只抄品牌名，不抽象提炼出三者背后不同的“创新方式”，会丢掉核心概括分。",
        "在一段话开头写“随着经济的发展，中国品牌采取了如下方式并取得成效：”——空帽直废 25 字！",
      ],
    },
    teachBlocks: [
      pickMethodBlock("m05-anatomy", "一、真题切片解剖：复合要素如何留双闭环、砍故事"),
      pickMethodBlock("m05-diff", "二、红笔压字实操：250 字「一段话」挤掉 50 字水分"),
      pickMethodBlock("m05-callout", "三、跨省实战提醒：江苏一段话 vs 浙江/广东分条概括"),
    ],
    guidedExample: {
      questionKey: "jiangsu-a-2024/q1",
      kind: "small",
      focusNote:
        "重点带练 2024 江苏 A Q1「一段话 + 新现象与群体收获双要素」：看第 3 步如何把不同阅读场景的「现象 → 群体收获」成对闭合、高密压进 250 字一段话。",
      writeTaskTitle: "亲手写出 2024 江苏 A Q1「一段话」完整成稿",
      writeTaskPrompt:
        "严格遵守「一段话、不分条、不加序号、不写空帽」，用分号串联各场景「阅读新现象 → 对应群体收获」双闭环，控制在 250 字以内。",
      writeTargetChars: 250,
      writePlaceholder: "（一段话连贯书写，用分号隔开各阅读新现象与群体收获……）",
    },
    practiceKeys: ["jiangsu-a-2023/q1", "jiangsu-a-2022/q1"],
    linkedArsenalIds: ["bl-m-03", "bl-m-05"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ["jiangsu-a", "guokao"],
    errorCauses: ["word-overflow", "grouping-weak", "process-as-result"],
    sourceNote: "融合江苏 A「一段话」四刀压字与 2024 江苏 A Q1 完整真卷全步带练。",
  },
  {
    slug: "sl-06-summary-inspiration",
    order: 6,
    code: "06",
    trackId: "summary",
    title: "启示类概括（经验中观化转化）",
    shortTitle: "启示类概括",
    subtitle: "他山之石变普适做法 · 去专名去行业 · 保留通用机制与前置词",
    durationMin: 8,
    mantra: "启示 = 从故事里提炼可复制的对策；去掉地名和具体行当，保留通用机制与前置词。",
    triggerCard: {
      summary:
        "看到「提供了哪些启示 / 可借鉴经验」，本质仍是归纳概括（以正面成功做法为主、反面教训反推为辅），唯一升级动作是把专有故事「适度中观化」。",
      signals: [
        "成功案例题：逐段抽出成功做法 → 去掉地名与具体行当词 → 转化为「科技赋能保鲜冷链、延伸精深加工、多元业态融合」等普适表达。",
        "反面教训题：把错误原因逐一反推为正面警示做法（如「坚持实事求是科学论证，杜绝盲目跟风」）。",
        "句式标准：「前置 4–8 字通用理念/抓手 + 冒号 + 具体可复制路径（保留材料通用动词）」。",
      ],
      redLines: [
        "照抄行业专名（把地方特产具体细节原封不动照搬），未完成中观化转化会丢采分点。",
        "过度拔高为空口号（只写“要科技创新、要重视人才”），丢掉材料里具体的可复制机制词。",
      ],
    },
    teachBlocks: [
      {
        id: "sl06-steps",
        type: "steps",
        title: "一、启示类概括四步转化 SOP",
        steps: [
          {
            title: "判对象边界",
            action: "看清经验/启示服务「谁」（如县域特色产业 / 青年创业 / 乡村治理），决定去行业化的尺度。",
          },
          {
            title: "抓成功做法 + 反面教训",
            action: "通读材料，正面经验直接提取，若材料夹杂弯路失败则反推成正面警示。",
          },
          {
            title: "适度中观化（去专名、留机制）",
            action: "把「具体物产/设备」替换为上位词，同时保留「科研攻关、保鲜冷链、全产业链」等硬核动词与机制。",
          },
          {
            title: "前置提炼 + 就近并条",
            action: "按 2–3 行/句估算条数，每条前置 4–8 字普适性短语。",
          },
        ],
      },
      {
        id: "sl06-compare",
        type: "compare",
        title: "二、中观化尺度拿捏：太具体 vs 太空泛 vs 恰到好处",
        leftTitle: "两类失分极端",
        rightTitle: "恰到好处的中观启示",
        leftTone: "negative",
        rightTone: "positive",
        pairs: [
          {
            label: "过分具象",
            left: "用机器鸭代替人工巡水稻田除草，举办稻田艺术节和露营节。",
            right: "坚持科技赋能，引入人工智能、物联网等新技术实现无人化智能化管理、降本增效；依托主业引入文旅等多元业态，推动全产业链融合。",
            why: "去掉具体行当局限，同时完整保留人工智能、降本增效、全产业链等高分原词。",
          },
          {
            label: "过分空泛",
            left: "要重视人才、有社会担当、积极创新发展。",
            right: "重视青年人才培养，吸引知识型技术型生力军重塑行业形象；紧抓国家战略机遇，厚植家国情怀与社会担当。",
            why: "空喊四字口号命中不了细颗粒采分词，必须「普适帽 + 材料通用机制」结合。",
          },
        ],
      },
      {
        id: "sl06-mfarm-case",
        type: "material-anatomy",
        title: "三、经典启示题示范解剖：2020 国考「M 农场对青年创业的启示」",
        sourceLabel: "2020 国考副省 Q2（300 字）",
        promptSummary: "M 农场的案例为新时代青年创业提供了哪些启示？（如何完成“去水稻/农业化 → 保留通用创业机制”？）",
        segments: [
          {
            text: "创立之初，M 农场就将人工智能引入水稻种植阶段，使用田间机器鸭代替人工巡田除草，",
            role: "trap",
            tag: "去农业专名",
            note: "“水稻种植、机器鸭巡田除草”属具体农业细节，写给青年创业启示须抽象为高新技术赋能。",
          },
          {
            text: "使用物联网技术建立生长模型，实现了无人化、智能化管理，效率提高、成本降低。",
            role: "point",
            tag: "启示 1 · 科技赋能",
            note: "保留通用机制：引入人工智能、物联网等高新技术实现智能化管理、降本增效。",
          },
          {
            text: "以生态稻田为基础，引入旅游、文化、艺术等多元化产业，打造“一二三产业”高度融合的新型全产业链模式。",
            role: "point",
            tag: "启示 2 · 全链融合",
            note: "去掉“生态稻田”，提炼为：依托主业引入文旅艺术等多元业态，推动全产业链融合。",
          },
          {
            text: "农场培养了一批平均年龄 27 岁的知识型、技术型“新型农民”，成为创业生力军。",
            role: "point",
            tag: "启示 3 · 青年人才",
            note: "提炼为：重视培养与吸引知识型、技术型青年人才，重塑行业形象。",
          },
          {
            text: "新时代的创业者一定要紧抓国家乡村振兴战略机遇，有社会担当，做对国家和社会有意义的事。",
            role: "point",
            tag: "启示 4 · 战略担当",
            note: "直接保留原词：顺应国家重大发展战略，厚植家国情怀与社会担当。",
          },
        ],
        takeaway:
          "示范四条成稿：①科技赋能降本增效 ②多元融合延伸全产业链 ③引育知识型技术型青年人才 ④紧抓国家战略勇担社会责任。下一步带练用 2025 广东县镇荔枝「土特产」真题，让你在真实地方产业故事里亲手演练同类「故事→可复制经验」抽象功力！",
      },
    ],
    guidedExample: {
      questionKey: "guangdong-xianzhen-2025/q1",
      kind: "small",
      focusNote:
        "带练 2025 广东县镇 Q1「A 县做好荔枝“土特产”文章的主要做法」：本题与启示类共用底层动作——从鲜活乡村产销故事里剔除流水账、抽象提炼「保鲜科技 / 精深加工 / 品牌营销 / 联农带农」等可迁移的经验骨架。",
      writeTaskTitle: "亲手写出 2025 广东县镇 Q1 经验概括全稿",
      writeTaskPrompt:
        "结合前 3 步拆出的技术保鲜、精深加工、品牌营销与联农带农等归并桶，在 200 字内写出凝练规范的做法经验清单。",
      writeTargetChars: 200,
      writePlaceholder: "1. 前置经验词：具体可复制做法……\n2. ……",
    },
    practiceKeys: ["zhejiang-a-2021/q1", "jiangsu-a-2025/q1"],
    linkedArsenalIds: ["bl-m-01", "bl-m-05", "phrase-conv-gd-11"],
    cheatsheetTabId: "compress-expr",
    highFreqFor: ["guokao", "guangdong", "jiangsu-a"],
    errorCauses: ["process-as-result", "grouping-weak"],
    sourceNote: "融合启示类中观化转化规则与 2025 广东县镇特色产业真题带练。",
  },
];
