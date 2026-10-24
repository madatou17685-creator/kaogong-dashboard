/**
 * 第 8 章（c8）· 作者稿生成（M12.2d）
 *
 * 第 8 章 3 页，原稿 pp.183–187，10 道选择题。
 *   c8-p1 引入前提总论    pp.183–184  q349–q351
 *   c8-p2 必要条件与搭桥  pp.185–186  q352–q355
 *   c8-p3 综合练习        p187        q356–q358
 *
 * 本章无多红笔、无无红笔；全部 highlight+logic。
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
  q349: {
    answer: "C",
    analysis: [
      "题干观点是：灵长类动物的大脑更大，原因是为了处理更大、更复杂的社会群体中的社会关系。题目问“不能质疑”，要选不能动摇“社会行为→大脑更大”的选项。",
      "C 说大脑皮层的大小与大脑尺寸没有直接关联，但对认知、空间推理很重要；这只讨论皮层与认知，没有说明社会行为不是大脑变大的原因，不能质疑。A 说用饮食特点比社群复杂性更容易预测大脑大小；B 说猩猩等灵长类通常独居但大脑也大；D 说食果类大脑比食叶类大，是因为找果实任务更复杂——三者都给出了社会行为之外的替代解释或反例。",
    ],
    notes: {
      A: ["饮食比社群更能预测，质疑", "negative"],
      B: ["独居也大脑大，反例", "negative"],
      C: ["只谈皮层与认知，不能质疑", "positive"],
      D: ["找果实复杂度解释，替代原因", "negative"],
    },
  },
  q350: {
    answer: "C",
    analysis: [
      "题干论证是：用户安装企业客户端后，会大大提高浏览手机时看到企业标识和名称的机会，从而达到宣传企业形象、提高知名度的目的。要成立，必须假设用户会浏览手机。",
      "C 说手机用户有浏览手机的习惯；如果没有这个习惯，安装客户端也不会增加看到企业标识的机会，结论不成立，否定代入后论证崩塌，是必要前提。A 用户数量增长、B 客户端技术成熟、D 手机营销时效强成本低，都不是“安装客户端→看到标识”的必要条件。",
    ],
    notes: {
      A: ["用户增长，非必要", "neutral"],
      B: ["技术成熟，非必要", "neutral"],
      C: ["用户会浏览手机，必要前提", "positive"],
      D: ["营销优势，非必要", "neutral"],
    },
  },
  q351: {
    answer: "C",
    analysis: [
      "学者认为：在不影响交通的特定区域设置面向小摊贩的集中营业区，就能缓解小摊贩随意占道造成的交通堵塞。要成立，必须假设摊贩会进入集中营业区。",
      "C 说设置集中营业区后，占道经营的小摊贩会前往该处摆设摊位；如果摊贩不去，集中区再合理也不能减少占道，结论不成立。A 不收费、B 不产生其他城市问题、D 位置便利利润更高，都是让集中区更有吸引力的条件，但不是论证成立的必要前提。",
    ],
    notes: {
      A: ["不收费，非必要", "neutral"],
      B: ["无其他城市问题，非必要", "neutral"],
      C: ["摊贩会去集中区，必要前提", "positive"],
      D: ["位置便利利润高，非必要", "neutral"],
    },
  },
  q352: {
    answer: "D",
    analysis: [
      "科学家认为：要把升温控制在 2℃ 以内，仅仅限制 CO2 排放不够，必须在全球范围内大规模开展大气 CO2 回收行动。要成立，必须假设回收行动在技术和机制上可行。",
      "D 说各地都建立能有效回收和储存 CO2 的机制；如果做不到，大规模回收就是空话，结论不成立，是必要前提。A 普及科学知识、B 各国政策控制排放、C 科学界整合资源支持地球工程，都是辅助条件，不是“回收行动可行”的必要前提。",
    ],
    notes: {
      A: ["普及知识，非必要", "neutral"],
      B: ["控制排放，非必要", "neutral"],
      C: ["整合资源，非必要", "neutral"],
      D: ["能有效回收储存 CO2，必要前提", "positive"],
    },
  },
  q353: {
    answer: "D",
    analysis: [
      "题干论证是：村民担心工厂污水污染饮用水、影响健康；但 1994 年健康检查发现几乎没人因水污染患病，所以这种担心是多余的。要质疑，需说明健康检查不能证明污水无害。",
      "D 说合成洗涤剂污染饮用水导致的疾病需要多年后才会显现；1994 年检查正常，不能排除未来患病，直接质疑“担心多余”。A 1994 年污水量较小、C 1994 年产量减少，只能说明当年情况轻；B 并非全体参加检查，只能说明样本不全；E 疾病难检测，说明检查可能漏诊，但不如 D 直接说明“现在没病不等于以后没病”。",
    ],
    notes: {
      A: ["当年污水量小，不能否定长期风险", "neutral"],
      B: ["样本不全，力度弱", "neutral"],
      C: ["当年产量减少，不能否定长期风险", "neutral"],
      D: ["疾病多年后显现，直接质疑", "positive"],
      E: ["难检测，说明可能漏诊", "neutral"],
    },
  },
  q354: {
    answer: "B",
    analysis: [
      "题干说：二溴乙烷被禁用两年后，处理谷物的工人仍出现神经损害；专家据此断言有新的化学物质导致神经损害。要成立，必须假设二溴乙烷如果致病，两年内会显现。",
      "B 说如果是二溴乙烷导致的神经损伤，这种损伤在两年之内就会出现；既然两年后仍有新发病例，就可以排除二溴乙烷，转向新化学物质，是必要假设。A 所有杀虫药都有害，过强；C 仍使用二溴乙烷会大概率受损，不解释已禁用后的新病例；D 新物质损伤与二溴乙烷相似，不是推断新物质存在的必要条件。",
    ],
    notes: {
      A: ["所有杀虫药有害，过强", "negative"],
      B: ["二溴乙烷两年内会显现，必要假设", "positive"],
      C: ["仍使用会受损，不解释新病例", "neutral"],
      D: ["损伤相似，非必要", "neutral"],
    },
  },
  q355: {
    answer: "A",
    analysis: [
      "题干推论是：手工酿酒流程从古至今没有大变，所以如果“听花断酒”的技艺仍在，现在仍可以用它判断一壶酒是否为佳酿。要成立，必须假设佳酿的酒花爆裂声音与其他酒不同。",
      "A 说佳酿的酒花爆裂声音与其他酒不同；如果声音没有区别，“听花断酒”就无法判断品质，结论不成立。B 说技艺早已失传，与“如果仍然存在”的假设相反；C 说可以筛出品质一般的酒，只是部分功能；D 说外形和声音都能判断，范围更大，不是必需前提。",
    ],
    notes: {
      A: ["佳酿声音不同，必要前提", "positive"],
      B: ["技艺失传，与假设相反", "negative"],
      C: ["只能筛一般酒，非必需", "neutral"],
      D: ["外形和声音都能判断，范围过大", "neutral"],
    },
  },
  q356: {
    answer: "B",
    analysis: [
      "题干推理是：今年花椒严重减产，所以今年花椒价格将显著上涨。要成立，必须假设需求没有同步下降。",
      "B 说全国花椒需求量与往年持平；供给减少、需求不变，价格才会上涨，是必要前提。A 价格仅受产量影响，过强；C 价格不影响购买意愿，不是价格必然上涨的前提；D 历年价格波动与产量密切相关，是历史规律，不能保证今年需求不变。",
    ],
    notes: {
      A: ["仅受产量影响，过强", "negative"],
      B: ["需求持平，必要前提", "positive"],
      C: ["不影响购买意愿，非必需", "neutral"],
      D: ["历史相关，不能保证今年", "neutral"],
    },
  },
  q357: {
    answer: "C",
    analysis: [
      "题干说：人在海里游泳会释放电信号，海洋隐形衣屏蔽电信号，使鲨鱼等海洋生物无法发现人的踪迹。要成立，必须假设鲨鱼等生物靠电信号发现猎物。",
      "C 说鲨鱼等海洋生物是凭借人体释放的电信号来发现人们踪迹的；如果它们靠视觉、嗅觉或水流，屏蔽电信号就不会起作用，是必要前提。A 有些生物用超声波、B 部分鱼类视网膜视锥细胞、D 隐形衣轻薄不阻碍活动，都不是“屏蔽电信号就能隐形”的必要条件。",
    ],
    notes: {
      A: ["超声波交流，非必要", "neutral"],
      B: ["视锥细胞，非必要", "neutral"],
      C: ["鲨鱼靠电信号发现猎物，必要前提", "positive"],
      D: ["轻薄不阻碍，非必要", "neutral"],
    },
  },
  q358: {
    answer: "B",
    analysis: [
      "专家认为：土楼生于乱世，是应潮客先民聚族而居、集体防卫的需要而产生的。要成立，必须假设潮汕历史上确实有长期的安全威胁。",
      "B 说潮汕历史上有过漫长的山海动荡，从明至清屡遭山贼、海盗侵扰；有防卫需求，才需要集体防卫的土楼，是必要前提。A 土楼守护家族躲过侵袭，是土楼作用的结果；C 客家人和闽南人迁入带去土楼文化，谈传播；D 潮汕有大量军事性围寨，谈同类建筑，都不是“土楼因防卫需要而产生”的必要前提。",
    ],
    notes: {
      A: ["土楼作用的结果，非前提", "neutral"],
      B: ["历史动荡、屡遭侵扰，必要前提", "positive"],
      C: ["人口迁入与文化传播，非前提", "neutral"],
      D: ["有同类围寨，非前提", "neutral"],
    },
  },
};

function structureBlock(pageId) {
  return argumentStructureBlock({
    id: `${pageId}-as01`,
    title: "结构拆解：手机客户端与品牌宣传",
    prompt: "给下面四段文字选择角色：背景信息、论据、结论、提问句。",
    direction: "cause-to-effect",
    segments: [
      {
        id: "s1",
        text: "企业希望提高品牌知名度。",
        role: "background",
      },
      {
        id: "s2",
        text: "用户安装企业客户端后，会更多看到企业标识和名称。",
        role: "premise",
      },
      {
        id: "s3",
        text: "所以，安装客户端能够达到宣传企业形象的目的。",
        role: "conclusion",
      },
      {
        id: "s4",
        text: "上述结论的假设前提是？",
        role: "question",
      },
    ],
    explanation: [
      "题干从“安装客户端→更多看到标识”推出“安装客户端→达到宣传目的”，中间缺的是“看到标识就能形成宣传效果”，或者至少“用户会浏览手机”。",
      "前提题用否定代入：如果用户从不浏览手机，安装客户端也不会增加曝光，结论就不成立。",
    ],
  });
}

function sortBlock(pageId) {
  return argumentSortBlock({
    id: `${pageId}-sort01`,
    title: "分类练习：必要条件、充分条件还是无关",
    prompt: "把下列表述放入“必要条件”“充分条件”“无关”三个桶。",
    buckets: [
      { id: "necessary", label: "必要条件", tone: "neutral" },
      { id: "sufficient", label: "充分条件", tone: "neutral" },
      { id: "neither", label: "无关", tone: "neutral" },
    ],
    items: [
      {
        id: "i1",
        text: "要取得好成绩，必须认真复习。",
        bucket: "necessary",
        note: "“必须”表示必要条件：不复习就不能取得好成绩。",
      },
      {
        id: "i2",
        text: "认真复习就一定能取得好成绩。",
        bucket: "sufficient",
        note: "“就一定能”表示充分条件，力度比题干强。",
      },
      {
        id: "i3",
        text: "认真复习的人通常睡得晚。",
        bucket: "neither",
        note: "作息习惯与成绩之间没有条件关系。",
      },
      {
        id: "i4",
        text: "只有年满 18 岁才能投票。",
        bucket: "necessary",
        note: "“只有……才”表示必要条件。",
      },
      {
        id: "i5",
        text: "年满 18 岁就可以投票。",
        bucket: "sufficient",
        note: "“就可以”表示充分条件，忽略了其他资格。",
      },
    ],
    explanation: [
      "前提题要补的是必要条件：没有它，结论不成立；充分条件比必要条件更强，不能混用。",
    ],
  });
}

const PAGES = [
  {
    id: "lunzheng-c8-p1",
    title: "引入前提总论",
    subtitle: "第 8 章 · 原稿 pp.183–184",
    scans: [183, 184],
    questionIds: ["q349", "q350", "q351"],
    intro: t(
      "前提是论证成立的必要条件：没有它，结论就不成立。做题用否定代入法：把选项否定，看论证是否崩塌。",
    ),
    heading: "前提题：否定代入，找“没它不行”",
    prose: [
      "前提不一定是“最重要的支持”，而是“必须成立的条件”。把选项否定后，如果结论仍然成立，它就不是前提；如果结论立刻崩塌，它就是前提。",
      "注意“必须/只有/前提/假设”这些词：它们提示必要条件。充分条件比必要条件强，不能直接当前提。",
    ],
    points: [
      "前提 = 必要条件：没它不行。",
      "否定代入：否定后论证崩塌。",
      "“必须/只有”提示必要条件。",
      "充分条件强于必要条件，慎选。",
    ],
  },
  {
    id: "lunzheng-c8-p2",
    title: "必要条件与搭桥",
    subtitle: "第 8 章 · 原稿 pp.185–186",
    scans: [185, 186],
    questionIds: ["q352", "q353", "q354", "q355"],
    intro: t(
      "前提题有两种常见写法：补必要条件（没有它不行），或者搭桥（把论据和结论之间的缺口补上）。",
    ),
    heading: "补必要条件，还是补桥",
    prose: [
      "如果论据和结论之间隔着一步推理，前提往往就是那座桥：论据里的 A 要能推出结论里的 B，需要假设 A→B。",
      "如果题干已经给出完整推理，但缺少一个现实条件（技术可行、制度存在、人会行动），前提就是那个条件。",
    ],
    points: [
      "搭桥：补 A→B 的中间环节。",
      "必要条件：补现实可行性。",
      "否定代入检验。",
      "过强的“所有/一定”通常不是前提。",
    ],
  },
  {
    id: "lunzheng-c8-p3",
    title: "综合练习",
    subtitle: "第 8 章 · 原稿 p187",
    scans: [187],
    questionIds: ["q356", "q357", "q358"],
    intro: t(
      "最后一页把前提题放进价格、技术和历史场景：先找论证缺的那一步，再用否定代入验证。",
    ),
    heading: "综合：先找缺口，再验必要",
    prose: [
      "价格题缺的是需求不变；技术题缺的是目标对象真的按被屏蔽的信号行动；历史题缺的是当时确实存在防卫需求。",
      "前提题不要选“让结论更强”的选项，要选“没有它结论就不成立”的选项。",
    ],
    points: [
      "先找论据到结论的缺口。",
      "再用否定代入验证必要性。",
      "支持项不一定必要。",
      "过强、过窄都不是好前提。",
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

  if (pageId === "lunzheng-c8-p1") {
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
  if (pageId === "lunzheng-c8-p1") {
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
