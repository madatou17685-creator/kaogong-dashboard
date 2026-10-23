/**
 * 第 1 章（c1）· 作者稿生成（M12.2a）
 *
 * 第 1 章 12 个无选项讲解题全部用 accordion 呈现，不硬凑选择题。
 * 只使用现有块；不写 argument-structure / argument-sort。
 */
import {
  accordionBlock,
  argumentSortBlock,
  argumentStructureBlock,
  p,
  pdfBlock,
  t,
  writePage,
} from "./gen-lib.mjs";

const c1p1 = "lunzheng-c1-p1";
const c1p2 = "lunzheng-c1-p2";

const explainItems = [
  {
    title: "2020.江苏 · 社交软件与健康",
    summary: "相关 → 因果：使用社交软件的人患病概率低，所以社交软件有利于健康。",
    content: [
      "论据：使用社交软件的人，同时患病概率低。结论：社交软件是患病概率低的原因。",
      "这是一句式“相关→因果”。支持要补机制（社交软件带来什么，导致健康）；削弱可以指出另有他因（使用社交软件的人本来就更年轻/更有钱）或因果倒置。",
    ],
  },
  {
    title: "2020.四川 · 养宠物与幸福感",
    summary: "相关 → 因果：养宠物的家庭幸福感高，所以养宠物提升幸福感。",
    content: [
      "论据：饲养宠物的家庭，成员幸福感普遍更高。结论：饲养宠物有助于提升家庭幸福感。",
      "相关不等于因果。支持要说明养宠物如何带来幸福感；削弱可以指出幸福感高的人本来就更愿意养宠物（因果倒置），或另有他因。",
    ],
  },
  {
    title: "2020.浙江 · 社交媒体与孤独",
    summary: "相关 → 因果：使用时间越长越孤独，所以使用时间是孤独的原因。",
    content: [
      "论据：每天使用社交媒体超过 120 分钟的人，孤独感约为少于 30 分钟者的两倍。结论：使用时间是感到孤独的原因。",
      "同样是一句式“相关→因果”。支持要补“使用社交媒体→孤独”的机制；削弱可以指出孤独的人更倾向于刷社交媒体（因果倒置）。",
    ],
  },
  {
    title: "2019.浙江 · 地球转速与强震",
    summary: "相关 → 因果：转速放缓时强震增多，所以转速放缓导致强震。",
    content: [
      "论据：地球转速放缓的同时伴随强震增多。结论：地球转速放缓导致强震多发。",
      "这是“两组现象同时出现”的因果推理。支持要补转速放缓如何触发强震；削弱可以指出另有他因，或强震导致转速变化（因果倒置）。",
    ],
  },
  {
    title: "2025.省联考 · 睡眠与癌症",
    summary: "相关 → 因果：睡眠短的人患癌风险高，所以睡眠短导致癌症风险升高。",
    content: [
      "论据：夜间睡眠少于 6 小时的人患癌风险升高 41%；从不午睡的人风险升高 60%。结论：睡眠短导致癌症风险升高。",
      "这是一句式“相关→因果”。支持要补睡眠影响免疫/激素的机制；削弱可以指出患癌风险高的人本来就睡不好（因果倒置），或另有他因。",
    ],
  },
  {
    title: "2023.省联考 · 盐与寿命",
    summary: "相关 → 因果：吃盐多的人寿命短，所以吃盐多导致死亡风险高。",
    content: [
      "论据：吃盐多的男性预期寿命减少 1.5 岁、女性减少 2.28 岁，过早死亡风险增加 28%。结论：吃盐越多，死亡风险越高、预期寿命越低。",
      "支持要补高盐→高血压/心血管病的机制；削弱可以指出吃盐多的人同时有其他不健康习惯（另有他因）。",
    ],
  },
  {
    title: "2020.省联考 · 绿茶与心血管",
    summary: "相关 → 因果：喝茶多的人中风风险低，所以常喝绿茶有益心血管。",
    content: [
      "论据：有喝绿茶习惯者患心脏和中风的风险低 20%，死于心脏病和中风的风险低 22%。结论：常喝绿茶有益心血管。",
      "支持要补绿茶成分（茶多酚等）如何保护心血管；削弱可以指出喝茶多的人生活方式本来就更健康（另有他因）。",
    ],
  },
  {
    title: "2015.山东 · 咖啡与心脏病",
    summary: "相关 → 因果：喝咖啡多的人心脏病比例高，所以过量咖啡增加心脏病风险。",
    content: [
      "论据：每天喝 5 杯以上咖啡的人，患心脏病比例明显高于从不喝咖啡的人。结论：过量饮用咖啡会增加患心脏病的风险。",
      "支持要补咖啡因→心率/血压的机制；削弱可以指出喝咖啡多的人同时压力更大、吸烟更多（另有他因）。",
    ],
  },
  {
    title: "2025.国考 · PM2.5 与癌症",
    summary: "机制 → 结论：PM2.5 导致炎症/氧化应激，所以 PM2.5 增加癌症风险。",
    content: [
      "论据：PM2.5 会导致脏器的炎症和氧化应激反应。结论：PM2.5 增加癌症风险。",
      "这是一句式“机制→结果”。支持/前提要补“炎症和氧化应激是致癌危险因素”；削弱可以指出炎症/氧化应激与癌症无关。",
    ],
  },
  {
    title: "2024.广东 · 投诉渠道与直播违法",
    summary: "措施 → 效果：拓宽投诉渠道，所以直播违法现象会减少。",
    content: [
      "论据：相关部门拓宽了消费者的投诉渠道。结论：直播带货中违法现象将有所减少。",
      "这是“措施→效果”的论证。前提要补“投诉渠道能遏制违法”；削弱可以指出投诉渠道没人用、或平台不受投诉影响。",
    ],
  },
  {
    title: "2023.国考 · PAPH1 与抗旱",
    summary: "机制 → 结论：PAPH1 影响离子流速，所以它在抗旱性中起关键作用。",
    content: [
      "论据：有 PAPH1 基因则离子流速高，消除该基因则流速低。结论：PAPH1 基因在杂草稻抗旱性中发挥关键作用。",
      "支持和前提要补“离子流速越高，抗旱性越强”；削弱可以指出离子流速与抗旱性无关。",
    ],
  },
  {
    title: "2024.省联考 · 二手烟与智力",
    summary: "机制 → 结论：二手烟增加可替宁，所以影响儿童智力发育。",
    content: [
      "论据：二手烟暴露水平相同的情况下，儿童血液中可替宁含量是成人的 1 倍以上。结论：儿童暴露于二手烟会影响其智力发育水平。",
      "前提要补“可替宁增加→阅读、数学和推理能力下降”；削弱可以指出可替宁与智力无关。",
    ],
  },
];

