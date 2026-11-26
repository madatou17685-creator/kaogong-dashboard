/**
 * 数量关系（小P）· 第 6 讲作者稿生成（作者工具，content/ 下不参与运行时）
 *
 *   node content/shuliang/gen-c6.mjs
 *   node content/shuliang/gen-c6.mjs --page 1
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
// c6-p1 · 火车过桥与等路程平均速度（pp.50–51）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c6-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "火车过桥与等路程平均速度",
    subtitle: "第 6 讲 · 6.1 火车过桥（原稿 pp.50–51）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "火车过桥的关键不是「桥多长」，而是「车要走多远才算通过」：完全通过是车长+桥长，完全在桥是桥长−车长。",
      "这一页先用两道题把车长、桥长、速度三者联立，再进入等路程平均速度的调和平均。",
    ),
    sectionNav: sectionNav(p, [
      ["bridge", "完全通过", block(p, 2)],
      ["compare", "通过 vs 在桥", block(p, 4)],
      ["q1", "例 1 隧道与桥", `${p}-q01`],
      ["q2", "例 2 变速过桥", `${p}-q02`],
      ["avg", "平均速度", block(p, 7)],
      ["q3", "例 1 30/60", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、火车过桥：车长 + 桥长",
        subtitle: "点对点看，别把车当成一个点",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "火车通过的核心式",
        items: [
          {
            label: "完全通过",
            formula: "s = L_{\\text{车}} + L_{\\text{桥}}",
            note: rt("从车头上桥到车尾离桥，车走了车长+桥长。"),
          },
          {
            label: "完全在桥",
            formula: "s = L_{\\text{桥}} - L_{\\text{车}}",
            note: rt("从车尾上桥到车头离桥，车走了桥长−车长。"),
          },
          { label: "基本式", formula: "s = v \\times t" },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "两次通过，联立求车长和速度",
        paragraphs: rt(
          "同一列车过两个隧道，车速相同、车长相同，只是隧道长度不同。把两次的「车长+隧道长=速度×时间」相减，车长就消掉了，先得速度。",
          "求出速度后再回代，车长自然出来；这比一上来设两个未知数硬解更稳。",
        ),
      },
      {
        id: block(p, 4),
        type: "compare",
        title: "完全通过 vs 完全在桥",
        leftTitle: "完全通过",
        rightTitle: "完全在桥",
        leftItems: [
          { content: [{ text: "车头进去到车尾出来。" }] },
          { content: [{ text: "路程 = 车长 + 桥长。" }] },
          { content: [{ text: "常见问法：通过隧道用几秒。" }] },
        ],
        rightItems: [
          { content: [{ text: "整列车都在桥上。" }] },
          { content: [{ text: "路程 = 桥长 − 车长。" }] },
          { content: [{ text: "常见问法：完全在桥上的时间。" }] },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：错车看两车长度和",
        content: rt(
          "两车相向错车，相对路程是两车长度之和；同向超车，相对路程是两车长度之差。别把「通过」一律当成桥长。",
          "速度降低 20%、提高 25% 的题，先把速度化成 16:25，再用时间比求路程比。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、等路程平均速度：调和平均",
        subtitle: "往返、上下山、两段相同路程",
      },
      {
        id: block(p, 7),
        type: "formula",
        title: "等路程平均速度",
        items: [
          {
            label: "两段等路程",
            formula: "v_{\\text{平均}} = \\frac{2v_1v_2}{v_1 + v_2}",
            note: rt("两段路程必须相等；不等时不能用这个公式。"),
          },
          {
            label: "总路程",
            formula: "s_{\\text{总}} = v_{\\text{平均}} \\times t_{\\text{总}}",
          },
          {
            label: "与算术平均的关系",
            formula: "v_{\\text{平均}} < \\frac{v_1 + v_2}{2}",
            note: rt("两速度不相等时，调和平均一定小于算术平均。"),
          },
        ],
      },
      {
        id: block(p, 8),
        type: "section-heading",
        title: "三、例题：先辨「通过」还是「平均」",
        subtitle: "隧道、变速过桥、30/60 往返",
      },
      inventoryQuestion("shuliang-c6-p1-q01"),
      inventoryQuestion("shuliang-c6-p1-q02"),
      inventoryQuestion("shuliang-c6-p1-q03"),
      {
        id: block(p, 10),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "通过：路程=车长+桥长；完全在桥：路程=桥长−车长。",
              },
            ],
          },
          {
            content: [
              {
                text: "变速过桥：先化速度比为整数比，再乘时间比得路程比。",
              },
            ],
          },
          {
            content: [
              {
                text: "等路程平均速度：2v1v2/(v1+v2)，只用于两段路程相等。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "通过的路程必须加车长；速度减半后不能用原来的速度。变速过桥要先化速度比为整数比，再乘时间比。",
          "往返平均速度不是 45；等路程平均速度一定小于算术平均。",
        ),
      },
      pdfPage(p, 1, 50, "原稿 p.50：火车过桥两种情况与两道例题"),
      pdfPage(p, 2, 51, "原稿 p.51：等路程平均速度、调和平均数"),
      ctaPanel(
        p,
        [{ label: "下一节：平均速度与匀变速", targetPageId: "shuliang-c6-p2" }],
        ["下一页把平均速度用到上下坡、全程，再进入匀变速的 v-t 图。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c6-p2 · 等路程平均速度与匀变速（pp.52–54）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c6-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "等路程平均速度与匀变速",
    subtitle: "第 6 讲 · 6.2 平均速度与匀变速（原稿 pp.52–54）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "等路程平均速度的题，表面是行程，本质是「总路程÷总时间」；匀变速的题，表面是速度变化，本质是 v-t 图面积。",
      "这一页先用上下坡、146 公里、往返时间差三道题练调和平均，再用 20 公里/20 分钟练「匀加速+匀减速，全程平均=最大速度的一半」。",
    ),
    sectionNav: sectionNav(p, [
      ["range", "识别等路程", block(p, 2)],
      ["uphill", "上下坡", block(p, 4)],
      ["q1", "例 1 往返 36 分钟", `${p}-q01`],
      ["q2", "例 3 146 公里", `${p}-q02`],
      ["q4", "例 1 往返时间差", `${p}-q04`],
      ["uniform", "匀变速", block(p, 6)],
      ["q3", "例 1 最大速度", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、先识别「等路程」",
        subtitle: "往返、上下山、两段相同路程",
      },
      {
        id: block(p, 2),
        type: "key-point",
        title: "三类等路程信号",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "往返：去程路程 = 返程路程。",
              },
            ],
          },
          {
            content: [
              {
                text: "上下山：上山路程 = 下山路程。",
              },
            ],
          },
          {
            content: [
              {
                text: "题目明说「两段路程相等」或「一半路程」。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "平均速度与总路程",
        items: [
          {
            label: "两段等路程",
            formula: "v_{\\text{平均}} = \\frac{2v_1v_2}{v_1 + v_2}",
          },
          {
            label: "总路程",
            formula: "s_{\\text{总}} = v_{\\text{平均}} \\times t_{\\text{总}}",
          },
          {
            label: "上下坡合看",
            formula: "v_{\\text{上下坡}} = \\frac{2 \\times v_{\\text{上}} \\times v_{\\text{下}}}{v_{\\text{上}} + v_{\\text{下}}}",
            note: rt("往返时上坡总路程=下坡总路程，才能合看。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "prose",
        title: "总路程算出来后，先看问的是单程还是往返",
        paragraphs: rt(
          "上下坡往返题最容易错在最后一步：平均速度×总时间得到的是「往返总路程」，题目问「家到学校」还要除以 2。",
          "146 公里题则相反：总路程已知，要用假设法反推平地时间，再用平地速度乘时间。",
        ),
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：上下坡平均不是 (20+50)/2",
        content: rt(
          "上坡 20、下坡 50，平均速度是 2×20×50/(20+50)=200/7≈28.57，不是 35。只有两段路程相等，才能用调和平均。",
          "146 公里题把上下坡合看后，全程就变成「上下坡段 + 平地段」两段，直接用总时间 5 小时。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、匀变速：v-t 图面积就是路程",
        subtitle: "匀加速、匀减速的平均速度都是初末速度的一半",
      },
      {
        id: block(p, 7),
        type: "formula",
        title: "匀变速三式",
        items: [
          {
            label: "平均速度",
            formula: "\\bar{v} = \\frac{v_0 + v_t}{2}",
          },
          {
            label: "路程",
            formula: "s = \\bar{v} \\times t = \\frac{v_0 + v_t}{2} \\times t",
          },
          {
            label: "匀加速+匀减速",
            formula: "\\bar{v}_{\\text{全程}} = \\frac{v_{\\max}}{2}",
            note: rt("从 0 加速到 vmax，再减速到 0，两段平均都是 vmax/2。"),
          },
        ],
      },
      {
        id: block(p, 8),
        type: "section-heading",
        title: "三、例题：先看问单程还是往返",
        subtitle: "上下坡 36 分钟、146 公里、20 公里 20 分钟",
      },
      inventoryQuestion("shuliang-c6-p2-q01"),
      inventoryQuestion("shuliang-c6-p2-q02"),
      inventoryQuestion("shuliang-c6-p2-q04"),
      inventoryQuestion("shuliang-c6-p2-q03"),
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "平均速度×总时间得到的是总路程；问单程要除以 2。上下坡平均速度不是两速度的算术平均。",
          "匀加速+匀减速，全程平均速度是最大速度的一半；最大速度是平均速度的 2 倍，不是相等。",
        ),
      },
      pdfPage(p, 1, 52, "原稿 p.52：上下坡往返、111 公里、146 公里"),
      pdfPage(p, 2, 53, "原稿 p.53：146 公里解析、难题与匀变速引入"),
      pdfPage(p, 3, 54, "原稿 p.54：匀加速/匀减速、配速图"),
      ctaPanel(
        p,
        [{ label: "下一节：钟面与间歇运动", targetPageId: "shuliang-c6-p3" }],
        ["下一页换到钟面：分针追时针，速度差 5.5°/分钟。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c6-p3 · 钟面问题与间歇运动（pp.55–57）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c6-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "钟面问题与间歇运动",
    subtitle: "第 6 讲 · 6.3 钟面与间歇（原稿 pp.55–57）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "钟面问题就是环形追及：分针每分钟 6°、时针每分钟 0.5°，相对速度 5.5°/分钟。夹角、垂直、重合都能用这一个速度差解决。",
      "间歇运动则相反：运动不均匀，不能直接套平均速度，适合代入选项、按「同时休息」的节点验证。",
      "这一页用直角次数、锯木头、走走停停和夫妻健步走四道题，把「钟面追及」和「间歇代入」各练两遍。",
    ),
    sectionNav: sectionNav(p, [
      ["clock", "钟面速度", block(p, 2)],
      ["angle", "夹角与垂直", block(p, 4)],
      ["q1", "例 2 11:40", `${p}-q01`],
      ["q2", "例 3 再次垂直", `${p}-q02`],
      ["q4", "例 1 12 小时直角", `${p}-q04`],
      ["q5", "例 2 锯木头", `${p}-q05`],
      ["q6", "例 3 湖边走停", `${p}-q06`],
      ["stop", "间歇运动", block(p, 7)],
      ["q3", "例 1 夫妻健步走", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、钟面：分针追时针",
        subtitle: "相对速度 5.5°/分钟",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "钟面三式",
        items: [
          { label: "分针", formula: "v_{\\text{分}} = 6^\\circ/\\text{min}" },
          { label: "时针", formula: "v_{\\text{时}} = 0.5^\\circ/\\text{min}" },
          {
            label: "相对速度",
            formula: "v_{\\text{相对}} = 5.5^\\circ/\\text{min}",
          },
          {
            label: "H 点 M 分夹角",
            formula: "\\theta = \\left| 30H - 5.5M \\right|",
            note: rt("结果大于 180° 时，取 360°−θ 的较小夹角。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "把钟面看成一圈 360°",
        paragraphs: rt(
          "12 点方向为 0°，顺时针为正。H 点整时，时针在 30H°；M 分钟后，分针在 6M°，时针再走 0.5M°。",
          "所以夹角=|30H+0.5M−6M|=|30H−5.5M|；大于 180° 时取补角。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "垂直、重合、成直线",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "重合：相对路程是 0°、360°、720°……",
              },
            ],
          },
          {
            content: [
              {
                text: "垂直：分针领先 90° 或 270°；下一次垂直要再追 180°。",
              },
            ],
          },
          {
            content: [
              {
                text: "成直线：分针领先 180° 或 0°；注意与「重合」区分。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：先估再算",
        content: rt(
          "选项差距很大时，先看时针、分针大致在哪个刻度之间，估一个范围就能排除。4 点 13 分，时针在 4 过一点、分针在 2 过一点，夹角在 30°–60° 之间，只有 45° 符合。",
          "11 点 40 分，时针接近 12、分针在 8，夹角约 110°，也能先估后算。",
        ),
      },
      {
        id: block(p, 6),
        type: "formula",
        title: "钟面追及的通式",
        items: [
          {
            label: "追及时间",
            formula: "t = \\frac{\\Delta \\theta}{5.5^\\circ/\\text{min}}",
            note: rt("Δθ 是分针需要多追的角度。"),
          },
          {
            label: "12 小时垂直次数",
            formula: "\\frac{720}{360/11} = 22",
            note: rt("每 360/11 分钟垂直一次，12 小时共 22 次。"),
          },
        ],
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、间歇运动：代入选项，找同时休息",
        subtitle: "走走停停，平均速度不能直接用",
      },
      {
        id: block(p, 8),
        type: "prose",
        title: "为什么不能直接除",
        paragraphs: rt(
          "两人走一段、歇一段，运动过程不均匀；用「总路程÷总时间」得到的平均速度，不能反推某一时刻的位置。",
          "这类题适合把选项代进去，算到该时刻两人各走了多少、是否正好套圈、是否都在休息。",
        ),
      },
      {
        id: block(p, 9),
        type: "section-heading",
        title: "三、例题：钟面与间歇各一道",
        subtitle: "11:40 夹角、再次垂直、夫妻健步走",
      },
      inventoryQuestion("shuliang-c6-p3-q01"),
      inventoryQuestion("shuliang-c6-p3-q02"),
      inventoryQuestion("shuliang-c6-p3-q04"),
      inventoryQuestion("shuliang-c6-p3-q05"),
      inventoryQuestion("shuliang-c6-p3-q06"),
      inventoryQuestion("shuliang-c6-p3-q03"),
      {
        id: block(p, 10),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "时针也在走，不能只算分针；夹角大于 180° 要取补角。垂直有 90° 和 270° 两种状态，「再次」要取下一个。",
          "间歇运动不能用 400÷(100−80)=20 分钟；两人休息时间不同，要按同时休息的节点验证。",
        ),
      },
      pdfPage(p, 1, 55, "原稿 p.55：钟面夹角、11:40、再次垂直"),
      pdfPage(p, 2, 56, "原稿 p.56：12 小时直角次数、锯木头、环湖"),
      pdfPage(p, 3, 57, "原稿 p.57：夫妻健步走、发车问题引入"),
      ctaPanel(
        p,
        [{ label: "下一节：发车间隔与换乘", targetPageId: "shuliang-c6-p4" }],
        ["下一页处理发车间隔、相遇车数，以及一车两班的换乘。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c6-p4 · 发车间隔与换乘综合（pp.58–61）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c6-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "发车间隔与换乘综合",
    subtitle: "第 6 讲 · 6.4 发车与换乘（原稿 pp.58–61）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "发车间隔题的核心是「车距=车速×发车间隔」，相遇间隔再用相对速度换算；换乘题的核心是「同时到达，才没有浪费时间」。",
      "这一页用公交车、错过班车、步行比、两班学生四道题，把两类综合题的「不变量」讲清楚。",
    ),
    sectionNav: sectionNav(p, [
      ["depart", "发车间隔", block(p, 2)],
      ["count", "相遇车数", block(p, 4)],
      ["q1", "例 1 公交车", `${p}-q01`],
      ["q3", "例 1 错过班车", `${p}-q03`],
      ["seat", "一车两班", block(p, 6)],
      ["q2", "例 1 两班学生", `${p}-q02`],
      ["q4", "例 1 步行比", `${p}-q04`],
      ["pdf", "原稿 pp.58–61", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、发车间隔：车距不变",
        subtitle: "同向看速度差，相向看速度和",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "发车三式",
        items: [
          {
            label: "车距",
            formula: "s = v_{\\text{车}} \\times t_{\\text{发车间隔}}",
          },
          {
            label: "相遇间隔",
            formula: "t_{\\text{相遇}} = \\frac{v_{\\text{车}} \\times t_{\\text{发车间隔}}}{v_{\\text{车}} + v_{\\text{人}}}",
            note: rt("相向而行，用速度和。"),
          },
          {
            label: "相遇车数",
            formula: "n = \\frac{t_{\\text{总用时}}}{t_{\\text{发车间隔}}} + 1",
            note: rt("两端都算，所以要 +1。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "把一串车看成一个整体",
        paragraphs: rt(
          "同一条线路上，相邻两车的距离固定为「车速×发车间隔」。不管人怎么走，这个车距不变。",
          "人迎面遇到车，相对速度是车速+人速；人从后面超过车，相对速度是车速−人速。先定方向，再套公式。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "相遇车数为什么 +1",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "从第一辆到最后一辆，间隔数是「辆数−1」。",
              },
            ],
          },
          {
            content: [
              {
                text: "总用时÷发车间隔得到间隔数，再加 1 才是辆数。",
              },
            ],
          },
          {
            content: [
              {
                text: "首发时刻也要算；不要漏掉 6:00 那班。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：电车题先看「总用时」有多长",
        content: rt(
          "王先生从乙站到甲站要 10 分钟；要想遇到的车最多，就要在出发时正好碰到第一辆。第一辆已经开出 20 分钟，加上王先生路上的 10 分钟，总跨度 30 分钟，30÷5+1=7 辆。",
          "「最多」对应最有利的出发时刻，不是随便挑一个。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、一车两班：同时到达",
        subtitle: "步行路程相同，车回头路程按速度比算",
      },
      {
        id: block(p, 7),
        type: "formula",
        title: "换乘模型",
        items: [
          {
            label: "同时到达",
            formula: "t_{\\text{甲}} = t_{\\text{乙}}",
            note: rt("两组同时到达，才没有一组在等。"),
          },
          {
            label: "步行路程",
            formula: "s_{\\text{步行,甲}} = s_{\\text{步行,乙}}",
            note: rt("步行速度相同、同时到达，步行路程必然相同。"),
          },
          {
            label: "总路程",
            formula: "S = s_{\\text{步行}} + s_{\\text{车回头}} + s_{\\text{步行}}",
            note: rt("车先载甲走、回头接乙、再载乙到终点。"),
          },
        ],
      },
      {
        id: block(p, 8),
        type: "prose",
        title: "先设步行路程，再把车程写成倍数",
        paragraphs: rt(
          "设甲下车后步行 x 千米，车速:步速=7:1。甲下车时，乙已经步行了一段；汽车回头接乙，回头路程是 3x，再载乙前行 4x。",
          "把三段拼起来：x（甲步行）+3x（车回头）+x（乙步行）=5x=24，解出 x 即可。",
        ),
      },
      {
        id: block(p, 9),
        type: "section-heading",
        title: "三、例题：发车与换乘各一道",
        subtitle: "6:16 公交车、24 千米两班学生",
      },
      inventoryQuestion("shuliang-c6-p4-q01"),
      inventoryQuestion("shuliang-c6-p4-q03"),
      inventoryQuestion("shuliang-c6-p4-q02"),
      inventoryQuestion("shuliang-c6-p4-q04"),
      {
        id: block(p, 10),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "相遇车数要 +1；「最多遇见」对应最有利的出发时刻，不是平均情况。",
          "换乘题汽车回头路程是 3x，不是 2x；总路程由「甲步行+车回头+乙步行」组成。",
        ),
      },
      pdfPage(p, 1, 58, "原稿 p.58：公交车、电车、小李提前出发"),
      pdfPage(p, 2, 59, "原稿 p.59：出租车追班车、换人坐车"),
      pdfPage(p, 3, 60, "原稿 p.60：两班学生、150 公里分组、南北校区"),
      pdfPage(p, 4, 61, "原稿 p.61：南北校区解析、步行距离比"),
      ctaPanel(
        p,
        [{ label: "第 6 讲课后作业：行程（二）强化（15 题）", targetPageId: "shuliang-c6-p5" }],
        ["完成 15 道课后作业巩固等距离均速、钟面与发车间隔，再进入第 7 讲溶液问题。"],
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
