/**
 * 数量关系（小P）· 第 1 讲作者稿生成（作者工具，content/ 下不参与运行时）
 *
 *   node content/shuliang/gen-c1.mjs            # 生成 src/shuliang-c1-p*.json
 *   node content/shuliang/gen-c1.mjs --page 1   # 只生成第 1 页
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
// c1-p0 · 导学（无原稿）
// ---------------------------------------------------------------------------

function buildP0() {
  const p = "shuliang-c1-p0";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "导学：数量关系怎么考、18 讲怎么学",
    subtitle: "第 1 讲 · 导学（无原稿）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "数量关系不是「全做」的模块，而是「先挑会做的、再稳稳拿分」的模块。这页先把江苏A 的题量、时间与 18 讲地图讲清楚，再给一套可执行的三轮学习法。",
      "本教程完整覆盖小P 笔记全部 18 讲（第 1–17 讲数学运算 + 第 18 讲数字推理，原稿 pp.1–219）及 8 套带完整解析的课后作业。",
    ),
    sectionNav: sectionNav(p, [
      ["exam", "怎么考", block(p, 1)],
      ["map", "18 讲地图", block(p, 4)],
      ["method", "三轮学习法", block(p, 8)],
      ["faq", "使用说明", block(p, 11)],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、数量关系在江苏A 怎么考",
        subtitle: "20 题里，15 题数学运算 + 5 题数字推理",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "先看清题量与时间",
        paragraphs: rt(
          "江苏A 行测共 135 题、120 分钟。数量关系一级模块 20 题，其中数字推理 5 题、数学运算 15 题。",
          "数学运算 15 题，按全卷比例粗算约 13 分钟；实际建议先投入 8–10 分钟做会做的题，剩余时间留给其他模块。先识别题型、再决定做不做，比「每道都试一下」更重要。",
        ),
      },
      {
        id: block(p, 3),
        type: "table",
        title: "数量关系的考试位置",
        columns: ["项目", "江苏A", "对本教程的含义"],
        rows: [
          ["数量关系总题量", "20 题", "一级模块，含数字推理与数学运算"],
          ["数字推理", "5 题", "第 18 讲专题覆盖（多级/分组/幂次/递推）"],
          ["数学运算", "15 题", "第 1–17 讲 + 8 套课后作业主战场"],
          ["建议策略", "先易后难", "先做工程、经济、和差倍比等模型题"],
        ],
        caption:
          "题量口径来自当前江苏A 蓝图（135 题 / 120 分钟）；报告页的模块目标与正确率以数据库实时数据为准。",
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "18 讲地图：先学哪几讲",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "第 1 讲 方程思维：两类等量关系、鸡兔同笼、不定方程——所有模型题的底座。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 2 讲 和差倍比：和差公式、正比反比、比例统一——江苏A 的基础题型。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 3 讲 经济利润：折扣、利润率、份数思想、和定积最。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 4 讲 工程问题：牛吃草、统筹分工、效率增减、合作超时。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 5–6 讲 行程问题：基础三量、相遇追及、环形、流水、火车过桥、平均速度、钟面。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 7 讲 溶液；第 8 讲 最值；第 9–11 讲 排列组合；第 12 讲 概率；第 13 讲 周期。",
              },
            ],
          },
          {
            content: [
              {
                text: "第 14–16 讲 平面/立体几何；第 17 讲 特殊题型；第 18 讲 数字推理（第 1、3–9 讲另附课后作业强化）。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "为什么先学第 1–4 讲",
        content: rt(
          "方程、和差倍比、经济利润、工程问题这四讲是后续所有模型的共同语言：行程要用方程，溶液要用比例，最值要用和定积最，排列组合与概率也常在「先分类、再计算」上复用份数思想。",
          "第 1–4 讲没有学稳，后面每讲都会变成背公式；这四讲学稳，后面更多是换场景。",
        ),
      },
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "考场策略：数量关系不是必做 20 题",
        content: rt(
          "先扫一遍题面，把「有明确模型、数据干净」的题挑出来做；剩下的题不要恋战。",
          "目标不是做完，而是在有限时间里把会做的题做对。具体留多少时间，按你的套卷节奏调整，不要照搬别人的分钟数。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、这套教程怎么用",
        subtitle: "方法 → 例题 → 原稿 → 复习",
      },
      {
        id: block(p, 8),
        type: "key-point",
        title: "三轮学习法",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "第一轮（建框架）：读方法、记判定信号，不追求速度；每道例题先自己做，再看解析。",
              },
            ],
          },
          {
            content: [
              {
                text: "第二轮（练识别）：去训练场做「识别训练」——只给题干，先判断这是哪一讲；课程页右上角有「训练场」入口。",
              },
            ],
          },
          {
            content: [
              {
                text: "第三轮（限时）：去训练场做「限时小测」，按套卷节奏收卷；错题回到对应讲，把「不会」拆成「没识别 / 算错 / 公式记错」。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "prose",
        title: "每页的结构",
        paragraphs: rt(
          "每页先给方法卡与公式，再按原稿例题量放互动例题：少则 2 道，多则十余道。解析统一按「破题点 → 列式/计算 → 易错点」展开。",
          "例题右上角的「原稿 p.N」会直接打开对应扫描页；如果原稿页落在上一页，会如实显示「本页未附」，不伪造链接。",
          "页面底部的「本页导航」可以跳到方法、例题和原稿；右侧（宽屏）会显示当前读到哪一节。",
          "每页的「学习数据与来源」会列出本页原稿共有几例、已导入几例；未导入的写明原因，不用假题补位。",
        ),
      },
      {
        id: block(p, 10),
        type: "tip",
        variant: "note",
        title: "关于原稿与 OCR",
        content: rt(
          "原稿页是 250dpi 扫描图，OCR 只用于搜索，不保证公式与单位完全正确；题干、选项、答案以页面文字和原稿图为准。",
          "手写批注只转写关键句，不臆造；看不清的地方宁可留白，也不猜。",
        ),
      },
      {
        id: block(p, 11),
        type: "callout",
        variant: "note",
        title: "本页没有互动题",
        content: rt(
          "导学页只建立考试认知与学习路径，不安排例题。从第 1 讲第 1 页（shuliang-c1-p1）开始进入方程思维。",
        ),
      },
      ctaPanel(
        p,
        [{ label: "开始第 1 讲 · 方程思维", targetPageId: "shuliang-c1-p1" }],
        ["下一页先讲两类等量关系：公式型与题目设置型。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c1-p1 · 方程思维总论（pp.1–3）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c1-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "方程思维总论：两类等量关系与构建方程",
    subtitle: "第 1 讲 · 1.1 方程思维（原稿 pp.1–3）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "方程是数量关系的「地基」：大部分模型题都要先找等量关系，再列式。这一页只解决两个问题——等量关系从哪里来，未知数怎么设。",
      "本页的 4 道例题都来自原稿 pp.1–3，答案按印刷解析逐题复算。",
    ),
    sectionNav: sectionNav(p, [
      ["formula", "公式型等量关系", block(p, 3)],
      ["setup", "题目设置型", block(p, 5)],
      ["know", "知二求一", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q2", "例 2", `${p}-q02`],
      ["pdf", "原稿 pp.1–3", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、等量关系只有两类",
        subtitle: "公式本身，或题目人为设定",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "先找「相同量」",
        paragraphs: rt(
          "方程的定义是有未知数的等式，关键只有两个：等式、等量关系。列不出方程，通常不是不会算，而是没找到题干里「谁和谁相等」。",
          "等量关系一类来自各模块的计算公式，另一类来自题目的人为设定：A 与 B 相同、A 是 B 的几倍、A 比 B 多多少。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "数量关系的常用公式",
        items: [
          { label: "利润", formula: "总利润 = 总收入 - 总成本" },
          { label: "工程", formula: "工程量 = 效率 \\times 时间" },
          { label: "行程", formula: "路程 = 速度 \\times 时间" },
          { label: "浓度", formula: "溶质 = 溶液 \\times 浓度" },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "知二求一：题目通常只给两个量",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "三者关系（如单价×数量=总价）中，题目一般给两个，要求第三个；先看已知条件能推出什么。",
              },
            ],
          },
          {
            content: [
              {
                text: "一边读题一边标注：出题人给了哪些量、最后问哪个量、还差哪个量。",
              },
            ],
          },
          {
            content: [
              {
                text: "百分数优先化成分数：20%=1/5，25%=1/4，能直接看出份数关系。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "prose",
        title: "题目设置型：两种场景的「不变量」",
        paragraphs: rt(
          "比如一项工程，甲做 5 天、乙做 10 天完成，或甲做 6 天、乙做 8 天完成。两种安排下总工程量相同，于是 5a+10b=6a+8b。",
          "这类题的关键不是设几个未知数，而是先找「不同场景下什么没变」：总工程量、总路程、总成本、总人数。",
        ),
      },
      {
        id: block(p, 6),
        type: "compare",
        title: "两类等量关系怎么区分",
        leftTitle: "公式型",
        rightTitle: "题目设置型",
        leftItems: [
          { content: [{ text: "直接用「总价=单价×数量」等公式。" }] },
          { content: [{ text: "题目给两个量，求第三个。" }] },
          { content: [{ text: "如利润、工程、行程、浓度。" }] },
        ],
        rightItems: [
          { content: [{ text: "两种安排/两个场景之间找相同量。" }] },
          { content: [{ text: "常出现「或者」「如果……那么」。" }] },
          { content: [{ text: "如两种施工安排、两次进货。" }] },
        ],
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：先列式，再算数",
        subtitle: "4 道题覆盖利润、两次进货、工程不变量、两次占比",
      },
      inventoryQuestion("shuliang-c1-p1-q01"),
      inventoryQuestion("shuliang-c1-p1-q02"),
      inventoryQuestion("shuliang-c1-p1-q03"),
      inventoryQuestion("shuliang-c1-p1-q04"),
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "利润题先确认「是否全部售出」：有损耗、有运费时，用总利润=总收入−总成本；只有全部售出且单件利润相同时，才能用销量×单件利润。",
          "两次进货题不要急着设两个未知数，先找「第二批成本=第一批收入的一半」这类桥梁。",
        ),
      },
      pdfPage(p, 1, 1, "原稿 p.1：方程的定义、常用公式与面包改良剂例题"),
      pdfPage(p, 2, 2, "原稿 p.2：食品礼盒与夜光灯例题"),
      pdfPage(p, 3, 3, "原稿 p.3：检修工作与幼儿园占比例题"),
      ctaPanel(
        p,
        [{ label: "下一节：鸡兔同笼", targetPageId: "shuliang-c1-p2" }],
        ["下一页把方程简化成假设法：不设未知数，只算盈亏差。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c1-p2 · 鸡兔同笼（pp.4–6）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c1-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "鸡兔同笼：不设未知数的盈亏法",
    subtitle: "第 1 讲 · 1.2 鸡兔同笼（原稿 pp.4–6）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "鸡兔同笼不是一道题，而是一种「假设—比较—调整」的模型：先假设全是同一种对象，算总差，再除以单差。",
      "它的本质和方程同根同源，但跳过了设未知数，适合两个对象、系数不同、已知总量与系数总和的题。",
    ),
    sectionNav: sectionNav(p, [
      ["method", "假设法", block(p, 2)],
      ["scope", "适用范围", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.4–6", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、假设法：总差 ÷ 单差",
        subtitle: "鸡兔同笼的本质是盈亏均衡",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "从《孙子算经》到行测",
        paragraphs: rt(
          "35 个头、94 只脚。假设 35 只全是鸡，应有 70 只脚；实际多 24 只，因为每把 1 只鸡换成 1 只兔，脚增加 2 只，所以兔=24÷2=12，鸡=23。",
          "假设全是兔也可以，思路完全一样。关键是「假设—比较—调整」三步，而不是背一个鸡兔公式。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "鸡兔同笼的核心式",
        items: [
          {
            label: "假设全是一种",
            formula: "另一种数量 = \\frac{实际总量 - 假设总量}{单个差值}",
            note: rt("差值可以是脚数、利润、运费、效率，只要两个对象系数不同。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "什么时候能用",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "有两个或多个对象，每个对象的「单位系数」不同。",
              },
            ],
          },
          {
            content: [
              {
                text: "知道对象总和，也知道乘完系数后的总和。",
              },
            ],
          },
          {
            content: [
              {
                text: "系数能相加、相乘，且总量与系数总和能对上。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "compare",
        title: "方程法 vs 鸡兔同笼",
        leftTitle: "方程法",
        rightTitle: "鸡兔同笼",
        leftItems: [
          { content: [{ text: "设未知数、列方程、消元。" }] },
          { content: [{ text: "步骤完整，计算量大。" }] },
          { content: [{ text: "适合对象多、关系复杂的题。" }] },
        ],
        rightItems: [
          { content: [{ text: "假设全是同一种，算总差。" }] },
          { content: [{ text: "口算为主，动笔少。" }] },
          { content: [{ text: "适合两个对象、系数干净的题。" }] },
        ],
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：价格、破损、三对象、浓度",
        subtitle: "同一模型换场景，先找两个对象和两个系数",
      },
      inventoryQuestion("shuliang-c1-p2-q01"),
      inventoryQuestion("shuliang-c1-p2-q02"),
      inventoryQuestion("shuliang-c1-p2-q03"),
      inventoryQuestion("shuliang-c1-p2-q04"),
      inventoryQuestion("shuliang-c1-p2-q05"),
      inventoryQuestion("shuliang-c1-p2-q06"),
      inventoryQuestion("shuliang-c1-p2-q07"),
      inventoryQuestion("shuliang-c1-p2-q08"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "「每破损一箱少 90 元」是运费 30+赔偿 60，不是只赔 60；「涨价后每斤多 5 元」对应的才是售价的 20%。",
          "三个对象时，先用一个等量关系把对象数压成两个，再用鸡兔同笼；不要直接套两对象公式。",
        ),
      },
      pdfPage(p, 1, 4, "原稿 p.4：装修总费用与鸡兔同笼引入"),
      pdfPage(p, 2, 5, "原稿 p.5：海鲜、玻璃、公路、工厂四道例题"),
      pdfPage(p, 3, 6, "原稿 p.6：上山下山与盐水混合例题"),
      ctaPanel(
        p,
        [{ label: "下一节：不定方程", targetPageId: "shuliang-c1-p3" }],
        ["下一页处理「方程数少于未知数」的题：先找整数条件，再代选项。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c1-p3 · 不定方程（pp.7–9）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c1-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "不定方程：整数解、系数变化与选项验证",
    subtitle: "第 1 讲 · 1.3 不定方程（原稿 pp.7–9）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "未知数多于方程时，方程本身有无数解；但行测题会加「正整数」「倍数」「十多个」等限制，把解压到有限个。",
      "这一页练三件事：判断不定方程、用公因数锁定取值、用系数变化量快速列举。",
    ),
    sectionNav: sectionNav(p, [
      ["judge", "怎么判定", block(p, 2)],
      ["gcd", "公因数", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q2", "例 2", `${p}-q02`],
      ["pdf", "原稿 pp.7–9", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、方程数少于未知数",
        subtitle: "先别急着解，先找题目给的限制",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "不定方程长什么样",
        paragraphs: rt(
          "2x+y=9 有两个未知数、一个方程，本身有无数解；若 x、y 都是正整数，就只有 (1,7)、(2,5)、(3,3)、(4,1) 四组。",
          "行测题不会真的让你解无数解，它会通过「正整数」「倍数」「盒子十多个」等条件，把答案压到唯一。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "最简不定方程",
        items: [
          { label: "标准形式", formula: "ax + by = c" },
          {
            label: "公因数结论",
            formula: "若 a 与 c 有公因数 d，则 by 也必为 d 的倍数",
            note: rt("再结合 b 是否含 d，就能锁定 x 或 y 的倍数。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "三步锁定整数解",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "第一步：看 a、c 的公因数，判断 b 的系数是否被迫成为某个数的倍数。",
              },
            ],
          },
          {
            content: [
              {
                text: "第二步：从 0 或最小正整数开始列举，别想到哪个列哪个。",
              },
            ],
          },
          {
            content: [
              {
                text: "第三步：用题干限制（十多个、两种都要、正整数）筛掉不合题意的解。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "compare",
        title: "普通不定方程 vs 不定方程组",
        leftTitle: "普通不定方程",
        rightTitle: "不定方程组",
        leftItems: [
          { content: [{ text: "一个方程、两个未知数。" }] },
          { content: [{ text: "常用公因数、倍数、代入选项。" }] },
          { content: [{ text: "如 5x+17y=100。" }] },
        ],
        rightItems: [
          { content: [{ text: "两个方程、三个未知数。" }] },
          { content: [{ text: "常问组合值，用赋零法或整体配系数。" }] },
          { content: [{ text: "如 7x+3y+z=50、10x+4y+z=69。" }] },
        ],
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先看倍数，再代选项",
        subtitle: "水果、苹果盒、景区门票",
      },
      inventoryQuestion("shuliang-c1-p3-q01"),
      inventoryQuestion("shuliang-c1-p3-q02"),
      inventoryQuestion("shuliang-c1-p3-q03"),
      inventoryQuestion("shuliang-c1-p3-q04"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "公因数只看「系数与常数项」，不要漏掉常数项；列举时从 0 或最小正整数开始，否则容易漏解。",
          "选项验证不是瞎代：先由倍数条件缩小范围，再代 1–2 个选项。",
        ),
      },
      pdfPage(p, 1, 7, "原稿 p.7：不定方程引入与水果例题"),
      pdfPage(p, 2, 8, "原稿 p.8：租船方案与不定方程技巧"),
      pdfPage(p, 3, 9, "原稿 p.9：苹果包装盒与景区门票例题"),
      ctaPanel(
        p,
        [{ label: "下一节：赋零法", targetPageId: "shuliang-c1-p4" }],
        ["下一页处理「三个未知数、两个方程、问整体值」的非整数型不定方程。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c1-p4 · 非整数型不定方程（pp.10–11）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c1-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "非整数型不定方程：赋零法与整体关系",
    subtitle: "第 1 讲 · 1.4 赋零法（原稿 pp.10–11）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "三个未知数、两个方程，如果问的是「组合值」而不是某个具体价格，就可以令其中一个未知数为 0，取一组最特殊的解。",
      "赋零法不是严谨证明，但行测只问结果；关键是先确认「问的是整体值」。",
    ),
    sectionNav: sectionNav(p, [
      ["what", "什么是赋零", block(p, 2)],
      ["when", "什么时候能用", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.10–11", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、赋零法：让一个未知数消失",
        subtitle: "问整体值，不问单个值",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "为什么可以赋零",
        paragraphs: rt(
          "2x+y=10、2x+z=5，三个未知数两个方程，x、y、z 有无数组解；但 y−z 恒等于 5。既然结果与 x 取什么无关，取 x=0 最省事。",
          "赋零法算出的一组解可能没有实际意义（例如笔记本价格为负），但组合值仍然正确。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "赋零法的操作",
        items: [
          { label: "第一步", formula: "确认问的是组合值（如 2 水彩笔 + 2 墨水 + 2 笔记本）" },
          { label: "第二步", formula: "令某个未知数为 0，解剩下两个未知数" },
          { label: "第三步", formula: "把特殊解代入组合式，得到整体值" },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "什么时候能用、什么时候不能",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "能用：方程数少于未知数，且问的是整体组合值。",
              },
            ],
          },
          {
            content: [
              {
                text: "不能用：问某个具体未知数的值，且题目没有额外整数限制。",
              },
            ],
          },
          {
            content: [
              {
                text: "优先赋系数最大或最麻烦的未知数为 0，计算量最小。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：组合值、整体配系数",
        subtitle: "文具、笔盒、三种货物",
      },
      inventoryQuestion("shuliang-c1-p4-q01"),
      inventoryQuestion("shuliang-c1-p4-q02"),
      inventoryQuestion("shuliang-c1-p4-q03"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "赋零后出现负数不要慌，组合值仍可能正确；但如果题目问「一个笔盒多少元」，就不能把笔盒本身赋成 0。",
          "第二题皮球、杯子系数成比例，说明笔盒价格可确定；第三题用整体配系数更快，不必先求三个单价。",
        ),
      },
      pdfPage(p, 1, 10, "原稿 p.10：赋零法与文具、笔盒例题"),
      pdfPage(p, 2, 11, "原稿 p.11：三种货物与整体配系数"),
      ctaPanel(
        p,
        [{ label: "第 1 讲课后作业：方程强化（15 题）", targetPageId: "shuliang-c1-p5" }],
        ["正课结束后用 15 道课后作业检验方程列式与整除判别，随后进入第 2 讲和差倍比。"],
      ),
    ],
  };
}

pages.push(buildP0(), buildP1(), buildP2(), buildP3(), buildP4());

for (const page of pages) {
  if (only !== null && Number(page.id.match(/-p(\d+)$/)?.[1] ?? -1) !== only) {
    continue;
  }
  writePage(page);
}
