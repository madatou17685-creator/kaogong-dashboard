/**
 * 导学（c0）· 作者稿生成（M12.2a）
 *
 * 只使用现有块：section-heading / prose / key-point / flow / compare /
 * example-reveal / accordion / pdf-page / cta-panel。
 * 不写 argument-structure / argument-sort（M12.3 再接入）。
 */
import {
  accordionBlock,
  argumentSortBlock,
  argumentStructureBlock,
  exampleBlock,
  p,
  pdfBlock,
  question,
  t,
  writePage,
} from "./gen-lib.mjs";

const Q = {
  q001: {
    answer: "C",
    analysis: [
      "题干结构：论据是“甲醛胁迫下光合速率降低、叶绿素下降，抗性越弱下降越快”，结论是“甲醛污染对室内植物的影响与抗性强弱有关”。问反驳，优先找另有他因。",
      "C 指出影响取决于叶片大小，而不是抗性，直接削弱结论中的因果关系。A 反而支持抗性与甲醛吸收有关；B 只说明叶绿素是评价指标；D 解释光合速率与叶绿素的关系，支持论据。",
    ],
    notes: {
      C: ["另有他因：叶片大小才是决定因素", "positive"],
      A: ["说明抗性越好越能吸收甲醛，反而支持", "neutral"],
      B: ["只说明叶绿素是评价指标，未触及因果", "neutral"],
      D: ["解释论据机制，支持原论证", "neutral"],
    },
  },
  q002: {
    answer: "D",
    analysis: [
      "题干结构：论据是“疟原虫感染率与癌症死亡率负相关”以及小鼠实验“感染后生存时间增加”，结论是“疟原虫感染可以治疗癌症”。问支持，需要补机制或搭桥。",
      "D 提供机制：疟原虫激活 NK 细胞，NK 细胞同时杀死疟原虫和癌细胞，直接把“感染”与“抗癌”接上。A 方向相反；B、C 都在削弱动物实验的外推。",
    ],
    notes: {
      D: ["机制：NK 细胞可同时杀死疟原虫和癌细胞", "positive"],
      A: ["方向相反：感染率高，癌症死亡率也高", "negative"],
      B: ["削弱：实验短、长期安全性未知", "negative"],
      C: ["削弱：动物实验有效不等于人体有效", "negative"],
    },
    answerSource: "logic-only",
  },
  q003: {
    answer: "B",
    analysis: [
      "题干结构：论据是“牙龈损伤程度与海马体体积下降有直接关系”，结论是“预防牙龈炎有助于预防老年痴呆”。问支持，需要说明牙龈炎如何影响大脑。",
      "B 提供机制：导致牙龈炎的细菌可以入侵脑组织并损伤神经细胞，支持“牙龈炎→老年痴呆”的因果方向。C 是因果倒置（痴呆导致忘记刷牙），属于削弱。",
    ],
    notes: {
      B: ["机制：细菌入脑并损伤神经细胞", "positive"],
      A: ["只说明牙龈炎影响其他器官，与痴呆无关", "neutral"],
      C: ["因果倒置：痴呆→忘记刷牙→牙龈炎", "negative"],
      D: ["只说明痴呆可能由躯体疾病引起", "neutral"],
    },
  },
  q004: {
    answer: "B",
    analysis: [
      "题干结构：论据是“金星云层没有足够的水蒸气维持已知生命形式”，结论是“金星不可能有生命”。问支持，需要强化“水确实不足”。",
      "B 用数据说明金星云层水含量只有维持类地生命所需量的 1%，直接支持结论。A、C、D 都在给出相反或保留的证据。",
    ],
    notes: {
      B: ["数据强化：水含量仅为所需的 1%", "positive"],
      A: ["相反：水足够、温度适宜", "negative"],
      C: ["相反：磷化氢与生命有关", "negative"],
      D: ["保留：液态水可能维持 30 亿年", "negative"],
    },
  },
  q005: {
    answer: "A",
    analysis: [
      "题干结构：论据是“站立听课的学生比坐着的学生更专注”，结论是“站立有助于专注”。问支持，需要解释站立为什么能提高专注。",
      "A 给出机制：站立需要平衡身体、控制肌肉收缩，适度压力使注意力更集中。D 是自选择（活泼的学生更愿意站），反而削弱因果。",
    ],
    notes: {
      A: ["机制：站立→适度压力→注意力集中", "positive"],
      B: ["久坐伤脊柱，与专注无关", "neutral"],
      C: ["个别学生分心，削弱", "negative"],
      D: ["性格自选择，另有他因", "negative"],
    },
  },
  q006: {
    answer: "B",
    analysis: [
      "题干结构：论据是“可可含有茶碱和咖啡因”，结论是“可可让大脑更好运作、减轻压力和疼痛”。问支持，需要把成分与效果接上。",
      "B 提供机制：茶碱和咖啡因刺激大脑分泌内啡肽，内啡肽减压止痛。A 说咖啡因需要特定条件才有效，削弱；C、D 都没有接上可可成分。",
    ],
    notes: {
      B: ["机制：内啡肽减压止痛", "positive"],
      A: ["咖啡因需特定条件，削弱", "negative"],
      C: ["只说黑巧克力影响情绪，未接成分", "neutral"],
      D: ["运动与可可无关", "neutral"],
    },
  },
  q007: {
    answer: "B",
    analysis: [
      "题干结构：论据是“脑容量缩小”与“合作精神”，结论是“‘最友好者生存’导致脑容量缩小”。问支持，需要解释合作如何导致脑容量变小。",
      "B 给出链条：合作→攻击性减少→身体变轻→脑容量减少。A 是因果倒置（脑容量小→更合作），C、D 是另有他因。",
    ],
    notes: {
      B: ["机制：合作→攻击性下降→脑容量减少", "positive"],
      A: ["因果倒置：脑容量小→更合作", "negative"],
      C: ["另有他因：气温、体重", "negative"],
      D: ["另有他因：外部信息存储介质", "negative"],
    },
  },
};

