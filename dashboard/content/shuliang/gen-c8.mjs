/**
 * 数量关系（小P）· 第 8 讲作者稿生成（作者工具，content/ 下不参与运行时）
 *
 *   node content/shuliang/gen-c8.mjs
 *   node content/shuliang/gen-c8.mjs --page 1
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
// c8-p1 · 抽屉原理与最不利构造（pp.72–74）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c8-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "抽屉原理与最不利构造",
    subtitle: "第 8 讲 · 8.1 抽屉原理（原稿 pp.72–74）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "最值问题的第一类，是「至少有多少」「至多有多少」的保证题。它的底层是抽屉原理：先让每个抽屉尽量少，再把最后一个放进去。",
      "这一页用 9 道题：同色球、6 个同色、分组、身高、经销商、29 份文件、号码差、年龄、得分，练「最不利」和「逆向抽屉」。",
    ),
    sectionNav: sectionNav(p, [
      ["drawer", "抽屉原理", block(p, 2)],
      ["worst", "最不利", block(p, 4)],
      ["q1", "例 1 两个同色", `${p}-q01`],
      ["q2", "例 1 六个同色", `${p}-q02`],
      ["q4", "例 2 分组", `${p}-q04`],
      ["q5", "例 3 身高", `${p}-q05`],
      ["q3", "例 4 经销商", `${p}-q03`],
      ["q6", "例 1 29 份文件", `${p}-q06`],
      ["q7", "例 2 号码差", `${p}-q07`],
      ["q8", "例 3 年龄", `${p}-q08`],
      ["q9", "例 4 得分", `${p}-q09`],
      ["pdf", "原稿 pp.72–74", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、抽屉原理：n+1 个进 n 个抽屉",
        subtitle: "至少有一个抽屉不少于 2 个",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "抽屉原理两式",
        items: [
          {
            label: "基本",
            formula: "n + 1 \\text{ 个物品放入 } n \\text{ 个抽屉} \\Rightarrow \\text{至少 1 个抽屉} \\ge 2",
          },
          {
            label: "推广",
            formula: "mn + 1 \\text{ 个物品放入 } n \\text{ 个抽屉} \\Rightarrow \\text{至少 1 个抽屉} \\ge m+1",
          },
          {
            label: "反向",
            formula: "N = m \\times n + 1",
            note: rt("已知「至少 m+1」，反推抽屉数或物品数。"),
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "「保证」= 考虑最倒霉的情况",
        paragraphs: rt(
          "题目说「至少拿几个才能保证」，不是问「运气好时几个」，而是问「最不利时还要几个」。",
          "最不利的做法，就是让每个抽屉都尽量不到目标数；最后一个物品无论放哪，都会触发条件。",
        ),
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "最不利构造的三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "先明确「抽屉」是什么：颜色、身高、经销商、组。",
              },
            ],
          },
          {
            content: [
              {
                text: "再算每个抽屉最多能放多少而不触发条件。",
              },
            ],
          },
          {
            content: [
              {
                text: "把「不触发」的总数算出来，再 +1。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：容量不足要取 min",
        content: rt(
          "6 种颜色拿 6 个同色，第一种只有 4 个，最不利时它只能拿 4 个，不能按 5 个算。总数是 4+5×5=29，再 +1=30。",
          "如果直接 6×5+1=31，就默认第一种也有 5 个，和题干冲突。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先算「不触发」的总数",
        subtitle: "两个同色、六个同色、经销商分配",
      },
      inventoryQuestion("shuliang-c8-p1-q01"),
      inventoryQuestion("shuliang-c8-p1-q02"),
      inventoryQuestion("shuliang-c8-p1-q04"),
      inventoryQuestion("shuliang-c8-p1-q05"),
      inventoryQuestion("shuliang-c8-p1-q03"),
      inventoryQuestion("shuliang-c8-p1-q06"),
      inventoryQuestion("shuliang-c8-p1-q07"),
      inventoryQuestion("shuliang-c8-p1-q08"),
      inventoryQuestion("shuliang-c8-p1-q09"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "问「保证」不是问「可能」；答案与每种颜色的数量无关，只要都 ≥2。",
          "容量不足时取 min；经销商题先留 1 箱，再用 10000÷200。逆向抽屉是「3x+1≤总数」；同余抽屉按余数分组；构造数列让其他项尽量极端。",
        ),
      },
      pdfPage(p, 1, 72, "原稿 p.72：抽屉原理、同色球"),
      pdfPage(p, 2, 73, "原稿 p.73：6 个同色、分组、身高、经销商"),
      pdfPage(p, 3, 74, "原稿 p.74：经销商解析、文件、号码、构造数列引入"),
      ctaPanel(
        p,
        [{ label: "下一节：构造数列", targetPageId: "shuliang-c8-p2" }],
        ["下一页从「保证」转到「分配」：让最少的最多，或让最多的最少。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c8-p2 · 构造数列（pp.75–77）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c8-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "构造数列",
    subtitle: "第 8 讲 · 8.2 构造数列（原稿 pp.75–77）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "构造数列的两句话：要让某个人最少，就让其他人尽量多；要让某个人最多，就让其他人尽量少。",
      "这一页用 9 道题：蛋糕、100 名学生、75 人分 3 队、400 个玩具、20 人考试、96 名志愿者、唱歌跳舞、两道题、物理化学，练「总量固定 + 互不相同 + 整数」的构造。",
    ),
    sectionNav: sectionNav(p, [
      ["rule", "两句话", block(p, 2)],
      ["integer", "整数与上限", block(p, 4)],
      ["q1", "例 1 蛋糕", `${p}-q01`],
      ["q4", "例 2 400 个玩具", `${p}-q04`],
      ["q5", "例 3 20 人考试", `${p}-q05`],
      ["q2", "例 1 100 名学生", `${p}-q02`],
      ["q3", "例 2 75 人", `${p}-q03`],
      ["q6", "例 3 96 名志愿者", `${p}-q06`],
      ["q7", "例 1 唱歌跳舞", `${p}-q07`],
      ["q8", "例 2 两道题", `${p}-q08`],
      ["q9", "例 3 物理化学", `${p}-q09`],
      ["pdf", "原稿 pp.75–77", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、构造数列：总量固定，按条件分配",
        subtitle: "让最少的最多，或让最多的最少",
      },
      {
        id: block(p, 2),
        type: "key-point",
        title: "两句话解决大部分题",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "让某个人最少：其他人都尽量多（但不能超过上限、不能相同）。",
              },
            ],
          },
          {
            content: [
              {
                text: "让某个人最多：其他人都尽量少（但不能低于下限、不能相同）。",
              },
            ],
          },
          {
            content: [
              {
                text: "总量 = 各项之和；平均分题先乘人数得总分。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "构造数列常用式",
        items: [
          {
            label: "总量",
            formula: "S = a_1 + a_2 + \\cdots + a_n",
          },
          {
            label: "平均数",
            formula: "\\bar{a} = \\frac{S}{n}",
          },
          {
            label: "连续整数和",
            formula: "1 + 2 + \\cdots + n = \\frac{n(n+1)}{2}",
            note: rt("「互不相同」常构造连续整数或等差整数。"),
          },
        ],
      },
      {
        id: block(p, 4),
        type: "prose",
        title: "最后一步一定要检查整数和上限",
        paragraphs: rt(
          "构造出来的数必须是非负整数，且满足题干的「不超过」「不低于」「互不相同」。",
          "如果算出小数，问「至多」向下取整，问「至少」向上取整；取整后还要回代检查总量。",
        ),
      },
      {
        id: block(p, 5),
        type: "callout",
        variant: "note",
        title: "老师批注：平均分固定，盈余=亏损",
        content: rt(
          "100 名学生平均 86.2 分，高于 86.2 的盈余总和等于低于 86.2 的亏损总和。要让 70–75 分的人最多，就让低于 70 的 30 人尽量低（69 分），70–75 段尽量高（75 分），其余人尽量高（100 分）。",
          "列总分方程 30×69+75n+100(70−n)=8620，解得 n=18。",
        ),
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "二、例题：先定「谁最多、谁最少」",
        subtitle: "蛋糕、100 名学生、75 人分 3 队",
      },
      inventoryQuestion("shuliang-c8-p2-q01"),
      inventoryQuestion("shuliang-c8-p2-q04"),
      inventoryQuestion("shuliang-c8-p2-q05"),
      inventoryQuestion("shuliang-c8-p2-q02"),
      inventoryQuestion("shuliang-c8-p2-q03"),
      inventoryQuestion("shuliang-c8-p2-q06"),
      inventoryQuestion("shuliang-c8-p2-q07"),
      inventoryQuestion("shuliang-c8-p2-q08"),
      inventoryQuestion("shuliang-c8-p2-q09"),
      {
        id: block(p, 7),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "「互不相同」是硬条件，其他人不能都取 9；总量 41 减 39 得 2。",
          "平均分题低于 70 的只有 30 人，不是 70 人；75 人分 3 队，a 要向下取整，第二队不能小于 2a。",
        ),
      },
      pdfPage(p, 1, 75, "原稿 p.75：蛋糕、玩具、20 人考试"),
      pdfPage(p, 2, 76, "原稿 p.76：100 名学生、75 人分 3 队、志愿者"),
      pdfPage(p, 3, 77, "原稿 p.77：96 名志愿者、两集合容斥"),
      ctaPanel(
        p,
        [{ label: "下一节：多集合反向构造", targetPageId: "shuliang-c8-p3" }],
        ["下一页把「至少」用到多个集合：先铺满低层，再算重叠。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c8-p3 · 多集合反向构造（pp.78–81）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c8-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "多集合反向构造",
    subtitle: "第 8 讲 · 8.3 多集合反向（原稿 pp.78–81）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "多集合题有两种问法：一种是「至少有多少人同时满足」，用总人次减重复；另一种是「至少有多少人满足三项」，用反向构造、按层铺。",
      "这一页用 10 道题：两门兴趣、语文数学、48 名游客、乒乓球、问卷、三门选修、26 人岗位、72 人项目、三个基地、65 人认证，先把「总人数、总人次、重复」理清，再用反向构造求「至少」。",
    ),
    sectionNav: sectionNav(p, [
      ["two", "两集合", block(p, 2)],
      ["three", "三集合", block(p, 4)],
      ["reverse", "反向构造", block(p, 6)],
      ["q3", "例 1 两门兴趣", `${p}-q03`],
      ["q4", "例 2 语文数学", `${p}-q04`],
      ["q5", "例 1 48 名游客", `${p}-q05`],
      ["q1", "例 1 乒乓球", `${p}-q01`],
      ["q6", "例 2 问卷", `${p}-q06`],
      ["q7", "例 3 三门选修", `${p}-q07`],
      ["q8", "例 4 26 人岗位", `${p}-q08`],
      ["q9", "例 5 72 人项目", `${p}-q09`],
      ["q10", "例 1 三个基地", `${p}-q10`],
      ["q2", "例 3 三项认证", `${p}-q02`],
      ["pdf", "原稿 pp.78–81", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、两集合：总人数 = 总人次 − 重复",
        subtitle: "A∪B = A + B − A∩B",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "两集合容斥",
        items: [
          {
            label: "并集",
            formula: "A \\cup B = A + B - A \\cap B",
          },
          {
            label: "交集",
            formula: "A \\cap B = A + B - A \\cup B",
          },
          {
            label: "重复人次",
            formula: "\\text{重复} = \\text{总人次} - \\text{总人数}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "「都不」要先减掉",
        paragraphs: rt(
          "题目给「都不喜欢」「都不及格」时，先算「至少满足一项」的人数=总人数−都不。",
          "再把「至少满足一项」代进容斥式，求交集或只满足一项。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、三集合：总人次要减两层、减两次三层",
        subtitle: "画三个圈，按层数清",
      },
      {
        id: block(p, 5),
        type: "formula",
        title: "三集合容斥",
        items: [
          {
            label: "总人次",
            formula: "A + B + C = \\text{仅一层} + 2 \\times \\text{仅两层} + 3 \\times \\text{三层}",
          },
          {
            label: "至少一项",
            formula: "\\text{总人数} = \\text{总人次} - \\text{仅两层} - 2 \\times \\text{三层}",
            note: rt("三种都会的人在总人次里算了 3 次，要减 2 次。"),
          },
          {
            label: "都不",
            formula: "\\text{全班} = \\text{至少一项} + \\text{都不}",
          },
        ],
      },
      {
        id: block(p, 6),
        type: "key-point",
        title: "反向构造：先铺满低层",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "要求「至少有多少人满足三项」，先让所有人尽量只满足一、两项。",
              },
            ],
          },
          {
            content: [
              {
                text: "总人次减去「铺满两层」的 2×总人数，剩下的才被迫进入第三层。",
              },
            ],
          },
          {
            content: [
              {
                text: "如果某项指标占比很小，第三层还要受它的上限限制。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 7),
        type: "callout",
        variant: "note",
        title: "老师批注：先算总人次，再按层铺",
        content: rt(
          "乒乓球 32、篮球 25、排球 23，总人次 80；只会两项 18、三项都会 8。至少会一项=80−18−2×8=46，再加都不会的 6，全班 52。",
          "反向题同理：100 本杂志、总人次 205，铺满两层用掉 200，剩 5 人次只能在第三层。",
        ),
      },
      {
        id: block(p, 8),
        type: "section-heading",
        title: "三、例题：先算总人次，再减重复",
        subtitle: "乒乓球/篮球/排球、三项认证",
      },
      inventoryQuestion("shuliang-c8-p3-q03"),
      inventoryQuestion("shuliang-c8-p3-q04"),
      inventoryQuestion("shuliang-c8-p3-q05"),
      inventoryQuestion("shuliang-c8-p3-q01"),
      inventoryQuestion("shuliang-c8-p3-q06"),
      inventoryQuestion("shuliang-c8-p3-q07"),
      inventoryQuestion("shuliang-c8-p3-q08"),
      inventoryQuestion("shuliang-c8-p3-q09"),
      inventoryQuestion("shuliang-c8-p3-q10"),
      inventoryQuestion("shuliang-c8-p3-q02"),
      {
        id: block(p, 9),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三种都会的人在总人次里算了 3 次，要减 2 次；「都不会」的 6 人要加回。",
          "「没有甲」包含都没有的人；等式两边要逐项对齐，不能只减 6。两集合最值先让交集最大/最小；三集合按层铺，别直接用总人次÷人数。",
        ),
      },
      pdfPage(p, 1, 78, "原稿 p.78：两集合容斥、最值、兴趣课程"),
      pdfPage(p, 2, 79, "原稿 p.79：三集合分层、48 名游客"),
      pdfPage(p, 3, 80, "原稿 p.80：乒乓球、问卷、三门选修、26 人岗位"),
      pdfPage(p, 4, 81, "原稿 p.81：72 人项目、三个基地、65 人认证"),
      ctaPanel(
        p,
        [{ label: "下一节：非典型最值", targetPageId: "shuliang-c8-p4" }],
        ["下一页把多集合、整数倍数和统筹放在一起：先铺层，再取整。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c8-p4 · 非典型最值（pp.82–85）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c8-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "非典型最值：多集合、整数倍数与统筹",
    subtitle: "第 8 讲 · 8.4 非典型最值（原稿 pp.82–85）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "最后一类最值题没有固定模型：有的要按层铺，有的要用整数倍数，有的要统筹安排。共同点是「先设未知数，再找范围，最后取整」。",
      "这一页用 9 道题：杂志、45 人四题、100 人运动会、奶粉合格率、球衣九折、特困生、正月初七、电话调查、烙饼，收束第 8 讲。",
    ),
    sectionNav: sectionNav(p, [
      ["layer", "按层铺", block(p, 2)],
      ["integer", "整数倍数", block(p, 4)],
      ["统筹", "统筹安排", block(p, 5)],
      ["q1", "例 1 杂志", `${p}-q01`],
      ["q4", "例 2 45 人四题", `${p}-q04`],
      ["q5", "例 3 100 人运动会", `${p}-q05`],
      ["q2", "例 5 奶粉", `${p}-q02`],
      ["q6", "例 1 球衣九折", `${p}-q06`],
      ["q7", "例 2 特困生", `${p}-q07`],
      ["q8", "例 1 正月初七", `${p}-q08`],
      ["q9", "例 2 电话调查", `${p}-q09`],
      ["q3", "例 3 烙饼", `${p}-q03`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、多集合反向：按层铺，别直接除",
        subtitle: "先铺满低层，剩余才进高层",
      },
      {
        id: block(p, 2),
        type: "formula",
        title: "按层铺的两条式子",
        items: [
          {
            label: "三层最少",
            formula: "\\text{三层} \\ge \\text{总人次} - 2 \\times \\text{总数}",
            note: rt("每本杂志最多贡献 3 人次，先铺满两层。"),
          },
          {
            label: "至少三项",
            formula: "\\text{合格} \\ge \\text{总人次} - 2 \\times \\text{总数}",
            note: rt("受最小占比限制时，高层还要取 min。"),
          },
          {
            label: "五层上限",
            formula: "\\text{五层} \\le \\min(\\text{各指标占比}) \\times \\text{总数}",
          },
        ],
      },
      {
        id: block(p, 3),
        type: "prose",
        title: "先铺两层，再看高层够不够",
        paragraphs: rt(
          "总人次减去 2×总数，是「被迫进入第三层及以上」的人次。若没有单项上限，这个数就是答案。",
          "奶粉题有 57% 的上限：先让 57 个品牌占满五层，剩下的 9 人次再铺到四层，所以合格数不是 60，而是 62。",
        ),
      },
      {
        id: block(p, 4),
        type: "section-heading",
        title: "二、整数倍数：未知数必须是整数",
        subtitle: "列方程后，用倍数和范围取最小",
      },
      {
        id: block(p, 5),
        type: "key-point",
        title: "整数最值的三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "设未知数，把题目条件写成等式或不等式。",
              },
            ],
          },
          {
            content: [
              {
                text: "用「整数」「倍数」「不超过」缩小范围。",
              },
            ],
          },
          {
            content: [
              {
                text: "问至少向上取整，问至多向下取整，再回代。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 6),
        type: "section-heading",
        title: "三、统筹：总面数 ÷ 每分钟面数",
        subtitle: "饼铛、换乘、分工",
      },
      {
        id: block(p, 7),
        type: "prose",
        title: "统筹题先找「总工作量」和「单位时间产能」",
        paragraphs: rt(
          "烙饼题：15 个饼共 30 面，饼铛每分钟烙 2 面，30÷2=15 分钟。不要算成 15×2=30。",
          "换乘题：两班同时到达，总路程=步行+车回头+步行；先设步行 x，再用速度比写车程。",
        ),
      },
      {
        id: block(p, 8),
        type: "callout",
        variant: "note",
        title: "老师批注：先看「上限」再取整",
        content: rt(
          "奶粉题最容易错在 180÷3=60；但五层最多只有 57 个，超过 57 的部分只能铺到四层，所以还要再加 5。",
          "整数题也一样：算出 88.2，问「最低」要向上取整到 89，不能直接写 88。",
        ),
      },
      {
        id: block(p, 9),
        type: "section-heading",
        title: "四、例题：按层铺、取整数、算总面",
        subtitle: "100 本杂志、五项指标、15 张饼",
      },
      inventoryQuestion("shuliang-c8-p4-q01"),
      inventoryQuestion("shuliang-c8-p4-q04"),
      inventoryQuestion("shuliang-c8-p4-q05"),
      inventoryQuestion("shuliang-c8-p4-q02"),
      inventoryQuestion("shuliang-c8-p4-q06"),
      inventoryQuestion("shuliang-c8-p4-q07"),
      inventoryQuestion("shuliang-c8-p4-q08"),
      inventoryQuestion("shuliang-c8-p4-q09"),
      inventoryQuestion("shuliang-c8-p4-q03"),
      {
        id: block(p, 10),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "三集合反向不是 205−100=105；每本杂志最多 3 人次，要按层铺。",
          "奶粉题五层最多 57 个，不能按 180÷3=60；烙饼题不是 15×2=30。",
        ),
      },
      pdfPage(p, 1, 82, "原稿 p.82：杂志、四题全对、运动会、报名"),
      pdfPage(p, 2, 83, "原稿 p.83：奶粉合格率、球衣、读本平方和"),
      pdfPage(p, 3, 84, "原稿 p.84：正月初五/六/七、电话调查、烙饼"),
      pdfPage(p, 4, 85, "原稿 p.85：烙饼解析收尾"),
      ctaPanel(
        p,
        [{ label: "第 8 讲课后作业：最值与容斥强化（20 题）", targetPageId: "shuliang-c8-p5" }],
        ["完成 20 道课后作业巩固最不利+1 与容斥最值，再进入第 9 讲排列组合（一）。"],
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
