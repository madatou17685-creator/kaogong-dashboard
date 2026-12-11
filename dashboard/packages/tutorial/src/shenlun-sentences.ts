/**
 * 申论大作文 · 句库（M26）
 *
 * 口径：
 *  - 只收「可改写、可迁移」的句式和短句，不搬整本模板库；
 *  - 每条标注类别、主题、用法；来源统一写「袁东专项班笔记整理」，
 *    具体出处不确定的不硬编作者；
 *  - 句库是表达参考，不是评分标准；同一篇不要堆三句以上。
 */

export const SHENLUN_SENTENCE_CATEGORIES = [
  "标题",
  "开头",
  "过渡",
  "分论点",
  "论证",
  "结尾",
  "影响",
] as const;
export type ShenlunSentenceCategory =
  (typeof SHENLUN_SENTENCE_CATEGORIES)[number];

export const SHENLUN_SENTENCE_THEMES = [
  "通用",
  "民生",
  "经济",
  "文化",
  "生态",
  "治理",
  "法治",
  "青年",
] as const;
export type ShenlunSentenceTheme = (typeof SHENLUN_SENTENCE_THEMES)[number];

export interface ShenlunSentence {
  id: string;
  text: string;
  category: ShenlunSentenceCategory;
  themes: readonly ShenlunSentenceTheme[];
  usage: string;
  source: string;
  /** 是否允许直接一键插入作文正文；自检提示句设为 false */
  insertable?: boolean;
}

const SOURCE = "袁东专项班笔记整理";

