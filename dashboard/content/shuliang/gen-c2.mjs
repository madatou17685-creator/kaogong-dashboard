/**
 * 数量关系（小P）· 第 2 讲作者稿生成
 *
 *   node content/shuliang/gen-c2.mjs
 *   node content/shuliang/gen-c2.mjs --page 1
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
// c2-p1 · 和差关系与奇偶特性（pp.12–14）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c2-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "和差关系：和差公式与奇偶特性",
    subtitle: "第 2 讲 · 2.1 和差关系（原稿 pp.12–14）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "和差倍比题的第一步不是列方程，而是判断「题目给的是和、差、倍、比中的哪两组」。两个未知数只要知道两组关系，就能求出来。",
      "本页先讲和差公式与奇偶特性，再用 4 道题练「先找差值、再定和」的顺序。",
    ),
    sectionNav: sectionNav(p, [
      ["formula", "和差公式", block(p, 3)],
      ["parity", "奇偶特性", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.12–14", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、两个未知数，两组关系",
        subtitle: "和、差、倍、比，知道两组就能定值",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "先找「和」与「差」",
        paragraphs: rt(
          "两个对象的四组关系是 x+y、x−y、x×y、x∶y；题目通常给两组。和差题最常见的组合是「给和、给差」，直接套公式。",
          "如果题目只给差值和倍数，先用份数把差值对应到份数，再求各自的值。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "和差公式",
        items: [
          { label: "较大数", formula: "x = \\frac{m+n}{2}" },
          { label: "较小数", formula: "y = \\frac{m-n}{2}" },
          {
            label: "记忆",
            formula: "以平均值为基准，正负波动半个差",
            note: rt("m 是和，n 是差；不理解就举两个具体数字验算。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "奇偶特性：先排除，再代入",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "两个整数之和为偶数 ⇔ 差也为偶数。",
              },
            ],
          },
          {
            content: [
              {
                text: "两个整数之和为奇数 ⇔ 差也为奇数。",
              },
            ],
          },
          {
            content: [
              {
                text: "两个整数之积为奇数 ⇒ 两个都是奇数。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：年龄、图书、书价、四个班",
        subtitle: "先找差值，再用和或奇偶性排除",
      },
      inventoryQuestion("shuliang-c2-p1-q01"),
      inventoryQuestion("shuliang-c2-p1-q02"),
      inventoryQuestion("shuliang-c2-p1-q03"),
      inventoryQuestion("shuliang-c2-p1-q04"),
      inventoryQuestion("shuliang-c2-p1-q05"),
      inventoryQuestion("shuliang-c2-p1-q06"),
      inventoryQuestion("shuliang-c2-p1-q07"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "年龄题记得所有人都要加同样的年数；图书取放题「差距缩小 2×移动量」，不是移动量。",
          "奇偶性只能排除，不能直接选；剩下的选项还要代入验证。",
        ),
      },
      pdfPage(p, 1, 12, "原稿 p.12：和差公式与年龄、图书室例题"),
      pdfPage(p, 2, 13, "原稿 p.13：奇偶特性、书价与四个班例题"),
      pdfPage(p, 3, 14, "原稿 p.14：正比关系引入"),
      ctaPanel(
        p,
        [{ label: "下一节：正比与反比", targetPageId: "shuliang-c2-p2" }],
        ["下一页把和差升级成比例：先找不变量，再判断正比还是反比。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c2-p2 · 正比与反比（pp.15–17）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c2-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "正比与反比：效率、时间、速度",
    subtitle: "第 2 讲 · 2.2 正比与反比（原稿 pp.15–17）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "只要三个量满足 A=B×C，就有一个「不变量」：A 不变时 B、C 反比；B 不变时 A、C 正比。",
      "这一页练「先找不变量，再把比例转成时间/效率/路程」的固定动作。",
    ),
    sectionNav: sectionNav(p, [
      ["model", "A=B×C", block(p, 3)],
      ["judge", "正比还是反比", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.15–17", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、先找不变量",
        subtitle: "工程、行程、经济利润都复用同一个模型",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "正比与反比的定义",
        paragraphs: rt(
          "A=B×C：若 B 不变，A 与 C 成正比，C 越大 A 越大；若 A 不变，B 与 C 成反比，B 越大 C 越小。",
          "行测更常考反比：工程总量不变时效率与时间反比，路程不变时速度与时间反比，总价不变时单价与数量反比。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "核心模型",
        items: [
          { label: "总价", formula: "总价 = 单价 \\times 数量" },
          { label: "工程", formula: "工程量 = 效率 \\times 时间" },
          { label: "行程", formula: "路程 = 速度 \\times 时间" },
          { label: "利润", formula: "总利润 = 单件利润 \\times 销量" },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "判断正比/反比的三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "第一步：写出 A=B×C 的三量关系。",
              },
            ],
          },
          {
            content: [
              {
                text: "第二步：看题目里哪个量不变（总量、路程、总价）。",
              },
            ],
          },
          {
            content: [
              {
                text: "第三步：不变量在等号左边，另外两个量反比；不变量是乘数，则正比。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：效率降 20%、速度比、两次提速",
        subtitle: "先转比例，再赋值或列式",
      },
      inventoryQuestion("shuliang-c2-p2-q01"),
      inventoryQuestion("shuliang-c2-p2-q02"),
      inventoryQuestion("shuliang-c2-p2-q03"),
      inventoryQuestion("shuliang-c2-p2-q04"),
      inventoryQuestion("shuliang-c2-p2-q05"),
      inventoryQuestion("shuliang-c2-p2-q06"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "「效率下降 20%」是变为原来的 80%，效率比 5∶4，时间比 4∶5；不要直接把 20% 乘时间。",
          "速度比转时间比要反过来；两次提速题先找「省时相同」的盈亏关系，比硬列方程快。",
        ),
      },
      pdfPage(p, 1, 15, "原稿 p.15：工程推迟与步行/骑车/公交例题"),
      pdfPage(p, 2, 16, "原稿 p.16：签字笔比例与比例差关系"),
      pdfPage(p, 3, 17, "原稿 p.17：两次提速与成本利润率例题"),
      ctaPanel(
        p,
        [{ label: "下一节：比例转化与通分", targetPageId: "shuliang-c2-p3" }],
        ["下一页把两个比例接起来：找连接点，通分成一个比例。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c2-p3 · 比例转化与通分（pp.18–22）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c2-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "比例转化与通分：三者反比与比例统一",
    subtitle: "第 2 讲 · 2.3 比例转化（原稿 pp.18–22）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "两个比例要合成一个比例，关键是找「连接点」：同一个对象在两个比例里都出现，把它通分成相同的份数。",
      "三者反比则用「另外两个相乘」：甲∶乙∶丙=a∶b∶c，反比就是 bc∶ac∶ab。",
    ),
    sectionNav: sectionNav(p, [
      ["inverse", "三者反比", block(p, 3)],
      ["merge", "比例通分", block(p, 4)],
      ["g1", "例 1–4", `${p}-q01`],
      ["g2", "例 5–11", `${p}-q05`],
      ["g3", "例 12–14", `${p}-q12`],
      ["pdf", "原稿 pp.18–22", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、三量比例：正比相乘，反比取倒数",
        subtitle: "先判断哪个量不变",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "三者反比怎么来的",
        paragraphs: rt(
          "若甲∶乙∶丙=a∶b∶c，且三人做同一工程量，则时间比的反比就是效率比：bc∶ac∶ab。",
          "不用背结论，理解成「另外两个相乘」即可：甲的效率对应 bc，乙对应 ac，丙对应 ab。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "三者反比",
        items: [
          { label: "正比", formula: "甲:乙:丙 = a:b:c" },
          { label: "反比", formula: "甲:乙:丙 = bc:ac:ab" },
          {
            label: "常用",
            formula: "同一工程量，时间比 15:30:60 → 效率比 4:2:1",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "比例通分：先找连接点",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "两个比例中重复出现的量就是连接点（如「中级技工」「中年组」「白球」）。",
              },
            ],
          },
          {
            content: [
              {
                text: "把连接点在两个比例中化成同一个数，其他项同步放大。",
              },
            ],
          },
          {
            content: [
              {
                text: "若前后总量不变，取两个比例总份数的公倍数，再统一。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：零件、交替、技工、马拉松",
        subtitle: "先转效率比，再赋值或通分",
      },
      {
        id: block(p, 10),
        type: "tip",
        variant: "note",
        title: "本页 14 题：按 4 组做",
        content: rt(
          "本页题量较大，建议分组做：例 1–4 是基础（合作、交替、技工、马拉松）；例 5–7 是比例转化（甲乙两车、拼图、柑橘）；例 8–11 是通分（老张、红白蓝、树苗、红白球）；例 12–14 是年龄与杂粮。",
          "每组做完先看方法卡，再进下一组；卡住时先回看「三者反比」和「比例通分」两张方法卡，不要从头硬算。",
        ),
      },
      inventoryQuestion("shuliang-c2-p3-q01"),
      inventoryQuestion("shuliang-c2-p3-q02"),
      inventoryQuestion("shuliang-c2-p3-q03"),
      inventoryQuestion("shuliang-c2-p3-q04"),
      inventoryQuestion("shuliang-c2-p3-q05"),
      inventoryQuestion("shuliang-c2-p3-q06"),
      inventoryQuestion("shuliang-c2-p3-q07"),
      inventoryQuestion("shuliang-c2-p3-q08"),
      inventoryQuestion("shuliang-c2-p3-q09"),
      inventoryQuestion("shuliang-c2-p3-q10"),
      inventoryQuestion("shuliang-c2-p3-q11"),
      inventoryQuestion("shuliang-c2-p3-q12"),
      inventoryQuestion("shuliang-c2-p3-q13"),
      inventoryQuestion("shuliang-c2-p3-q14"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三者反比不是把 a、b、c 直接倒过来写，而是 bc∶ac∶ab；只有两个对象时才可以简单倒过来。",
          "交替工作先算一个周期的工程量，再看余数由谁做；余数不一定刚好是第一个人做完。",
        ),
      },
      pdfPage(p, 1, 18, "原稿 p.18：零件合作与甲乙两车例题"),
      pdfPage(p, 2, 19, "原稿 p.19：三者反比与交替、拼图例题"),
      pdfPage(p, 3, 20, "原稿 p.20：比例转化与技工、柑橘例题"),
      pdfPage(p, 4, 21, "原稿 p.21：比例通分与球、树苗例题"),
      pdfPage(p, 5, 22, "原稿 p.22：年龄比例与马拉松例题"),
      ctaPanel(
        p,
        [{ label: "下一讲：经济利润", targetPageId: "shuliang-c3-p1" }],
        ["第 3 讲把比例用于折扣、利润率、和定积最与股份。"],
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