const c0p1 = "lunzheng-c0-p1";
const c0p2 = "lunzheng-c0-p2";

const page1 = {
  id: c0p1,
  nodeId: `lunzheng-${c0p1}`,
  title: "逻辑判断考什么：考点与底层结构",
  subtitle: "导学 · 原稿 pp.1–4",
  accessLevel: "free",
  accessible: true,
  intro: t(
    "先解决三个问题：逻辑判断考什么、考点长什么样、拿到一道题先看什么。导学不背术语，只建立“论据—结论—选项模式”的底层结构。",
  ),
  sectionNav: {
    title: "本页导航",
    items: [
      { id: "s1", label: "考点与结构", targetBlockId: `${c0p1}-b1` },
      { id: "s2", label: "底层结构", targetBlockId: `${c0p1}-b2` },
      { id: "s3", label: "读题顺序", targetBlockId: `${c0p1}-b4` },
      { id: "s4", label: "真题演练", targetBlockId: `${c0p1}-q001` },
      { id: "s5", label: "结构拆解", targetBlockId: `${c0p1}-as01` },
      { id: "s6", label: "分类互动", targetBlockId: `${c0p1}-sort01` },
      { id: "s7", label: "原稿 p1–p4", targetBlockId: `${c0p1}-pdf-01` },
    ],
  },
  blocks: [
    {
      id: `${c0p1}-b1`,
      type: "section-heading",
      title: "逻辑判断考什么",
      subtitle: "形式逻辑 + 论证逻辑；论证题是公考逻辑判断的大头",
    },
    {
      id: `${c0p1}-b2`,
      type: "prose",
      title: "底层结构：论据 → 结论 → 选项模式",
      paragraphs: p(
        "论证推理题目占公考逻辑判断的七成左右。它难，不是因为文字长，而是因为大多数人用日常阅读理解去做题：既不知道题目的推理是什么，也不知道正确选项应该起什么作用。",
        "所有论证题都可以还原成三层：论据（已知什么）、结论（推出什么）、选项（考官想让你补哪一段）。形式逻辑考“翻译和推链”，论证逻辑考“论据到结论的那一步”。",
      ),
    },
    {
      id: `${c0p1}-b3`,
      type: "key-point",
      title: "考点的三个特征",
      points: [
        {
          content: t(
            "题干结构固定：同一考点的题目只有文字不同，论据和结论的结构相同。",
          ),
        },
        {
          content: t(
            "正确选项模式固定：支持通常搭桥或补机制，削弱通常指出不同、另有他因或因果倒置。",
          ),
        },
        {
          content: t(
            "有连续性和复现性：十多年真题里反复出现，才叫考点；只出现一次的“技巧”不是考点。",
          ),
        },
      ],
    },
    {
      id: `${c0p1}-b4`,
      type: "flow",
      title: "拿到一道论证题，先做什么",
      steps: [
        { title: "找结论", description: t("先找“因此/所以/认为/据此”后面的那句话。") },
        { title: "找论据", description: t("结论之前的事实、实验、调查、背景。") },
        { title: "看问法", description: t("支持、削弱、前提、解释、评价；问法决定选项方向。") },
        { title: "预判选项", description: t("先想“缺哪一段”，再看选项，避免被文字带走。") },
      ],
    },
    argumentStructureBlock({
      id: `${c0p1}-as01`,
      title: "结构拆解：运动与体能",
      prompt: "给下面四段文字选择角色：背景信息、论据、结论、提问句。",
      direction: "cause-to-effect",
      segments: [
        {
          id: "s1",
          text: "某研究招募了两组平时不运动的大学生。",
          role: "background",
        },
        {
          id: "s2",
          text: "A 组每天运动 30 分钟，B 组保持原样；三个月后 A 组体能测试成绩更好。",
          role: "premise",
        },
        {
          id: "s3",
          text: "因此，规律运动能提高体能。",
          role: "conclusion",
        },
        {
          id: "s4",
          text: "以下哪项如果为真，最能支持上述结论？",
          role: "question",
        },
      ],
      explanation: [
        "背景信息交代实验对象；A/B 两组的结果是论据；“因此”后是结论；最后一句是提问句，不是论证的一部分。",
        "支持方向：补“运动→体能提高”的机制；削弱方向：指出两组起点不同或另有他因。",
      ],
    }),
    exampleBlock({ pageId: c0p1, q: question("q001"), ...Q.q001 }),
    exampleBlock({ pageId: c0p1, q: question("q002"), ...Q.q002 }),
    exampleBlock({ pageId: c0p1, q: question("q003"), ...Q.q003 }),
    exampleBlock({ pageId: c0p1, q: question("q004"), ...Q.q004 }),
    argumentSortBlock({
      id: `${c0p1}-sort01`,
      title: "分类练习：咖啡与心脏病",
      prompt: "把下列陈述放入加强、削弱、无关三个桶。",
      buckets: [
        { id: "strengthen", label: "加强", tone: "positive" },
        { id: "weaken", label: "削弱", tone: "negative" },
        { id: "neither", label: "无关", tone: "neutral" },
      ],
      items: [
        {
          id: "i1",
          text: "咖啡因会使心率加快、血压升高。",
          bucket: "strengthen",
          note: "提供机制：咖啡因→心率/血压→心脏病。",
        },
        {
          id: "i2",
          text: "喝咖啡的人往往同时吸烟。",
          bucket: "weaken",
          note: "另有他因：吸烟才是心脏病风险来源。",
        },
        {
          id: "i3",
          text: "咖啡豆主要产自南美洲。",
          bucket: "neither",
          note: "产地与心脏病风险无关。",
        },
        {
          id: "i4",
          text: "戒掉咖啡后，这部分人的心脏病风险下降。",
          bucket: "strengthen",
          note: "前后对比支持因果。",
        },
      ],
      explanation: [
        "题干论证是“喝咖啡→心脏病风险更高”。加强要补机制或前后对比；削弱要指出另有他因；产地属于无关信息。",
      ],
    }),
    pdfBlock(c0p1, 1, 0),
    pdfBlock(c0p1, 2, 1),
    pdfBlock(c0p1, 3, 2),
    pdfBlock(c0p1, 4, 3),
    {
      id: `${c0p1}-cta`,
      type: "cta-panel",
      title: "下一页：考点分类与备考方法",
      content: p("把“知道考什么”变成“每天怎么练”：三大境界、三要三不要、读题顺序。"),
      actions: [{ label: "继续导学", targetPageId: c0p2 }],
    },
  ],
};

