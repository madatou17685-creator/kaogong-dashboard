/**
 * 申论大作文 · 提纲训练数据（M26 / M32）
 *
 * 口径：
 *  - 江苏 6 道 A 真题只引用题库现有 Q4；浙江 5 道 A 真题只引用题库 Q3；广东 6 道真题（2024–2026 省市/县镇）只引用题库 Q3；
 *  - 参考标题 / 总论点 / 分论点从题库参考答案提炼：
 *      江苏、广东为袁东版范文，浙江为粉笔参考答案；
 *  - 每个分论点带一句原文锚点，构建 / 测试时校验能在 answerText 中找到；
 *  - 3 道跨省例题仍是江苏视图的方法示例，只读，不进入任何一省训练统计；
 *  - 不做评分、不预测分数。
 */
import type { ShenlunBankProvince } from "./shenlun-bank.ts";
import type { ShenlunTemplateGenre } from "./shenlun-templates.ts";
import {
  ESSAY_DRILL_ENRICHMENTS,
  type ShenlunEssayAlternativeAngle,
  type ShenlunEssayBodyAnatomy,
  type ShenlunEssayBodyLayer,
  type ShenlunEssayFlawComparison,
  type ShenlunEssayMaterialAnchor,
} from "./shenlun-essay-drills-enrichment.ts";

export type {
  ShenlunEssayAlternativeAngle,
  ShenlunEssayBodyAnatomy,
  ShenlunEssayBodyLayer,
  ShenlunEssayFlawComparison,
  ShenlunEssayMaterialAnchor,
};

export type ShenlunEssayThemeType =
  | "单主题"
  | "单主题多维度"
  | "双主题 AB"
  | "双主题 ABC"
  | "多主题";

export const SHENLUN_ESSAY_THEME_TYPES: readonly ShenlunEssayThemeType[] = [
  "单主题",
  "单主题多维度",
  "双主题 AB",
  "双主题 ABC",
  "多主题",
];

/** 圈题干的四类角色；null 表示「不圈」。 */
export type ShenlunEssayRoleKey = "material" | "topic" | "limit" | "task";

export const SHENLUN_ESSAY_ROLE_KEYS: readonly ShenlunEssayRoleKey[] = [
  "material",
  "topic",
  "limit",
  "task",
];

export const SHENLUN_ESSAY_ROLE_LABELS: Record<ShenlunEssayRoleKey, string> = {
  material: "材料范围",
  topic: "主题词",
  limit: "限定语",
  task: "写作任务",
};

export interface ShenlunEssayChunk {
  text: string;
  role: ShenlunEssayRoleKey | null;
}

export interface ShenlunEssayReferenceSentence {
  /** 用于训练对照的骨架句 */
  text: string;
  /** 必须是本题参考答案原句，测试逐字校验 */
  quote: string;
}

export const SHENLUN_ESSAY_SKELETON_OPTIONS = [
  "三个并列维度（单主题 / 单主题多维度）",
  "A→B / B→A / A+B（双主题 AB）",
  "A→C / B→C / A+B→C（双主题 ABC）",
  "按题干顺序逐个展开（多主题）",
] as const;

/** 主题类型 → 第 3 步骨架选项下标；与 SHENLUN_ESSAY_SKELETON_OPTIONS 对齐。 */
export const SHENLUN_ESSAY_SKELETON_BY_THEME: Record<
  ShenlunEssayThemeType,
  number
> = {
  单主题: 0,
  单主题多维度: 0,
  "双主题 AB": 1,
  "双主题 ABC": 2,
  多主题: 3,
};

export interface ShenlunEssayKeywords {
  a: string;
  b?: string;
  c?: string;
}

export interface ShenlunEssayReferencePoint {
  /** 提炼后的分论点句 */
  text: string;
  /** 能在本题参考答案中逐字找到的锚点 */
  quote: string;
}

export interface ShenlunEssayDrill {
  /** 全库唯一；江苏沿用 2021..2026，浙江用 zj-年份 */
  drillId: string;
  province: ShenlunBankProvince;
  questionKey: string;
  year: number;
  themeType: ShenlunEssayThemeType;
  keywords: ShenlunEssayKeywords;
  /** 题库 references[].referenceId */
  referenceId: string;
  referenceTitle: string;
  referenceThesis: string;
  referencePoints: [
    ShenlunEssayReferencePoint,
    ShenlunEssayReferencePoint,
    ShenlunEssayReferencePoint,
  ];
  /** 第四分论点等补充支撑（仅完整剖析展示，不改变三段兜底模板槽位） */
  extraReferencePoints?: readonly ShenlunEssayReferencePoint[];
  checks: readonly string[];
  note: string;
  /** 题干逐字切块；chunks.map(text).join("") 必须等于题库 prompt */
  chunks: readonly ShenlunEssayChunk[];
  opening: ShenlunEssayReferenceSentence;
  ending: ShenlunEssayReferenceSentence;
  /** 引用 72 句库的 id；测试校验存在性 */
  phraseIds: readonly string[];
  /** 推荐文体；题干明确「对策性文章」时必须是策论文 */
  genre: ShenlunTemplateGenre;
  genreReason: string;
  /** 主体论证段五层解剖（供第 19 讲及带练第 3 步聚焦展示） */
  bodyParagraphAnatomy?: ShenlunEssayBodyAnatomy;
  /** 除参考范文外的 2 套高分替代立意与提纲（打破单一模板固化） */
  alternativeAngles?: readonly ShenlunEssayAlternativeAngle[];
  /** 题库左栏材料核心锚点（支持大作文带练左栏材料高亮） */
  materialAnchors?: readonly ShenlunEssayMaterialAnchor[];
  /** 本题针对性病段 vs 升格改写对照（供第 21 讲及微训） */
  flawComparison?: ShenlunEssayFlawComparison;
}

export interface ShenlunEssayCrossExample {
  id: string;
  exam: string;
  year: number;
  themeType: ShenlunEssayThemeType;
  prompt: string;
  title: string;
  thesis: string;
  points: readonly string[];
  sourceNote: string;
}

const CHECKS = [
  "标题是否同时出现题干核心关键词（双/多主题不漏一端）？",
  "总论点是否回应题干落点与核心逻辑关系？",
  "三条分论点是否维度独立不交叉、层级清晰？",
  "每条分论点能否从材料找到事实支撑并讲清机理？",
  "结尾是否回扣总论点与前文分论点、严禁新起炉灶？",
] as const;

const CHECKS_SINGLE = [
  "标题与开头是否精准锁定题干核心主题词（不泛化跑偏）？",
  "总论点是否点明核心立意与价值落点？",
  "三条分论点是否维度独立不交叉、共同支撑总论点？",
  "主体段是否做到压缩材料案例（≤3 行）+ 机理剖析？",
  "结尾是否紧扣主旨务实收口、严禁新起炉灶？",
] as const;

