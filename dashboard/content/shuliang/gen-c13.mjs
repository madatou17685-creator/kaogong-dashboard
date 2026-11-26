/**
 * 数量关系（小P）· 第 13 讲作者稿生成（作者工具，content/ 下不参与运行时）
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
// c13-p1 · 周期与余数（pp.132–135）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c13-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "周期与余数：完整周期与余数时间",
    subtitle: "第 13 讲 · 13.1 周期余数（原稿 pp.132–135）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "周期问题的核心是「先除完整周期，再看余数」：完整周期内情况相同，余数从头对应。",
      "这一页用 6 道题：5 天周期、门卫/消防、3/5/7 排、缺同余、三位数、救生衣，练完整周期、最小公倍数和余数转化。",
    ),
    sectionNav: sectionNav(p, [
      ["cycle", "完整周期", block(p, 2)],
      ["lcm", "多个周期", block(p, 4)],
      ["q1", "例 1 5 天周期", `${p}-q01`],
      ["q2", "例 1 门卫/消防", `${p}-q02`],
      ["q4", "例 2 3/5/7 排", `${p}-q04`],
      ["q3", "例 1 缺同余", `${p}-q03`],
      ["q5", "例 2 三位数", `${p}-q05`],
      ["q6", "例 3 救生衣", `${p}-q06`],
      ["pdf", "原稿 pp.132–135", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、完整周期 + 余数",
        subtitle: "总天数 ÷ 周期 = 完整周期……余数",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "周期两式",
        items: [
          {
            label: "周期数",
            formula: "\\text{完整周期数} = \\left\\lfloor \\frac{\\text{总天数}}{T} \\right\\rfloor",
          },
          {
            label: "余数",
            formula: "r = \\text{总天数} \\bmod T",
            note: rt("余数 r 对应周期中的第 r 天。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "余数为 0 时取周期最后一天",
        paragraphs: rt(
          "总天数正好整除周期时，最后一天是周期的最后一天，不是第 0 天。",
          "算「第 n 天」时，先看 n÷T 的余数；余数 0 对应第 T 天。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "多个周期：先求最小公倍数",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "两个周期同时发生：周期为最小公倍数。" }],
          },
          {
            content: [{ text: "「每隔 n 天」= 每 n+1 天，周期是 n+1。" }],
          },
          {
            content: [{ text: "最多/最少：用总天数÷周期，向上/向下取整。" }],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "余数问题三句口诀",
        items: [
          { label: "余同取余", formula: "N = a \\bmod m, N = a \\bmod n" },
          { label: "和同加和", formula: "N = m + n + a" },
          { label: "差同减差", formula: "N = \\text{lcm}(m,n) - d" },
          {
            label: "缺同",
            formula: "N + 1 = \\text{lcm}(m,n) \\times k",
            note: rt("余数都比除数少 1 时，N+1 是公倍数。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：先判断「余同、和同、差同」",
        content: rt(
          "被 9 除余 8、被 7 除余 6、被 5 除余 4：余数都比除数少 1，属于缺同，N+1 是 9、7、5 的公倍数。",
          "如果是余数相同，直接取余；如果除数与余数的和相同，用和同加和。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "二、例题：完整周期、公倍数、缺同余",
        subtitle: "5 天周期、门卫/消防、N 的取值",
      },
      inventoryQuestion("shuliang-c13-p1-q01"),
      inventoryQuestion("shuliang-c13-p1-q02"),
      inventoryQuestion("shuliang-c13-p1-q04"),
      inventoryQuestion("shuliang-c13-p1-q03"),
      inventoryQuestion("shuliang-c13-p1-q05"),
      inventoryQuestion("shuliang-c13-p1-q06"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "先除完整周期，再看余数。" }],
          },
          {
            content: [{ text: "多个周期用最小公倍数。" }],
          },
          {
            content: [{ text: "余数问题先判断余同/和同/差同/缺同。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "「每隔两天」是每 3 天，不是每 2 天；门卫周期 3、消防周期 4。",
          "缺同是 N+1 为公倍数，不是 N；100<N<1000 有三个解。",
        ),
      },
      pdfPage(p, 1, 132, "原稿 p.132：周期特点、5 天周期心得"),
      pdfPage(p, 2, 133, "原稿 p.133：多周期、门卫/消防、余数口诀"),
      pdfPage(p, 3, 134, "原稿 p.134：学生人数、N 的取值、三位数、救生衣"),
      pdfPage(p, 4, 135, "原稿 p.135：实习生分配（冲突）、日期问题、特殊时长"),
      ctaPanel(
        p,
        [{ label: "下一节：日期与星期", targetPageId: "shuliang-c13-p2" }],
        ["下一页专门处理日期：大小月、闰年、星期推算。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c13-p2 · 日期与星期问题（pp.136–138）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c13-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "日期与星期问题",
    subtitle: "第 13 讲 · 13.2 日期与星期（原稿 pp.136–138）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "日期问题的周期是 7 天；先记住大小月与闰年，再把「第几个星期几」转成余数。",
      "这一页用 9 道题：2 月星期天、摄影馆、办公室浇水、4 月星期、图书馆、骑行、闰年生日、2024 活动、1–100 倍数，练「多出的几天」和「跨月余数」。",
    ),
    sectionNav: sectionNav(p, [
      ["month", "大小月", block(p, 2)],
      ["week", "星期推算", block(p, 3)],
      ["q5", "例 1 2 月星期天", `${p}-q05`],
      ["q6", "例 2 摄影馆", `${p}-q06`],
      ["q7", "例 3 办公室浇水", `${p}-q07`],
      ["q1", "例 1 4 月", `${p}-q01`],
      ["q2", "例 2 图书馆", `${p}-q02`],
      ["q3", "例 3 骑行", `${p}-q03`],
      ["q8", "例 4 闰年生日", `${p}-q08`],
      ["q9", "例 1 2024 活动", `${p}-q09`],
      ["q10", "例 2 1–100 倍数", `${p}-q10`],
      ["pdf", "原稿 pp.136–138", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、日期基础：7 天一个周期",
        subtitle: "大小月与闰年",
      },
      {
        id: block(p, 2),
        type: "table",
        title: "常用天数",
        columns: ["时间", "天数", "除以 7"],
        rows: [
          ["平年 2 月", "28 天", "4 周"],
          ["闰年 2 月", "29 天", "4 周+1 天"],
          ["小月", "30 天", "4 周+2 天"],
          ["大月", "31 天", "4 周+3 天"],
          ["平年", "365 天", "52 周+1 天"],
          ["闰年", "366 天", "52 周+2 天"],
        ],
        caption:
          "只有闰年 2 月、平年/闰年全年会出现「+1 天」，这类题常靠它反推。",
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "星期推算",
        items: [
          {
            label: "跨 n 天",
            formula: "\\text{星期} = (\\text{原星期} + n) \\bmod 7",
          },
          {
            label: "多出的天数",
            formula: "n = \\text{总天数} - 7 \\times \\text{完整周数}",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "prose",
        title: "先确定「第几天是星期几」",
        paragraphs: rt(
          "题目说「第 4 次在 10 月 10 日」，先倒推 10 月 10 日是星期几，再算 11 月 1 日。",
          "跨月时把两个月的天数合起来除 7，余数对应最后一天；不要一个月一个月单独取余。",
        ),
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：多出的两天顺序不能反",
        content: rt(
          "4 月 30 天=4 周+2 天；有 5 个星期二、4 个星期三，说明多出的两天是周一、周二，4 月 30 日是周二，5 月 1 日是周三。",
          "如果多出的两天是周二、周三，就会有两个星期三，与题意矛盾。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先倒推，再跨月",
        subtitle: "4 月星期、图书馆、骑行",
      },
      inventoryQuestion("shuliang-c13-p2-q05"),
      inventoryQuestion("shuliang-c13-p2-q06"),
      inventoryQuestion("shuliang-c13-p2-q07"),
      inventoryQuestion("shuliang-c13-p2-q01"),
      inventoryQuestion("shuliang-c13-p2-q02"),
      inventoryQuestion("shuliang-c13-p2-q03"),
      inventoryQuestion("shuliang-c13-p2-q08"),
      inventoryQuestion("shuliang-c13-p2-q09"),
      inventoryQuestion("shuliang-c13-p2-q10"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "大小月先换成「4 周+几天」。" }],
          },
          {
            content: [{ text: "第几个星期几：倒推起始星期。" }],
          },
          {
            content: [{ text: "跨月：两个月天数合起来除 7。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "4 月 30 日是周二，不是周三；多出的两天顺序不能反。",
          "9、10 月要合起来看余数；最后一次活动是 12 月 31 日，不是 30 日。",
        ),
      },
      pdfPage(p, 1, 136, "原稿 p.136：2 月五个星期天、摄影馆、办公室打扫"),
      pdfPage(p, 2, 137, "原稿 p.137：4 月星期、图书馆、骑行、闰年生日"),
      pdfPage(p, 3, 138, "原稿 p.138：2024 年周三活动、周期容斥"),
      ctaPanel(
        p,
        [{ label: "下一节：周期容斥与交替工作", targetPageId: "shuliang-c13-p3" }],
        ["下一页把周期和容斥、工程交替接起来。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c13-p3 · 周期容斥与交替工作（pp.139–141）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c13-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "周期容斥与交替工作",
    subtitle: "第 13 讲 · 13.3 周期容斥与交替（原稿 pp.139–141）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "周期容斥是把「2 的倍数、3 的倍数、5 的倍数」当成集合，用容斥求并集；交替工作是把两人轮流做当成一个周期。",
      "这一页用 6 道题：1200 名学生、机房巡检、零件轮流、甲乙交替、三管轮流、药品检测，练容斥与交替周期。",
    ),
    sectionNav: sectionNav(p, [
      ["inclusion", "周期容斥", block(p, 2)],
      ["alternate", "交替工作", block(p, 4)],
      ["q1", "例 2 1200 人", `${p}-q01`],
      ["q4", "例 1 机房巡检", `${p}-q04`],
      ["q2", "例 1 零件轮流", `${p}-q02`],
      ["q5", "例 2 甲乙交替", `${p}-q05`],
      ["q3", "例 2 三管轮流", `${p}-q03`],
      ["q6", "例 1 药品检测", `${p}-q06`],
      ["pdf", "原稿 pp.139–141", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、周期容斥：倍数就是集合",
        subtitle: "并集=相加−两两重叠+三个重叠",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "周期容斥",
        items: [
          {
            label: "两个周期",
            formula: "\\frac{N}{a} + \\frac{N}{b} - \\frac{N}{\\text{lcm}(a,b)}",
          },
          {
            label: "三个周期",
            formula: "\\sum \\frac{N}{a} - \\sum \\frac{N}{\\text{lcm}(a,b)} + \\frac{N}{\\text{lcm}(a,b,c)}",
          },
          {
            label: "剩余",
            formula: "N - \\text{并集}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先明确「删掉的是并集」",
        paragraphs: rt(
          "删掉 2 或 3 或 5 的倍数，删掉的是并集；两两重叠被多减一次，要加回。",
          "「既不是 3 又不是 4」的反面是「是 3 或 4 的倍数」，先求并集再取反。",
        ),
      },
      {
        id: block(p, 4),
        type: "formula",
        title: "交替工作",
        items: [
          {
            label: "一个周期",
            formula: "\\text{甲效率} \\times t_1 + \\text{乙效率} \\times t_2",
          },
          {
            label: "周期数",
            formula: "\\left\\lfloor \\frac{\\text{总工程量}}{\\text{周期工程量}} \\right\\rfloor",
          },
          {
            label: "剩余",
            formula: "\\text{总工程量} - \\text{周期数} \\times \\text{周期工程量}",
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：最后剩余不足一个周期",
        content: rt(
          "甲 16h、乙 12h，效率比 3:4，总量 48；每 2 小时完成 7，6 个周期完成 42，剩 6。",
          "剩 6 先给甲 1 小时做 3，还剩 3 给乙，乙需要 3/4 小时；总时间 13 小时 45 分。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：容斥与交替",
        subtitle: "1200 人、甲乙轮流、三管轮流",
      },
      inventoryQuestion("shuliang-c13-p3-q01"),
      inventoryQuestion("shuliang-c13-p3-q04"),
      inventoryQuestion("shuliang-c13-p3-q02"),
      inventoryQuestion("shuliang-c13-p3-q05"),
      inventoryQuestion("shuliang-c13-p3-q03"),
      inventoryQuestion("shuliang-c13-p3-q06"),
      {
        id: block(p, 7),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "倍数问题用容斥，注意两两重叠。" }],
          },
          {
            content: [{ text: "交替工作先算一个周期的工程量。" }],
          },
          {
            content: [{ text: "剩余不足一个周期，按顺序分。" }],
          },
        ],
      },
      {
        id: block(p, 8),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "1200 人删 2/3/5 的倍数，不能直接 600+400+240；要减重叠、加回三个重叠。",
          "交替工作最后剩 6，不是全给甲；乙做 3/4 小时=45 分钟。",
        ),
      },
      pdfPage(p, 1, 139, "原稿 p.139：1200 人删倍数、机房巡检"),
      pdfPage(p, 2, 140, "原稿 p.140：交替周期、甲乙轮流、乙甲轮流"),
      pdfPage(p, 3, 141, "原稿 p.141：药品检测、三管轮流"),
      ctaPanel(
        p,
        [{ label: "下一节：方阵与规律型周期", targetPageId: "shuliang-c13-p4" }],
        ["下一页收束周期：方阵、等差数列与报数规律。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c13-p4 · 方阵与规律型周期（pp.142–144）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c13-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "方阵与规律型周期",
    subtitle: "第 13 讲 · 13.4 方阵与规律（原稿 pp.142–144）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "最后一页把方阵和规律型周期放在一起：方阵看边长与层数，规律题先枚举再找循环。",
      "这一页用 9 道题：方阵、加一行、鲜花彩旗、中空方阵、无人机、500 人报数、首尾周期、贴标签、100 本书，收束第 13 讲与整套教程。",
    ),
    sectionNav: sectionNav(p, [
      ["square", "方阵", block(p, 2)],
      ["pattern", "规律型周期", block(p, 4)],
      ["q1", "例 1 方阵", `${p}-q01`],
      ["q4", "例 2 加一行", `${p}-q04`],
      ["q5", "例 3 鲜花彩旗", `${p}-q05`],
      ["q6", "例 4 中空方阵", `${p}-q06`],
      ["q2", "例 2 无人机", `${p}-q02`],
      ["q7", "例 1 500 人报数", `${p}-q07`],
      ["q3", "例 3 首尾周期", `${p}-q03`],
      ["q8", "例 1 贴标签", `${p}-q08`],
      ["q9", "例 2 100 本书", `${p}-q09`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、方阵：边长与层数",
        subtitle: "总人数=n²，最外层=4(n−1)",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "方阵三式",
        items: [
          { label: "总人数", formula: "N = n^2" },
          { label: "最外层", formula: "4(n-1)" },
          {
            label: "相邻两层",
            formula: "\\text{相差 } 8",
            note: rt("最内层为 1 时是特殊情况，差 7。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "空心方阵：每层是等差数列",
        paragraphs: rt(
          "空心方阵每层人数相差 8，从外到内是一个等差数列；总人数=层数×中间层（奇数层时）。",
          "先由最外层求边长，再由层数求总人数；不要一层一层硬加。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、规律型周期：先枚举，再找循环",
        subtitle: "数字很大时，找循环节",
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "规律型周期两式",
        items: [
          {
            label: "等差数列和",
            formula: "S_n = \\frac{(a_1 + a_n)n}{2}",
          },
          {
            label: "循环节",
            formula: "\\text{第 } N \\text{ 项} = \\text{第 } (N \\bmod T) \\text{ 项}",
            note: rt("先枚举前几项，找到与前面重复的位置。"),
          },
        ],
      },
      {
        id: block(p, 6),
        type: "callout",
        variant: "note",
        title: "老师批注：首尾周期要减两端",
        content: rt(
          "A 每隔 6 个号、B 每隔 8 个号：周期分别是 7、9，共同周期 63；人数不超过 62 才能不重叠。",
          "还要减去首端 A 之前的 6 人、末端 B 之后的 8 人，最多 62−6−8=48。",
        ),
      },
      {
        id: block(p, 7),
        type: "section-heading",
        title: "三、例题：方阵、无人机、首尾周期",
        subtitle: "72 人方阵、105 架无人机、A/B 纪念品",
      },
      inventoryQuestion("shuliang-c13-p4-q01"),
      inventoryQuestion("shuliang-c13-p4-q04"),
      inventoryQuestion("shuliang-c13-p4-q05"),
      inventoryQuestion("shuliang-c13-p4-q06"),
      inventoryQuestion("shuliang-c13-p4-q02"),
      inventoryQuestion("shuliang-c13-p4-q07"),
      inventoryQuestion("shuliang-c13-p4-q03"),
      inventoryQuestion("shuliang-c13-p4-q08"),
      inventoryQuestion("shuliang-c13-p4-q09"),
      {
        id: block(p, 8),
        type: "key-point",
        title: "本页方法清单",
        revealVariant: "list",
        points: [
          {
            content: [{ text: "方阵：总人数 n²，最外层 4(n−1)。" }],
          },
          {
            content: [{ text: "空心方阵：每层差 8，按等差数列求和。" }],
          },
          {
            content: [{ text: "规律型：先枚举，再找循环节。" }],
          },
        ],
      },
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "最外层四个角重复，公式是 4(n−1)，不是 4n。",
          "无人机第 10 次是 n−9，不是 n；首尾周期要减两端。",
        ),
      },
      pdfPage(p, 1, 142, "原稿 p.142：方阵公式、最外层、加一行一列、鲜花方阵"),
      pdfPage(p, 2, 143, "原稿 p.143：中空方阵、105 架无人机、500 名学生报数"),
      pdfPage(p, 3, 144, "原稿 p.144：首尾周期、标签、书本标记、纪念品"),
      ctaPanel(
        p,
        [{ label: "下一讲：平面几何（一）", targetPageId: "shuliang-c14-p1" }],
        ["第 14 讲进入几何部分：先拿稳长度、勾股定理、三角形相似、将军饮马与线圆相切。"],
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