const page2 = {
  id: c0p2,
  nodeId: `lunzheng-${c0p2}`,
  title: "考点分类与备考方法：三大境界",
  subtitle: "导学 · 原稿 pp.5–9",
  accessLevel: "free",
  accessible: true,
  intro: t(
    "这一页把备考方法落到可执行的读题顺序：先看结构，再看问法，最后预判选项。做题不是选对眼前这道题，而是看懂考官想考什么。",
  ),
  sectionNav: {
    title: "本页导航",
    items: [
      { id: "s1", label: "三大境界", targetBlockId: `${c0p2}-b1` },
      { id: "s2", label: "初阶 vs 高阶", targetBlockId: `${c0p2}-b2` },
      { id: "s3", label: "三要三不要", targetBlockId: `${c0p2}-b3` },
      { id: "s4", label: "真题演练", targetBlockId: `${c0p2}-q005` },
      { id: "s5", label: "p5 答案汇总", targetBlockId: `${c0p2}-sum` },
      { id: "s6", label: "原稿 p5–p9", targetBlockId: `${c0p2}-pdf-01` },
    ],
  },
  blocks: [
    {
      id: `${c0p2}-b1`,
      type: "section-heading",
      title: "备考方法：做题三大境界",
      subtitle: "从“凭感觉”到“看考点”，再到“预判选项”",
    },
    {
      id: `${c0p2}-b2`,
      type: "compare",
      title: "初阶 vs 高阶",
      leftTitle: "初阶：凭阅读理解",
      rightTitle: "高阶：看结构",
      leftItems: [
        { content: t("不知道考什么，靠语感和排除法。") },
        { content: t("做完只记得答案，换故事就不会。") },
        { content: t("慢，且正确率不稳定。") },
      ],
      rightItems: [
        { content: t("先判断一句式/两句式，再找论据和结论。") },
        { content: t("知道正确选项长什么样，看选项前能预判。") },
        { content: t("快，且能复用到同考点的题。") },
      ],
    },
    {
      id: `${c0p2}-b3`,
      type: "key-point",
      title: "三要三不要",
      points: [
        { content: t("要理解考点和底层结构；不要用阅读理解刷题。") },
        { content: t("要先把日常发散的思维收敛成严谨的逻辑；不要脑补。") },
        { content: t("要复盘考官出题的思考过程；不要只关注选什么。") },
        { content: t("做题慢、总错的原因：没理解推理、不熟悉正确选项模式、忽略主题/结果范围、疯狂脑补。") },
      ],
    },
    exampleBlock({ pageId: c0p2, q: question("q005"), ...Q.q005 }),
    exampleBlock({ pageId: c0p2, q: question("q006"), ...Q.q006 }),
    exampleBlock({ pageId: c0p2, q: question("q007"), ...Q.q007 }),
    accordionBlock({
      id: `${c0p2}-sum`,
      title: "原稿 p5：老师答案汇总（不是完整题）",
      items: [
        {
          title: "2021.新疆 · 疟原虫与癌症",
          summary: "答案 D：激活 NK 细胞，同时杀死疟原虫和癌细胞。",
          content: [
            "这是 p3 完整题的答案汇总，不是一道新题。完整题干、选项与解析见本教程 c0-p1 的 2021.新疆。",
          ],
        },
        {
          title: "2024.省联考 · 牙龈炎与老年痴呆",
          summary: "答案 B：牙龈卟啉单胞菌可入侵脑组织、损伤神经细胞。",
          content: [
            "对应 p3 的完整题；B 提供“牙龈炎→脑损伤”的机制，支持“预防牙龈炎有助于预防老年痴呆”。",
          ],
        },
        {
          title: "2020.国考 · 站立听课与专注",
          summary: "答案 A：站立带来的适度压力使注意力更集中。",
          content: [
            "对应 p4 的完整题；A 解释站立为什么能提高专注，D 的“性格自选择”反而是削弱。",
          ],
        },
        {
          title: "2022.陕西 · 可可与减压",
          summary: "答案 B：茶碱和咖啡因刺激内啡肽分泌，内啡肽减压止痛。",
          content: [
            "对应 p4 的完整题；B 把“可可成分”与“减压止痛”接上，是最直接的机制支持。",
          ],
        },
        {
          title: "2020.江苏 · 最友好者生存",
          summary: "答案 B：合作→攻击性减少→身体变轻→脑容量减少。",
          content: [
            "对应 p5 的完整题；B 给出完整因果链，A 是因果倒置，C、D 是另有他因。",
          ],
        },
      ],
    }),
    pdfBlock(c0p2, 5, 0),
    pdfBlock(c0p2, 6, 1),
    pdfBlock(c0p2, 7, 2),
    pdfBlock(c0p2, 8, 3),
    pdfBlock(c0p2, 9, 4),
    {
      id: `${c0p2}-cta`,
      type: "cta-panel",
      title: "下一章：论证推理解题方法概论",
      content: p("从导学进入第 1 章：解题步骤、底层结构、三要三不要与读题顺序。"),
      actions: [{ label: "进入第 1 章", targetPageId: "lunzheng-c1-p1" }],
    },
  ],
};

writePage(page1);
writePage(page2);