const SHENLUN_ESSAY_DRILLS_RAW: readonly ShenlunEssayDrill[] = [
  {
    drillId: "2021",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2021/q4",
    year: 2021,
    themeType: "单主题",
    keywords: { a: "实干", b: "形式主义（反面）" },
    referenceId: "q4-r2",
    referenceTitle: "戒空谈之弊 兴实干之风",
    referenceThesis:
      "青年干部当以实干立身、以实绩说话，力戒形式主义。",
    referencePoints: [
      {
        text: "实干先要正心，树牢为民服务的政绩观。",
        quote: "实干先要正心，树牢为民服务的政绩观。",
      },
      {
        text: "实干重在躬行，练就调查研究的真本领。",
        quote: "实干重在躬行，练就调查研究的真本领。",
      },
      {
        text: "实干贵在坚持，锤炼狠抓落实的硬作风。",
        quote: "实干贵在坚持，锤炼狠抓落实的硬作风。",
      },
    ],
    checks: CHECKS_SINGLE,
    note: "单主题：把「实干」拆成正心、躬行、坚持三个维度，不硬凑第二个主题词。",
    chunks: [
      { text: "请结合你对“给定资料7”", role: "material" },
      {
        text: "中“牡丹花大空入目，麦花虽微结成实”这句话内涵的理解，",
        role: "topic",
      },
      {
        text: "围绕习近平总书记“开学第一课”上对青年干部的要求，",
        role: "topic",
      },
      { text: "联系实际，", role: "limit" },
      { text: "写一篇文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“牡丹花大空入目，麦花虽微结成实。”牡丹再艳，只饱眼福；麦花虽小，却能结出养人的粮食。",
      quote: "牡丹再艳，只饱眼福；麦花虽小，却能结出养人的粮食。",
    },
    ending: {
      text: "少一些“牡丹花”式的虚艳，多一些“麦花”式的沉实。",
      quote: "少一些“牡丹花”式的虚艳，多一些“麦花”式的沉实",
    },
    phraseIds: ["title-01", "title-05", "open-10", "point-08", "argue-07", "end-05"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章，没有限定文体；「实干」更适合「为什么 + 怎么办」的议论文。",
  },
  {
    drillId: "2022",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2022/q4",
    year: 2022,
    themeType: "单主题",
    keywords: { a: "政府作为", b: "新职业" },
    referenceId: "q4-r2",
    referenceTitle: "以政府之为 育新职业之势",
    referenceThesis:
      "政府唯有主动作为，方能育新职业之势、聚发展之力。",
    referencePoints: [
      {
        text: "推动新职业健康发展，政府要引导观念更新，为新职业“正名”。",
        quote: "推动新职业健康发展，政府要引导观念更新，为新职业“正名”。",
      },
      {
        text: "推动新职业健康发展，政府要创新人才评价，为新职业“赋能”。",
        quote: "推动新职业健康发展，政府要创新人才评价，为新职业“赋能”。",
      },
      {
        text: "推动新职业健康发展，政府要健全权益保障，为新职业“兜底”。",
        quote: "推动新职业健康发展，政府要健全权益保障，为新职业“兜底”。",
      },
    ],
    checks: CHECKS,
    note: "题干要求写对策性文章：三条分论点都落在政府动作上，不写成影响段。",
    chunks: [
      { text: "请结合你对“给定资料7”", role: "material" },
      {
        text: "中“如何更好地在变局中开新局，成为政府部门执政能力与管理能力的试金石”这句话的理解，",
        role: "topic",
      },
      {
        text: "围绕“新时代潮涌新职业，新业态呼唤新作为”这一主题，",
        role: "topic",
      },
      { text: "联系实际，", role: "limit" },
      { text: "写一篇对策性文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“明者因时而变，知者随事而制。”新职业的涌现，是新经济蓬勃生长的注脚，也是治理能力的一次大考。",
      quote:
        "新职业的涌现，是新经济蓬勃生长的注脚，也是治理能力的一次大考。",
    },
    ending: {
      text: "以观念引导破冰、以人才评价赋能、以权益保障兜底，新业态必将成为推动高质量发展的澎湃动能。",
      quote: "以观念引导破冰、以人才评价赋能、以权益保障兜底",
    },
    phraseIds: ["title-03", "title-07", "open-05", "point-04", "point-05", "end-09"],
    genre: "策论文",
    genreReason:
      "题干明确要求「对策性文章」，三条分论点都要落到政府动作：引导观念、创新评价、保障权益。",
  },
  {
    drillId: "2023",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2023/q4",
    year: 2023,
    themeType: "双主题 AB",
    keywords: { a: "传统文化", b: "青春 / 时代征程" },
    referenceId: "q4-r2",
    referenceTitle: "汲古润今 让青春在时代征程上绽放",
    referenceThesis:
      "从传统文化中汲取营养，在时代征程上绽放青春，是当代青年必须答好的时代课题。",
    referencePoints: [
      {
        text: "传统文化为青春立根铸魂。",
        quote: "传统文化为青春立根铸魂。",
      },
      {
        text: "青春为传统文化注入时代活力。",
        quote: "青春为传统文化注入时代活力。",
      },
      {
        text: "古为今用，在创造性转化中实现双向奔赴。",
        quote: "古为今用，在创造性转化中实现双向奔赴。",
      },
    ],
    checks: CHECKS,
    note: "双主题 AB：A→B、B→A、A+B 三层；第三层写双向互动，不是总结。",
    chunks: [
      { text: "请结合你对“给定资料8”", role: "material" },
      {
        text: "中习近平总书记考察殷墟时所作“学习理解中华文明，古为今用”指示精神的理解，",
        role: "topic",
      },
      {
        text: "围绕“从传统文化中汲取营养，在时代征程上绽放青春”这一主题，",
        role: "topic",
      },
      { text: "联系实际，", role: "limit" },
      { text: "写一篇文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“问渠那得清如许？为有源头活水来。”中华优秀传统文化，正是当代中国文化自信的源头活水。",
      quote: "中华优秀传统文化，正是当代中国文化自信的源头活水。",
    },
    ending: {
      text: "从五千年文明中汲取养分，把个人小我融入国家大我，当代青年定能在时代的洪流中绽放最美的青春之花。",
      quote:
        "从五千年文明中汲取养分，把个人小我融入国家大我，当代青年定能在时代的洪流中绽放最美的青春之花",
    },
    phraseIds: ["title-08", "title-02", "open-08", "point-12", "point-09", "end-07"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章；AB 关系适合「A→B、B→A、A+B」的议论文，不建议写成纯对策。",
  },
  {
    drillId: "2024",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2024/q4",
    year: 2024,
    themeType: "双主题 AB",
    keywords: { a: "全民阅读", b: "人生 / 未来" },
    referenceId: "q4-r2",
    referenceTitle: "以书香涵养人生 以阅读照亮未来",
    referenceThesis: "诗书满腹方能拓展人生，全民阅读才能引领未来。",
    referencePoints: [
      {
        text: "诗书满腹，拓展人生的宽度与厚度。",
        quote: "诗书满腹，拓展人生的宽度与厚度。",
      },
      {
        text: "全民阅读，提升国家的软实力与凝聚力。",
        quote: "全民阅读，提升国家的软实力与凝聚力。",
      },
      {
        text: "以个体之读带动全民之读，让书香成为中国式现代化的底色。",
        quote: "以个体之读带动全民之读，让书香成为中国式现代化的底色。",
      },
    ],
    checks: CHECKS,
    note: "双主题 AB：从个人阅读到全民阅读，再到二者互相带动；不要只写「读书很重要」。",
    chunks: [
      { text: "请根据“给定资料8”", role: "material" },
      { text: "中习近平总书记对全民阅读的要求，", role: "topic" },
      {
        text: "围绕“诗书满腹拓展人生，全民阅读引领未来”这一主题，",
        role: "topic",
      },
      { text: "写一篇文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“最是书香能致远，从来善政不离书。”阅读，是个体成长的阶梯，也是民族精神的薪火。",
      quote: "阅读，是个体成长的阶梯，也是民族精神的薪火。",
    },
    ending: {
      text: "我们必能以书香涵养人生、以阅读照亮未来，为民族复兴注入深沉而持久的精神力量。",
      quote:
        "我们必能以书香涵养人生、以阅读照亮未来，为民族复兴注入深沉而持久的精神力量。",
    },
    phraseIds: ["title-08", "title-02", "open-08", "point-09", "point-10", "end-11"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章；「人生 / 未来」适合从个人到全民的 AB 议论文。",
  },
  {
    drillId: "2025",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2025/q4",
    year: 2025,
    themeType: "单主题多维度",
    keywords: {
      a: "文化创新创造",
      b: "新质生产力",
      c: "新征程",
    },
    referenceId: "q4-r2",
    referenceTitle: "以文化创新创造，激活新质生产力动能",
    referenceThesis:
      "新征程上，唯有激发文化创新创造活力，让资源活起来、业态新起来、机制顺起来，方能赋能新质生产力、助力奋进新征程。",
    referencePoints: [
      {
        text: "以资源活化固本，让文化创新“有根可依”。",
        quote: "以资源活化固本，让文化创新“有根可依”。",
      },
      {
        text: "以融合创新强筋，让新质生产力“有势可乘”。",
        quote: "以融合创新强筋，让新质生产力“有势可乘”。",
      },
      {
        text: "以机制创新聚力，让创造活力“充分涌流”。",
        quote: "以机制创新聚力，让创造活力“充分涌流”。",
      },
    ],
    checks: CHECKS_SINGLE,
    note:
      "单主题多维度：题干两个落点并列，不硬套 AB/ABC；三条分论点回答「靠什么创新」。",
    chunks: [
      { text: "请根据“给定资料7”", role: "material" },
      {
        text: "中习近平总书记“要着力激发全民族文化创新创造活力”的重要指示，",
        role: "topic",
      },
      {
        text: "围绕“文化创新赋能新质生产力，文化创造助力奋进新征程”这一主题，",
        role: "topic",
      },
      { text: "写一篇文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“惟创新者进，惟创新者强，惟创新者胜。”文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水。",
      quote:
        "文化创新创造，既是文化繁荣的生命线，也是动能接续转换的源头水。",
    },
    ending: {
      text: "文化创新创造，一头连着中华文明根脉，一头连着中国式现代化未来。",
      quote:
        "文化创新创造，一头连着中华文明根脉，一头连着中国式现代化未来。",
    },
    phraseIds: ["title-02", "title-04", "open-04", "point-02", "point-12", "end-11"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章；「文化创新赋能」适合「为什么 + 怎么办」的议论文，三条分论点回答「靠什么创新」。",
  },
  {
    drillId: "2026",
    province: "jiangsu-a",
    questionKey: "jiangsu-a-2026/q4",
    year: 2026,
    themeType: "双主题 ABC",
    keywords: {
      a: "标准",
      b: "品牌",
      c: "中国式现代化 / 高质量发展",
    },
    referenceId: "q4-r2",
    referenceTitle: "以标准筑基 以品牌扬帆 谱写中国式现代化新篇",
    referenceThesis:
      "以标准筑基、以品牌扬帆，推动高质量发展，方能为中国式现代化积蓄坚实的产业动能。",
    referencePoints: [
      {
        text: "以标准筑基，锻造产业升级的“硬支撑”。",
        quote: "以标准筑基，锻造产业升级的“硬支撑”。",
      },
      {
        text: "以品牌提质，打造国际竞争的“金名片”。",
        quote: "以品牌提质，打造国际竞争的“金名片”。",
      },
      {
        text: "以标准与品牌协同，架起连接世界的“桥梁”。",
        quote: "以标准与品牌协同，架起连接世界的“桥梁”。",
      },
    ],
    checks: CHECKS,
    note: "双主题 ABC：A→C、B→C、A+B→C；第三层写标准与品牌如何互相支撑，不是重复前两段。",
    chunks: [
      { text: "“材料8”", role: "material" },
      {
        text: "中习近平总书记关于“品牌”与“标准”的重要指示",
        role: "topic",
      },
      { text: "启人深思，催人奋发。", role: null },
      {
        text: "请围绕“中国式现代化”和“高质量发展”这两个核心词，",
        role: "topic",
      },
      { text: "展开联想，联系实际，", role: "limit" },
      { text: "写一篇文章。", role: "task" },
      { text: "（40分）", role: null },
    ],
    opening: {
      text: "“工欲善其事，必先利其器。”标准是技术的语言，品牌是市场的名片。",
      quote: "标准是技术的语言，品牌是市场的名片。",
    },
    ending: {
      text: "标准筑牢根基，品牌扬起风帆，高质量发展这艘巨轮才能行稳致远。",
      quote:
        "标准筑牢根基，品牌扬起风帆，高质量发展这艘巨轮才能行稳致远。",
    },
    phraseIds: ["title-04", "title-07", "open-02", "point-11", "effect-01", "end-10"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章；ABC 关系适合「A→C、B→C、A+B→C」的议论文，C 必须落在「中国式现代化 / 高质量发展」。",
  },
  {
    drillId: "zj-2021",
    province: "zhejiang-a",
    questionKey: "zhejiang-a-2021/q3",
    year: 2021,
    themeType: "多主题",
    keywords: { a: "梦想", b: "创新", c: "实干" },
    referenceId: "q3-r1",
    referenceTitle: "统揽伟大事业  御风阔步前行",
    referenceThesis:
      "梦想、创新、实干统一于伟大事业：以梦想定向、以创新破局、以实干落地，才能驱动中国发展。",
    referencePoints: [
      {
        text: "以梦想引航，把科技强国梦想融入现代化建设。",
        quote: "以梦引航，心怀梦想，揣梦前行",
      },
      {
        text: "以创新破局，完善机制、加强基础研究、推动产业升级。",
        quote: "坚持创新，完善机制，加强基础研究",
      },
      {
        text: "以实干落地，科技工作者团结协作、攻坚克难。",
        quote: "大道至简，实干为先",
      },
    ],
    checks: [
      "标题是否同时接住「梦想 / 创新 / 实干」三个主题词？",
      "总论点是否说明三者统一于伟大事业，而不是只写其中一个？",
      "三条分论点是否按题干顺序逐项展开？",
      "每条分论点是否有材料支撑，并回扣科技强国 / 伟大事业？",
      "结尾是否回扣三者与「追梦人」？",
    ],
    note:
      "多主题：题干三个主题词并列，三条分论点按「梦想→创新→实干」顺序逐项回应，不能只展开其中一个。",
    chunks: [
      { text: "习近平总书记曾指出，", role: null },
      {
        text: "伟大事业都始于梦想，伟大事业都基于创新，伟大事业都成于实干。",
        role: "topic",
      },
      { text: "结合给定资料，", role: "material" },
      { text: "以“梦想、创新、实干”为话题，", role: "topic" },
      { text: "自选角度，", role: "limit" },
      { text: "自拟题目，", role: "limit" },
      { text: "写一篇议论性文章。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "“梦想是激发活力的源泉，只要有梦想，就会有力量。”梦想定向，创新破局，实干落地。",
      quote: "梦想是激发活力的源泉，只要有梦想，就会有力量。",
    },
    ending: {
      text: "我们都在努力奔跑，我们都是追梦人；以梦想、创新、实干共同推进伟大事业。",
      quote: "我们都在努力奔跑，我们都是追梦人。",
    },
    phraseIds: ["title-05", "title-01", "open-10", "point-02", "point-08", "argue-07", "end-01"],
    genre: "议论文",
    genreReason:
      "题干只要求写议论性文章；三个主题词适合按题干顺序逐项展开的议论文，不需要写成对策文。",
  },
  {
    drillId: "zj-2023",
    province: "zhejiang-a",
    questionKey: "zhejiang-a-2023/q3",
    year: 2023,
    themeType: "单主题多维度",
    keywords: {
      a: "择业观",
      b: "个人需要与社会需要",
      c: "高质量就业",
    },
    referenceId: "q3-r1",
    referenceTitle: "平实之心促择业 凝心聚力稳就业",
    referenceThesis:
      "个人需要与社会需要并非对立；青年择业应在尊重自由的同时兼顾社会价值，并以教育适配与政策保障托底。",
    referencePoints: [
      {
        text: "尊重择业自由，同时兼顾社会价值。",
        quote: "尊重择业自由的同时应兼顾社会价值。",
      },
      {
        text: "就业教育与时俱进，满足教育与现实的适配。",
        quote: "就业教育应与时俱进，满足教育与现实的适配。",
      },
      {
        text: "加强就业优先战略引领，为青年就业护航。",
        quote: "加强就业优先战略引领，充分保障高质量就业。",
      },
    ],
    checks: [
      "标题是否同时回应「择业」与「就业」两个落点？",
      "总论点是否避免把「收入稳定」与「基层成就感」写成非此即彼？",
      "三条分论点是否分别落到择业观、就业教育、就业政策？",
      "每条分论点是否有材料支撑，并回扣青年就业？",
      "结尾是否回扣「选出精彩、赢得未来」？",
    ],
    note:
      "单主题多维度：题干两组现象只是引子，参考范文从择业观、就业教育、就业政策三个维度展开，不制造「收入稳定 vs 基层成就感」的虚假对立。",
    chunks: [
      { text: "关于就业，", role: null },
      {
        text: "一方面，把“收入”“舒适”“稳定”等因素作为评价工作好坏首要标准的大学生比例有所提高；",
        role: "topic",
      },
      {
        text: "另一方面，也有越来越多的大学毕业生选择去基层“吃苦”，而这些年轻人在谈感受时，多用“成就感”“开心”“骄傲”“满足”“值得”这样的词。",
        role: "topic",
      },
      { text: "对此，你有怎样的思考？", role: null },
      { text: "结合给定资料，", role: "material" },
      { text: "联系实际，", role: "limit" },
      { text: "自选角度，", role: "limit" },
      { text: "自拟题目，", role: "limit" },
      { text: "写一篇议论性文章。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "“个人需要”与“社会需要”在择业中并非对立面，青年应在理性规划中兼顾个人价值与社会价值。",
      quote: "“个人需要”与“社会需要”在择业中并非对立面",
    },
    ending: {
      text: "在好政策与优质教育的托举下，每个年轻人都能选出精彩，赢得未来。",
      quote: "每个年轻人都能选出精彩，赢得未来",
    },
    phraseIds: ["title-07", "title-08", "open-05", "point-09", "point-10", "argue-04", "end-09"],
    genre: "议论文",
    genreReason:
      "题干只要求写议论性文章；「择业观—就业教育—就业政策」适合「为什么 + 怎么办」的议论文，不宜写成单一对策文。",
  },
  {
    drillId: "zj-2024",
    province: "zhejiang-a",
    questionKey: "zhejiang-a-2024/q3",
    year: 2024,
    themeType: "单主题多维度",
    keywords: { a: "科技", b: "造福社会", c: "服务人民" },
    referenceId: "q3-r1",
    referenceTitle: "科技造福社会",
    referenceThesis:
      "科技既要推动产业升级，也要改善民生，最终以自主创新和场景落地回应人民需要、造福社会。",
    referencePoints: [
      {
        text: "科技赋能产业升级，提升竞争力与经济效益。",
        quote:
          "我们要将科技应用于各类产业，推动产业升级，提升竞争力及经济效益",
      },
      {
        text: "科技改善民生，提升公共服务与生活品质。",
        quote: "我们还要将科技用于改善民生，提升公共服务和生活品质",
      },
      {
        text: "回应人民需要，加强自主创新并推动技术落地。",
        quote:
          "科技最重要的是回应人民的需要和呼唤，既要不断加强自主创新，也要推动技术落地，丰富应用场景。",
      },
    ],
    checks: [
      "标题是否直接点明「科技造福社会」这一主旨？",
      "总论点是否同时覆盖产业升级与改善民生，而不是只写技术本身？",
      "三条分论点是否分别落到产业、民生、自主创新与落地？",
      "每条分论点是否有材料支撑，并回扣「服务人民」？",
      "结尾是否回扣科技强国与为民导向？",
    ],
    note:
      "单主题多维度：题干只要求围绕资料主旨，参考范文主旨是「科技造福社会」；不把大作文窄化成数字乡村单一话题。",
    chunks: [
      { text: "结合给定资料，", role: "material" },
      { text: "围绕资料主旨，", role: "topic" },
      { text: "联系实际，", role: "limit" },
      { text: "自选角度，", role: "limit" },
      { text: "自拟题目，", role: "limit" },
      { text: "写一篇议论性文章。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "“科学研究既要追求知识和真理，也要服务于经济社会发展和广大人民群众。”科技的价值，最终要落到人民的美好生活上。",
      quote:
        "科学研究既要追求知识和真理，也要服务于经济社会发展和广大人民群众。",
    },
    ending: {
      text: "科技兴则民族兴，科技强则国家强；坚持为民导向，科技必将赢得光明的未来。",
      quote: "科技兴则民族兴，科技强则国家强。",
    },
    phraseIds: ["title-04", "open-04", "point-12", "point-07", "argue-06", "end-11"],
    genre: "议论文",
    genreReason:
      "题干只要求写议论性文章；「科技造福社会」适合从产业、民生、创新三个维度展开的议论文。",
  },
  {
    drillId: "zj-2025",
    province: "zhejiang-a",
    questionKey: "zhejiang-a-2025/q3",
    year: 2025,
    themeType: "单主题多维度",
    keywords: {
      a: "生产性服务业",
      b: "新质生产力",
      c: "高质量发展",
    },
    referenceId: "q3-r2",
    referenceTitle: "善筑服务之基 厚植科创之能",
    referenceThesis:
      "做强多层次生产性服务业，推动服务体系与科创产业深度耦合，是培育壮大新质生产力、推动高质量发展的必由之路。",
    referencePoints: [
      {
        text: "做强研发设计与运营运维服务，筑牢创新起点与产业底盘。",
        quote:
          "做强研发设计与运营运维服务，为新质生产力筑牢创新起点与产业底盘。",
      },
      {
        text: "做强专业技术服务，打通科技成果转化通道。",
        quote: "做强专业技术服务，打通科技成果向现实生产力转化通道。",
      },
      {
        text: "做强产业金融服务，为新质生产力注入资本活水。",
        quote:
          "做强适配科创发展的产业金融服务，为新质生产力注入资本活水。",
      },
    ],
    extraReferencePoints: [
      {
        text: "做强一体化现代物流供应链服务，深度嵌入产业体系，畅通循环脉络。",
        quote:
          "做强一体化现代物流供应链服务，深度嵌入产业体系，畅通循环脉络。",
      },
    ],
    checks: [
      "标题是否同时出现「生产性服务业」与「新质生产力」？",
      "总论点是否把生产性服务业落到新质生产力 / 高质量发展，而不是泛谈服务业？",
      "三条分论点是否分别落到研发运维、专业技术、产业金融？",
      "每条分论点是否有材料支撑，并回扣新质生产力？",
      "结尾是否回扣「全链条协同」与两业融合？",
    ],
    note:
      "单主题多维度：q3-r2 完整范文含研发设计与运营运维、专业技术、产业金融、物流供应链四个维度；训练按三段结构只取前三维，第四维可在成文时替换或补充，不能据此认为原范文只有三点。",
    chunks: [
      { text: "结合给定资料，", role: "material" },
      {
        text: "围绕“做强生产性服务业，赋能新质生产力发展”话题，",
        role: "topic",
      },
      { text: "自选角度，", role: "limit" },
      { text: "自拟题目，", role: "limit" },
      { text: "写一篇议论性文章。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "“积力之所举，则无不胜也；众智之所为，则无不成也。”做强生产性服务业，需要全链条协同。",
      quote: "“积力之所举，则无不胜也；众智之所为，则无不成也。”",
    },
    ending: {
      text: "以研发运维夯实根基，以技术服务破除堵点，以金融服务提供支撑，以物流服务畅通链条。",
      quote:
        "以研发运维夯实根基，以技术服务破除堵点，以金融服务提供支撑，以物流服务畅通链条",
    },
    phraseIds: ["title-03", "title-02", "open-02", "point-11", "point-12", "effect-01", "end-10"],
    genre: "议论文",
    genreReason:
      "题干只要求写议论性文章；参考范文按服务维度并列展开，适合「为什么 + 怎么办」的议论文，C 落点写新质生产力与高质量发展。",
  },
  {
    drillId: "zj-2026",
    province: "zhejiang-a",
    questionKey: "zhejiang-a-2026/q3",
    year: 2026,
    themeType: "单主题多维度",
    keywords: {
      a: "电力自由",
      b: "产业竞争优势",
      c: "新质生产力",
    },
    referenceId: "q3-r1",
    referenceTitle: "以“电力自由”筑牢产业竞争新优势",
    referenceThesis:
      "“电力自由”通过低价稳定的要素供给、充沛高质量的升级支撑和成熟技术的全球输出，把电力优势转化为产业竞争优势。",
    referencePoints: [
      {
        text: "低价、稳定的电力供应为实体经济降本增效。",
        quote:
          "“电力自由”带来的产业竞争优势，体现在低价、稳定的电力供应，为实体经济直接降本增效，增强市场竞争力。",
      },
      {
        text: "充沛、高质量的电力供应护航产业结构升级和新质生产力。",
        quote:
          "“电力自由”带来的产业竞争优势，体现在充沛、高质量的电力供应，护航产业结构升级和发展新质生产力，激活创新动能。",
      },
      {
        text: "成熟电力技术体系助力绿电产品出口，形成全球供应链优势。",
        quote:
          "“电力自由”带来的产业竞争优势，体现在成熟的电力技术体系，助力绿电认证产品出口，并转化为中国电力供应链全球布局的竞争优势。",
      },
    ],
    checks: [
      "标题是否同时出现「电力自由」与「产业竞争优势」？",
      "总论点是否写出「电力自由 → 产业竞争优势」的因果链，而不是罗列浙江电力成绩？",
      "三条分论点是否分别落到低价稳定、高质量供给、技术体系与全球竞争？",
      "每条分论点是否有材料支撑，并回扣产业竞争优势？",
      "结尾是否回扣「稳、优、绿、智」与新质生产力？",
    ],
    note:
      "单主题多维度：q3-r1 用「低价稳定→降本增效」「高质量→产业升级」「技术体系→全球竞争」三层回应因果链；q3-r2 保留为第二参考，偏重自主 / 自由 / 自觉的辩证关系。",
    chunks: [
      { text: "结合给定资料，", role: "material" },
      {
        text: "围绕“‘电力自由’带来产业竞争优势”话题，",
        role: "topic",
      },
      { text: "联系实际，", role: "limit" },
      { text: "自选角度，", role: "limit" },
      { text: "自拟题目，", role: "limit" },
      { text: "写一篇议论性文章。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "在高质量发展成为时代主题的当下，“电力自由”已成为塑造区域乃至国家产业核心竞争力的关键所在。",
      quote:
        "在高质量发展成为时代主题的当下，“电力自由”已成为塑造区域乃至国家产业核心竞争力的关键所在。",
    },
    ending: {
      text: "持续巩固和深化涵盖稳、优、绿、智的“电力自由”，是赋能新质生产力、塑造发展新动能的关键所在。",
      quote:
        "持续巩固和深化涵盖稳、优、绿、智的“电力自由”，是赋能新质生产力、塑造发展新动能的关键所在。",
    },
    phraseIds: ["title-01", "title-03", "open-02", "point-11", "point-12", "effect-09", "end-10"],
    genre: "议论文",
    genreReason:
      "题干只要求写议论性文章；「电力自由→产业竞争优势」适合按三条竞争维度展开的议论文，C 落点写新质生产力。",
  },
  {
    drillId: "gd-ss-2024",
    province: "guangdong",
    questionKey: "guangdong-shishi-2024/q3",
    year: 2024,
    themeType: "单主题多维度",
    keywords: {
      a: "科技自立自强",
      b: "中国式现代化",
    },
    referenceId: "q3-r2",
    referenceTitle: "以自立自强之光，照亮中国式现代化之路",
    referenceThesis:
      "唯有筑牢基础研究地基、打好关键核心技术攻坚战、强化企业主体地位、厚植人才沃土，把科技命脉牢牢掌握在自己手中，才能以自立自强之光照亮中国式现代化之路。",
    referencePoints: [
      {
        text: "筑牢基础研究“地基”，涵养原始创新的“源头活水”。",
        quote: "筑牢基础研究“地基”，涵养原始创新的“源头活水”。",
      },
      {
        text: "打好关键核心技术攻坚战，把科技命脉握在自己手中。",
        quote: "打好关键核心技术攻坚战，把科技命脉握在自己手中。",
      },
      {
        text: "强化企业创新主体地位，让创新链与产业链同频共振。",
        quote: "强化企业创新主体地位，让创新链与产业链同频共振。",
      },
    ],
    extraReferencePoints: [
      {
        text: "厚植人才沃土，为自立自强注入不竭动力。",
        quote: "厚植人才沃土，为自立自强注入不竭动力。",
      },
    ],
    checks: [
      "标题是否紧扣「高水平科技自立自强」与中国式现代化，而非泛泛谈发展？",
      "开头是否简洁亮明广东背景、短板张力与核心总论点（不空转超 8 行）？",
      "分论点是否按基础研究、关键核心技术、企业市场、人才精神多维度展开？",
      "各段是否紧扣散裂中子源、“卓粤”计划、季华实验室、黄旭华等材料事实？",
      "结尾是否回扣广东“继续走在全国前列”与民族复兴前程？",
    ],
    note:
      "单主题多维度（广东 2024 省市·1000字左右政论策论兼顾）：袁东版范文采用四分论点（基础研究／关键技术／企业市场／人才精神），前三段为核心兜底槽位，第四条「厚植人才沃土，为自立自强注入不竭动力」见下方完整剖析；省市卷须兼顾宏观政治高度与广东产业科技实策。",
    chunks: [
      {
        text: "2023年4月，习近平总书记在广东考察时强调，",
        role: "limit",
      },
      {
        text: "实现高水平科技自立自强，是中国式现代化建设的关键。",
        role: "topic",
      },
      {
        text: "广东要在提升科技自立自强能力等方面继续走在全国前列。",
        role: "limit",
      },
      { text: "请结合给定材料，", role: "material" },
      { text: "联系广东实际，", role: "limit" },
      { text: "围绕“高水平科技自立自强”，", role: "topic" },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "唯有把科技命脉牢牢掌握在自己手中，以自立自强之光照亮中国式现代化之路。",
      quote: "唯有把科技命脉牢牢掌握在自己手中，以自立自强之光照亮中国式现代化之路。",
    },
    ending: {
      text: "新征程上，以基础研究筑根基、以技术攻关破难题、以企业主体强产业、以人才引领增动能，广东必能继续走在全国前列，照亮民族复兴的壮阔前程。",
      quote: "新征程上，以基础研究筑根基、以技术攻关破难题、以企业主体强产业、以人才引领增动能，广东必能继续走在全国前列，照亮民族复兴的壮阔前程。",
    },
    phraseIds: ["title-05", "open-02", "point-01", "point-04", "effect-01", "end-10"],
    genre: "议论文",
    genreReason:
      "广东省市卷（50分·1000字左右）：题干要求「撰写一篇议论文」，采用政论定调+四维策论支撑最稳，既要拔高到中国式现代化，也要落到基础研究、关键技术与企业主体。",
  },
  {
    drillId: "gd-xz-2024",
    province: "guangdong",
    questionKey: "guangdong-xianzhen-2024/q3",
    year: 2024,
    themeType: "单主题多维度",
    keywords: {
      a: "百千万工程",
      b: "高质量发展",
    },
    referenceId: "q3-r3",
    referenceTitle: "以“百千万工程”破题，答好高质量发展答卷",
    referenceThesis:
      "紧扣城乡区域发展不平衡这一最大短板，通过强县域、强镇村、促融合、活要素推进“百千万工程”，答好广东高质量发展答卷。",
    referencePoints: [
      {
        text: "强县域，以产业为支点，锻造高质量发展“脊梁”。",
        quote: "强县域，以产业为支点，锻造高质量发展“脊梁”。",
      },
      {
        text: "强镇村，以富民为落点，夯实高质量发展“底座”。",
        quote: "强镇村，以富民为落点，夯实高质量发展“底座”。",
      },
      {
        text: "促融合，以服务和生态为纽带，畅通高质量发展“循环”。",
        quote: "促融合，以服务和生态为纽带，畅通高质量发展“循环”。",
      },
    ],
    extraReferencePoints: [
      {
        text: "活要素，以改革为钥匙，激活高质量发展“动能”。",
        quote: "活要素，以改革为钥匙，激活高质量发展“动能”。",
      },
    ],
    checks: [
      "标题与开头是否同时出现「百千万工程」与「高质量发展」？",
      "开头是否点出“城乡区域发展不平衡是广东最大短板”与珠三角/粤东西北差距？",
      "分论点是否覆盖强县、强镇带村、公共服务融合与要素流动？",
      "段内论证是否结合 A 县千亿、K 镇番薯节、白鹤村、小梁返乡等材料？",
      "字数是否严格控制在 800–1000 字区间？",
    ],
    note:
      "单主题多维度（广东 2024 县镇·800–1000字基层策论）：参考范文采用四分论点（强县域／强镇村／促融合／活要素），第 4 条「活要素」见完整剖析；县镇卷重在写实强县促镇带村举措与富民效果，忌空喊宏观口号（自拟标题推荐克制动词式如「强县促镇带村，推动广东高质量发展」）。",
    chunks: [
      { text: "高质量发展是全面建设社会主义现代化国家的首要任务。", role: "limit" },
      { text: "请结合给定材料，", role: "material" },
      { text: "联系实际，", role: "limit" },
      { text: "围绕“‘百千万工程’是广东推动高质量发展的头号工程”，", role: "topic" },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "以“百千万工程”破题，答好高质量发展答卷，正当其时。",
      quote: "以“百千万工程”破题，答好高质量发展答卷，正当其时。",
    },
    ending: {
      text: "以强县促镇带村之功，收城乡区域协调之效，广东必能在高质量发展上走在前列。",
      quote: "以强县促镇带村之功，收城乡区域协调之效，广东必能在高质量发展上走在前列。",
    },
    phraseIds: ["title-01", "open-02", "point-02", "point-05", "end-01", "end-10"],
    genre: "议论文",
    genreReason:
      "广东县镇卷（50分·800–1000字）：篇幅较省市卷更紧凑，宜采用紧扣「县域产业—镇村富民—服务融合—要素改革」的务实策论式议论文，920–980 字为黄金安全区。",
  },
  {
    drillId: "gd-ss-2025",
    province: "guangdong",
    questionKey: "guangdong-shishi-2025/q3",
    year: 2025,
    themeType: "单主题多维度",
    keywords: {
      a: "创新",
      b: "新质生产力",
    },
    referenceId: "q3-r3",
    referenceTitle: "做强创新引擎，加快培育广东新质生产力",
    referenceThesis:
      "以基础研究与关键核心技术向“高”攀登，以科技创新与产业创新融合向“实”聚焦，以企业主导转化向“活”发力，以体制机制改革向“深”攻坚，续写新质生产力大文章。",
    referencePoints: [
      {
        text: "向“高”攀登，以基础研究和关键核心技术筑牢创新底座。",
        quote: "向“高”攀登，以基础研究和关键核心技术筑牢创新底座。",
      },
      {
        text: "向“实”聚焦，以科技创新和产业创新深度融合培育新动能。",
        quote: "向“实”聚焦，以科技创新和产业创新深度融合培育新动能。",
      },
      {
        text: "向“活”发力，以企业为主体畅通成果转化通道。",
        quote: "向“活”发力，以企业为主体畅通成果转化通道。",
      },
    ],
    extraReferencePoints: [
      {
        text: "向“深”攻坚，以体制机制改革激发创新活力。",
        quote: "向“深”攻坚，以体制机制改革激发创新活力。",
      },
    ],
    checks: [
      "标题与开头是否把「创新」与「新质生产力」绑定？",
      "是否结合 14 万亿 GDP、10 个国家大科学装置、广东造机器人等材料数据？",
      "是否覆盖“科技创新+产业创新+企业成果转化+体制改革”多维链条？",
      "每段是否包含“但……”问题短板分析，而不是纯夸成绩？",
      "篇幅是否贴近 1000 字左右？",
    ],
    note:
      "单主题多维度（广东 2025 省市·1000字左右）：以「创新」为核心展开「高—实—活—深」四维对策并指向「新质生产力」，第 4 条「向“深”攻坚，以体制机制改革激发创新活力」见完整剖析；注意每段带入“但……”直面成果转化与制度短板。",
    chunks: [
      {
        text: "习近平总书记指出，",
        role: "limit",
      },
      {
        text: "“新质生产力的显著特点是创新”，“必须继续做好创新这篇大文章，推动新质生产力加快发展”。",
        role: "topic",
      },
      { text: "请结合给定材料，", role: "material" },
      { text: "联系实际，", role: "limit" },
      { text: "围绕广东“继续做好创新这篇大文章”进行深入思考，", role: "topic" },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "做强科技创新引擎、加快培育新质生产力，正是广东走在前列的关键抓手。",
      quote: "做强科技创新引擎、加快培育新质生产力，正是广东走在前列的关键抓手。",
    },
    ending: {
      text: "持续做好创新这篇大文章，广东必能在发展新质生产力上走在前列，为推进中国式现代化贡献更多“广东力量”。",
      quote: "持续做好创新这篇大文章，广东必能在发展新质生产力上走在前列，为推进中国式现代化贡献更多“广东力量”。",
    },
    phraseIds: ["title-01", "open-02", "point-04", "point-05", "effect-01", "end-11"],
    genre: "议论文",
    genreReason:
      "广东省市卷（50分·1000字左右）：以「创新→新质生产力」为主轴，按「高（基础研究）—实（产业融合）—活（企业转化）—深（体制改革）」策论+政论展开最稳。",
  },
  {
    drillId: "gd-xz-2025",
    province: "guangdong",
    questionKey: "guangdong-xianzhen-2025/q3",
    year: 2025,
    themeType: "单主题多维度",
    keywords: {
      a: "产业振兴",
      b: "乡村振兴",
    },
    referenceId: "q3-r3",
    referenceTitle: "做强县域富民产业，支撑乡村全面振兴",
    referenceThesis:
      "聚焦广东县域短板，通过立足土特产、强化科技赋能、推动三产融合与完善利益联结，以产业振兴支撑乡村全面振兴。",
    referencePoints: [
      {
        text: "立足“土特产”，把资源优势变成产业优势。",
        quote: "立足“土特产”，把资源优势变成产业优势。",
      },
      {
        text: "强化科技赋能，让传统农业长出“新质生产力”。",
        quote: "强化科技赋能，让传统农业长出“新质生产力”。",
      },
      {
        text: "推动三产融合，拓展产业增值新空间。",
        quote: "推动三产融合，拓展产业增值新空间。",
      },
    ],
    extraReferencePoints: [
      {
        text: "完善利益联结，让农民更多分享产业红利。",
        quote: "完善利益联结，让农民更多分享产业红利。",
      },
    ],
    checks: [
      "标题与总论点是否点明「产业振兴」是「乡村振兴」的关键？",
      "开头是否提到县域面积 71.7% 与 GDP 占比 12.39% 的材料核心反差？",
      "分论点是否兼顾土特产、农业科技、三产融合与联农带农利益联结？",
      "事例是否涵盖 A 县荔枝、气调保鲜、村播阿美、沙尾村“1+6”模式？",
      "字数是否控制在 800–1000 字范围内？",
    ],
    note:
      "单主题多维度（广东 2025 县镇·800–1000字）：以「产业振兴」为切入点按「土特产／科技赋能／三产融合／利益联结」四维展开并指向「乡村全面振兴」；开头善用县域面积 71.7% 与 GDP 12.39% 反差破题。",
    chunks: [
      {
        text: "广东聚焦实施“百县千镇万村高质量发展工程”，始终抓住产业这个高质量发展的根本，推动乡村全面振兴。",
        role: "limit",
      },
      { text: "请结合给定材料，", role: "material" },
      { text: "联系实际，", role: "limit" },
      { text: "围绕“乡村振兴关键在产业振兴”进行深入思考，", role: "topic" },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "做强县域富民产业、支撑乡村全面振兴，正是广东破解城乡区域不平衡的关键举措。",
      quote: "做强县域富民产业、支撑乡村全面振兴，正是广东破解城乡区域不平衡的关键举措。",
    },
    ending: {
      text: "抓实土特产培育、科技赋能、三产融合与联农带农，广东必能推动农业强、农村美、农民富的乡村全面振兴落到实处。",
      quote: "抓实土特产培育、科技赋能、三产融合与联农带农，广东必能推动农业强、农村美、农民富的乡村全面振兴落到实处。",
    },
    phraseIds: ["title-01", "open-02", "point-02", "point-04", "effect-03", "end-10"],
    genre: "议论文",
    genreReason:
      "广东县镇卷（50分·800–1000字）：以「产业振兴」为抓手按产业链四个维度展开，落点紧扣联农带农与「乡村全面振兴」，字数控制在 900–990 字最稳。",
  },
  {
    drillId: "gd-ss-2026",
    province: "guangdong",
    questionKey: "guangdong-shishi-2026/q3",
    year: 2026,
    themeType: "单主题多维度",
    keywords: {
      a: "绿色发展 / 绿色转型",
      b: "高质量发展",
    },
    referenceId: "q3-r2",
    referenceTitle: "推进绿色低碳转型，厚植高质量发展底色",
    referenceThesis:
      "绿色不是发展的负担而是竞争力源泉，广东需以产业转型、能源革命、生态治理与绿色生活协同推进降碳减污扩绿增长，厚植高质量发展底色。",
    referencePoints: [
      {
        text: "以产业转型为要，让“含绿量”提升“含金量”。",
        quote: "以产业转型为要，让“含绿量”提升“含金量”。",
      },
      {
        text: "以能源革命为基，为高质量发展注入绿色动能。",
        quote: "以能源革命为基，为高质量发展注入绿色动能。",
      },
      {
        text: "以生态治理为本，让绿水青山成为发展优势。",
        quote: "以生态治理为本，让绿水青山成为发展优势。",
      },
    ],
    extraReferencePoints: [
      {
        text: "以绿色生活为魂，让绿色成为普遍形态。",
        quote: "以绿色生活为魂，让绿色成为普遍形态。",
      },
    ],
    checks: [
      "标题与开头是否直接回应「绿色发展是高质量发展的底色」？",
      "是否写出“含绿量越足、含金量越高”的辩证关系，而非只谈保护环境？",
      "分论点是否涵盖产业转型、能源革命、生态治理与绿色生活？",
      "是否运用 H 电子、F 市陶瓷、万亿新能源集群、茅洲河、十五运会等素材？",
      "篇幅是否贴近 1000 字左右？",
    ],
    note:
      "单主题多维度（广东 2026 省市·1000字左右）：以「绿色发展 / 绿色转型」为主轴，按「产业转型／能源革命／生态治理／绿色生活」四维推进，核心立意要写出「绿」与「金」的辩证转化。",
    chunks: [
      { text: "请结合给定材料，", role: "material" },
      { text: "联系广东实际，", role: "limit" },
      { text: "围绕“绿色发展是高质量发展的底色”进行深入思考，", role: "topic" },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "推进绿色低碳转型、厚植高质量发展底色，是广东迈向现代化必须答好的时代命题。",
      quote: "推进绿色低碳转型、厚植高质量发展底色，是广东迈向现代化必须答好的时代命题。",
    },
    ending: {
      text: "坚持生态优先、统筹降碳减污扩绿增长，广东必能在高质量发展中走在前列，走出人与自然和谐共生的现代化新路。",
      quote: "坚持生态优先、统筹降碳减污扩绿增长，广东必能在高质量发展中走在前列，走出人与自然和谐共生的现代化新路。",
    },
    phraseIds: ["title-02", "open-05", "point-01", "point-02", "effect-05", "end-10"],
    genre: "议论文",
    genreReason:
      "广东省市卷（50分·1000字左右）：先破「环保是负担」之误，立「含绿量变含金量」政论高度，再从产业、能源、治理、生活展开策论论证。",
  },
  {
    drillId: "gd-xz-2026",
    province: "guangdong",
    questionKey: "guangdong-xianzhen-2026/q3",
    year: 2026,
    themeType: "单主题多维度",
    keywords: {
      a: "绿美广东 / 绿美",
      b: "长远发展 / 民生福祉",
    },
    referenceId: "q3-r4",
    referenceTitle: "做实绿美广东建设，兼顾长远发展与民生福祉",
    referenceThesis:
      "坚持生态美、产业强、文化兴、百姓富相促进，通过增绿护绿、点绿成金、以绿惠民、以绿养心，把绿美广东打造成兼顾长远发展与民生福祉的重要工程。",
    referencePoints: [
      {
        text: "增绿护绿，厚植生态本底，夯实广东永续发展的最大本钱。",
        quote: "增绿护绿，厚植生态本底。",
      },
      {
        text: "点绿成金，做强绿色产业，让群众守着青山过上好日子。",
        quote: "点绿成金，做强绿色产业。",
      },
      {
        text: "以绿惠民，提升生活品质，把绿色空间建到群众家门口。",
        quote: "以绿惠民，提升生活品质。",
      },
    ],
    extraReferencePoints: [
      {
        text: "以绿养心，繁荣生态文化。",
        quote: "以绿养心，繁荣生态文化。",
      },
    ],
    checks: [
      "总论点是否同时兼顾「长远发展」和「民生福祉」两个落点？",
      "分论点是否呼应材料2的“生态美、产业强、文化兴、百姓富相促进”？",
      "是否引用红树林 5648 公顷、林业 9416 亿元、永安乡、南溪河、绿美点 257 个等材料？",
      "每段论证是否先讲意义、再举材料事例、点出不足并给出对策？",
      "字数是否控制在 800–1000 字范围内？",
    ],
    note:
      "单主题多维度（广东 2026 县镇·800–1000字）：围绕「绿美广东」，对应材料 2“生态美、产业强、文化兴、百姓富相促进”展开增绿护绿／点绿成金／以绿惠民／以绿养心四维论证，兼顾长远发展与百姓增收幸福。",
    chunks: [
      {
        text: "习近平总书记指出：",
        role: "limit",
      },
      {
        text: "“良好生态环境是最普惠的民生福祉。”",
        role: "topic",
      },
      { text: "请结合给定材料，", role: "material" },
      { text: "联系实际，", role: "limit" },
      {
        text: "围绕“绿美广东生态建设是关系广东长远发展和民生福祉的重要工程”进行深入思考，",
        role: "topic",
      },
      { text: "自拟题目，", role: "limit" },
      { text: "撰写一篇议论文。", role: "task" },
      { text: "（50分）", role: null },
    ],
    opening: {
      text: "做实绿美广东生态建设、兼顾长远发展与民生福祉，正当其时。",
      quote: "做实绿美广东生态建设、兼顾长远发展与民生福祉，正当其时。",
    },
    ending: {
      text: "统筹增绿护绿、绿色富民与生态共享，广东必能把绿美生态建设转化为群众可感可及的民生福祉。",
      quote: "统筹增绿护绿、绿色富民与生态共享，广东必能把绿美生态建设转化为群众可感可及的民生福祉。",
    },
    phraseIds: ["title-02", "open-05", "point-01", "point-03", "effect-05", "end-11"],
    genre: "议论文",
    genreReason:
      "广东县镇卷（50分·800–1000字）：既要有「最普惠民生福祉」的政论立意，更要落到植树护绿、林下产业、绿美共享与生态文化的县镇实策，严控 900–990 字。",
  },
];

export const SHENLUN_ESSAY_DRILLS: readonly ShenlunEssayDrill[] =
  SHENLUN_ESSAY_DRILLS_RAW.map((drill) => ({
    ...drill,
    ...(ESSAY_DRILL_ENRICHMENTS[drill.drillId] ?? {}),
  }));

export const SHENLUN_ESSAY_CROSS_EXAMPLES: readonly ShenlunEssayCrossExample[] = [
  {
    id: "cross-2025-yunnan",
    exam: "2025 年公务员多省联考《申论》题（云南县乡卷）",
    year: 2025,
    themeType: "单主题",
    prompt:
      "“给定资料4”中提到“我们应当把更多精力投入在‘种树’，而非静待成熟再‘摘果’。”请对这句话进行深入系统的思考，联系实际，自拟题目，写一篇文章。（40分）",
    title: "深耕“种树”之道 谱写“摘果”新篇",
    thesis:
      "唯有深耕“种树”之道，以观念为基、以活动为翼、以服务为壤，方能培育人才成长沃土，实现人才与县域的双向奔赴。",
    points: [
      "转变人才观念，锚定“种树”方向。",
      "打造品牌活动，搭建“育苗”舞台。",
      "优化服务保障，厚植“留才”沃土。",
    ],
    sourceNote:
      "据袁东专项班复盘笔记「真题实战 1」整理；非江苏 A，只做方法示例，不计入江苏 A 题库统计。",
  },
  {
    id: "cross-2025-anhui",
    exam: "2025 年公务员多省联考《申论》题（安徽 C 卷）",
    year: 2025,
    themeType: "双主题 ABC",
    prompt:
      "“给定资料4”提到“我们将继续按照‘轻车’与‘壮马’相结合的原则，持续改进和创新工作模式，努力绘就基层治理新画卷”，请深入思考这句话对执法工作的借鉴意义，联系实际，自选角度，自拟题目，写一篇文章。（40分）",
    title: "驾轻车 驭壮马 绘就执法工作新篇章",
    thesis:
      "唯有秉持“轻车驭壮马”的理念，在厘清边界、数字赋能上谋突破，在整合资源、专业培训上求实效，方能实现执法效能与治理水平的双重提升。",
    points: [
      "驾轻车，厘清职责、数字赋能，为执法工作“松绑减负”。",
      "驭壮马，整合资源、专业培训，为执法队伍“赋能增劲”。",
      "求协同，轻车为基、壮马为翼，二者良性互动方能实现良法善治。",
    ],
    sourceNote:
      "据袁东专项班复盘笔记「真题实战 4」整理；非江苏 A，只做方法示例，不计入江苏 A 题库统计。C 必须写「执法工作」，不能写成「基层治理」。",
  },
  {
    id: "cross-2023-jilin",
    exam: "2023 年公务员多省联考《申论》题（吉林乙卷）",
    year: 2023,
    themeType: "多主题",
    prompt:
      "结合“给定资料4”，以“心路·辛路·新路”为题，联系实际，自选角度，写一篇议论文。（40分）",
    title: "心路·辛路·新路",
    thesis:
      "只有从心出发，拉近民心，畅通心路；从辛出发，不畏艰辛，走稳辛路；从新出发，创新方法，铺好新路，才能吹响乡村振兴集结号。",
    points: [
      "实现乡村振兴，需要从心出发，凝聚人心，畅通心路。",
      "实现乡村振兴，需要从辛出发，不畏艰辛，走稳辛路。",
      "实现乡村振兴，需要从新出发，创新方法，铺好新路。",
    ],
    sourceNote:
      "据袁东专项班复盘笔记「真题实战 7」整理；非江苏 A，只做方法示例，不计入江苏 A 题库统计。题干已给标题，三个比喻词要先解释再展开。",
  },
];

export function findShenlunEssayDrill(
  questionKey: string,
): ShenlunEssayDrill | null {
  return (
    SHENLUN_ESSAY_DRILLS.find((drill) => drill.questionKey === questionKey) ??
    null
  );
}

export function shenlunEssayDrillByYear(
  year: number,
  province: ShenlunBankProvince,
): ShenlunEssayDrill | null {
  return (
    SHENLUN_ESSAY_DRILLS.find(
      (drill) => drill.year === year && drill.province === province,
    ) ?? null
  );
}

/** 当前省训练题；江苏 6 道 Q4、浙江 5 道 Q3、广东 6 道 Q3。 */
export function shenlunEssayDrillsByProvince(
  province: ShenlunBankProvince,
): ShenlunEssayDrill[] {
  return SHENLUN_ESSAY_DRILLS.filter((drill) => drill.province === province);
}

/** 参考提纲来源标签：江苏、广东沿用袁东版范文，浙江为粉笔参考答案。 */
export function shenlunEssayReferenceSourceLabel(
  province: ShenlunBankProvince,
): string {
  return province === "zhejiang-a" ? "粉笔参考答案" : "袁东版范文";
}

export function shenlunEssayThemeIndex(
  themeType: ShenlunEssayThemeType,
): number {
  return SHENLUN_ESSAY_THEME_TYPES.indexOf(themeType);
}

export function shenlunEssaySkeletonIndex(
  themeType: ShenlunEssayThemeType,
): number {
  return SHENLUN_ESSAY_SKELETON_BY_THEME[themeType];
}

export function checkShenlunEssayStep1(
  drill: ShenlunEssayDrill,
  choice: number,
): boolean {
  return choice === shenlunEssayThemeIndex(drill.themeType);
}

export function checkShenlunEssayStep3(
  drill: ShenlunEssayDrill,
  choice: number,
): boolean {
  return choice === shenlunEssaySkeletonIndex(drill.themeType);
}

export interface ShenlunEssayModelRow {
  role: string;
  text: string;
}

/** 上手写对照用的 6 段骨架；标题单独按关键词查。 */
export function shenlunEssayModelRows(
  drill: ShenlunEssayDrill,
): ShenlunEssayModelRow[] {
  return [
    { role: "开头", text: drill.opening.text },
    { role: "总论点", text: drill.referenceThesis },
    { role: "分论点1", text: drill.referencePoints[0].text },
    { role: "分论点2", text: drill.referencePoints[1].text },
    { role: "分论点3", text: drill.referencePoints[2].text },
    { role: "结尾", text: drill.ending.text },
  ];
}

export interface ShenlunEssayRoleResult {
  key: ShenlunEssayRoleKey;
  label: string;
  correct: boolean;
}

export interface ShenlunEssayChunkResult {
  index: number;
  text: string;
  reference: ShenlunEssayRoleKey | null;
  mine: ShenlunEssayRoleKey | null;
  correct: boolean;
}

export interface ShenlunEssayRolesCheck {
  correct: boolean;
  roleResults: ShenlunEssayRoleResult[];
  chunkResults: ShenlunEssayChunkResult[];
}

function referenceRoleIndices(
  drill: ShenlunEssayDrill,
  key: ShenlunEssayRoleKey,
): number[] {
  return drill.chunks.reduce<number[]>((indices, chunk, index) => {
    if (chunk.role === key) indices.push(index);
    return indices;
  }, []);
}

/** 圈题干判分：角色集合逐项比较，空角色也参与比较。 */
export function checkShenlunEssayStep2(
  drill: ShenlunEssayDrill,
  roles: Partial<Record<ShenlunEssayRoleKey, readonly number[]>>,
): ShenlunEssayRolesCheck {
  const mineByChunk = new Map<number, ShenlunEssayRoleKey>();
  for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
    for (const index of roles[key] ?? []) {
      if (!mineByChunk.has(index)) mineByChunk.set(index, key);
    }
  }
  const roleResults = SHENLUN_ESSAY_ROLE_KEYS.map((key) => {
    const mine = [...new Set(roles[key] ?? [])].sort((left, right) => left - right);
    const reference = referenceRoleIndices(drill, key).sort(
      (left, right) => left - right,
    );
    return {
      key,
      label: SHENLUN_ESSAY_ROLE_LABELS[key],
      correct:
        mine.length === reference.length &&
        mine.every((value, index) => value === reference[index]),
    };
  });
  const chunkResults = drill.chunks.map((chunk, index) => {
    const mine = mineByChunk.get(index) ?? null;
    return {
      index,
      text: chunk.text,
      reference: chunk.role,
      mine,
      correct: mine === chunk.role,
    };
  });
  return {
    correct:
      roleResults.every((result) => result.correct) &&
      chunkResults.every((result) => result.correct),
    roleResults,
    chunkResults,
  };
}
