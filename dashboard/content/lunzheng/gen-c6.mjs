/**
 * 第 6 章（c6）· 作者稿生成（M12.2d）
 *
 * 第 6 章 3 页，原稿 pp.166–170，10 道选择题。
 *   c6-p1 解释题型总论  pp.166–167  q317–q319
 *   c6-p2 典型题精讲    pp.168–169  q320–q323
 *   c6-p3 综合练习      p170        q324–q326
 *
 * 每章 1 组结构拆解 + 1 组分类互动，放在章节开头。
 * 答案口径：本章无多红笔、无无红笔；全部 highlight+logic。
 */
import {
  argumentSortBlock,
  argumentStructureBlock,
  exampleBlock,
  p,
  pdfBlock,
  question,
  t,
  writePage,
} from "./gen-lib.mjs";

const DATA = {
  q317: {
    answer: "D",
    analysis: [
      "现象是：幼儿园对晚接孩子的家长收费，本意是减少晚接，结果收费后晚接的家长数量反而增加了。解释要说明收费如何改变了家长的行为。",
      "D 指出收费让更多家长认为“付费即可，不必愧疚”；收费从约束变成了购买延时服务，晚接反而增加。A 收费低只能解释“没有减少”，不能解释“增加”；B 个别家长抗议，数量太小；C 工作忙是长期存在的常态，不解释收费后的变化。",
    ],
    notes: {
      A: ["只能解释没减少，不能解释增加", "neutral"],
      B: ["个例，力度弱", "neutral"],
      C: ["长期常态，不解释变化", "neutral"],
      D: ["付费消除愧疚，晚接增加", "positive"],
    },
  },
  q318: {
    answer: "D",
    analysis: [
      "矛盾是：幼儿体温因阳光照射上升的幅度比成人小，按理更不容易中暑；但在高温车厢里，幼儿很容易中暑，成人却很少。",
      "D 指出幼儿体表面积相对体重更大，吸热更快；汗腺数量与成人相同，水分流失更快，达到中暑所需的水分流失更早，直接解释幼儿为何更易中暑。A 说抵抗力弱太笼统；B 讲随着年龄增长水分比例变化，不解释幼儿；C 只解释成人会开窗，不解释幼儿为何中暑。",
    ],
    notes: {
      A: ["抵抗力弱，太笼统", "neutral"],
      B: ["讲年龄变化，未解释幼儿", "neutral"],
      C: ["只解释成人开窗", "neutral"],
      D: ["体表面积大、失水快，解释中暑", "positive"],
    },
  },
  q319: {
    answer: "B",
    analysis: [
      "矛盾是：国家不断出台降药价政策，但诸多常用药价格不断上涨。解释要说明为什么政策管不住这部分药价。",
      "B 指出常用进口药需求增多，而相关政策无法控制这类药品的价格上涨；需求推动涨价，政策覆盖不到，矛盾成立。A 说整体药价仍在下降，不能解释常用药上涨；C 说政策见效需要时间，只能解释“还没降”，不能解释“为什么涨”；D 说政策能控制原料涨价导致的上涨，方向相反。",
    ],
    notes: {
      A: ["整体下降不解释常用药上涨", "negative"],
      B: ["进口药需求增、政策管不到", "positive"],
      C: ["只能解释未降，不解释上涨", "neutral"],
      D: ["政策有效，方向相反", "negative"],
    },
  },
  q320: {
    answer: "A",
    analysis: [
      "现象是：V 国巴沙鱼加工成本更低，却今年需求减弱，份额逐渐被国产黑鱼取代。要解释替代，需说明国产黑鱼的竞争力上升或巴沙鱼的吸引力下降。",
      "A 指出国产黑鱼产、供、销体系完善，价格降低；性价比上升，消费者转向黑鱼。B 说巴沙鱼检测需较长时间，是进入门槛，不解释今年需求转弱；C 说巴沙鱼预制菜整体销售份额降低，是市场总量变化，不能解释黑鱼份额上升；D 说黑鱼味道更鲜美，只对价格不敏感的消费者有效，群体有限。",
    ],
    notes: {
      A: ["国产黑鱼降价，替代巴沙鱼", "positive"],
      B: ["检测时间长，不解释需求转弱", "neutral"],
      C: ["预制菜总量下降，不解释黑鱼份额", "neutral"],
      D: ["只覆盖价格不敏感群体", "neutral"],
    },
  },
  q321: {
    answer: "D",
    analysis: [
      "现象是：物业对流浪猫做了绝育，一年后数量反而至少是原来的 1.5 倍。要解释增加，需说明有新的猫进入或存活率上升。",
      "D 指出小区紧邻其他大型小区，流浪猫可以在小区间自由流动；绝育只处理本小区，外部迁入足以解释数量增加。A 食物充足是长期条件，不解释绝育后的变化；B 少数业主投喂，量有限；C 一些租户遗弃宠物猫，是个别来源，力度弱。",
    ],
    notes: {
      A: ["长期食物条件，不解释变化", "neutral"],
      B: ["少数人投喂，量有限", "neutral"],
      C: ["个别遗弃，力度弱", "neutral"],
      D: ["外部迁入，解释增加", "positive"],
    },
  },
  q322: {
    answer: "D",
    analysis: [
      "现象是：麦子约五千年前传入中国，但面食到唐宋才成为北方主食；秦汉百姓很不愿意种麦子。要解释的是“为什么早期不接受、后来却成为主食”这一变化。",
      "D 指出东汉以后磨盘磨粉和“热汤饼”等面食技术逐渐推广，麦子才变得“好吃”；技术变化解释了从不愿种到成为主食的转变。C 说麦饭生硬难咽、秦汉多数人不爱吃，只能解释早期不愿种，不能解释后来为何接受；A 说外来作物不都被接受，太笼统；B 说磨粉技术晚、东汉只有官宦有磨盘，能解释早期，但不如 D 覆盖转变。",
    ],
    notes: {
      A: ["笼统，不解释转变", "neutral"],
      B: ["解释早期，未覆盖后来", "neutral"],
      C: ["只解释早期不愿种", "neutral"],
      D: ["技术推广使麦子变好吃，解释转变", "positive"],
    },
  },
  q323: {
    answer: "A",
    analysis: [
      "矛盾是：三种外国轿车按“女性买主占该车买主的百分比”排前三，但按“女性购车量”排第一的是国产富康。两个排行榜的分母不同。",
      "A 指出“每种轿车的女性买主占各种轿车买主总数的百分比”与“某种轿车的买主中女性所占的百分比”不同；前者是女性买主内部的车型分布，后者是车型内部的性别分布，两个排名可以同时成立。B 谈排行榜作用，C 谈富康曾经的名次，D 谈购买意愿与行为，E 谈登记人与使用者，都不能直接解释这两个统计口径的差异。",
    ],
    notes: {
      A: ["区分两个百分比的分母", "positive"],
      B: ["排行榜作用，不解释数据", "neutral"],
      C: ["富康历史名次，不解释当前", "neutral"],
      D: ["意愿与行为，太笼统", "neutral"],
      E: ["登记人与使用者，偏离", "neutral"],
    },
  },
  q324: {
    answer: "A",
    analysis: [
      "现象是：甲品牌八成购买者是女性，但近六个月女性购车量第一是乙品牌。两个结论一个看比例，一个看绝对量。",
      "A 指出甲品牌总销量远低于乙品牌；甲的女性占比高，但女性买主的绝对数量仍可能少于乙，直接解释两个结论并存。B 说乙的女性买主占 75%，只能说明乙也高，不能解释乙销量第一；C 说排行榜的目的，与数据无关；D 说购买意愿与行为不一致，太笼统。",
    ],
    notes: {
      A: ["甲总销量低，占比高但绝对量少", "positive"],
      B: ["乙占比也高，不解释第一", "neutral"],
      C: ["排行榜目的，无关", "neutral"],
      D: ["意愿与行为，太笼统", "neutral"],
    },
  },
  q325: {
    answer: "B",
    analysis: [
      "现象是：安装自动排版软件后，员工反而更忙。要解释，需说明软件带来了新的工作量。",
      "B 指出能自动排版后，文印装订等业务量大幅上涨；排版效率提高反而接单更多，员工更忙。A 说部分文档仍需人工排版，只说明软件不能完全替代；C 说新软件需要培训，是短期因素；D 说没有调整收费标准，与员工工作量无直接关系。",
    ],
    notes: {
      A: ["部分仍需人工，不解释更忙", "neutral"],
      B: ["业务量上涨，解释更忙", "positive"],
      C: ["培训期，短期因素", "neutral"],
      D: ["收费未调整，与工作量无关", "neutral"],
    },
  },
  q326: {
    answer: "C",
    analysis: [
      "现象是：共享单车第一小时后每半小时从 1 元涨到 2 元，涨幅 100%，但月均使用人次没有减少。要解释，需说明涨价影响的用户很少。",
      "C 指出单次使用超过一小时的当地市民微乎其微；涨价只发生在第一小时之后，几乎没人受影响，使用量自然不变。A 说共享单车比多次换乘公交便宜，但涨价后未必仍便宜，不能直接解释；B 说消费意愿增强，太笼统；D 说只有一家运营商，垄断能解释不降价，但不能解释涨价后需求不变。",
    ],
    notes: {
      A: ["比公交便宜，但涨价后未必", "neutral"],
      B: ["消费意愿，太笼统", "neutral"],
      C: ["超过一小时的人极少，涨价无感", "positive"],
      D: ["垄断不解释需求不变", "neutral"],
    },
  },
};

