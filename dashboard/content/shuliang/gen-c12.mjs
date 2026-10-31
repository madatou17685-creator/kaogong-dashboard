/**
 * 数量关系（小P）· 第 12 讲作者稿生成（作者工具，content/ 下不参与运行时）
 */
import {
  block,
  ctaPanel,
  inventoryQuestion,
  pdfPage,
  rt,
  sectionNav,
  wantedPage,
  writePage,
} from "./gen-lib.mjs";

const only = wantedPage();
const pages = [];

// ---------------------------------------------------------------------------
// c12-p1 · 古典概率（pp.117–120）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c12-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "古典概率：给情况求概率",
    subtitle: "第 12 讲 · 12.1 古典概率（原稿 pp.117–120）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "古典概率只有一个公式：概率=满足条件的情况数÷总情况数。难的是把「情况数」数对。",
      "这一页用取球、节目相邻、员工选人三道题，练分母用组合、分子分类、至少用反面。",
    ),
    sectionNav: sectionNav(p, [
      ["formula", "古典概率", block(p, 2)],
      ["reverse", "至少用反面", block(p, 4)],
      ["q1", "例 2 取球", `${p}-q01`],
      ["q2", "例 3 节目", `${p}-q02`],
      ["q3", "例 1 员工", `${p}-q03`],
      ["pdf", "原稿 pp.117–120", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、古典概率：分子÷分母",
        subtitle: "所有结果等可能",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "古典概率",
        items: [
          {
            label: "定义",
            formula: "P(A) = \\frac{\\text{满足条件的情况数}}{\\text{总情况数}}",
          },
          {
            label: "分母",
            formula: "\\text{总情况数}",
            note: rt("通常用组合 C，只有涉及顺序时才用 A。"),
          },
          {
            label: "分子",
            formula: "\\text{满足条件的情况数}",
            note: rt("按题目条件分类，分类相加。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先判断「有没有顺序」",
        paragraphs: rt(
          "一次取 3 个球，没有顺序，分母用 C(10,3)；如果逐个抽取并记录顺序，才用 A。",
          "分子也要和分母口径一致：分母用组合，分子也用组合；不能一个用 C、一个用 A。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "至少/至多：先算反面",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "至少一个：反面是一个都没有。" }],
          },
          {
            content: [{ text: "至少一位女：反面是全是男。" }],
          },
          {
            content: [{ text: "反面情况少时，1−反面最快。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：原顺序固定时，分母不是 n!",
        content: rt(
          "4 个节目顺序固定，再加入 2 个新节目：总情况是 6 个位置选 2 个给新节目 A(6,2)=30，不是 6!=720。",
          "原节目相对顺序不变，相当于它们已经被排好，只需要给新节目选位置。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：分母用组合，分子分类",
        subtitle: "取球、节目相邻、至少一位女",
      },
      inventoryQuestion("shuliang-c12-p1-q01"),
      inventoryQuestion("shuliang-c12-p1-q02"),
      inventoryQuestion("shuliang-c12-p1-q03"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "分母、分子口径一致：组合对组合。" }],
          },
          {
            content: [{ text: "至少/至多先算反面。" }],
          },
          {
            content: [{ text: "原顺序固定：只给新对象选位置。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三种颜色各取 1 个没有顺序，不要再乘 3!；分母用 C(10,3)=120。",
          "节目题原顺序固定，总情况 30，不是 720；至少一位女的反面是两男。",
        ),
      },
      pdfPage(p, 1, 117, "原稿 p.117：古典概率、10 个球取 1 个/3 个"),
      pdfPage(p, 2, 118, "原稿 p.118：出租车报时、德语、节目相邻"),
      pdfPage(p, 3, 119, "原稿 p.119：节目解析、至少一女、银行卡"),
      pdfPage(p, 4, 120, "原稿 p.120：抽签问题、多次抽奖"),
      ctaPanel(
        p,
        [{ label: "下一节：条件概率与独立事件", targetPageId: "shuliang-c12-p2" }],
        ["下一页处理「已知一个条件」：条件概率、独立事件与反面。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c12-p2 · 条件概率与独立事件（pp.121–124）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c12-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "条件概率与独立事件",
    subtitle: "第 12 讲 · 12.2 条件概率（原稿 pp.121–124）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "条件概率是「已知 A 发生，再求 B」：分母缩小到 A 的样本空间，不是原来的总数。",
      "这一页用三个路口、红黄骰子、酸奶三道题，练独立事件乘法与条件概率除法。",
    ),
    sectionNav: sectionNav(p, [
      ["conditional", "条件概率", block(p, 2)],
      ["independent", "独立事件", block(p, 4)],
      ["q1", "例 2 三个路口", `${p}-q01`],
      ["q2", "例 1 红黄骰子", `${p}-q02`],
      ["q3", "例 3 酸奶", `${p}-q03`],
      ["pdf", "原稿 pp.121–124", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、条件概率：分母缩小",
        subtitle: "P(B|A)=P(AB)/P(A)",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "条件概率与独立事件",
        items: [
          {
            label: "条件概率",
            formula: "P(B|A) = \\frac{P(AB)}{P(A)}",
            note: rt("已知 A 发生，样本空间缩小到 A。"),
          },
          {
            label: "独立事件",
            formula: "P(AB) = P(A) \\times P(B)",
            note: rt("只有独立才能直接相乘。"),
          },
          {
            label: "至少一个",
            formula: "P(A \\cup B) = 1 - P(\\bar{A})P(\\bar{B})",
            note: rt("独立事件的至少一个，用反面乘法。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先判断「独立」还是「条件」",
        paragraphs: rt(
          "两个路口是否遇到红灯，通常独立；已知「至少一瓶过期」再问「两瓶都过期」，是条件概率。",
          "独立事件同时发生用乘法；条件概率的分母是已知事件，不是总数。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "条件概率的两类信号",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "「已知……」「在……条件下」：条件概率。" }],
          },
          {
            content: [{ text: "「至少」「至多」：先算反面。" }],
          },
          {
            content: [{ text: "「都」「同时」且独立：直接相乘。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：条件概率的分母不是总数",
        content: rt(
          "15 瓶酸奶 5 瓶过期，已知拿出 2 瓶中有 1 瓶过期：分母是「至少一瓶过期」60，不是 C(15,2)=105。",
          "条件概率先把已知事件的情况数算出来，再用它做分母。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：独立乘法与条件除法",
        subtitle: "三个路口、红黄骰子、酸奶",
      },
      inventoryQuestion("shuliang-c12-p2-q01"),
      inventoryQuestion("shuliang-c12-p2-q02"),
      inventoryQuestion("shuliang-c12-p2-q03"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "独立事件同时发生：相乘。" }],
          },
          {
            content: [{ text: "至少一个：1−反面。" }],
          },
          {
            content: [{ text: "条件概率：分母缩小到已知事件。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三个路口至少一个红，不能把 30%+40%+50% 直接相加；要 1−0.7×0.6×0.5。",
          "酸奶题分母是 60，不是 105；条件概率不能再用总数。",
        ),
      },
      pdfPage(p, 1, 121, "原稿 p.121：抽签练习、条件概率引入"),
      pdfPage(p, 2, 122, "原稿 p.122：两颗骰子、3 个路口、奇偶概率"),
      pdfPage(p, 3, 123, "原稿 p.123：红黄骰子、位置相邻、100 名学生"),
      pdfPage(p, 4, 124, "原稿 p.124：桥牌、5 人一排、酸奶、两个孩子"),
      ctaPanel(
        p,
        [{ label: "下一节：给概率求概率与几何概率", targetPageId: "shuliang-c12-p3" }],
        ["下一页从概率反推情况数：条件概率、并集与几何概率。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c12-p3 · 给概率求概率与几何概率（pp.125–127）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c12-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "给概率求概率与几何概率",
    subtitle: "第 12 讲 · 12.3 给概率求概率（原稿 pp.125–127）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "题目给的是概率、问的也是概率时，先判断能不能用公式直接推：条件概率用除法，至少一个用并集，连续变量画面积。",
      "这一页用吹东风、员工入选、快递取件三道题，练条件概率、并集与几何概率。",
    ),
    sectionNav: sectionNav(p, [
      ["conditional", "条件概率", block(p, 2)],
      ["union", "并集", block(p, 3)],
      ["geometry", "几何概率", block(p, 4)],
      ["q1", "例 1 吹东风", `${p}-q01`],
      ["q2", "例 1 员工入选", `${p}-q02`],
      ["q3", "例 1 快递", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、给概率求概率：先选公式",
        subtitle: "条件、并集、反面",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "三个常用公式",
        items: [
          {
            label: "条件概率",
            formula: "P(B|A) = \\frac{P(AB)}{P(A)}",
          },
          {
            label: "并集",
            formula: "P(A \\cup B) = P(A) + P(B) - P(A \\cap B)",
          },
          {
            label: "反面",
            formula: "P(\\text{至少一个}) = 1 - P(\\text{一个都没有})",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "并集不是直接相加",
        paragraphs: rt(
          "小王、小李入选的概率分别 0.6、0.5，都入选 0.25；至少一人入选是并集，0.6+0.5−0.25=0.85。",
          "0.25≠0.6×0.5，说明两人不独立，不能用独立事件的乘法算反面。",
        ),
      },
      {
        id: block(p, 4),
        type: "formula",
        title: "几何概率",
        items: [
          {
            label: "定义",
            formula: "P = \\frac{\\text{满足条件的面积}}{\\text{总面积}}",
          },
          {
            label: "等待问题",
            formula: "|x-y| \\le t",
            note: rt("两人到达时间之差不超过 t，画正方形与两条平行线。"),
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：先画图，再算面积",
        content: rt(
          "快递取件：两人都在 30 分钟内到达，样本空间是 30×30 正方形；成功条件是 |x−y|≤10。",
          "不成功区域是两个直角边 20 的等腰直角三角形，面积 2×200=400；成功 900−400=500；概率 5/9。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：条件、并集、面积",
        subtitle: "吹东风、员工入选、快递取件",
      },
      inventoryQuestion("shuliang-c12-p3-q01"),
      inventoryQuestion("shuliang-c12-p3-q02"),
      inventoryQuestion("shuliang-c12-p3-q03"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "条件概率：分母是已知事件。" }],
          },
          {
            content: [{ text: "并集：相加后减交集。" }],
          },
          {
            content: [{ text: "几何概率：画样本空间，算面积比。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "吹东风题分母是吹东风概率 9/30，不是下雨概率 11/30。",
          "员工入选题两人不独立，不能用 1−0.4×0.5；快递题不要漏掉两个三角形。",
        ),
      },
      pdfPage(p, 1, 125, "原稿 p.125：条件概率、3 人入选、容斥"),
      pdfPage(p, 2, 126, "原稿 p.126：员工入选、几何概率、正方形"),
      pdfPage(p, 3, 127, "原稿 p.127：快递取件、线段截三段"),
      ctaPanel(
        p,
        [{ label: "下一节：概率与排列组合、倒推", targetPageId: "shuliang-c12-p4" }],
        ["下一页把概率和排列组合接起来，并从概率反推元素个数。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c12-p4 · 概率与排列组合、倒推（pp.128–130）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c12-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "概率与排列组合、倒推",
    subtitle: "第 12 讲 · 12.4 概率与排列组合（原稿 pp.128–130）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "概率的分子分母都是排列组合数；先算总情况，再用概率反推满足条件的情况数，往往比直接数快。",
      "这一页用短道速滑、志愿者分配、1–400 不含 4 三道题，练「总数×概率」和补零计数。",
    ),
    sectionNav: sectionNav(p, [
      ["total", "总数×概率", block(p, 2)],
      ["digits", "数字计数", block(p, 3)],
      ["q1", "例 1 短道速滑", `${p}-q01`],
      ["q2", "例 2 志愿者", `${p}-q02`],
      ["q3", "例 2 不含 4", `${p}-q03`],
      ["pdf", "原稿 pp.128–130", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、总数×概率=满足条件的情况数",
        subtitle: "等概率时反过来算",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "概率与情况数",
        items: [
          {
            label: "正向",
            formula: "P = \\frac{\\text{满足条件}}{\\text{总数}}",
          },
          {
            label: "反向",
            formula: "\\text{满足条件} = \\text{总数} \\times P",
          },
          {
            label: "适用",
            formula: "\\text{等概率}",
            note: rt("每个结果等可能时，才能用概率反推情况数。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "key-point",
        title: "什么时候用「总数×概率」",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "等概率：每个位置/每个人被选中的概率相同。" }],
          },
          {
            content: [{ text: "条件只限制某个人去某个位置。" }],
          },
          {
            content: [{ text: "直接数条件情况复杂，先算总数再乘概率。" }],
          },
        ],
      },
      {
        id: block(p, 4),
        type: "prose",
        title: "数字计数：补零看更整齐",
        paragraphs: rt(
          "1–399 不含 4，可以补成 000–399：百位 0–3（4 种），十位、个位各 9 种，共 4×9×9=324；减 000 得 323。",
          "400 含 4，不计；区间端点要先明确。",
        ),
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：先算无限制，再乘概率",
        content: rt(
          "5 名志愿者分 4 个场地，每场地至少 1 人：名额 2+1+1+1，总数 C(4,1)×C(5,2)×3!=240。",
          "甲去羽毛球场是 4 个场地中的 1 个，概率 1/4；240×1/4=60。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：反推情况数与数字计数",
        subtitle: "短道速滑、志愿者、1–400",
      },
      inventoryQuestion("shuliang-c12-p4-q01"),
      inventoryQuestion("shuliang-c12-p4-q02"),
      inventoryQuestion("shuliang-c12-p4-q03"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "等概率时：满足条件=总数×概率。" }],
          },
          {
            content: [{ text: "有人被限定去某处：概率=1/可选位置数。" }],
          },
          {
            content: [{ text: "数字计数：补零后按位乘，再减重复的 0。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "领滑只指第一名，不是前两名；短道速滑 2×3!=12。",
          "1–399 补零后是 324，要减 000；400 含 4，不计。",
        ),
      },
      pdfPage(p, 1, 128, "原稿 p.128：线段截三段解析"),
      pdfPage(p, 2, 129, "原稿 p.129：概率与排列组合、短道速滑、志愿者、空间站"),
      pdfPage(p, 3, 130, "原稿 p.130：空间站解析、1–400 不含 4、概率倒推"),
      ctaPanel(
        p,
        [{ label: "下一节：概率综合", targetPageId: "shuliang-c12-p5" }],
        ["下一页收束概率：摸球试验、概率倒推与易错点。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c12-p5 · 概率综合与易错点（p.131）
// ---------------------------------------------------------------------------

function buildP5() {
  const p = "shuliang-c12-p5";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "概率综合与易错点",
    subtitle: "第 12 讲 · 12.5 概率综合（原稿 p.131）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "最后一页把概率倒推收束：已知摸到某色球的概率，反推球的个数；已知两次概率，列方程求原来数量。",
      "两道题都不难，关键是「概率=个数÷总数」和「取出后总数变了」。",
    ),
    sectionNav: sectionNav(p, [
      ["inverse", "概率倒推", block(p, 2)],
      ["q1", "例 2 60 个球", `${p}-q01`],
      ["q2", "例 3 红黄球", `${p}-q02`],
      ["pdf", "原稿 p.131", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、概率倒推：个数=总数×概率",
        subtitle: "先找总数和概率",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "概率倒推两式",
        items: [
          {
            label: "个数",
            formula: "n = N \\times P",
          },
          {
            label: "取出后",
            formula: "P' = \\frac{n - k}{N - m}",
            note: rt("取出 k 个目标球、共取出 m 个，总数和分子都要减。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先看「总数变没变」",
        paragraphs: rt(
          "只问原来有多少个：直接用总数×概率。取出若干个后再摸：分子、分母都要减去取出的数量。",
          "概率题里的「最可能」通常指按概率算出的整数；如果算出小数，取最接近的整数。",
        ),
      },
      {
        id: block(p, 4),
        type: "callout",
        variant: "note",
        title: "老师批注：三种颜色互斥，概率相加为 1",
        content: rt(
          "红 15%、黑 40%，白球概率=1−15%−40%=45%；60×45%=27。",
          "不要用红、黑的具体个数反推，题目只给了概率。",
        ),
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：先倒推，再列方程",
        subtitle: "60 个球、红黄球",
      },
      inventoryQuestion("shuliang-c12-p5-q01"),
      inventoryQuestion("shuliang-c12-p5-q02"),
      {
        id: block(p, 6),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "概率倒推：个数=总数×概率。" }],
          },
          {
            content: [{ text: "取出后：分子分母同时减。" }],
          },
          {
            content: [{ text: "多种颜色互斥：概率相加为 1。" }],
          },
        ],
      },
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "白球概率是 45%，不是 40%；60×45%=27。",
          "红黄球取出后总数减 10，不是减 7；方程分母是 3x−10。",
        ),
      },
      pdfPage(p, 1, 131, "原稿 p.131：60 个球、红黄球、摸球抽奖"),
      ctaPanel(
        p,
        [{ label: "下一讲：周期问题", targetPageId: "shuliang-c13-p1" }],
        ["第 13 讲换到周期：完整周期、余数、日期与方阵。"],
      ),
    ],
  };
}

pages.push(buildP1(), buildP2(), buildP3(), buildP4(), buildP5());

for (const page of pages) {
  if (only !== null && Number(page.id.match(/-p(\d+)$/)?.[1] ?? -1) !== only) {
    continue;
  }
  writePage(page);
}
