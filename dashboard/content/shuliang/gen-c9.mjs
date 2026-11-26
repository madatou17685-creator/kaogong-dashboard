/**
 * 数量关系（小P）· 第 9 讲作者稿生成（作者工具，content/ 下不参与运行时）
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
// c9-p1 · 计数规则（pp.86–89）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c9-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "计数规则：加法、乘法与排列组合公式",
    subtitle: "第 9 讲 · 9.1 计数规则（原稿 pp.86–89）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "排列组合的第一步不是套公式，而是判断「分类还是分步」：分类用加法，分步用乘法。",
      "这一页先把加法、乘法、排列 A、组合 C 讲清楚，再用「锦囊进锦盒」的三种限制练手。",
    ),
    sectionNav: sectionNav(p, [
      ["add", "分类相加", block(p, 2)],
      ["mul", "分步相乘", block(p, 3)],
      ["formula", "A 与 C", block(p, 5)],
      ["q1", "例 1 允许空盒", `${p}-q01`],
      ["q2", "例 2 每盒非空", `${p}-q02`],
      ["q3", "例 3 六个锦囊", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、分类相加，分步相乘",
        subtitle: "先看这件事怎么被完成",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "分类：几类方法互不重叠",
        paragraphs: rt(
          "完成一件事有几类互不重叠的方式，每一类都能独立完成这件事，总方法数就是各类之和。",
          "例如从南京到杭州可以坐高铁、大巴或飞机，三类的班次分别是 4、3、2，总方案 4+3+2=9。",
        ),
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "分步：每一步都不能少",
        paragraphs: rt(
          "完成一件事需要连续几步，每一步都不重叠、不遗漏，总方法数就是各步之积。",
          "例如先到杭州有 9 种，再从杭州到苏州有 6 种，两步合起来 9×6=54 种。",
        ),
      },
      {
        id: block(p, 4),
        type: "compare",
        title: "加法 vs 乘法",
        leftTitle: "分类相加",
        rightTitle: "分步相乘",
        leftItems: [
          { content: [{ text: "几类方式任选其一即可完成。" }] },
          { content: [{ text: "各类之间互不重叠。" }] },
          { content: [{ text: "关键词：或者、要么。" }] },
        ],
        rightItems: [
          { content: [{ text: "必须依次完成所有步骤。" }] },
          { content: [{ text: "各步之间不重叠、不遗漏。" }] },
          { content: [{ text: "关键词：先……再……。" }] },
        ],
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "排列 A 与组合 C",
        items: [
          {
            label: "排列",
            formula: "A_m^n = m(m-1)\\cdots(m-n+1)",
            note: rt("从 m 个里挑 n 个，还要排顺序。"),
          },
          {
            label: "组合",
            formula: "C_m^n = \\frac{A_m^n}{n!}",
            note: rt("从 m 个里挑 n 个，不排顺序。"),
          },
          {
            label: "对称性",
            formula: "C_m^n = C_m^{m-n}",
            note: rt("挑走 n 个，等于留下 m−n 个。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：先定名额，再挑东西",
        content: rt(
          "「每个盒子不能空」的题，先确定名额（例如 2+1+1+1），再按名额挑锦囊。名额不同，算法完全不同。",
          "允许空盒时，每个锦囊都有 4 个盒子可选，直接 4^5；每盒非空时，才需要先分名额。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：同一模型，三种限制",
        subtitle: "允许空盒、每盒非空、六个锦囊",
      },
      inventoryQuestion("shuliang-c9-p1-q01"),
      inventoryQuestion("shuliang-c9-p1-q02"),
      inventoryQuestion("shuliang-c9-p1-q03"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "先判断分类还是分步：分类加、分步乘。" }],
          },
          {
            content: [{ text: "挑出来还要排序用 A；只挑不排用 C。" }],
          },
          {
            content: [{ text: "非空分配先定名额，再按名额挑元素。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "允许空盒与每盒非空是两种题：前者 4^5，后者先定 2+1+1+1。",
          "6 个锦囊放 4 个非空盒，名额有 3+1+1+1 和 2+2+1+1 两种，不能只算一种。",
        ),
      },
      pdfPage(p, 1, 86, "原稿 p.86：分类相加、分步相乘、5 个锦囊允许空盒"),
      pdfPage(p, 2, 87, "原稿 p.87：5 个锦囊每盒非空、排列公式"),
      pdfPage(p, 3, 88, "原稿 p.88：A 与 C、6 个锦囊每盒非空"),
      pdfPage(p, 4, 89, "原稿 p.89：6 个锦囊解析、平均分堆引入"),
      ctaPanel(
        p,
        [{ label: "下一节：分组分配", targetPageId: "shuliang-c9-p2" }],
        ["下一页处理「分堆、分人、平均分」：什么时候要除以组数的阶乘。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c9-p2 · 分组分配与平均分堆（pp.90–92）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c9-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "分组分配与平均分堆",
    subtitle: "第 9 讲 · 9.2 分组分配（原稿 pp.90–92）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "分组分配的核心只有一句：分给「有名字的人/部门」要乘排列，分成「没有名字的堆」要除以堆数的阶乘。",
      "这一页用 7 道题：平均分书、6 本书 2+4、厨师选料、5 名新员工、4 名实习生、5 人分 3 天、5 户分 3 干部，把「定向分配」「平均分堆」「空白人」分开。",
    ),
    sectionNav: sectionNav(p, [
      ["name", "有名字 vs 没名字", block(p, 2)],
      ["average", "平均分堆", block(p, 4)],
      ["q1", "例 2 平均分书", `${p}-q01`],
      ["q4", "例 1 2+4 两堆", `${p}-q04`],
      ["q5", "例 2 主料辅料", `${p}-q05`],
      ["q2", "例 1 5 名新员工", `${p}-q02`],
      ["q3", "例 2 4 名实习生", `${p}-q03`],
      ["q6", "例 2 5 人分 3 天", `${p}-q06`],
      ["q7", "例 3 5 户分 3 干部", `${p}-q07`],
      ["pdf", "原稿 pp.90–92", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、先看「堆」有没有名字",
        subtitle: "有名字乘排列，没名字除阶乘",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "定向分配与平均分堆",
        paragraphs: rt(
          "把 6 本书分给小明 3 本、小红 3 本：两人的名字不同，先挑 3 本给小明，剩下给小红，C(6,3)=20。",
          "把 6 本书平均分成两堆：两堆没有名字，先挑 3 本再除以 2!，C(6,3)÷2=10。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "分组分配三式",
        items: [
          {
            label: "定向分配",
            formula: "C_m^{n_1} \\times C_{m-n_1}^{n_2} \\times \\cdots",
          },
          {
            label: "平均分堆",
            formula: "\\frac{C_m^{n} \\times C_{m-n}^{n} \\times \\cdots}{k!}",
            note: rt("k 是堆数；每堆数量相同才要除 k!。"),
          },
          {
            label: "先分组再分配",
            formula: "\\text{分组数} \\times k!",
            note: rt("分给 k 个有名字的对象，再乘 k!。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "什么时候要除阶乘",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "每堆数量相同、且堆没有名字：除堆数的阶乘。" }],
          },
          {
            content: [{ text: "每堆数量不同：不用除，因为堆本身已被数量区分。" }],
          },
          {
            content: [{ text: "分给具体的人/部门：不除，直接按人挑。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：先定名额，再挑人",
        content: rt(
          "5 人分 3 个部门、每部门 1–2 人，名额只能是 2+2+1。先把 3 名女员工分到 3 个部门，再把 2 名男员工分到两个双人部门。",
          "4 人分 3 个部门、每部门至少 1 人，名额只能是 2+1+1：先选 2 人成组，再把「2 人组、单人、单人」分给 3 个部门。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先定名额，再分堆/分人",
        subtitle: "平均分书、5 名新员工、4 名实习生",
      },
      inventoryQuestion("shuliang-c9-p2-q01"),
      inventoryQuestion("shuliang-c9-p2-q04"),
      inventoryQuestion("shuliang-c9-p2-q05"),
      inventoryQuestion("shuliang-c9-p2-q02"),
      inventoryQuestion("shuliang-c9-p2-q03"),
      inventoryQuestion("shuliang-c9-p2-q06"),
      inventoryQuestion("shuliang-c9-p2-q07"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "平均分堆：C 完再除堆数阶乘。" }],
          },
          {
            content: [{ text: "定向分配：按人/部门依次挑，不除阶乘。" }],
          },
          {
            content: [{ text: "名额分配题先写 2+2+1 或 2+1+1，再挑人。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "平均分两堆要除以 2!；分给两个具体的人则不除，20 种。",
          "5 名新员工的 2 人部门必须 1 男 1 女；4 名实习生先选 2 人成组，再分给 3 个部门。",
        ),
      },
      pdfPage(p, 1, 90, "原稿 p.90：6 本书 3+3 平均分堆、2+4、厨师"),
      pdfPage(p, 2, 91, "原稿 p.91：5 名新员工、16 名民警、4 名实习生"),
      pdfPage(p, 3, 92, "原稿 p.92：4 名实习生解析、5 人分 3 天、5 个贫困户"),
      ctaPanel(
        p,
        [{ label: "下一节：捆绑与反面", targetPageId: "shuliang-c9-p3" }],
        ["下一页处理「必须相邻」和「至少/至多」：捆绑法与反面思想。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c9-p3 · 捆绑法与反面思想（pp.93–95）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c9-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "捆绑法与反面思想",
    subtitle: "第 9 讲 · 9.3 捆绑与反面（原稿 pp.93–95）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "看到「必须相邻」，先把相邻对象捆成一个整体；看到「至少/至多」，先算反面。",
      "这一页用后勤安排、12 幅画、A/B 选修课三道题，练「先整体后内部」和「总数减反面」。",
    ),
    sectionNav: sectionNav(p, [
      ["bind", "捆绑法", block(p, 2)],
      ["reverse", "反面思想", block(p, 4)],
      ["q1", "例 1 10 选 7", `${p}-q01`],
      ["q2", "例 2 12 幅画", `${p}-q02`],
      ["q3", "例 1 选修课", `${p}-q03`],
      ["pdf", "原稿 pp.93–95", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、捆绑法：先整体，后内部",
        subtitle: "相邻对象看成一个整体",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "捆绑法两步",
        items: [
          {
            label: "整体排列",
            formula: "A_{k}^{k}",
            note: rt("把相邻对象捆成 1 个整体，与其余对象一起排。"),
          },
          {
            label: "内部排列",
            formula: "A_{n_1}^{n_1} \\times A_{n_2}^{n_2} \\times \\cdots",
            note: rt("每个整体内部再排。"),
          },
          {
            label: "相乘",
            formula: "\\text{总方案} = \\text{整体排列} \\times \\text{内部排列}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "整体位置有限制时，先满足限制",
        paragraphs: rt(
          "12 幅画分 3 类，同类必须在一起：先把 3 类捆成 3 个整体；油画整体不能放两端，所以油画只能在中间。",
          "先排整体位置，再排每类内部；不要把「油画不能放两端」误当成「油画内部某幅画不能放两端」。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、反面思想：至少/至多先算反面",
        subtitle: "满足条件 = 总数 − 不满足条件",
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "反面思想",
        items: [
          {
            label: "基本式",
            formula: "\\text{满足条件} = \\text{总数} - \\text{反面}",
          },
          {
            label: "双条件",
            formula: "A \\cup B = A + B - A \\cap B",
            note: rt("两个条件都不满足的部分可能重叠，要加回一次。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：反面只有一种时最省",
        content: rt(
          "A 类 4 门、B 类 3 门，选 4 门且两类都至少 1 门：总数 C(7,4)=35，反面只有「全选 A」1 种，因为 B 只有 3 门。",
          "如果反面有多种，先列清反面，再用容斥加回重叠。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "三、例题：先整体，再反面",
        subtitle: "10 选 7、12 幅画、A/B 选修课",
      },
      inventoryQuestion("shuliang-c9-p3-q01"),
      inventoryQuestion("shuliang-c9-p3-q02"),
      inventoryQuestion("shuliang-c9-p3-q03"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "相邻：捆绑成整体，先排整体再排内部。" }],
          },
          {
            content: [{ text: "整体位置有限制：先满足整体位置。" }],
          },
          {
            content: [{ text: "至少/至多：先算反面，再用总数减。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "油画「不能放两端」限制的是整体位置，不是内部画；3 个整体排列时油画只能在中间。",
          "选修课反面只有全 A 一种，因为 B 类只有 3 门，选不出 4 门。",
        ),
      },
      pdfPage(p, 1, 93, "原稿 p.93：10 选 7、捆绑法、12 幅画"),
      pdfPage(p, 2, 94, "原稿 p.94：12 幅画解析、反面思想、选修课"),
      pdfPage(p, 3, 95, "原稿 p.95：三个部门、四个班比赛、杯子"),
      ctaPanel(
        p,
        [{ label: "下一节：环形排列", targetPageId: "shuliang-c9-p4" }],
        ["下一页处理圆桌与围成一圈：环形排列要除以人数。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c9-p4 · 环形排列与综合（pp.96–98）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c9-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "环形排列与综合",
    subtitle: "第 9 讲 · 9.4 环形排列（原稿 pp.96–98）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "环形排列与线形排列只差一个「旋转」：n 个人围成一圈，旋转后相同，所以方案数是 (n−1)!。",
      "这一页用 5 道题：杯子、10 名管理者、4 名医生、5 人圆桌、5 对夫妇，练环形排列、捆绑与反面。",
    ),
    sectionNav: sectionNav(p, [
      ["circle", "环形排列", block(p, 2)],
      ["bundle", "环形+捆绑", block(p, 4)],
      ["q1", "例 2 杯子", `${p}-q01`],
      ["q4", "例 1 10 名管理者", `${p}-q04`],
      ["q5", "例 2 4 名医生", `${p}-q05`],
      ["q2", "例 1 圆桌", `${p}-q02`],
      ["q3", "例 1 五对夫妇", `${p}-q03`],
      ["pdf", "原稿 pp.96–98", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、环形排列：先固定一个人",
        subtitle: "n 人围成一圈 = (n−1)!",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "环形排列两式",
        items: [
          {
            label: "基本",
            formula: "n \\text{ 人环形排列} = (n-1)!",
            note: rt("固定一个人消除旋转重复。"),
          },
          {
            label: "环形+捆绑",
            formula: "(k-1)! \\times \\text{内部排列}",
            note: rt("先把相邻对象捆成 k 个整体，再做环形排列。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "为什么是 (n−1)!",
        paragraphs: rt(
          "线形排列 n! 把「旋转后相同」的 n 种情况重复计算了；圆桌没有固定起点，所以除以 n，得到 (n−1)!。",
          "如果有座位号，就回到线形排列；题目说「圆桌」「围成一圈」才是环形。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "环形题的三个判断",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "圆桌、围成一圈：环形排列。" }],
          },
          {
            content: [{ text: "有座位号、有方向：按线形排列。" }],
          },
          {
            content: [{ text: "有相邻要求：先捆绑，再环形。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：捆绑后整体数变少",
        content: rt(
          "5 对夫妇围圆桌，每对必须相邻：先捆成 5 个整体，环形排列 (5−1)!=24；每对内部 2 种，共 2^5=32；24×32=768。",
          "不要按 10 个人做环形排列，那样会把「每对必须相邻」漏掉。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：环形、捆绑、反面",
        subtitle: "杯子、5 人圆桌、5 对夫妇",
      },
      inventoryQuestion("shuliang-c9-p4-q01"),
      inventoryQuestion("shuliang-c9-p4-q04"),
      inventoryQuestion("shuliang-c9-p4-q05"),
      inventoryQuestion("shuliang-c9-p4-q02"),
      inventoryQuestion("shuliang-c9-p4-q03"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "圆桌：先固定一个人，再排其余 (n−1)!。" }],
          },
          {
            content: [{ text: "相邻：先捆绑，再做环形排列。" }],
          },
          {
            content: [{ text: "每对内部有顺序：乘 2^k。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "圆桌不是 5!=120，而是 (5−1)!=24；有座位号才是线形。",
          "5 对夫妇先捆成 5 个整体，不是 10 个人；每对内部 2 种，共 2^5。",
        ),
      },
      pdfPage(p, 1, 96, "原稿 p.96：杯子解析、10 名管理者、4 名医生"),
      pdfPage(p, 2, 97, "原稿 p.97：4 名医生解析、环形排列、7 个卡通头像"),
      pdfPage(p, 3, 98, "原稿 p.98：5 对夫妇圆桌"),
      ctaPanel(
        p,
        [{ label: "第 9 讲课后作业：排列组合（一）强化（15 题）", targetPageId: "shuliang-c9-p5" }],
        ["完成 15 道课后作业巩固平均分组消重与反面容斥，再进入第 10 讲排列组合（二）。"],
      ),
    ],
  };
}

pages.push(buildP1(), buildP2(), buildP3(), buildP4());

for (const page of pages) {
  if (only !== null && Number(page.id.match(/-p(\d+)$/)?.[1] ?? -1) !== only) {
    continue;
  }
  writePage(page);
}