function structureBlock(pageId) {
  return argumentStructureBlock({
    id: `${pageId}-as01`,
    title: "结构拆解：收费后晚接的家长为什么更多",
    prompt: "给下面四段文字选择角色：背景信息、论据、结论、提问句。",
    direction: "cause-to-effect",
    segments: [
      {
        id: "s1",
        text: "幼儿园希望家长放学后按时接孩子。",
        role: "background",
      },
      {
        id: "s2",
        text: "园方对晚接孩子的家长收取费用。",
        role: "premise",
      },
      {
        id: "s3",
        text: "收费后，晚接孩子的家长数量没有减少，反而增加了。",
        role: "premise",
      },
      {
        id: "s4",
        text: "以下哪项如果为真，最能解释上述现象？",
        role: "question",
      },
    ],
    explanation: [
      "解释题通常没有“结论”，而是给两个看似矛盾的事实：收费是为了减少晚接，结果晚接反而增加。两个事实都是论据。",
      "正确选项要给出一个能同时说明“收费”和“更多晚接”的原因，例如付费消除了家长的愧疚感；只说明家长工作忙、或只说明收费低的选项，都解释不了“增加”。",
    ],
  });
}

function sortBlock(pageId) {
  return argumentSortBlock({
    id: `${pageId}-sort01`,
    title: "分类练习：能解释、不能解释还是无关",
    prompt: "把下列选项放入“能解释”“不能解释”“无关”三个桶。",
    buckets: [
      { id: "explain", label: "能解释", tone: "neutral" },
      { id: "weak", label: "不能解释", tone: "neutral" },
      { id: "neither", label: "无关", tone: "neutral" },
    ],
    items: [
      {
        id: "i1",
        text: "收费后家长觉得付费即可，不再因晚接而愧疚。",
        bucket: "explain",
        note: "说明收费如何改变行为，能解释晚接增加。",
      },
      {
        id: "i2",
        text: "收费标准太低，对经常晚接的家长没有约束力。",
        bucket: "weak",
        note: "只能解释“没有减少”，不能解释“增加”。",
      },
      {
        id: "i3",
        text: "有个别家长故意晚接，以表达对收费的不满。",
        bucket: "weak",
        note: "个别行为，量太小，解释不了整体增加。",
      },
      {
        id: "i4",
        text: "幼儿园增加了延时看护的老师。",
        bucket: "neither",
        note: "只说明园方安排了人手，与家长为何晚接无关。",
      },
      {
        id: "i5",
        text: "周边道路拥堵，家长经常迟到。",
        bucket: "weak",
        note: "能解释迟到，不能解释收费后晚接为何增加。",
      },
    ],
    explanation: [
      "解释题要选能说明“变化”的选项：收费前后有什么不同。只说明常态、个例或无关事实的，都不能解释增加。",
    ],
  });
}

