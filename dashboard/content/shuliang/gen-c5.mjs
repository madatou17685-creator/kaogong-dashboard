/**
 * 数量关系（小P）· 第 5 讲作者稿生成（作者工具，content/ 下不参与运行时）
 *
 *   node content/shuliang/gen-c5.mjs            # 生成 src/shuliang-c5-p*.json
 *   node content/shuliang/gen-c5.mjs --page 1   # 只生成第 1 页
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
// c5-p1 · 基础行程与相对运动（pp.40–41）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c5-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "基础行程与相对运动：三量关系与相对速度",
    subtitle: "第 5 讲 · 5.1 基础行程（原稿 pp.40–41）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "行程问题只有三个量：路程、速度、时间。题目通常给两个、求第三个；真正的难点不是公式，而是「以谁为参照」和「单位有没有统一」。",
      "这一页先把三量关系和相对运动讲清楚，再用 3 道原稿例题练「同向相减、相向相加」和米/秒换算。",
    ),
    sectionNav: sectionNav(p, [
      ["three", "三量关系", block(p, 2)],
      ["relative", "相对运动", block(p, 4)],
      ["q1", "例 1 狗来回跑", `${p}-q01`],
      ["q2", "例 2 错车", `${p}-q02`],
      ["q3", "例 3 追及", `${p}-q03`],
      ["pdf", "原稿 pp.40–41", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、行程三量：知二求一",
        subtitle: "路程 = 速度 × 时间，单位先统一",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "先看题目给了哪两个量",
        paragraphs: rt(
          "行程问题的基本式只有一个：路程=速度×时间。题目一般给两个量，要求第三个；读题时先标出「已知什么、问什么、还差什么」。",
          "单位不统一是最大的失分点：速度常用千米/小时，题目里的时间可能是分钟、秒，路程可能是米。先把单位换成同一套，再代公式。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "行程三量与单位换算",
        items: [
          { label: "基本式", formula: "s = v \\times t" },
          { label: "求时间", formula: "t = \\frac{s}{v}" },
          { label: "求速度", formula: "v = \\frac{s}{t}" },
          {
            label: "单位换算",
            formula: "1\\ \\text{m/s} = 3.6\\ \\text{km/h}",
            note: rt("把千米/小时换成米/秒要除以 3.6；反过来乘 3.6。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "相对运动：同向相减，相向相加",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "同向而行：相对速度 = 快的速度 − 慢的速度；追及问题用它。",
              },
            ],
          },
          {
            content: [
              {
                text: "相向而行：相对速度 = 两个速度之和；相遇、错车问题用它。",
              },
            ],
          },
          {
            content: [
              {
                text: "相对路程 = 相对速度 × 时间；先把「相对谁、相对多远」定下来，再代公式。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "compare",
        title: "同向 vs 相向",
        leftTitle: "同向（追及）",
        rightTitle: "相向（相遇/错车）",
        leftItems: [
          { content: [{ text: "相对速度 = v快 − v慢。" }] },
          { content: [{ text: "典型问法：几小时追上、套圈几次。" }] },
          { content: [{ text: "相对路程常是初始距离或一圈。" }] },
        ],
        rightItems: [
          { content: [{ text: "相对速度 = v1 + v2。" }] },
          { content: [{ text: "典型问法：几小时相遇、错车几秒。" }] },
          { content: [{ text: "相对路程常是两地距离或两车长度和。" }] },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：参照系换一下，题就短了",
        content: rt(
          "「牛从桥上过，桥流水不流」讲的就是参照系：选一个运动的物体作参照，它的速度看成 0，其他物体的速度相应加减。",
          "错车题把客运列车司机当参照，货运列车就是「以两车速度之和」通过；追及题把被追的人当参照，只剩速度差。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：先统一单位，再选模型",
        subtitle: "狗来回跑、火车错车、90 分钟追及",
      },
      inventoryQuestion("shuliang-c5-p1-q01"),
      inventoryQuestion("shuliang-c5-p1-q02"),
      inventoryQuestion("shuliang-c5-p1-q03"),
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "狗来回跑：不要分段算，狗跑的时间就是两人相遇的时间；折返次数不影响总路程。",
          "错车：相对路程是两车长度之和，不是只有货车长度；单位先换成米/秒。追及：11 点是追上时刻，不是出发时刻。",
        ),
      },
      pdfPage(p, 1, 40, "原稿 p.40：行程问题框架、相对运动与参照系"),
      pdfPage(p, 2, 41, "原稿 p.41：相遇公式、狗来回跑、错车与 90 分钟追及"),
      ctaPanel(
        p,
        [{ label: "下一节：相遇与追及", targetPageId: "shuliang-c5-p2" }],
        ["下一页把相对运动用到多主体：三车间距、环形跑道与不同起点。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c5-p2 · 相遇与追及（pp.42–44）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c5-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "相遇与追及：相对速度与多主体",
    subtitle: "第 5 讲 · 5.2 相遇与追及（原稿 pp.42–44）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "多主体行程题不需要给每个物体都列方程：先选一个参照物，把「相对速度」和「相对路程」找出来，题目就退化成一次相遇或一次追及。",
      "这一页用 7 道题，从三车间距、环形反向、A/B 相遇，到套圈、环形同向、不同起点相向和背向第 4 次，练「先定相对路程，再定相对速度」。",
    ),
    sectionNav: sectionNav(p, [
      ["model", "三个量", block(p, 2)],
      ["route", "相对路程", block(p, 4)],
      ["q4", "例 1 环形反向", `${p}-q04`],
      ["q5", "例 2 A/B 相遇", `${p}-q05`],
      ["q1", "例 3 三车间距", `${p}-q01`],
      ["q6", "例 1 套圈", `${p}-q06`],
      ["q2", "例 1 环形同向", `${p}-q02`],
      ["q3", "例 2 不同起点", `${p}-q03`],
      ["q7", "例 3 背向第 4 次", `${p}-q07`],
      ["pdf", "原稿 pp.42–44", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、相遇/追及只有三个量",
        subtitle: "相对速度、相对路程、时间",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "相遇与追及的核心式",
        items: [
          { label: "相遇", formula: "t = \\frac{L_{\\text{相对}}}{v_1 + v_2}" },
          { label: "追及", formula: "t = \\frac{L_{\\text{相对}}}{v_1 - v_2}" },
          {
            label: "相对路程",
            formula: "L_{\\text{相对}} = v_{\\text{相对}} \\times t",
            note: rt("L相对 可能是两地距离、初始间距、一圈，或两车长度之和。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先问「相对多远」，再问「相对多快」",
        paragraphs: rt(
          "同一道题，选不同参照物，相对路程会变：错车看两车长度和，追及看初始间距，环形看一圈或几圈。",
          "相对速度也随方向变：同向相减、相向相加。把这两个量定下来，剩下的就是除法。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "相对路程怎么找",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "两端出发相遇：第一次合走 1 个全程，第二次合走 3 个全程。",
              },
            ],
          },
          {
            content: [
              {
                text: "环形同向追及：每追上一次多跑 1 圈；不同起点先补初始间距。",
              },
            ],
          },
          {
            content: [
              {
                text: "环形相向相遇：第一次合走半圈（不同起点）或 1 圈（同起点），之后每次 1 圈。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "table",
        title: "三类相对运动对照",
        columns: ["场景", "相对速度", "相对路程"],
        rows: [
          ["两端相向相遇", "v1 + v2", "两地距离；第二次相遇为 3 个全程"],
          ["环形同向追及", "v快 − v慢", "一圈；不同起点先补初始间距"],
          ["环形相向相遇", "v1 + v2", "半圈（不同起点）或一圈（同起点）"],
        ],
        caption:
          "先把场景归到表里，再代公式；不要一上来设两个未知数列方程。",
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：相对路程相同，速度就成反比",
        content: rt(
          "三车间距相等、两次追及时间不同，本质是「相对路程成比例，相对速度成反比」。先写速度比，再赋值，比列方程快。",
          "环形题也一样：套圈距离都是 400 米，速度比就是套圈次数比。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：多主体先定参照",
        subtitle: "三车间距、环形反向、套圈、背向第 4 次",
      },
      inventoryQuestion("shuliang-c5-p2-q04"),
      inventoryQuestion("shuliang-c5-p2-q05"),
      inventoryQuestion("shuliang-c5-p2-q01"),
      inventoryQuestion("shuliang-c5-p2-q06"),
      inventoryQuestion("shuliang-c5-p2-q02"),
      inventoryQuestion("shuliang-c5-p2-q03"),
      inventoryQuestion("shuliang-c5-p2-q07"),
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三车题问「再过」多少分钟，要减掉已经过的 1.5 分钟；环形题 20 分钟是第二次相遇的时刻，不是间隔。",
          "不同起点相向，第一次只合走半圈；相遇次数要向下取整，不能四舍五入。环形反向先求两次相遇的相对速度再作差；背向第 4 次要算总时间 200 秒，不是 50 秒。",
        ),
      },
      pdfPage(p, 1, 42, "原稿 p.42：相对路程相同、三车间距与 225 千米"),
      pdfPage(p, 2, 43, "原稿 p.43：套圈、循环相对运动公式"),
      pdfPage(p, 3, 44, "原稿 p.44：环形相遇间隔、不同起点半圈"),
      ctaPanel(
        p,
        [{ label: "下一节：环形运动", targetPageId: "shuliang-c5-p3" }],
        ["下一页专门处理环形跑道：同起点、不同起点、套圈与折返。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c5-p3 · 环形运动（pp.45–46）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c5-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "环形运动：同起点、不同起点与套圈",
    subtitle: "第 5 讲 · 5.3 环形运动（原稿 pp.45–46）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "环形运动是行程里最像「周期问题」的一类：每相遇一次或追上一次，相对路程就固定增加一圈，所以时间间隔也固定。",
      "这一页把同起点、不同起点、套圈和折返四种情况放在一起对比，再用三道题练「先补起点差，再算周期」。",
    ),
    sectionNav: sectionNav(p, [
      ["period", "周期与套圈", block(p, 2)],
      ["start", "同起点/不同起点", block(p, 4)],
      ["q1", "例 1 两端折返", `${p}-q01`],
      ["q2", "例 2 绿道往返", `${p}-q02`],
      ["q3", "例 2 三人追及", `${p}-q03`],
      ["pdf", "原稿 pp.45–46", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、环形运动：每次多跑一圈",
        subtitle: "相遇看速度和，追及看速度差",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "环形相遇与追及",
        items: [
          {
            label: "同起点相遇",
            formula: "t = \\frac{nL}{v_1 + v_2}",
            note: rt("n 是相遇次数；第一次 n=1，第二次 n=2。"),
          },
          {
            label: "同起点追及",
            formula: "t = \\frac{nL}{v_1 - v_2}",
            note: rt("套圈一次多跑一圈；第 n 次套圈多跑 n 圈。"),
          },
          {
            label: "不同起点",
            formula: "t = \\frac{L_{\\text{初始间距}} + (n-1)L}{v_{\\text{相对}}}",
            note: rt("先把起点差补上，再按整圈累加。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "为什么间隔固定",
        paragraphs: rt(
          "匀速运动下，相对速度不变；每相遇一次，相对路程正好增加一圈（或一个周期），所以相邻两次相遇的时间间隔相同。",
          "折返运动可以看成「把环形跑道拉直」：每次迎面相遇，两人合走 2 个全程；这一点和环形相向的「合走一圈」是同一个结构。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "先分清起点和方向",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "同起点同向：第一次追及就是多跑一圈；之后每圈一次。",
              },
            ],
          },
          {
            content: [
              {
                text: "同起点相向：第一次相遇合走一圈；之后每次一圈。",
              },
            ],
          },
          {
            content: [
              {
                text: "不同起点：第一次先补起点差（半圈或一段弧），之后才按整圈累加。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：套圈次数可以直接比速度",
        content: rt(
          "同一起点、同一时间，套圈次数比等于相对速度比。王鹏、李华、周可那道题，李华与周可相对王鹏的速度比是 4:6=2:3，所以周可套圈次数是李华的 3/2。",
          "先算「李华第 4 次套圈用了多久」，再乘速度比，比一次一次数快。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先补起点差，再算周期",
        subtitle: "两端折返、绿道往返、三人追及",
      },
      inventoryQuestion("shuliang-c5-p3-q01"),
      inventoryQuestion("shuliang-c5-p3-q02"),
      inventoryQuestion("shuliang-c5-p3-q03"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "两端折返第二次相遇合走 3 个全程，不是 2 个；算出的 A 路程要减去返回的那一段。",
          "绿道往返每次相遇合走 2 个全程；三人追及要把「又过」累加成绝对时刻，丙两次追上乙之间正好套一圈。",
        ),
      },
      pdfPage(p, 1, 45, "原稿 p.45：环形间隔、两端相遇 1:3:5、绿道往返"),
      pdfPage(p, 2, 46, "原稿 p.46：小朗/小峰、三人追及与不同起点"),
      ctaPanel(
        p,
        [{ label: "下一节：流水行船", targetPageId: "shuliang-c5-p4" }],
        ["下一页换到水里：顺水、逆水、静水与漂流。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c5-p4 · 流水行船与综合（pp.47–49）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c5-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "流水行船与综合",
    subtitle: "第 5 讲 · 5.4 流水行船（原稿 pp.47–49）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "流水行船只有四个速度：船在静水中的速度、水速、顺水速度、逆水速度。顺水=船+水，逆水=船−水，四个量知二求二。",
      "这一页用 6 道原稿例题：顺逆水、漂流、往返、两次航行和帽子落水，既练四个速度，也练「以水为参照系」。",
    ),
    sectionNav: sectionNav(p, [
      ["four", "四个速度", block(p, 2)],
      ["drift", "漂流与掉物", block(p, 4)],
      ["q1", "例 1 顺逆水", `${p}-q01`],
      ["q3", "例 2 漂流", `${p}-q03`],
      ["q4", "例 1 客船", `${p}-q04`],
      ["q5", "例 2 轮船", `${p}-q05`],
      ["q6", "例 4 帽子", `${p}-q06`],
      ["q2", "例 1 工具包", `${p}-q02`],
      ["pdf", "原稿 pp.47–49", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、四个速度：顺加逆减",
        subtitle: "船速与水速的差和",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "流水行船四式",
        items: [
          { label: "顺水", formula: "v_{\\text{顺}} = v_{\\text{船}} + v_{\\text{水}}" },
          { label: "逆水", formula: "v_{\\text{逆}} = v_{\\text{船}} - v_{\\text{水}}" },
          {
            label: "求船速",
            formula: "v_{\\text{船}} = \\frac{v_{\\text{顺}} + v_{\\text{逆}}}{2}",
          },
          {
            label: "求水速",
            formula: "v_{\\text{水}} = \\frac{v_{\\text{顺}} - v_{\\text{逆}}}{2}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "key-point",
        title: "识别信号：往返、漂流、掉物",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "同一段路顺水、逆水各走一次：时间比与速度比成反比。",
              },
            ],
          },
          {
            content: [
              {
                text: "问「漂流几天」「船速多少」：先用顺逆速度求船速、水速。",
              },
            ],
          },
          {
            content: [
              {
                text: "掉物、追帽子：以水为参照系，物体相对水静止，船相对水的速度不变。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 4),
        type: "callout",
        variant: "note",
        title: "老师批注：以水为参照，掉物题只剩一个速度",
        content: rt(
          "工具包掉进水里后随水漂流；以水为参照，它一动不动。快艇相对水的速度在去、回两段都一样，所以「离开多久，追上也要多久」。",
          "不要在地面参照系里分别算快艇和工具包的路程，那样会多出很多项。",
        ),
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：先求船速水速，再选题型",
        subtitle: "顺逆水、漂流、往返、帽子落水",
      },
      inventoryQuestion("shuliang-c5-p4-q01"),
      inventoryQuestion("shuliang-c5-p4-q03"),
      inventoryQuestion("shuliang-c5-p4-q04"),
      inventoryQuestion("shuliang-c5-p4-q05"),
      inventoryQuestion("shuliang-c5-p4-q06"),
      inventoryQuestion("shuliang-c5-p4-q02"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "船速是顺、逆水的算术平均，水速是差的一半；不要把顺水速度直接当船速。",
          "掉物题工具包漂流的时间包括「离开的 10 分钟 + 回来的 10 分钟」，共 20 分钟。漂流题先由往返时间比求速度比，再用「水速=差的一半」求漂流时间。",
        ),
      },
      pdfPage(p, 1, 47, "原稿 p.47：流水行船四式与两道顺逆水例题"),
      pdfPage(p, 2, 48, "原稿 p.48：客船、轮船、货船与帽子落水"),
      pdfPage(p, 3, 49, "原稿 p.49：工具包落水与以水为参照"),
      ctaPanel(
        p,
        [{ label: "第 5 讲课后作业：行程（一）强化（15 题）", targetPageId: "shuliang-c5-p5" }],
        ["完成 15 道课后作业巩固相对运动与往返追及，再进入第 6 讲行程问题（二）。"],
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
