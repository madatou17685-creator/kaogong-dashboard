/**
 * 数量关系（小P）· 第 10 讲作者稿生成（作者工具，content/ 下不参与运行时）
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
// c10-p1 · 插空法（pp.99–102）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c10-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "插空法：不相邻问题",
    subtitle: "第 10 讲 · 10.1 插空法（原稿 pp.99–102）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "「不能相邻」的标准做法是插空：先排没有限制的对象，再把特殊对象插入它们之间的空位。",
      "这一页用 6 道题：学习环节、老人小孩、停车位，再加 8 个车位、球衣号码和毛巾编号，练「先排普通、再插特殊」和「反面数不相邻」。",
    ),
    sectionNav: sectionNav(p, [
      ["steps", "插空两步", block(p, 2)],
      ["slots", "空位数", block(p, 4)],
      ["q1", "例 1 学习环节", `${p}-q01`],
      ["q2", "例 2 老人小孩", `${p}-q02`],
      ["q3", "例 3 停车位", `${p}-q03`],
      ["q4", "例 2 8 个车位", `${p}-q04`],
      ["q5", "例 3 球衣号码", `${p}-q05`],
      ["q6", "例 1 毛巾编号", `${p}-q06`],
      ["pdf", "原稿 pp.99–102", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、插空法：先排普通，再插特殊",
        subtitle: "不相邻 = 插到空隙里",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "插空法两步",
        items: [
          {
            label: "第一步",
            formula: "\\text{先排没有限制的 } b \\text{ 个对象}",
            note: rt("b 个对象排好后形成 b+1 个空。"),
          },
          {
            label: "第二步",
            formula: "A_{b+1}^{a}",
            note: rt("把 a 个特殊对象插入 b+1 个空，有顺序。"),
          },
          {
            label: "总数",
            formula: "\\text{普通排列} \\times A_{b+1}^{a}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "为什么空位是 b+1",
        paragraphs: rt(
          "b 个对象排成一列，前后和相邻对象之间一共有 b+1 个空：最左、最右也算空。",
          "特殊对象插入不同的空，就不会与普通对象相邻；插入同一个空则彼此相邻，题目若要求特殊对象也互不相邻，每个空最多放一个。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "插空法的三种变体",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "普通插空：先排普通对象，再插特殊对象。" }],
          },
          {
            content: [{ text: "停车位：先排空位，再把车插入空位之间。" }],
          },
          {
            content: [{ text: "两端有特殊要求：先满足两端，再插中间。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "compare",
        title: "插空 vs 捆绑",
        leftTitle: "插空法",
        rightTitle: "捆绑法",
        leftItems: [
          { content: [{ text: "要求「不能相邻」。" }] },
          { content: [{ text: "先排普通，再插特殊。" }] },
          { content: [{ text: "空位数=普通对象数+1。" }] },
        ],
        rightItems: [
          { content: [{ text: "要求「必须相邻」。" }] },
          { content: [{ text: "先把相邻对象捆成整体。" }] },
          { content: [{ text: "整体数变少，再排整体。" }] },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：停车位先排空位",
        content: rt(
          "10 个车位停 3 辆车且不相邻：先排 7 个空位，形成 8 个空；3 辆不同的车插入 3 个空，A(8,3)=336。",
          "不要先排车再插空位，那样空位数量会变；把空位当普通对象最稳。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：先排普通，再插特殊",
        subtitle: "学习环节、停车位、球衣、毛巾",
      },
      inventoryQuestion("shuliang-c10-p1-q01"),
      inventoryQuestion("shuliang-c10-p1-q02"),
      inventoryQuestion("shuliang-c10-p1-q03"),
      inventoryQuestion("shuliang-c10-p1-q04"),
      inventoryQuestion("shuliang-c10-p1-q05"),
      inventoryQuestion("shuliang-c10-p1-q06"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "不相邻：先排普通，再插特殊。" }],
          },
          {
            content: [{ text: "特殊对象有顺序：用 A 不用 C。" }],
          },
          {
            content: [{ text: "车位题：先排空位，再插车。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "空位数是「普通对象数+1」，不是普通对象数；最左、最右也是空。",
          "停车位题车不同，插入要排序；若用组合还要乘 3!。球衣号码「至少两人相邻」先算反面「都不相邻」；毛巾题两人各选一条，最后要乘 2。",
        ),
      },
      pdfPage(p, 1, 99, "原稿 p.99：插空法、6 人排列、6 个节目加 3 个小品"),
      pdfPage(p, 2, 100, "原稿 p.100：学习环节、老人小孩、先进个人、停车位"),
      pdfPage(p, 3, 101, "原稿 p.101：停车位解析、8 个车位 4 辆车、球衣号码"),
      pdfPage(p, 4, 102, "原稿 p.102：毛巾编号差、插空法总结"),
      ctaPanel(
        p,
        [{ label: "下一节：同素分堆与隔板法", targetPageId: "shuliang-c10-p2" }],
        ["下一页处理「相同元素分给不同对象」：隔板法与至少/至多。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c10-p2 · 同素分堆与隔板法（pp.103–106）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c10-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "同素分堆与隔板法",
    subtitle: "第 10 讲 · 10.2 隔板法（原稿 pp.103–106）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "隔板法只处理「相同元素分给不同对象」：元素排成一排，中间插隔板，就把它们分成了若干组。",
      "这一页用 10 道题：报纸、协管员名额、三位密码，再加蛋糕、资料、运动员名额、优秀员工和苹果，最后加登机口概率和圆桌加座两道综合题，练「至少 1」「至少 k」「至多 k」三种限制。",
    ),
    sectionNav: sectionNav(p, [
      ["model", "同素分堆", block(p, 2)],
      ["atleast", "至少/至多", block(p, 4)],
      ["q1", "例 1 报纸", `${p}-q01`],
      ["q2", "例 1 协管员", `${p}-q02`],
      ["q3", "例 1 密码", `${p}-q03`],
      ["q4", "例 2 蛋糕", `${p}-q04`],
      ["q5", "例 2 30 份资料", `${p}-q05`],
      ["q6", "例 3 运动员名额", `${p}-q06`],
      ["q7", "例 4 优秀员工", `${p}-q07`],
      ["q8", "例 5 苹果", `${p}-q08`],
      ["q9", "综合 登机口", `${p}-q09`],
      ["q10", "综合 圆桌加座", `${p}-q10`],
      ["pdf", "原稿 pp.103–106", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、隔板法：相同元素，不同对象",
        subtitle: "m 个元素分 a 组，每组至少 1",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "隔板法核心式",
        items: [
          {
            label: "每组至少 1",
            formula: "C_{m-1}^{a-1}",
            note: rt("m 个元素有 m−1 个内部空，选 a−1 个放隔板。"),
          },
          {
            label: "每组至少 0",
            formula: "C_{m+a-1}^{a-1}",
            note: rt("先向每组借 1 个，变成每组至少 1。"),
          },
          {
            label: "每组至少 k",
            formula: "C_{m-ak+a-1}^{a-1}",
            note: rt("先给每组 k−1 个，再按至少 1 分。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先判断「元素相同」",
        paragraphs: rt(
          "隔板法要求元素完全相同：报纸、名额、苹果、密码里的 1。如果元素不同（具体的人、不同的书），要用分组分配，不能用隔板。",
          "题目出现「相同的」「名额」「至少分 1 个」，优先想隔板。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "至少/至多的转化",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "至少 0：先借 1 个给每组，变成至少 1。" }],
          },
          {
            content: [{ text: "至少 k：先发 k−1 个给每组，变成至少 1。" }],
          },
          {
            content: [{ text: "至多 k：用反面「至少 k+1」或用总数减。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：密码题先分堆再排除",
        content: rt(
          "三位密码和为 16，先按正整数分 16：C(15,2)=105；但每位只能 1–9，某位 ≥10 的情况有 3×C(6,2)=45 种；105−45=60。",
          "先按「至少 1」分，再把超过 9 的情况减掉，比直接分类快。",
        ),
      },
      {
        id: block(p, 6),
        type: "compare",
        title: "隔板 vs 分组",
        leftTitle: "隔板法",
        rightTitle: "分组分配",
        leftItems: [
          { content: [{ text: "元素相同、对象不同。" }] },
          { content: [{ text: "只关心每组几个。" }] },
          { content: [{ text: "用 C，不用 A。" }] },
        ],
        rightItems: [
          { content: [{ text: "元素不同、对象不同。" }] },
          { content: [{ text: "还要决定谁和谁一组。" }] },
          { content: [{ text: "先分组，再分配。" }] },
        ],
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：先转化，再隔板",
        subtitle: "报纸、蛋糕、资料、名额、苹果",
      },
      inventoryQuestion("shuliang-c10-p2-q01"),
      inventoryQuestion("shuliang-c10-p2-q04"),
      inventoryQuestion("shuliang-c10-p2-q02"),
      inventoryQuestion("shuliang-c10-p2-q05"),
      inventoryQuestion("shuliang-c10-p2-q06"),
      inventoryQuestion("shuliang-c10-p2-q07"),
      inventoryQuestion("shuliang-c10-p2-q08"),
      inventoryQuestion("shuliang-c10-p2-q03"),
      inventoryQuestion("shuliang-c10-p2-q09"),
      inventoryQuestion("shuliang-c10-p2-q10"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "相同元素分不同对象：优先隔板。" }],
          },
          {
            content: [{ text: "至少 k：先发 k−1 个，再按至少 1 分。" }],
          },
          {
            content: [{ text: "至多 k：反面或先满足上限再排除。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "隔板只能插在内部空隙，不能放两端；每组至少 1 对应 C(m−1,a−1)。",
          "密码每位只能 1–9，必须排除 ≥10 的情况；105 不是最终答案。至少 k 先发 k−1 个；名额可分 0 先借 1 个；至多 k 先预发 k+1 个再还。",
        ),
      },
      pdfPage(p, 1, 103, "原稿 p.103：隔板法、同素分堆、机场登机口"),
      pdfPage(p, 2, 104, "原稿 p.104：10 个苹果、报纸、蛋糕"),
      pdfPage(p, 3, 105, "原稿 p.105：协管员、30 份资料、运动员名额、优秀员工、苹果"),
      pdfPage(p, 4, 106, "原稿 p.106：密码、木条围三角形、注意事项"),
      ctaPanel(
        p,
        [{ label: "下一讲：排列组合（三）", targetPageId: "shuliang-c11-p1" }],
        ["第 11 讲继续：定序、多面手、循环赛、错位、涂色、递推与最短路径。"],
      ),
    ],
  };
}

pages.push(buildP1(), buildP2());

for (const page of pages) {
  if (only !== null && Number(page.id.match(/-p(\d+)$/)?.[1] ?? -1) !== only) {
    continue;
  }
  writePage(page);
}
