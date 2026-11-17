/**
 * 数量关系（小P）· 第 11 讲作者稿生成（作者工具，content/ 下不参与运行时）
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
// c11-p1 · 定序、多面手与循环赛（pp.107–109）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c11-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "定序、多面手与循环赛",
    subtitle: "第 11 讲 · 11.1 定序与多面手（原稿 pp.107–109）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "定序问题不需要排所有人：顺序固定的人只选位置，不排顺序；多面手问题先按「单面手」分类，避免重复。",
      "这一页用 7 道题：7 人排队、8 人合唱、11 人翻译，再加礼物、圆桌握手、足球亚军、篮球队四道循环赛题，练「选位置」「按单面手分类」和握手定理。",
    ),
    sectionNav: sectionNav(p, [
      ["order", "定序", block(p, 2)],
      ["multi", "多面手", block(p, 4)],
      ["q1", "例 1 7 人排队", `${p}-q01`],
      ["q2", "例 2 8 人合唱", `${p}-q02`],
      ["q3", "例 1 翻译", `${p}-q03`],
      ["q4", "例 1 互送礼物", `${p}-q04`],
      ["q5", "例 2 圆桌握手", `${p}-q05`],
      ["q6", "例 3 足球亚军", `${p}-q06`],
      ["q7", "例 4 篮球队", `${p}-q07`],
      ["pdf", "原稿 pp.107–109", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、定序：只选位置，不排顺序",
        subtitle: "顺序固定的人不参与排列",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "定序两法",
        items: [
          {
            label: "选位置法",
            formula: "C_n^k \\times (n-k)!",
            note: rt("先从 n 个位置选 k 个给顺序固定的人，剩下的人全排。"),
          },
          {
            label: "消序法",
            formula: "\\frac{n!}{k!}",
            note: rt("先按 n! 排，再除以 k 个固定顺序的全排列。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "定序不等于「必须挨着」",
        paragraphs: rt(
          "定序只要求相对顺序固定，不要求相邻。例如甲乙丙顺序固定，他们可以分散在任意三个位置。",
          "如果还要求相邻，才需要先捆绑；定序与捆绑是两个不同的限制。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、多面手：按单面手分类",
        subtitle: "会两样的人最后安排",
      },
      {
        id: block(p, 5),
        type: "key-point",
        title: "多面手题的三步",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "先数清「只会 A」「只会 B」「A/B 都会」的人数。" }],
          },
          {
            content: [{ text: "按「只会 A 的人去了几个」分类。" }],
          },
          {
            content: [{ text: "每类分别选人，最后相加。" }],
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：先排一般的，再排特殊的",
        content: rt(
          "8 人合唱两排，每列前后顺序由身高固定：只需把 8 人分成 4 列，C(8,2)×C(6,2)×C(4,2)×C(2,2)=2520。",
          "列内顺序不用排，因为「矮前高后」已经确定；这就是定序思想。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "三、例题：定序与多面手",
        subtitle: "7 人排队、8 人合唱、11 人翻译",
      },
      inventoryQuestion("shuliang-c11-p1-q01"),
      inventoryQuestion("shuliang-c11-p1-q02"),
      inventoryQuestion("shuliang-c11-p1-q03"),
      inventoryQuestion("shuliang-c11-p1-q04"),
      inventoryQuestion("shuliang-c11-p1-q05"),
      inventoryQuestion("shuliang-c11-p1-q06"),
      inventoryQuestion("shuliang-c11-p1-q07"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "定序：选位置或除以固定顺序的阶乘。" }],
          },
          {
            content: [{ text: "列内顺序固定：只分组，不排组内。" }],
          },
          {
            content: [{ text: "多面手：按单面手人数分类，避免重复。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "定序是除以 k!，不是乘 k!；甲乙丙可以不相邻。",
          "8 人合唱每列顺序固定，不能再乘 2^4；多面手只能去一个岗位。",
        ),
      },
      pdfPage(p, 1, 107, "原稿 p.107：定序两种解法、10 位同学两排、8 人合唱"),
      pdfPage(p, 2, 108, "原稿 p.108：8 人合唱解析、11 人翻译、龙舟队"),
      pdfPage(p, 3, 109, "原稿 p.109：握手定理、礼物、圆桌握手、足球队"),
      ctaPanel(
        p,
        [{ label: "下一节：循环赛、错位与涂色", targetPageId: "shuliang-c11-p2" }],
        ["下一页处理循环赛、错位排列和环形涂色。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c11-p2 · 循环赛、错位与涂色（pp.110–112）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c11-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "循环赛、错位与涂色",
    subtitle: "第 11 讲 · 11.2 错位与涂色（原稿 pp.110–112）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "错位排列要求「每个都不在原来的位置」，记 D3=2、D4=9、D5=44；涂色问题先看区域是否首尾相接。",
      "这一页用 4 道题：手机错位、四面墙涂色、五区域涂色，再加 5 个圆 3 色涂色，练错位与环形/非环形涂色。",
    ),
    sectionNav: sectionNav(p, [
      ["derange", "错位排列", block(p, 2)],
      ["color", "环形涂色", block(p, 4)],
      ["q1", "例 2 手机", `${p}-q01`],
      ["q2", "例 1 四面墙", `${p}-q02`],
      ["q3", "例 2 五区域", `${p}-q03`],
      ["q4", "例 1 5 个圆", `${p}-q04`],
      ["pdf", "原稿 pp.110–112", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、错位排列：每个都不在原位",
        subtitle: "记 D3=2、D4=9、D5=44",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "错位排列",
        items: [
          {
            label: "递推",
            formula: "D_n = (n-1)(D_{n-1} + D_{n-2})",
          },
          {
            label: "常用值",
            formula: "D_3=2,\\ D_4=9,\\ D_5=44",
            note: rt("考场上直接记这三个值。"),
          },
          {
            label: "部分错位",
            formula: "C_n^k \\times D_k",
            note: rt("n 个里恰好 k 个错位，先选错位的人。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先选错位的人，再错位",
        paragraphs: rt(
          "「恰好一人拿对」的反面是「其余三人全错位」：先选拿对的人 C(4,1)=4，再乘 D3=2。",
          "「恰好四个贴错」先选贴错的 4 个瓶子 C(6,4)=15，再乘 D4=9。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、涂色：先看是不是环",
        subtitle: "环形用扇形公式，线形逐步乘",
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "扇形涂色公式",
        items: [
          {
            label: "环形 n 块、m 色",
            formula: "(m-1)^n + (m-1)(-1)^n",
            note: rt("首尾也相邻时才能用。"),
          },
          {
            label: "线形逐步乘",
            formula: "m \\times (m-1)^{n-1}",
            note: rt("线形首尾不相邻，不能套环形公式。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：五区域不是简单环",
        content: rt(
          "A、B、C、D、E 五个区域首尾相邻，但 C、E 不相邻；按 A→B→C→D→E 逐步涂，每步只避开已涂的相邻区域。",
          "A 4 种、B 3 种、C 3 种、D 2 种、E 2 种，乘得 144。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "三、例题：错位与涂色",
        subtitle: "手机、四面墙、五区域",
      },
      inventoryQuestion("shuliang-c11-p2-q01"),
      inventoryQuestion("shuliang-c11-p2-q02"),
      inventoryQuestion("shuliang-c11-p2-q03"),
      inventoryQuestion("shuliang-c11-p2-q04"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "错位：记 D3=2、D4=9、D5=44。" }],
          },
          {
            content: [{ text: "部分错位：先选错位对象，再乘 Dk。" }],
          },
          {
            content: [{ text: "涂色：先判断环形还是线形。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "错位不是全排列；恰好一人拿对要乘 C(4,1)，不是 4!。",
          "五区域中 E 只与 D、B 相邻，不与 A 相邻；不要直接套环形公式。",
        ),
      },
      pdfPage(p, 1, 110, "原稿 p.110：篮球比赛、无人机航线、错位排列、手机、瓶子"),
      pdfPage(p, 2, 111, "原稿 p.111：扇形涂色公式、四面墙、五区域"),
      pdfPage(p, 3, 112, "原稿 p.112：五区域解析、五个圆三色"),
      ctaPanel(
        p,
        [{ label: "下一节：涂色、递推与最短路径", targetPageId: "shuliang-c11-p3" }],
        ["下一页继续：递推数列与不规则路网的标数法。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c11-p3 · 涂色、递推与最短路径（pp.113–116）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c11-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "涂色、递推与最短路径",
    subtitle: "第 11 讲 · 11.3 递推与路径（原稿 pp.113–116）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "递推题先找「最后一步从哪来」：只能迈 1/2 级就是斐波那契，能迈 1/2/3 级就是三项递推。",
      "最短路径题先判断图形是否规则：规则网格用组合，不规则缺口用标数法。",
      "这一页用 5 道题：9 级台阶、羊肉串、不规则路网，再加小赵向西 4 步向南 3 步、电缆经过丙地。",
    ),
    sectionNav: sectionNav(p, [
      ["recur", "递推", block(p, 2)],
      ["path", "最短路径", block(p, 4)],
      ["q1", "例 1 9 级台阶", `${p}-q01`],
      ["q2", "例 1 羊肉串", `${p}-q02`],
      ["q3", "例 2 不规则路网", `${p}-q03`],
      ["q4", "例 1 小赵上班", `${p}-q04`],
      ["q5", "例 2 电缆过丙", `${p}-q05`],
      ["pdf", "原稿 pp.113–116", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、递推：按最后一步分类",
        subtitle: "最后一步有几种，就有几项相加",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "递推两式",
        items: [
          {
            label: "1/2 级台阶",
            formula: "a_n = a_{n-1} + a_{n-2}",
            note: rt("斐波那契：a1=1，a2=2。"),
          },
          {
            label: "1/2/3 级台阶",
            formula: "a_n = a_{n-1} + a_{n-2} + a_{n-3}",
            note: rt("三项递推：a1=1，a2=2，a3=4。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "初始值一定要列对",
        paragraphs: rt(
          "1/2 级：a1=1（一步 1 级），a2=2（1+1 或 2）。1/2/3 级：a1=1，a2=2，a3=4（1+1+1、1+2、2+1、3）。",
          "初始值错一个，后面全错；递推题宁可多写两行，也不要跳步。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、最短路径：规则用组合，不规则用标数",
        subtitle: "只能向右/向上，不能回头",
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "最短路径两法",
        items: [
          {
            label: "规则网格",
            formula: "C_{m+n}^{m}",
            note: rt("向右 m 步、向上 n 步，共 m+n 步。"),
          },
          {
            label: "不规则路网",
            formula: "\\text{标数法}",
            note: rt("起点标 1，每个点=所有可能的上一个点之和。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：有缺口就不能直接套组合",
        content: rt(
          "规则矩形网格可以直接 C(m+n,m)；一旦有缺口、断头路，必须用标数法按实际连通方向加。",
          "标数法从起点开始，逐行逐列推，每个点的标数只来自左边和下边（或题目允许的方向）。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "三、例题：递推与路径",
        subtitle: "9 级台阶、10 串羊肉串、不规则路网",
      },
      inventoryQuestion("shuliang-c11-p3-q01"),
      inventoryQuestion("shuliang-c11-p3-q02"),
      inventoryQuestion("shuliang-c11-p3-q03"),
      inventoryQuestion("shuliang-c11-p3-q04"),
      inventoryQuestion("shuliang-c11-p3-q05"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "递推：看最后一步能迈几级，决定几项相加。" }],
          },
          {
            content: [{ text: "初始值先写对，再往后推。" }],
          },
          {
            content: [{ text: "规则网格用组合，不规则路网用标数。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "1/2/3 级不是斐波那契，而是三项递推；a10=274，不是 149。",
          "不规则路网不能直接用 C(m+n,m)；标数法要按实际连通方向加。",
        ),
      },
      pdfPage(p, 1, 113, "原稿 p.113：五个圆涂色、8 区域最少颜色、9 级台阶"),
      pdfPage(p, 2, 114, "原稿 p.114：羊肉串递推、最短路径标数法"),
      pdfPage(p, 3, 115, "原稿 p.115：不规则路网解析、小赵上班路线"),
      pdfPage(p, 4, 116, "原稿 p.116：电缆经过丙地"),
      ctaPanel(
        p,
        [{ label: "下一讲：概率问题", targetPageId: "shuliang-c12-p1" }],
        ["第 12 讲换到概率：古典概率、条件概率、几何概率与倒推。"],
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
