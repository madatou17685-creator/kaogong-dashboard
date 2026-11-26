/**
 * 数量关系（小P）· 第 7 讲作者稿生成（作者工具，content/ 下不参与运行时）
 *
 *   node content/shuliang/gen-c7.mjs
 *   node content/shuliang/gen-c7.mjs --page 1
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
// c7-p1 · 浓度三要素与蒸发加水（pp.62–65）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c7-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "浓度三要素与蒸发加水",
    subtitle: "第 7 讲 · 7.1 蒸发加水（原稿 pp.62–65）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "浓度问题只有三个量：溶质、溶液、浓度。浓度=溶质÷溶液；蒸发或加水时溶质不变，所以浓度与溶液质量成反比。",
      "这一页用 9 道题：杀虫剂、等量蒸发、水母盐渍，再加等量加水、加盐、海水养殖和两次混合，把「不变量是谁」这件事练熟。",
    ),
    sectionNav: sectionNav(p, [
      ["three", "三要素", block(p, 2)],
      ["invariant", "溶质不变", block(p, 4)],
      ["q1", "例 1 杀虫剂", `${p}-q01`],
      ["q2", "例 2 等量蒸发", `${p}-q02`],
      ["q4", "例 1 等量加水", `${p}-q04`],
      ["q5", "例 2 反推原浓度", `${p}-q05`],
      ["q3", "例 3 水母", `${p}-q03`],
      ["q6", "例 1 海水养殖", `${p}-q06`],
      ["q7", "例 2 加盐", `${p}-q07`],
      ["q8", "例 1 蜂蜜水", `${p}-q08`],
      ["q9", "例 2 两次混合", `${p}-q09`],
      ["pdf", "原稿 pp.62–65", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、浓度三要素",
        subtitle: "溶质 ÷ 溶液 = 浓度",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "浓度三式",
        items: [
          { label: "浓度", formula: "c = \\frac{m_{\\text{溶质}}}{m_{\\text{溶液}}}" },
          {
            label: "溶质",
            formula: "m_{\\text{溶质}} = m_{\\text{溶液}} \\times c",
          },
          {
            label: "溶液",
            formula: "m_{\\text{溶液}} = m_{\\text{溶质}} + m_{\\text{溶剂}}",
            note: rt("加水、蒸发水只改变溶剂，不改变溶质。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先判断「谁不变」",
        paragraphs: rt(
          "蒸发水：溶质不变，溶液变少，浓度升高；加水：溶质不变，溶液变多，浓度降低。",
          "加盐：溶质和溶液都变；倒出溶液：溶质和溶液按比例一起减少。题目一变，先问「不变量是谁」。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "蒸发/加水的三条结论",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "溶质不变时，浓度与溶液质量成反比。",
              },
            ],
          },
          {
            content: [
              {
                text: "两次蒸发水量相同：浓度比 = 溶液质量的反比，溶液质量成等差数列。",
              },
            ],
          },
          {
            content: [
              {
                text: "盐渍、晒干这类「只失水」的题，抓住干物质不变。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：只能蒸发水，不能蒸发盐",
        content: rt(
          "蒸发题默认溶质不挥发；如果题目说「有沉淀」「析出晶体」，不变量就变了，不能再用浓度与溶液成反比。",
          "水母题的不变量是干物质 2 公斤，不是水；把含水量 98% 换成干物质 2%，题就简单了。",
        ),
      },
      {
        id: block(p, 6),
        type: "compare",
        title: "蒸发 vs 加水",
        leftTitle: "蒸发水",
        rightTitle: "加水",
        leftItems: [
          { content: [{ text: "溶质不变，溶液减少。" }] },
          { content: [{ text: "浓度升高，溶液与浓度成反比。" }] },
          { content: [{ text: "多次等量蒸发，浓度成调和数列。" }] },
        ],
        rightItems: [
          { content: [{ text: "溶质不变，溶液增加。" }] },
          { content: [{ text: "浓度降低，溶液与浓度成反比。" }] },
          { content: [{ text: "多次等量加水，浓度也成调和数列。" }] },
        ],
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：先找不变量，再列比例",
        subtitle: "杀虫剂、等量蒸发、加水、加盐、混合",
      },
      inventoryQuestion("shuliang-c7-p1-q01"),
      inventoryQuestion("shuliang-c7-p1-q02"),
      inventoryQuestion("shuliang-c7-p1-q04"),
      inventoryQuestion("shuliang-c7-p1-q05"),
      inventoryQuestion("shuliang-c7-p1-q03"),
      inventoryQuestion("shuliang-c7-p1-q06"),
      inventoryQuestion("shuliang-c7-p1-q07"),
      inventoryQuestion("shuliang-c7-p1-q08"),
      inventoryQuestion("shuliang-c7-p1-q09"),
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "杀虫剂不能直接用 240÷5；要先按溶质守恒把一桶稀释成 40 公斤。",
          "等量蒸发浓度不是等差数列；10%→12% 对应溶液 6:5，下一次是 5:4，浓度 15%。水母题不变量是干物质 2 公斤。等量加水用调和平均数；加盐时溶质和溶液都变；两次混合先算取出量，再算剩余量。",
        ),
      },
      pdfPage(p, 1, 62, "原稿 p.62：浓度三要素、杀虫剂、等量蒸发"),
      pdfPage(p, 2, 63, "原稿 p.63：调和平均、20%→15%、3%→2%"),
      pdfPage(p, 3, 64, "原稿 p.64：水母盐渍、海水养殖、加盐"),
      pdfPage(p, 4, 65, "原稿 p.65：线段混合、蜂蜜水、70%/45%"),
      ctaPanel(
        p,
        [{ label: "下一节：溶液混合", targetPageId: "shuliang-c7-p2" }],
        ["下一页把两种溶液混在一起：线段混合、十字交叉、多对象混合。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c7-p2 · 溶液混合（pp.66–68）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c7-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "溶液混合：线段混合与十字交叉",
    subtitle: "第 7 讲 · 7.2 两溶液混合（原稿 pp.66–68）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "两种溶液混合，本质是加权平均：浓度距离与质量成反比。画一条线段，把两个浓度放在两端，混合浓度落在中间，距离比就是质量的反比。",
      "这一页用 5 道题：「蒸发后补 12%」「60/90/水」「三杯混合」，再加消毒液倒出和酒精加海水，练线段混合、总溶质守恒和重复操作。",
    ),
    sectionNav: sectionNav(p, [
      ["line", "线段混合", block(p, 2)],
      ["ratio", "距离比=质量反比", block(p, 4)],
      ["q1", "例 2 蒸发后补液", `${p}-q01`],
      ["q2", "例 3 硫酸加水", `${p}-q02`],
      ["q3", "例 2 三杯混合", `${p}-q03`],
      ["q4", "例 1 消毒液", `${p}-q04`],
      ["q5", "例 2 酒精加海水", `${p}-q05`],
      ["pdf", "原稿 pp.66–68", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、线段混合：浓度距离与质量成反比",
        subtitle: "画一条线，比列方程快",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "线段混合核心式",
        items: [
          {
            label: "溶质守恒",
            formula: "m a + n b = (m + n) c",
          },
          {
            label: "距离比",
            formula: "\\frac{a - c}{c - b} = \\frac{n}{m}",
            note: rt("浓度距离与质量成反比；质量越大，离混合点越近。"),
          },
          {
            label: "十字交叉",
            formula: "a\\quad c-b \\;\\Big|\\; b\\quad a-c",
            note: rt("交叉相减得到质量比；适合两溶液、已知三个浓度求质量比。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先确认「混合前后溶质总量不变」",
        paragraphs: rt(
          "线段混合只适用于溶质总量不变的混合；如果过程中有蒸发、加盐、倒出，要先把它拆成「先蒸发/加盐，再混合」两步。",
          "三种以上溶液混合，不要硬画十字，先抓总溶质=总质量×混合浓度，再减掉已知部分。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "线段混合的三种用法",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "已知两浓度和混合浓度，求质量比：距离比取反。",
              },
            ],
          },
          {
            content: [
              {
                text: "已知一质量和混合浓度，求另一质量：先求质量比，再按比例分配。",
              },
            ],
          },
          {
            content: [
              {
                text: "加水相当于 0% 溶液，加盐相当于 100% 溶液。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：先统一基准，再画线段",
        content: rt(
          "24% 蒸发到 36%，再补 12%：先把「蒸发」和「补液」拆开。蒸发后剩 2 份 36%，补 1 份 12%，混合浓度就是 (2×36+12)÷3=28%。",
          "如果每次倒出的是溶液、补进的是另一种溶液，先把共同基准减掉，能少算很多。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先拆过程，再抓总溶质",
        subtitle: "蒸发后补液、硫酸加水、三杯混合、重复操作",
      },
      inventoryQuestion("shuliang-c7-p2-q01"),
      inventoryQuestion("shuliang-c7-p2-q02"),
      inventoryQuestion("shuliang-c7-p2-q03"),
      inventoryQuestion("shuliang-c7-p2-q04"),
      inventoryQuestion("shuliang-c7-p2-q05"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "蒸发后补的是 1 份 12% 溶液，不是 1 份水；混合后总份数是 3，不是 2。",
          "硫酸题 90% 溶液不是 50 克；三杯混合不用分别求倒入量，整体溶质守恒更快。消毒液每次倒出 2/5、剩余 3/5，浓度乘两次 3/5；酒精加海水每次溶液总量不变，浓度折半。",
        ),
      },
      pdfPage(p, 1, 66, "原稿 p.66：线段混合、白糖、24%→36%"),
      pdfPage(p, 2, 67, "原稿 p.67：硫酸加水、1000 g 酒精、三杯"),
      pdfPage(p, 3, 68, "原稿 p.68：重复混合、消毒液、120 g 酒精"),
      ctaPanel(
        p,
        [{ label: "下一节：反复操作与交换", targetPageId: "shuliang-c7-p3" }],
        ["下一页处理倒出再加、交换相等，以及重复操作的倍数关系。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c7-p3 · 反复操作与交换相等（pp.69–71）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c7-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "反复操作与交换相等",
    subtitle: "第 7 讲 · 7.3 反复操作（原稿 pp.69–71）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "反复倒出、再加满，是浓度问题里最像「等比数列」的一类：每次倒出固定比例，浓度就乘同一个系数。",
      "交换相等则相反：交换后两桶浓度相同，说明每桶内两种原溶液的比例相同，按总量比分配即可。",
      "这一页还用农场增产、工程效率、高铁两段速度、男女生占比四道题，练「混合增速/效率/速度」的线段法。",
    ),
    sectionNav: sectionNav(p, [
      ["repeat", "反复倒出", block(p, 2)],
      ["base", "统一基准", block(p, 4)],
      ["q1", "例 3 70% 盐水", `${p}-q01`],
      ["exchange", "交换相等", block(p, 6)],
      ["q2", "例 1 甲乙交换", `${p}-q02`],
      ["q3", "例 1 农场增产", `${p}-q03`],
      ["q4", "例 2 工程效率", `${p}-q04`],
      ["q5", "例 3 高铁两段", `${p}-q05`],
      ["q6", "例 1 男女占比", `${p}-q06`],
      ["pdf", "原稿 pp.69–71", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、反复倒出再加满：每次乘同一个系数",
        subtitle: "倒出 a，溶液变为原来的 (V−a)/V",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "重复操作式",
        items: [
          {
            label: "一次",
            formula: "c_1 = c_0 \\times \\frac{V - a}{V}",
            note: rt("倒出 a、加满水，溶质剩下原来的 (V−a)/V。"),
          },
          {
            label: "n 次",
            formula: "c_n = c_0 \\times \\left(\\frac{V - a}{V}\\right)^n",
          },
          {
            label: "补的是溶液",
            formula: "c_n = c_0 \\times r^n + c_{\\text{补}} \\times (1 - r^n)",
            note: rt("补 20% 盐水时，先把 20% 作为基准减掉，最后再加回。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先看「补进来的是什么」",
        paragraphs: rt(
          "补清水：溶质只减不增，直接用 (V−a)/V 的 n 次方。补同浓度溶液：浓度不变。补另一种浓度的溶液：要先统一基准，再用等比加回。",
          "题目问「在哪个范围」时，不必算到精确值，估出 0.6^5≈0.078 就能定位。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "统一基准的三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "把补进来的溶液浓度当作基准，整体减掉。",
              },
            ],
          },
          {
            content: [
              {
                text: "剩下的部分按「倒出比例」做等比。",
              },
            ],
          },
          {
            content: [
              {
                text: "最后把基准加回去，得到真实浓度。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：交换题先看总量比",
        content: rt(
          "甲 90 kg、乙 60 kg，交换后浓度相等，说明甲桶里甲、乙原溶液的比例 = 90:60 = 3:2。甲桶里乙溶液占 2/5，90×2/5=36 kg。",
          "交换的是溶液，不是溶质；两桶交换量相同，所以只算一桶即可。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、交换相等：按总量比分配",
        subtitle: "交换后浓度相同 = 每桶比例相同",
      },
      {
        id: block(p, 7),
        type: "formula",
        title: "交换相等两式",
        items: [
          {
            label: "比例",
            formula: "\\text{甲} : \\text{乙} = m_{\\text{甲}} : m_{\\text{乙}}",
          },
          {
            label: "交换量",
            formula: "x = m_{\\text{甲}} \\times \\frac{m_{\\text{乙}}}{m_{\\text{甲}} + m_{\\text{乙}}}",
            note: rt("只算甲桶需要多少乙溶液；两桶交换量相同。"),
          },
        ],
      },
      {
        id: block(p, 8),
        type: "section-heading",
        title: "三、例题：重复操作与交换各一道",
        subtitle: "70% 盐水 5 次、甲乙 90/60 交换",
      },
      inventoryQuestion("shuliang-c7-p3-q01"),
      inventoryQuestion("shuliang-c7-p3-q02"),
      inventoryQuestion("shuliang-c7-p3-q03"),
      inventoryQuestion("shuliang-c7-p3-q04"),
      inventoryQuestion("shuliang-c7-p3-q05"),
      inventoryQuestion("shuliang-c7-p3-q06"),
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "补 20% 盐水不能直接对 70% 乘 0.6；要先统一基准，最后加回 20%。",
          "交换的是溶液不是溶质；交换量按总量比分配，两桶相同。",
        ),
      },
      pdfPage(p, 1, 69, "原稿 p.69：重复混合结论、交换相等、其他分式混合"),
      pdfPage(p, 2, 70, "原稿 p.70：农场增产、工程效率、高铁两段"),
      pdfPage(p, 3, 71, "原稿 p.71：音乐系/美术系比例"),
      ctaPanel(
        p,
        [{ label: "第 7 讲课后作业：溶液混合强化（15 题）", targetPageId: "shuliang-c7-p4" }],
        ["完成 15 道课后作业巩固线段混合与多次置换，再进入第 8 讲最值问题。"],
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
