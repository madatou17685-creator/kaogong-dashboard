/**
 * 数量关系（小P）· 第 4 讲作者稿生成
 *
 *   node content/shuliang/gen-c4.mjs
 *   node content/shuliang/gen-c4.mjs --page 4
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
// c4-p1 · 牛吃草（pp.30–31）
// ---------------------------------------------------------------------------

function buildP1() {
  const p = "shuliang-c4-p1";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "牛吃草：初始量、净效率与检票口",
    subtitle: "第 4 讲 · 4.1 牛吃草（原稿 pp.30–31）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "牛吃草、检票口、水池进出水、自动扶梯，表面是四个场景，本质都是「初始量固定，净消耗量与时间成反比」。",
      "固定四步：时间比→净效率比→净效率→初始量/新时间。",
    ),
    sectionNav: sectionNav(p, [
      ["model", "初始量", block(p, 3)],
      ["steps", "四步法", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q4", "例 4", `${p}-q04`],
      ["pdf", "原稿 pp.30–31", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、初始量 = 净消耗量 × 时间",
        subtitle: "草在长、人在来、水在进，都是「净效率」",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "识别牛吃草",
        paragraphs: rt(
          "题里同时出现「原来的量」「持续增长/减少」「两种消耗方案」，基本就是牛吃草。",
          "牛吃草时草在长，净消耗=牛吃草−草生长；检票时旅客在来，净效率=检票口−新来旅客；水池进水时，净出水=出水管−进水管。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "核心关系",
        items: [
          { label: "初始量", formula: "初始量 = 净消耗量 \\times 时间" },
          {
            label: "反比",
            formula: "初始量固定，净消耗量与时间成反比",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "固定四步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "① 用两种方案的时间比，得到净效率比（反比）。",
              },
            ],
          },
          {
            content: [
              {
                text: "② 净效率比与「对象数量差」对应，求出一份净效率。",
              },
            ],
          },
          {
            content: [
              {
                text: "③ 用净效率×时间求初始量。",
              },
            ],
          },
          {
            content: [
              {
                text: "④ 按新方案算净效率，再用初始量÷新净效率求时间。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：牧场、检票口、水池",
        subtitle: "先时间比，再净效率比",
      },
      inventoryQuestion("shuliang-c4-p1-q01"),
      inventoryQuestion("shuliang-c4-p1-q02"),
      inventoryQuestion("shuliang-c4-p1-q03"),
      inventoryQuestion("shuliang-c4-p1-q04"),
      inventoryQuestion("shuliang-c4-p1-q05"),
      inventoryQuestion("shuliang-c4-p1-q06"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "牛吃草题里「10 头牛吃 20 天」的 10 头不是净效率，要先减去草生长；本题通过时间比直接得净效率比。",
          "水池题进水管一直在开，净出水=出水管−进水管；初始水量对应「进水管提前开的时间×进水效率」。",
        ),
      },
      pdfPage(p, 1, 30, "原稿 p.30：牛吃草四步与牧场、检票口例题"),
      pdfPage(p, 2, 31, "原稿 p.31：水池、草地变冷、扶梯与工匠例题"),
      ctaPanel(
        p,
        [{ label: "下一节：统筹分工", targetPageId: "shuliang-c4-p2" }],
        ["下一页比较相对优势：谁更擅长谁先做，先做完再帮另一项。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c4-p2 · 统筹分工（pp.32–33）
// ---------------------------------------------------------------------------

function buildP2() {
  const p = "shuliang-c4-p2";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "统筹规划：分工合作与相对优势",
    subtitle: "第 4 讲 · 4.2 统筹分工（原稿 pp.32–33）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "两个人做两个项目，最优分工不是「谁快谁全做」，而是看相对优势：谁在哪个项目上优势更大，就让他做那个。",
      "先算各自效率，再按比较优势分工，最后处理先完成的人去帮另一项。",
    ),
    sectionNav: sectionNav(p, [
      ["compare", "比较优势", block(p, 3)],
      ["steps", "分工三步", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q2", "例 2", `${p}-q02`],
      ["pdf", "原稿 pp.32–33", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、先算效率，再谈分工",
        subtitle: "同一工程量，时间比的反比就是效率比",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "比较优势怎么判断",
        paragraphs: rt(
          "甲、乙都能做 A、B，但甲在 A 上比乙快 2 倍、在 B 上只快 1.2 倍，那么甲的优势在 A，应让甲做 A。",
          "如果一个人两项都更快（如王警官），仍要看他「相对更快」的那项；另一人做他相对不差的那项。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "分工计算",
        items: [
          { label: "效率", formula: "效率 = \\frac{工程量}{时间}" },
          {
            label: "合作",
            formula: "合作时间 = \\frac{剩余工程量}{两人效率和}",
          },
          {
            label: "总时间",
            formula: "总时间 = 先完成者单独做的时间 + 合作收尾时间",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "分工三步",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "① 分别求两人在两个项目上的效率（或时间比）。",
              },
            ],
          },
          {
            content: [
              {
                text: "② 按比较优势分配：各自先做更擅长的项目。",
              },
            ],
          },
          {
            content: [
              {
                text: "③ 先完成的人转到另一项，用剩余量÷合作效率求收尾时间。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：工匠、道路与粉刷、两案件",
        subtitle: "先分工，再合作收尾",
      },
      inventoryQuestion("shuliang-c4-p2-q01"),
      inventoryQuestion("shuliang-c4-p2-q02"),
      inventoryQuestion("shuliang-c4-p2-q03"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "工匠题甲做完 A 后去帮乙做 B，不是两人从头一起做；最后 5 天是合作，不是甲单独做。",
          "警员题王警官两项都更快，但仍让王做甲、张做乙；张先做乙的 1/8，王做完甲后加入。",
        ),
      },
      pdfPage(p, 1, 32, "原稿 p.32：工匠分工、道路粉刷与警员例题"),
      pdfPage(p, 2, 33, "原稿 p.33：师徒配件与糖人订单例题"),
      ctaPanel(
        p,
        [{ label: "下一节：消除变化", targetPageId: "shuliang-c4-p3" }],
        ["下一页用「总效率不变」处理来回帮忙的机动单位。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c4-p3 · 消除变化与整体思维（pp.34–35）
// ---------------------------------------------------------------------------

function buildP3() {
  const p = "shuliang-c4-p3";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "消除变化与整体思维",
    subtitle: "第 4 讲 · 4.3 消除变化（原稿 pp.34–35）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "有的题变量太多，硬列方程很乱；办法是「消除一个变量」——假设效率不变、假设人数不变，把两种情况变成同一种口径。",
      "机动单位来回帮忙的题，则用整体思维：所有人始终都在工作，总效率不变。",
    ),
    sectionNav: sectionNav(p, [
      ["eliminate", "消除变化", block(p, 3)],
      ["whole", "整体思维", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q3", "例 3", `${p}-q03`],
      ["pdf", "原稿 pp.34–35", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、变量太多，就先消掉一个",
        subtitle: "假设效率不变、人数不变，构造可比情况",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "消除变化的两种用法",
        paragraphs: rt(
          "第一种：乙在合作时效率高 10%，先假设乙单独时也高 10%，把三段工作换成同一效率，再算比例。",
          "第二种：方案一前 1/3 人数少、后 2/3 人数翻倍；假设人数始终不翻倍，算出总时间变 5/3，再与方案二比。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "消除变化",
        items: [
          {
            label: "核心",
            formula: "假设某个变量不变，构造一个新情况，使两种情况可直接比较",
          },
          {
            label: "常见",
            formula: "效率不同 → 假设效率相同；人数变化 → 假设人数不变",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "整体思维：机动单位也不休息",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "来回帮忙的人没有停工，所以「总效率=所有人效率之和」始终不变。",
              },
            ],
          },
          {
            content: [
              {
                text: "总工程量÷总效率=总工期，再回推某人在各项目上的时间。",
              },
            ],
          },
          {
            content: [
              {
                text: "问「帮谁多少天」时，先算该项目的剩余量，再除以帮忙者效率。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：糖人、工程队、三个工程队",
        subtitle: "先消除变量，再整体看总效率",
      },
      inventoryQuestion("shuliang-c4-p3-q01"),
      inventoryQuestion("shuliang-c4-p3-q02"),
      inventoryQuestion("shuliang-c4-p3-q03"),
      inventoryQuestion("shuliang-c4-p3-q04"),
      inventoryQuestion("shuliang-c4-p3-q05"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "糖人题「人数加倍」只发生在后 2/3 时间；假设不翻倍后总时间变 5/3，不是 3 倍。",
          "工程队题乙单独 11 天要先按 +10% 折成 10 天；三段工作量分别占 1/4、1/2、1/4，不能直接按天数相加。",
        ),
      },
      pdfPage(p, 1, 34, "原稿 p.34：糖人订单与工程队任务例题"),
      pdfPage(p, 2, 35, "原稿 p.35：三个工程队与 K/L 仓库例题"),
      ctaPanel(
        p,
        [{ label: "下一节：效率增减与合作超时", targetPageId: "shuliang-c4-p4" }],
        ["最后一页：三种情况总工程量不变，合作超时 t²=a×b。"],
      ),
    ],
  };
}

// ---------------------------------------------------------------------------
// c4-p4 · 效率增减、合作超时（pp.36–39）
// ---------------------------------------------------------------------------

function buildP4() {
  const p = "shuliang-c4-p4";
  return {
    id: p,
    nodeId: `shuliang-${p}`,
    title: "效率增减、合作超时与代入验证",
    subtitle: "第 4 讲 · 4.4 效率增减与合作超时（原稿 pp.36–39）",
    accessLevel: "free",
    accessible: true,
    intro: rt(
      "效率增减题给两三种情况，总工程量不变；合作超时题给「合作按期、单独超时」，核心式是 t²=a×b。",
      "两类题都不需要复杂技巧，关键是给一个效率赋值、把未知数压到一个。",
    ),
    sectionNav: sectionNav(p, [
      ["change", "效率增减", block(p, 3)],
      ["overtime", "合作超时", block(p, 4)],
      ["q1", "例 1", `${p}-q01`],
      ["q4", "例 4", `${p}-q04`],
      ["pdf", "原稿 pp.36–39", `${p}-pdf-01`],
    ]),
    blocks: [
      {
        id: block(p, 1),
        type: "section-heading",
        title: "一、效率增减：总工程量不变",
        subtitle: "给一个效率赋值 1，减少未知数",
      },
      {
        id: block(p, 2),
        type: "prose",
        title: "三种情况怎么列",
        paragraphs: rt(
          "甲、乙合作 x 天；甲增产 50% 提前 2 天；乙增产 300% 提前 4 天。三种情况总工程量相同，分别列出「效率×时间」即可。",
          "不要给两个企业都设未知数；令乙效率=1，甲效率=a，计算量立刻降下来。",
        ),
      },
      {
        id: block(p, 3),
        type: "formula",
        title: "效率增减",
        items: [
          {
            label: "不变量",
            formula: "总工程量 = 效率 \\times 时间（三种情况相等）",
          },
          {
            label: "赋值",
            formula: "令其中一个效率 = 1，另一个设为 a",
          },
        ],
      },
      {
        id: block(p, 4),
        type: "key-point",
        title: "合作超时：t²=a×b",
        revealVariant: "list",
        points: [
          {
            content: [
              {
                text: "合作 t 小时按期完成；甲单独超 a 小时，乙单独超 b 小时。",
              },
            ],
          },
          {
            content: [
              {
                text: "结论：t²=a×b；a、b 是「超出的天数」，不是效率。",
              },
            ],
          },
          {
            content: [
              {
                text: "相遇问题同构：相遇用时²=甲超时×乙超时。",
              },
            ],
          },
        ],
      },
      {
        id: block(p, 5),
        type: "section-heading",
        title: "二、例题：两企业、增加人、工期、相遇",
        subtitle: "先赋值，再列总工程量相等",
      },
      inventoryQuestion("shuliang-c4-p4-q01"),
      inventoryQuestion("shuliang-c4-p4-q02"),
      inventoryQuestion("shuliang-c4-p4-q03"),
      inventoryQuestion("shuliang-c4-p4-q04"),
      inventoryQuestion("shuliang-c4-p4-q05"),
      inventoryQuestion("shuliang-c4-p4-q06"),
      inventoryQuestion("shuliang-c4-p4-q07"),
      {
        id: block(p, 6),
        type: "tip",
        variant: "warning",
        title: "本页易错点",
        content: rt(
          "乙增产 300% 是变为 4 倍，不是 3 倍；人数向上取整，27.7 人要取 28 人。",
          "合作超时公式里的 a、b 是超期天数；相遇题中 8、18 是相遇后继续走的时间，不是全程时间。",
        ),
      },
      pdfPage(p, 1, 36, "原稿 p.36：两企业效率与增加施工人员例题"),
      pdfPage(p, 2, 37, "原稿 p.37：蚂蚁路程与合作超时公式"),
      pdfPage(p, 3, 38, "原稿 p.38：轨道检修、相遇与难题"),
      pdfPage(p, 4, 39, "原稿 p.39：整数假设代入与轨道检修重复题"),
      ctaPanel(
        p,
        [{ label: "第 4 讲课后作业：工程问题强化（15 题）", targetPageId: "shuliang-c4-p5" }],
        ["完成 15 道工程强化作业巩固相对优势分工与牛吃草，再进入第 5 讲行程问题（一）。"],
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