const PAGES = [
  {
    id: "lunzheng-c6-p1",
    title: "解释题型总论",
    subtitle: "第 6 章 · 原稿 pp.166–167",
    scans: [166, 167],
    questionIds: ["q317", "q318", "q319"],
    intro: t(
      "解释题给一个看似矛盾的现象：按常理应该 A，实际却 B。正确选项要说明一个能同时容纳 A 和 B 的原因。",
    ),
    heading: "解释题：先找矛盾，再找能同时说明两边的原因",
    prose: [
      "解释题通常没有结论，只有两个相反的事实：本意是 A，结果却是 B。先标出这两个事实，再问“什么原因能让它们同时成立”。",
      "只解释一半的选项最像答案：它能说明为什么没有变好，却说明不了为什么变坏。正确项要覆盖“变化”本身。",
    ],
    points: [
      "先找矛盾双方：本意与实际结果。",
      "正确项要同时解释两边。",
      "只说明常态、个例、无关事实的，不选。",
      "解释题不要求削弱或支持，只要求说得通。",
    ],
  },
  {
    id: "lunzheng-c6-p2",
    title: "典型题精讲",
    subtitle: "第 6 章 · 原稿 pp.168–169",
    scans: [168, 169],
    questionIds: ["q320", "q321", "q322", "q323"],
    intro: t(
      "这一页把解释题拆成三类：供需与价格变化、行为激励变化、统计口径变化。先判断矛盾属于哪一类，再找对应原因。",
    ),
    heading: "三类常见解释：价格、激励、口径",
    prose: [
      "供需题看替代品和成本；行为题看激励和约束；统计题看分母和样本。矛盾不同，正确选项的方向也不同。",
      "如果题干出现两个排行榜、两个比例，先检查分母是不是同一个；如果出现“收费/处罚后反而更多”，先检查这项措施是否改变了激励。",
    ],
    points: [
      "供需：替代品价格、需求变化。",
      "激励：收费/处罚是否变成“许可”。",
      "统计：分母不同，排名可以并存。",
      "历史现象：技术或条件变化解释转变。",
    ],
  },
  {
    id: "lunzheng-c6-p3",
    title: "综合练习",
    subtitle: "第 6 章 · 原稿 p170",
    scans: [170],
    questionIds: ["q324", "q325", "q326"],
    intro: t(
      "最后一页用三道题收口：比例与总量、效率与业务量、价格与使用时长。解释题的答案往往不是“更努力”，而是“变量变了”。",
    ),
    heading: "综合：先找被忽略的变量",
    prose: [
      "当题干说“某措施后结果反而更糟”，先问这个措施是否改变了其他变量：业务量、使用时长、外部迁入、替代品价格。",
      "当题干给两个排名或两个比例，先问分母是否相同；分母不同，两个结论可以同时为真。",
    ],
    points: [
      "比例高不等于总量高。",
      "效率提高可能带来更多业务量。",
      "涨价不影响需求，先看受影响的使用场景占比。",
      "解释项要覆盖变化，不只解释现状。",
    ],
  },
];