const page1 = {
  id: c1p1,
  nodeId: `lunzheng-${c1p1}`,
  title: "论证推理的解题步骤与底层结构",
  subtitle: "第 1 章 · 原稿 pp.10–12",
  accessLevel: "free",
  accessible: true,
  intro: t(
    "第 1 章先把“怎么读一道论证题”固定下来：先找结论，再找论据，再看问法，最后预判选项。本页的 5 个讲解题只做结构拆解，不做选择题。",
  ),
  sectionNav: {
    title: "本页导航",
    items: [
      { id: "s1", label: "分值与时序", targetBlockId: `${c1p1}-b1` },
      { id: "s2", label: "解题步骤", targetBlockId: `${c1p1}-b2` },
      { id: "s3", label: "一句式 vs 两句式", targetBlockId: `${c1p1}-b4` },
      { id: "s4", label: "结构拆解", targetBlockId: `${c1p1}-as01` },
      { id: "s5", label: "结构拆解 5 例", targetBlockId: `${c1p1}-exp` },
      { id: "s6", label: "分类互动", targetBlockId: `${c1p1}-sort01` },
      { id: "s7", label: "原稿 p10–p12", targetBlockId: `${c1p1}-pdf-01` },
    ],
  },
  blocks: [
    {
      id: `${c1p1}-b1`,
      type: "section-heading",
      title: "论证推理的分值与战略意义",
      subtitle: "占逻辑判断约七成，是备考的重中之重",
    },
    {
      id: `${c1p1}-b2`,
      type: "prose",
      title: "固定读题顺序",
      paragraphs: p(
        "论证推理是“会做 30 秒，不会做 3 分钟也可能错”的题型。它的固定套路不在文字里，而在论据和结论的结构里。",
        "读题顺序固定为：找结论 → 找论据 → 看问法 → 预判选项。先预判，再看选项，可以避免被长选项带着走。",
      ),
    },
    {
      id: `${c1p1}-b3`,
      type: "flow",
      title: "四步读题法",
      steps: [
        { title: "找结论", description: t("“因此/所以/认为/据此”后面的句子。") },
        { title: "找论据", description: t("结论之前的事实、实验、调查、背景。") },
        { title: "看问法", description: t("支持、削弱、前提、解释、评价。") },
        { title: "预判选项", description: t("先想缺哪一段，再看选项。") },
      ],
    },
    {
      id: `${c1p1}-b4`,
      type: "compare",
      title: "一句式 vs 两句式",
      leftTitle: "一句式",
      rightTitle: "两句式",
      leftItems: [
        { content: t("论据是实验数据、背景信息或两个同时发生的事实。") },
        { content: t("结论包含完整推理，论据与结论没有明显重复。") },
        { content: t("支持可以只针对结论；削弱可以指出另有他因。") },
      ],
      rightItems: [
        { content: t("论据和结论都包含推理，并且前一半或后一半重复。") },
        { content: t("支持要把论据的关键词接到结论上。") },
        { content: t("不能只支持结论，否则论据没有参与推理。") },
      ],
    },
    argumentStructureBlock({
      id: `${c1p1}-as01`,
      title: "结构拆解：鲸与恒温动物",
      prompt: "这是一个最简单的三段论。给每句话选择角色。",
      segments: [
        {
          id: "s1",
          text: "所有哺乳动物都是恒温动物。",
          role: "premise",
        },
        {
          id: "s2",
          text: "鲸是哺乳动物。",
          role: "premise",
        },
        {
          id: "s3",
          text: "所以鲸是恒温动物。",
          role: "conclusion",
        },
        {
          id: "s4",
          text: "以下哪项如果为真，最能支持上述结论？",
          role: "question",
        },
      ],
      explanation: [
        "前两句都是论据；“所以”后是结论；最后一句是提问句，不是论证的一部分。",
        "三段论的结论由两个前提共同推出，少一个前提就不成立；这和论证题里的“缺桥”是同一件事。",
      ],
    }),
    accordionBlock({
      id: `${c1p1}-exp`,
      title: "结构拆解：5 个无选项讲解题",
      items: explainItems.slice(0, 5),
    }),
    argumentSortBlock({
      id: `${c1p1}-sort01`,
      title: "分类练习：把句子放回结构",
      prompt: "把下面四句话分别放入背景信息、论据、结论、提问句。",
      buckets: [
        { id: "background", label: "背景信息", tone: "neutral" },
        { id: "premise", label: "论据", tone: "positive" },
        { id: "conclusion", label: "结论", tone: "positive" },
        { id: "question", label: "提问句", tone: "neutral" },
      ],
      items: [
        {
          id: "i1",
          text: "某研究调查了 1000 名成年人。",
          bucket: "background",
          note: "交代研究对象，本身不推出结论。",
        },
        {
          id: "i2",
          text: "每天步行 8000 步的人，心血管疾病风险更低。",
          bucket: "premise",
          note: "这是支持结论的事实/数据。",
        },
        {
          id: "i3",
          text: "因此，步行有助于保护心血管。",
          bucket: "conclusion",
          note: "“因此”后是结论。",
        },
        {
          id: "i4",
          text: "以下哪项如果为真，最能削弱上述结论？",
          bucket: "question",
          note: "这是问法，不是论据。",
        },
      ],
      explanation: [
        "背景信息只交代对象；论据要能推出结论；结论是作者的观点；提问句是考官的问法。",
      ],
    }),
    pdfBlock(c1p1, 10, 0),
    pdfBlock(c1p1, 11, 1),
    pdfBlock(c1p1, 12, 2),
    {
      id: `${c1p1}-cta`,
      type: "cta-panel",
      title: "下一页：三要三不要与读题顺序",
      content: p("把方法落到每天的练习：哪些动作要坚持，哪些误区要避开。"),
      actions: [{ label: "继续第 1 章", targetPageId: c1p2 }],
    },
  ],
};

