/**
 * 申论大作文 · 提纲训练数据（M26）
 *
 * 口径：
 *  - 6 道江苏 A 真题只引用题库现有 Q4，不新造题；
 *  - 参考标题 / 总论点 / 分论点从题库里的袁东版范文提炼，
 *    每个分论点带一句原文锚点，构建 / 测试时校验能在 answerText 中找到；
 *  - 3 道跨省例题单独标注「非江苏 A」，只做方法示例，不进入江苏 A 统计；
 *  - 不做评分、不预测分数。
 */
import type { ShenlunTemplateGenre } from "./shenlun-templates.ts";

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
  /** 必须是 q4-r2 范文原句，测试逐字校验 */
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
  /** 能在袁东版范文中逐字找到的锚点 */
  quote: string;
}

export interface ShenlunEssayDrill {
  /** 稳定 id，用年份即可 */
  drillId: string;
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
  "标题是否同时出现题干关键词（A / B）？",
  "总论点是否回应题干落点或 C？",
  "三条分论点是否同一句式、同一套包装？",
  "每条分论点能否从材料找到支撑？",
  "结尾是否回扣标题，完成「名言 → 影响 → 展望」？",
] as const;

export const SHENLUN_ESSAY_DRILLS: readonly ShenlunEssayDrill[] = [
  {
    drillId: "2021",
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
    checks: CHECKS,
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
    phraseIds: ["title-01", "title-05", "open-10", "point-08", "argue-10", "end-05"],
    genre: "议论文",
    genreReason:
      "题干只要求写一篇文章，没有限定文体；「实干」更适合「为什么 + 怎么办」的议论文。",
  },
  {
    drillId: "2022",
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
        text: "以机制创新聚力，让创造活力“有渠可泄”。",
        quote: "以机制创新聚力，让创造活力“有渠可泄”。",
      },
    ],
    checks: CHECKS,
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
];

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
): ShenlunEssayDrill | null {
  return SHENLUN_ESSAY_DRILLS.find((drill) => drill.year === year) ?? null;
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