for (const pageDef of PAGES) {
  const pageId = pageDef.id;
  const blocks = [
    {
      id: `${pageId}-b1`,
      type: "section-heading",
      title: pageDef.heading,
      subtitle: pageDef.subtitle,
    },
    {
      id: `${pageId}-b2`,
      type: "prose",
      paragraphs: p(...pageDef.prose),
    },
    {
      id: `${pageId}-b3`,
      type: "key-point",
      title: "本页要点",
      points: pageDef.points.map((content) => ({ content: t(content) })),
    },
  ];

  if (pageId === "lunzheng-c6-p1") {
    blocks.push(structureBlock(pageId), sortBlock(pageId));
  }

  for (const id of pageDef.questionIds) {
    const data = DATA[id];
    if (!data) throw new Error(`DATA 缺少 ${id}`);
    blocks.push(exampleBlock({ pageId, q: question(id), ...data }));
  }

  pageDef.scans.forEach((pageNumber, index) => {
    blocks.push(pdfBlock(pageId, pageNumber, index));
  });

  const navItems = [
    { id: "s1", label: "本页要点", targetBlockId: `${pageId}-b1` },
    { id: "s2", label: "方法", targetBlockId: `${pageId}-b2` },
    { id: "s3", label: "要点清单", targetBlockId: `${pageId}-b3` },
  ];
  if (pageId === "lunzheng-c6-p1") {
    navItems.push(
      { id: "s4", label: "结构拆解", targetBlockId: `${pageId}-as01` },
      { id: "s5", label: "分类互动", targetBlockId: `${pageId}-sort01` },
    );
  }
  navItems.push({
    id: "s6",
    label: "真题演练",
    targetBlockId: `${pageId}-${pageDef.questionIds[0]}`,
  });
  navItems.push({
    id: "s9",
    label: "原稿",
    targetBlockId: `${pageId}-pdf-01`,
  });

  writePage({
    id: pageId,
    nodeId: `lunzheng-${pageId}`,
    title: pageDef.title,
    subtitle: pageDef.subtitle,
    accessLevel: "free",
    accessible: true,
    intro: pageDef.intro,
    sectionNav: {
      title: "本页导航",
      items: navItems,
    },
    blocks,
  });
}