const page2 = {
  id: c1p2,
  nodeId: `lunzheng-${c1p2}`,
  title: "三要三不要、备考误区与读题顺序",
  subtitle: "第 1 章 · 原稿 pp.13–14",
  accessLevel: "free",
  accessible: true,
  intro: t(
    "这一页把第 1 章的 12 个讲解题补齐，并给出可执行的三要三不要。重点不是记住结论，而是能复述“论据—结论—问法”。",
  ),
  sectionNav: {
    title: "本页导航",
    items: [
      { id: "s1", label: "三要三不要", targetBlockId: `${c1p2}-b1` },
      { id: "s2", label: "读题顺序", targetBlockId: `${c1p2}-b2` },
      { id: "s3", label: "结构拆解 7 例", targetBlockId: `${c1p2}-exp` },
      { id: "s4", label: "原稿 p13–p14", targetBlockId: `${c1p2}-pdf-01` },
    ],
  },
  blocks: [
    {
      id: `${c1p2}-b1`,
      type: "key-point",
      title: "三要三不要",
      points: [
        { content: t("要理解考点和底层逻辑；不要用阅读理解刷题。") },
        { content: t("要先把日常发散的思维收敛成严谨的逻辑；不要脑补。") },
        { content: t("要复盘考官出题的思考过程；不要只关注选什么。") },
      ],
    },
    {
      id: `${c1p2}-b2`,
      type: "tip",
      variant: "info",
      title: "读题顺序与复盘",
      content: p(
        "先找结论，再找论据，再看问法。做完之后复盘三件事：这道题的论据和结论各是什么？正确选项补的是哪一段？错误选项是方向反了、只支持结论，还是另有他因？",
        "做题慢、总错通常不是“题做得少”，而是没有理解文中的推理、不熟悉正确选项的陈述模式、忽略结论的主题/结果范围，或者疯狂脑补。",
      ),
    },
    accordionBlock({
      id: `${c1p2}-exp`,
      title: "结构拆解：7 个无选项讲解题",
      items: explainItems.slice(5),
    }),
    pdfBlock(c1p2, 13, 0),
    pdfBlock(c1p2, 14, 1),
    {
      id: `${c1p2}-cta`,
      type: "cta-panel",
      title: "下一章：二句式推理结构",
      content: p("第 2 章开始练真正的二句式：补全、建立联系、指出异同。"),
      actions: [{ label: "进入第 2 章", targetPageId: "lunzheng-c2-p1" }],
    },
  ],
};

writePage(page1);
writePage(page2);