export const SHENLUN_SENTENCES: readonly ShenlunSentence[] = [
  // 标题
  {
    id: "title-01",
    text: "抓实 XX 关键举措，提升 XX 发展质效",
    category: "标题",
    themes: ["通用"],
    usage: "「动作 + 核心对象 + 价值结果」克制标题公式；弃用“破题/答卷”套壳。",
    source: SOURCE,
  },
  {
    id: "title-02",
    text: "深化 XX 协同赋能，筑牢 XX 实践根基",
    category: "标题",
    themes: ["通用", "文化"],
    usage: "适合文化、治理、民生等题目，直陈动作与结果，弃用“以……为笔绘新篇”套话。",
    source: SOURCE,
  },
  {
    id: "title-03",
    text: "以 XX 为基，筑牢 XX 根基",
    category: "标题",
    themes: ["通用", "治理"],
    usage: "适合对策型标题；「基」与「根基」要同义，不要一个虚一个实。",
    source: SOURCE,
  },
  {
    id: "title-04",
    text: "以 XX 为钥，开启 XX 之门",
    category: "标题",
    themes: ["通用", "经济"],
    usage: "比喻式标题；主题词必须是题干原词，不能为了对仗换词。",
    source: SOURCE,
  },
  {
    id: "title-05",
    text: "以 XX 为炬，照亮 XX 之路",
    category: "标题",
    themes: ["通用", "青年"],
    usage: "适合精神、文化、公益类主题；一篇只用一次。",
    source: SOURCE,
  },
  {
    id: "title-06",
    text: "在 XX 上下功夫，在 XX 上见真章",
    category: "标题",
    themes: ["治理", "法治"],
    usage: "两个对策并列时用；后面必须接得上具体动作。",
    source: SOURCE,
  },
  {
    id: "title-07",
    text: "既做 XX 的加法，也做 XX 的减法",
    category: "标题",
    themes: ["经济", "治理"],
    usage: "适合「放管服」、基层减负、产业升级等一增一减的题目。",
    source: SOURCE,
  },
  {
    id: "title-08",
    text: "让 XX 与 XX 双向奔赴",
    category: "标题",
    themes: ["文化", "青年", "通用"],
    usage: "双主题 AB 型可用；正文必须写出 A→B、B→A，不能只喊口号。",
    source: SOURCE,
  },

  // 开头
  {
    id: "open-01",
    text: "追风赶月莫停留，平芜尽处是春山。",
    category: "开头",
    themes: ["通用", "青年"],
    usage: "开头名言或结尾收束；适合奋斗、坚持、长远目标。",
    source: SOURCE,
  },
  {
    id: "open-02",
    text: "路虽远，行则将至；事虽难，做则必成。",
    category: "开头",
    themes: ["通用", "青年"],
    usage: "实干、改革、攻坚类主题；也可放结尾。",
    source: SOURCE,
  },
  {
    id: "open-03",
    text: "雄关漫道真如铁，而今迈步从头越。",
    category: "开头",
    themes: ["通用", "青年"],
    usage: "转折、再出发、新征程；不要和「追风赶月」连用。",
    source: SOURCE,
  },
  {
    id: "open-04",
    text: "惟创新者进，惟创新者强，惟创新者胜。",
    category: "开头",
    themes: ["经济", "文化"],
    usage: "创新、科技、产业升级；后面要落到具体创新动作。",
    source: SOURCE,
  },
  {
    id: "open-05",
    text: "治国有常，而利民为本。",
    category: "开头",
    themes: ["民生", "治理"],
    usage: "民生、基层治理、公共服务；适合引出「为了谁」。",
    source: SOURCE,
  },
  {
    id: "open-06",
    text: "奉法者强则国强，奉法者弱则国弱。",
    category: "开头",
    themes: ["法治"],
    usage: "法治、执法、基层治理；后接「执法为民」类总论点。",
    source: SOURCE,
  },
  {
    id: "open-07",
    text: "绿水青山就是金山银山。",
    category: "开头",
    themes: ["生态"],
    usage: "生态、绿色发展；不要只引不解释，后面要接本地案例。",
    source: SOURCE,
  },
  {
    id: "open-08",
    text: "文变染乎世情，兴废系乎时序。",
    category: "开头",
    themes: ["文化"],
    usage: "文化传承、文化创新；适合引出「时代变了，文化也要变」。",
    source: SOURCE,
  },
  {
    id: "open-09",
    text: "些小吾曹州县吏，一枝一叶总关情。",
    category: "开头",
    themes: ["民生", "治理"],
    usage: "民生小事、基层干部；适合「小事不小」的题目。",
    source: SOURCE,
  },
  {
    id: "open-10",
    text: "功崇惟志，业广惟勤。",
    category: "开头",
    themes: ["青年", "通用"],
    usage: "青年干部、实干、立志；比「努力很重要」更有文采。",
    source: SOURCE,
  },

  // 过渡
  {
    id: "trans-01",
    text: "当前，世界百年未有之大变局加速演进……",
    category: "过渡",
    themes: ["通用"],
    usage: "开头背景句；后面要接本题的具体矛盾，不能只堆大词。",
    source: SOURCE,
  },
  {
    id: "trans-02",
    text: "然而，我们也应看到……",
    category: "过渡",
    themes: ["通用"],
    usage: "成绩转问题；转折后必须有问题，不能空转。",
    source: SOURCE,
  },
  {
    id: "trans-03",
    text: "这启示我们……",
    category: "过渡",
    themes: ["通用"],
    usage: "例子后回扣分论点；没有这一句，例子就是只举未证。",
    source: SOURCE,
  },
  {
    id: "trans-04",
    text: "从……到……，从……到……",
    category: "过渡",
    themes: ["通用"],
    usage: "开头排比或论证铺陈；两个分句要同层级，不要一大一小。",
    source: SOURCE,
  },
  {
    id: "trans-05",
    text: "不是……，而是……",
    category: "过渡",
    themes: ["通用"],
    usage: "辨析概念、纠正误区；前后必须是同一组概念的正反。",
    source: SOURCE,
  },
  {
    id: "trans-06",
    text: "唯有……，方能……",
    category: "过渡",
    themes: ["通用"],
    usage: "总论点或段末回扣；「唯有」后面只放一个核心对策。",
    source: SOURCE,
  },
  {
    id: "trans-07",
    text: "既……，也……，更要……",
    category: "过渡",
    themes: ["治理", "文化"],
    usage: "递进关系；题干出现「不仅……而且……」时尤其适用。",
    source: SOURCE,
  },
  {
    id: "trans-08",
    text: "站在新的历史起点上……",
    category: "过渡",
    themes: ["通用"],
    usage: "结尾或开头拔高；后面要接本题主题词，不要只写时代。",
    source: SOURCE,
  },

  // 分论点
  {
    id: "point-01",
    text: "以 XX 为基，筑牢 XX 根基。",
    category: "分论点",
    themes: ["通用", "治理"],
    usage: "策论文/议论文；三条都用「为基/为要/为纲」同一套。",
    source: SOURCE,
  },
  {
    id: "point-02",
    text: "以 XX 为要，激活 XX 动能。",
    category: "分论点",
    themes: ["经济", "文化"],
    usage: "第二条；与「为基」形成递进，不要写成同义重复。",
    source: SOURCE,
  },
  {
    id: "point-03",
    text: "以 XX 为纲，把稳 XX 方向。",
    category: "分论点",
    themes: ["治理", "法治"],
    usage: "第三条；适合方向、原则、底线类分论点。",
    source: SOURCE,
  },
  {
    id: "point-04",
    text: "推动 XX，需在 XX 上下功夫。",
    category: "分论点",
    themes: ["通用", "经济"],
    usage: "策论文；「下功夫」后面接具体动作，不接空泛名词。",
    source: SOURCE,
  },
  {
    id: "point-05",
    text: "推动 XX，需在 XX 上谋突破。",
    category: "分论点",
    themes: ["经济", "治理"],
    usage: "改革、创新、攻坚类；比「下功夫」更有力度。",
    source: SOURCE,
  },
  {
    id: "point-06",
    text: "推动 XX，需在 XX 上见真章。",
    category: "分论点",
    themes: ["治理", "法治"],
    usage: "落实、整改、执法类；后面要跟可检查的动作。",
    source: SOURCE,
  },
  {
    id: "point-07",
    text: "做好 XX，有利于 XX。",
    category: "分论点",
    themes: ["民生", "通用"],
    usage: "政论文；三条都写影响，不要混入对策。",
    source: SOURCE,
  },
  {
    id: "point-08",
    text: "做好 XX，才能 XX。",
    category: "分论点",
    themes: ["民生", "治理"],
    usage: "政论文；「才能」后面接结果，不接另一个对策。",
    source: SOURCE,
  },
  {
    id: "point-09",
    text: "XX 是 XX 的必然选择。",
    category: "分论点",
    themes: ["通用", "经济"],
    usage: "影响/必要性论证；前面放具体做法，后面放目标。",
    source: SOURCE,
  },
  {
    id: "point-10",
    text: "XX 是 XX 的关键之举。",
    category: "分论点",
    themes: ["治理", "民生"],
    usage: "同上；「关键之举」比「必然选择」更具体。",
    source: SOURCE,
  },
  {
    id: "point-11",
    text: "XX 是 XX 的压舱石。",
    category: "分论点",
    themes: ["经济", "治理"],
    usage: "比喻式影响句；一篇最多用一个「压舱石」。",
    source: SOURCE,
  },
  {
    id: "point-12",
    text: "XX 是 XX 的新引擎。",
    category: "分论点",
    themes: ["经济", "文化"],
    usage: "产业、科技、消费类；不要三句都用「新引擎」。",
    source: SOURCE,
  },
  {
    id: "point-13",
    text: "把 XX 放在心上，把 XX 抓在手上，把 XX 扛在肩上。",
    category: "分论点",
    themes: ["民生", "治理"],
    usage: "排比分论点；三条必须真是三个不同层面，不能同义反复。",
    source: SOURCE,
  },
  {
    id: "point-14",
    text: "以 XX 的力度，提升 XX 的温度。",
    category: "分论点",
    themes: ["民生", "法治"],
    usage: "执法/民生类；「力度」与「温度」要落在具体做法上。",
    source: SOURCE,
  },

  // 论证
  {
    id: "argue-01",
    text: "其共性是把……转化为……。",
    category: "论证",
    themes: ["通用"],
    usage: "多个例子后的归纳句；把具体案例抽象成机制。",
    source: SOURCE,
  },
  {
    id: "argue-02",
    text: "这说明，……不是……，而是……。",
    category: "论证",
    themes: ["通用"],
    usage: "例子后的解释句；先否定表面，再给出本质。",
    source: SOURCE,
  },
  {
    id: "argue-03",
    text: "反观一些地方，……，热闹过后难留余味。",
    category: "论证",
    themes: ["文化", "治理"],
    usage: "反面论证；反例要同领域，不要拿完全不同的事硬比。",
    source: SOURCE,
  },
  {
    id: "argue-04",
    text: "这启示我们，……。",
    category: "论证",
    themes: ["通用"],
    usage: "例子→论点的最短桥；后面必须回到本节分论点。",
    source: SOURCE,
  },
  {
    id: "argue-05",
    text: "从微观的……，到中观的……，再到宏观的……。",
    category: "论证",
    themes: ["通用"],
    usage: "影响递进；三层要同一逻辑，不要跳领域。",
    source: SOURCE,
  },
  {
    id: "argue-06",
    text: "材料中的……，正是……的生动注脚。",
    category: "论证",
    themes: ["通用"],
    usage: "引用材料案例；后面要解释「注脚」注的是什么。",
    source: SOURCE,
  },
  {
    id: "argue-07",
    text: "数字最有说服力：……。",
    category: "论证",
    themes: ["经济", "民生"],
    usage: "有真实数据时用；没有数据不要编。",
    source: SOURCE,
  },
  {
    id: "argue-08",
    text: "一个案例不够，再看……。",
    category: "论证",
    themes: ["通用"],
    usage: "第二个例子；两个例子要能互补，不要同质。",
    source: SOURCE,
  },
  {
    id: "argue-09",
    text: "把材料盖上，这段还能不能看出是在答这道题？",
    category: "论证",
    themes: ["通用"],
    usage: "自检句，不写进文章；用来判断有没有扣材料。",
    source: SOURCE,
    insertable: false,
  },
  {
    id: "argue-10",
    text: "例子讲完没有回扣，就是只举未证。",
    category: "论证",
    themes: ["通用"],
    usage: "自检句，不写进文章；提醒自己补「这说明」。",
    source: SOURCE,
    insertable: false,
  },

  // 结尾
  {
    id: "end-01",
    text: "征程万里风正劲，重任千钧再出发。",
    category: "结尾",
    themes: ["通用"],
    usage: "结尾展望；后面接本题主题词。",
    source: SOURCE,
  },
  {
    id: "end-02",
    text: "路虽远，行则将至；事虽难，做则必成。",
    category: "结尾",
    themes: ["通用", "青年"],
    usage: "结尾号召；适合攻坚、实干、改革。",
    source: SOURCE,
  },
  {
    id: "end-03",
    text: "追风赶月莫停留，平芜尽处是春山。",
    category: "结尾",
    themes: ["通用", "青年"],
    usage: "结尾展望；与开头同一句时不要重复整段。",
    source: SOURCE,
  },
  {
    id: "end-04",
    text: "长风破浪会有时，直挂云帆济沧海。",
    category: "结尾",
    themes: ["通用"],
    usage: "结尾收束；适合信心、长远目标。",
    source: SOURCE,
  },
  {
    id: "end-05",
    text: "惟其艰难，才更显勇毅；惟其笃行，才弥足珍贵。",
    category: "结尾",
    themes: ["通用", "青年"],
    usage: "结尾评价；适合困难、攻坚、坚持。",
    source: SOURCE,
  },
  {
    id: "end-06",
    text: "时间不等人，历史不等人。",
    category: "结尾",
    themes: ["通用"],
    usage: "结尾紧迫感；后面接行动号召。",
    source: SOURCE,
  },
  {
    id: "end-07",
    text: "立足……实际，抓实……举措，让……真正落地见效。",
    category: "结尾",
    themes: ["文化", "通用"],
    usage: "务实结尾句式；用具体主体动作替代空泛比喻排比。",
    source: SOURCE,
  },
  {
    id: "end-08",
    text: "为……贡献力量。",
    category: "结尾",
    themes: ["通用"],
    usage: "最稳的号召句；前面要接本题具体目标。",
    source: SOURCE,
  },
  {
    id: "end-09",
    text: "把……办到群众心坎上，以实绩检验发展成色。",
    category: "结尾",
    themes: ["治理", "民生"],
    usage: "结尾收束；落回可检验的民生或治理实效，避免空喊“交出答卷”。",
    source: SOURCE,
  },
  {
    id: "end-10",
    text: "在……中行稳致远。",
    category: "结尾",
    themes: ["经济", "治理"],
    usage: "结尾展望；适合发展、改革、治理类。",
    source: SOURCE,
  },
  {
    id: "end-11",
    text: "让……成为……的鲜明底色。",
    category: "结尾",
    themes: ["文化", "生态"],
    usage: "结尾点题；「底色」前要接本题主题词。",
    source: SOURCE,
  },
  {
    id: "end-12",
    text: "为此，我们要以……的责任、……的劲头、……的作为……",
    category: "结尾",
    themes: ["通用", "青年"],
    usage: "三段式号召；三个「的」要分别对应不同主体/动作。",
    source: SOURCE,
  },

  // 影响
  {
    id: "effect-01",
    text: "推动高质量发展",
    category: "影响",
    themes: ["经济", "通用"],
    usage: "万能影响；题干没有宏观影响词时补后半句。",
    source: SOURCE,
  },
  {
    id: "effect-02",
    text: "增强长远发展后劲",
    category: "影响",
    themes: ["通用"],
    usage: "兜底影响短语；强调可持续性与制度支撑，替代空泛口号。",
    source: SOURCE,
  },
  {
    id: "effect-03",
    text: "构建发展新格局",
    category: "影响",
    themes: ["经济"],
    usage: "经济类；不要用在纯文化题上。",
    source: SOURCE,
  },
  {
    id: "effect-04",
    text: "拓展事业发展新空间",
    category: "影响",
    themes: ["通用"],
    usage: "通用影响短语；可用于产业、文旅、治理等拓展成效表述。",
    source: SOURCE,
  },
  {
    id: "effect-05",
    text: "开创事业新局面",
    category: "影响",
    themes: ["治理", "通用"],
    usage: "治理、改革类；比「新篇」更具体。",
    source: SOURCE,
  },
  {
    id: "effect-06",
    text: "绽放青春新光彩",
    category: "影响",
    themes: ["青年"],
    usage: "青年主题专用；不要用在经济/生态题上。",
    source: SOURCE,
  },
  {
    id: "effect-07",
    text: "增强群众获得感、幸福感、安全感",
    category: "影响",
    themes: ["民生", "治理"],
    usage: "民生类；三个「感」不要拆开只用一半。",
    source: SOURCE,
  },
  {
    id: "effect-08",
    text: "提升治理效能",
    category: "影响",
    themes: ["治理", "法治"],
    usage: "治理类；后面最好接一个可检验的结果。",
    source: SOURCE,
  },
  {
    id: "effect-09",
    text: "厚植发展优势",
    category: "影响",
    themes: ["经济", "文化"],
    usage: "发展类；比「推动发展」更有积累感。",
    source: SOURCE,
  },
  {
    id: "effect-10",
    text: "激发内生动力",
    category: "影响",
    themes: ["经济", "治理"],
    usage: "改革、乡村振兴、基层治理；强调「靠自己」。",
    source: SOURCE,
  },
];

export const SHENLUN_SENTENCE_CATEGORY_LABELS: Record<
  ShenlunSentenceCategory,
  string
> = {
  标题: "标题",
  开头: "开头",
  过渡: "过渡",
  分论点: "分论点",
  论证: "论证",
  结尾: "结尾",
  影响: "影响句",
};

export function filterShenlunSentences(input: {
  query?: string;
  category?: ShenlunSentenceCategory | "全部";
  theme?: ShenlunSentenceTheme | "全部";
}): ShenlunSentence[] {
  const query = (input.query ?? "").trim().toLowerCase();
  const category = input.category ?? "全部";
  const theme = input.theme ?? "全部";
  return SHENLUN_SENTENCES.filter((sentence) => {
    if (category !== "全部" && sentence.category !== category) return false;
    if (theme !== "全部" && !sentence.themes.includes(theme)) return false;
    if (query.length === 0) return true;
    const haystack = [
      sentence.text,
      sentence.usage,
      sentence.category,
      ...sentence.themes,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(query);
  });
}
