/**
 * 数量关系（小P）· 第 3 讲作者稿生成
 *
 *   node content/shuliang/gen-c3.mjs
 *   node content/shuliang/gen-c3.mjs --page 1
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
// c3-p1 · 份数思想与折扣利润（pp.23–24）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c3-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "份数思想：折扣、利润率与成本",
    subtitle: "第 3 讲 · 3.1 份数思想（原稿 pp.23–24）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "经济利润题的核心不是背公式，而是把百分数化成分数：八折=4/5，20% 利润率=成本 5 份、利润 1 份、售价 6 份。",
      "份数思想能让你少列方程，直接看出「少了几份、差了几元」。",
    ),
    sectionNav: sectionNav(p, [
      ["discount", "折扣与利润率", block(p, 3)],
      ["cost", "售价与成本", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q4", "例 4", `${p}-q04`],
      ["pdf", "原稿 pp.23–24", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、先把百分数变成份数",
        subtitle: "八折、九折、20%、25% 都是份数",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "常见百分数关系",
        paragraphs: rt(
          "打八折：原价∶售价=5∶4，原价 5 份、售价 4 份；打九折：10∶9。",
          "利润率 20%：成本∶利润∶售价=5∶1∶6；利润率 25%：4∶1∶5。看到百分数先化成分数，份数自然出来。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "三个基本式",
        items: [
          { label: "利润", formula: "利润 = 售价 - 成本" },
          { label: "利润率", formula: "利润率 = \\frac{利润}{成本}" },
          { label: "售价", formula: "售价 = 成本 \\times (1 + 利润率)" },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "份数法的两个固定动作",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "看到折扣，把原价设为 10 份或 5 份，售价按折扣减份数。",
              },
            ],
          },
          {
            content: [
              {
                text: "看到利润率，把成本设为分母份数，利润为分子份数，售价为两者之和。",
              },
            ],
          },
          {
            content: [
              {
                text: "题目给「贵多少元」「少赚多少元」时，先算差几份，再对应到具体钱数。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：折扣差、成本降、利润减半",
        subtitle: "先找「差几份」，再算一份是多少",
      },
      inventoryQuestion("shuliang-c3-p1-q01"),
      inventoryQuestion("shuliang-c3-p1-q02"),
      inventoryQuestion("shuliang-c3-p1-q03"),
      inventoryQuestion("shuliang-c3-p1-q04"),
      inventoryQuestion("shuliang-c3-p1-q05"),
      inventoryQuestion("shuliang-c3-p1-q06"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "「盈利 215、亏损 125」之间的差是 340，不是 90；亏损要按负数处理。",
          "「利润翻一番」是变为 2 倍，增加量等于原利润；成本降 10% 后，售价=1.1 倍新成本。",
        ),
      },
      pdfPage(p, 1, 23, "原稿 p.23：份数思想与四道折扣利润例题"),
      pdfPage(p, 2, 24, "原稿 p.24：和定积最引入与苗木例题"),
      ctaPanel(
        p,
        [{ label: "下一节：和定积最", targetPageId: "shuliang-c3-p2" }],
        ["下一页把「此消彼长」变成最值：两部分相等时乘积最大。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c3-p2 · 和定积最（pp.25–26）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c3-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "和定积最：利润最大化与面积",
    subtitle: "第 3 讲 · 3.2 和定积最（原稿 pp.25–26）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "两件事此消彼长、和固定时，乘积在两者相等时最大。经济利润里的「涨价少卖」、几何里的「周长固定面积最大」都是同一个模型。",
      "关键是先把式子整理成「两部分相加为定值」，再让两部分相等。",
    ),
    sectionNav: sectionNav(p, [
      ["model", "和定积最", block(p, 3)],
      ["steps", "配系数", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.25–26", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、两部分之和固定，乘积最大在相等",
        subtitle: "a+b=m 时，ab≤(m/2)²",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "为什么相等时最大",
        paragraphs: rt(
          "设 a+b=m，则 b=m−a，ab=a(m−a) 是一个开口向下的二次函数，对称轴在 a=m/2。",
          "不用记推导，记住结论：和固定，两部分越接近，乘积越大；完全相等时最大。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "和定积最",
        items: [
          { label: "条件", formula: "a + b = m（m 为常数）" },
          { label: "最大值", formula: "ab \\le \\left(\\frac{m}{2}\\right)^2" },
          { label: "取等", formula: "a = b = \\frac{m}{2}" },
          {
            label: "矩形",
            formula: "周长固定，正方形面积最大；面积固定，正方形周长最小",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "配系数的三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "把含 x 的因式系数提出来，让 x 的系数变成 1。",
              },
            ],
          },
          {
            content: [
              {
                text: "检查两个因式相加是否消掉 x、得到常数。",
              },
            ],
          },
          {
            content: [
              {
                text: "令两个因式相等，解出 x，再代回原式求最大值。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：苗木、供应商、鸡圈、警戒线",
        subtitle: "先配系数，再令两部分相等",
      },
      inventoryQuestion("shuliang-c3-p2-q01"),
      inventoryQuestion("shuliang-c3-p2-q02"),
      inventoryQuestion("shuliang-c3-p2-q03"),
      inventoryQuestion("shuliang-c3-p2-q04"),
      inventoryQuestion("shuliang-c3-p2-q05"),
      inventoryQuestion("shuliang-c3-p2-q06"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "鸡圈只有三面用网，长只算一次；不要把 200 米当四面周长。",
          "「长宽都是整数」时，理论最大值 22.5×22.5 取不到，要取最近的整数 22、23。",
        ),
      },
      pdfPage(p, 1, 25, "原稿 p.25：和定积最证明与苗木、供应商、鸡圈例题"),
      pdfPage(p, 2, 26, "原稿 p.26：鸡圈解析与警戒线、船只耗油例题"),
      ctaPanel(
        p,
        [{ label: "下一节：统筹规划与股份", targetPageId: "shuliang-c3-p3" }],
        ["下一页比较优势：谁更便宜谁去，谁更擅长谁先做。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c3-p3 · 统筹规划与股份（pp.27–29）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c3-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "统筹规划与股份变化",
    subtitle: "第 3 讲 · 3.3 统筹与股份（原稿 pp.27–29）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "统筹规划先算「单位成本/单位收益」，再让优势方多做；股份变化则抓住「自己资本不变时，占比与总资本成反比」。",
      "两类题都不难，难在把「谁更划算」说清楚，而不是凭感觉分配。",
    ),
    sectionNav: sectionNav(p, [
      ["advantage", "优势比较", block(p, 3)],
      ["share", "股份占比", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.27–29", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、统筹规划：先算单位成本",
        subtitle: "优势比较、补差价、整数约束",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "两种常见统筹",
        paragraphs: rt(
          "第一种是「单位成本」比较：大船每吨耗油 2 升、小船 2.375 升，优先大船；剩余量再比较「用小船还是加一艘大船」。",
          "第二种是「补差价」：先假设全由便宜的一方提供，再算把一台改到另一方要多花/少花多少，优先改差价小的。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "优势比较",
        items: [
          {
            label: "单位成本",
            formula: "单位成本 = \\frac{总费用}{载重/产量}",
          },
          {
            label: "补差价",
            formula: "总费用 = 基准方案费用 + 改动数量 \\times 单位差价",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "股份占比：自己资本不变时反比",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "股份占比 = 自己资本 ÷ 总资本；自己资本不变时，占比与总资本成反比。",
              },
            ],
          },
          {
            content: [
              {
                text: "先按占比变化求总资本比例，再把「注资金额」对应到总资本差。",
              },
            ],
          },
          {
            content: [
              {
                text: "卖出股份时，用「卖出时的总资本 × 持股比例」算价值，再减原始投入。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：原油、收割机、企业股份",
        subtitle: "先算单位成本/占比，再分配",
      },
      inventoryQuestion("shuliang-c3-p3-q01"),
      inventoryQuestion("shuliang-c3-p3-q02"),
      inventoryQuestion("shuliang-c3-p3-q03"),
      inventoryQuestion("shuliang-c3-p3-q04"),
      inventoryQuestion("shuliang-c3-p3-q05"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "原油题不能只看单价，要看「每吨苯乙烯的成本」和废气上限；收割机题先让丙去甲、丁去乙，再处理剩余。",
          "股份题注意「董事长卖出一半」后占比变 20%，不是 30%；甲的价值要按注资前的总资本算。",
        ),
      },
      pdfPage(p, 1, 27, "原稿 p.27：原油与收割机调配例题"),
      pdfPage(p, 2, 28, "原稿 p.28：机器配送与股份投资例题"),
      pdfPage(p, 3, 29, "原稿 p.29：企业股份获利例题"),
      ctaPanel(
        p,
        [{ label: "第 3 讲课后作业：经济利润强化（15 题）", targetPageId: "shuliang-c3-p4" }],
        ["完成 15 道课后作业巩固折扣、和定积最与调拨运费极值，再进入第 4 讲工程问题。"],
      ),
    ],
  };
}

pages.push(buildP1(), buildP2(), buildP3());

for (const page of pages) {
  if (only !== null && Number(page.id.match(/-p(\d+)$/)?.[1] ?? -1) !== only) {
    continue;
  }
  writePage(page);
}
