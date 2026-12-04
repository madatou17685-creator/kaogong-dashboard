/**
 * 数量关系（小P）· 作者稿构建（M17.1）
 *
 * 用法：
 *   npm run tutorial:build:shuliang -- --page shuliang-c1-p0
 *   npm run tutorial:build:shuliang -- --all
 *   npm run tutorial:build:shuliang -- --all --dry-run
 *
 * 输入：content/shuliang/src/*.json（作者稿，允许 answerVerified / answerSource）
 * 输出：content/shuliang/pages/*.json（纯 RawPage）、outline.json、manifest.json
 *
 * 目录一次写全 48 页（任务书 §5.2）；本轮只导入第 1–4 讲 15 页，
 * 教程卡如实显示「已导入 X / 48」。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  TutorialCoverage,
  TutorialCoverageChapter,
  TutorialCoveragePage,
} from "@kg/tutorial";
import {
  BuildFailedError,
  printedPageSet,
  readSourcePages,
  runTutorialBuild,
} from "./lib/tutorial-build.ts";
import type {
  BuildPlanChapter,
  SourcePagesFile,
  TutorialBuildConfig,
} from "./lib/tutorial-build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "shuliang");
const MANIFEST_KEY = "shuliang/xiaop-18";

interface Args {
  all: boolean;
  page: string | null;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { all: false, page: null, dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") args.all = true;
    else if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--page") {
      const value = argv[index + 1];
      if (!value) throw new Error("--page 需要页面 id");
      args.page = value;
      index += 1;
    } else if (arg === "--tutorial") {
      const value = argv[index + 1];
      if (value !== "shuliang") throw new Error(`未知教程：${value}`);
      index += 1;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  if (!args.all && !args.page) {
    throw new Error("需要 --page <id> 或 --all");
  }
  return args;
}

/** 任务书 §5.2 · 48 页计划；id / 章归属不得改动 */
const PLAN: BuildPlanChapter[] = [
  {
    title: "第一讲 · 方程思维",
    pages: [
      { id: "shuliang-c1-p0", title: "导学：数量关系怎么考、18 讲怎么学" },
      { id: "shuliang-c1-p1", title: "方程思维总论：两类等量关系与构建方程" },
      { id: "shuliang-c1-p2", title: "鸡兔同笼：不设未知数的盈亏法" },
      { id: "shuliang-c1-p3", title: "不定方程：整数解、系数变化与选项验证" },
      { id: "shuliang-c1-p4", title: "非整数型不定方程：赋零法与整体关系" },
      { id: "shuliang-c1-p5", title: "课后作业：方程与不定方程强化（15 题）" },
    ],
  },
  {
    title: "第二讲 · 和差倍比",
    pages: [
      { id: "shuliang-c2-p1", title: "和差关系：和差公式与奇偶特性" },
      { id: "shuliang-c2-p2", title: "正比与反比：效率、时间、速度" },
      { id: "shuliang-c2-p3", title: "比例转化与通分：三者反比与比例统一" },
    ],
  },
  {
    title: "第三讲 · 经济利润",
    pages: [
      { id: "shuliang-c3-p1", title: "份数思想：折扣、利润率与成本" },
      { id: "shuliang-c3-p2", title: "和定积最：利润最大化与面积" },
      { id: "shuliang-c3-p3", title: "统筹规划与股份变化" },
      { id: "shuliang-c3-p4", title: "课后作业：经济利润与统筹极值（15 题）" },
    ],
  },
  {
    title: "第四讲 · 工程问题",
    pages: [
      { id: "shuliang-c4-p1", title: "牛吃草：初始量、净效率与检票口" },
      { id: "shuliang-c4-p2", title: "统筹规划：分工合作与相对优势" },
      { id: "shuliang-c4-p3", title: "消除变化与整体思维" },
      { id: "shuliang-c4-p4", title: "效率增减、合作超时与代入验证" },
      { id: "shuliang-c4-p5", title: "课后作业：工程问题与统筹合作（15 题）" },
    ],
  },
  {
    title: "第五讲 · 行程问题（一）",
    pages: [
      { id: "shuliang-c5-p1", title: "基础行程与相对运动：三量关系与相对速度" },
      { id: "shuliang-c5-p2", title: "相遇与追及：相对速度与多主体" },
      { id: "shuliang-c5-p3", title: "环形运动：同起点、不同起点与套圈" },
      { id: "shuliang-c5-p4", title: "流水行船与综合" },
      { id: "shuliang-c5-p5", title: "课后作业：行程（一）相遇追及与流水行船（15 题）" },
    ],
  },
  {
    title: "第六讲 · 行程问题（二）",
    pages: [
      { id: "shuliang-c6-p1", title: "火车过桥与等路程平均速度" },
      { id: "shuliang-c6-p2", title: "等路程平均速度与匀变速" },
      { id: "shuliang-c6-p3", title: "钟面问题与间歇运动" },
      { id: "shuliang-c6-p4", title: "发车间隔与换乘综合" },
      { id: "shuliang-c6-p5", title: "课后作业：行程（二）时钟、平均速度与发车（15 题）" },
    ],
  },
  {
    title: "第七讲 · 溶液问题",
    pages: [
      { id: "shuliang-c7-p1", title: "浓度三要素与蒸发加水" },
      { id: "shuliang-c7-p2", title: "溶液混合：线段混合与十字交叉" },
      { id: "shuliang-c7-p3", title: "反复操作与综合" },
      { id: "shuliang-c7-p4", title: "课后作业：溶液混合与反复操作（15 题）" },
    ],
  },
  {
    title: "第八讲 · 最值问题",
    pages: [
      { id: "shuliang-c8-p1", title: "抽屉原理与最不利构造" },
      { id: "shuliang-c8-p2", title: "构造数列" },
      { id: "shuliang-c8-p3", title: "多集合反向构造" },
      { id: "shuliang-c8-p4", title: "非典型最值：多集合、整数倍数与统筹" },
      { id: "shuliang-c8-p5", title: "课后作业：最值与容斥综合强化（20 题）" },
    ],
  },
  {
    title: "第九讲 · 排列组合（一）",
    pages: [
      { id: "shuliang-c9-p1", title: "计数规则：加法、乘法与排列组合公式" },
      { id: "shuliang-c9-p2", title: "分组分配与平均分堆" },
      { id: "shuliang-c9-p3", title: "捆绑法与反面思想" },
      { id: "shuliang-c9-p4", title: "环形排列与综合" },
      { id: "shuliang-c9-p5", title: "课后作业：排列组合（一）综合练习（15 题）" },
    ],
  },
  {
    title: "第十讲 · 排列组合（二）",
    pages: [
      { id: "shuliang-c10-p1", title: "插空法：不相邻问题" },
      { id: "shuliang-c10-p2", title: "同素分堆与隔板法" },
    ],
  },
  {
    title: "第十一讲 · 排列组合（三）",
    pages: [
      { id: "shuliang-c11-p1", title: "定序、多面手与循环赛" },
      { id: "shuliang-c11-p2", title: "循环赛、错位与涂色" },
      { id: "shuliang-c11-p3", title: "涂色、递推与最短路径" },
    ],
  },
  {
    title: "第十二讲 · 概率问题",
    pages: [
      { id: "shuliang-c12-p1", title: "古典概率：给情况求概率" },
      { id: "shuliang-c12-p2", title: "条件概率与独立事件" },
      { id: "shuliang-c12-p3", title: "给概率求概率与几何概率" },
      { id: "shuliang-c12-p4", title: "概率与排列组合、倒推" },
      { id: "shuliang-c12-p5", title: "概率综合与易错点" },
    ],
  },
  {
    title: "第十三讲 · 周期问题",
    pages: [
      { id: "shuliang-c13-p1", title: "周期与余数：完整周期与余数时间" },
      { id: "shuliang-c13-p2", title: "日期与星期问题" },
      { id: "shuliang-c13-p3", title: "周期容斥与交替工作" },
      { id: "shuliang-c13-p4", title: "方阵与规律型周期" },
    ],
  },
  {
    title: "第十四讲 · 平面几何（一）",
    pages: [
      { id: "shuliang-c14-p1", title: "基础几何与勾股定理：角度、特殊三角与常用勾股数" },
      { id: "shuliang-c14-p2", title: "三角形相似：平行线、梯形调和与子母角" },
      { id: "shuliang-c14-p3", title: "射影定理与将军饮马：垂线比例与镜像最短路径" },
      { id: "shuliang-c14-p4", title: "线圆相切：切线垂直半径、捆扎绳长与绕岛航线" },
    ],
  },
  {
    title: "第十五讲 · 平面几何（二）",
    pages: [
      { id: "shuliang-c15-p1", title: "基础面积、相似面积比与「拉窗帘」等积变形" },
      { id: "shuliang-c15-p2", title: "正弦面积定理：共角与互补角面积比" },
      { id: "shuliang-c15-p3", title: "蝴蝶定理：对角乘积相等与梯形平方比" },
      { id: "shuliang-c15-p4", title: "面积割补、圆弧容斥与 π「种族隔离」" },
    ],
  },
  {
    title: "第十六讲 · 立体几何",
    pages: [
      { id: "shuliang-c16-p1", title: "立体基础公式与体积问题：比例关系与球方互切" },
      { id: "shuliang-c16-p2", title: "立体相似问题：表面积平方与体积立方放缩" },
      { id: "shuliang-c16-p3", title: "表面积计算：挖孔、切分与重拼最值" },
      { id: "shuliang-c16-p4", title: "立体展开最短、撑角变形与球截面问题" },
    ],
  },
  {
    title: "第十七讲 · 特殊题型",
    pages: [
      { id: "shuliang-c17-p1", title: "魔方染色切割、称硬币三分法与空瓶换酒" },
      { id: "shuliang-c17-p2", title: "两两称重、货物集中与轮流取物必胜（巴什博弈）" },
      { id: "shuliang-c17-p3", title: "联通路径最短与分段折返搬运问题" },
    ],
  },
  {
    title: "第十八讲 · 数字推理",
    pages: [
      { id: "shuliang-c18-p1", title: "数推基本规律与多级数列：作差、作和、作商与作积" },
      { id: "shuliang-c18-p2", title: "分组数列（一）：机械划分、小数点、根号与分式" },
      { id: "shuliang-c18-p3", title: "分组数列（二）：幂次、幂次修正与因式分解" },
      { id: "shuliang-c18-p4", title: "递推数列、数推十条思路总结与「奇怪」数推" },
    ],
  },
  {
    title: "广东省考近 5 年真题复盘（2022–2026）",
    pages: [
      { id: "shuliang-c19-p0", title: "广东近 5 年考情与题型频次地图（61 题）" },
      { id: "shuliang-c19-p1", title: "广东真题 · 方程、整除与和差倍比（17 题）" },
      { id: "shuliang-c19-p2", title: "广东真题 · 经济利润与统筹优化（6 题）" },
      { id: "shuliang-c19-p3", title: "广东真题 · 工程问题与牛吃草（4 题）" },
      { id: "shuliang-c19-p4", title: "广东真题 · 行程问题与时钟（8 题）" },
      { id: "shuliang-c19-p5", title: "广东真题 · 最值、容斥与周期植树（10 题）" },
      { id: "shuliang-c19-p6", title: "广东真题 · 排列组合与概率（10 题）" },
      { id: "shuliang-c19-p7", title: "广东真题 · 平面几何与立体几何（6 题）" },
    ],
  },
];

interface InventoryExample {
  label: string;
  title: string;
  id: string | null;
  selected: boolean;
  status: string;
  reason?: string;
}

interface InventoryFile {
  selection: { uniqueExamples: number };
  pageAudit: Array<{
    printedPage: number;
    chapter: number;
    examples: InventoryExample[];
  }>;
  questions: Array<{ id: string; tutorialBlockId: string }>;
}

/**
 * 生成 coverage.json（M56.1）。
 *
 * 口径：
 *  - 逐页以 source-pages.json 的 1–144 印刷页为准；
 *  - pageId 由已构建页面的 pdf-page.pageNumber 反查，一页只能归属一个教程页；
 *  - imported 只数 verified；deferred 只数 catalogued；needs-review / duplicate 单列。
 */
function writeCoverage(sourcePages: SourcePagesFile): void {
  const inventoryPath = path.join(CONTENT_DIR, "question-inventory.json");
  if (!existsSync(inventoryPath)) {
    throw new Error("coverage: 缺少 question-inventory.json");
  }
  const inventory = JSON.parse(
    readFileSync(inventoryPath, "utf8"),
  ) as InventoryFile;
  const blockIdByInventoryId = new Map(
    inventory.questions.map((question) => [
      question.id,
      question.tutorialBlockId,
    ]),
  );

  const pagesById = new Map<
    string,
    { blocks: Array<{ type: string; pageNumber?: number }> }
  >();
  for (const chapter of PLAN) {
    for (const page of chapter.pages) {
      const file = path.join(CONTENT_DIR, "pages", `${page.id}.json`);
      if (!existsSync(file)) {
        throw new Error(`coverage: 页面未构建 ${page.id}`);
      }
      pagesById.set(
        page.id,
        JSON.parse(readFileSync(file, "utf8")) as {
          blocks: Array<{ type: string; pageNumber?: number }>;
        },
      );
    }
  }

  const pageIdByPrinted = new Map<number, string>();
  for (const [pageId, page] of pagesById) {
    for (const block of page.blocks) {
      if (block.type !== "pdf-page" || typeof block.pageNumber !== "number") {
        continue;
      }
      if (pageIdByPrinted.has(block.pageNumber)) {
        throw new Error(
          `coverage: 原稿 p.${block.pageNumber} 被多个教程页引用`,
        );
      }
      pageIdByPrinted.set(block.pageNumber, pageId);
    }
  }

  const auditByPrinted = new Map(
    inventory.pageAudit.map((entry) => [entry.printedPage, entry]),
  );
  const ordered = sourcePages.pages
    .map((entry) => {
      if (
        typeof entry.printedPage !== "number" ||
        !Number.isInteger(entry.printedPage)
      ) {
        throw new Error("coverage: source-pages.json 存在非整数 printedPage");
      }
      if (typeof entry.chapter !== "number") {
        throw new Error(
          `coverage: p.${entry.printedPage} 缺少 chapter`,
        );
      }
      if (typeof entry.topic !== "string" || entry.topic.trim().length === 0) {
        throw new Error(
          `coverage: p.${entry.printedPage} 缺少 topic`,
        );
      }
      return {
        printedPage: entry.printedPage,
        chapter: entry.chapter,
        topic: entry.topic,
      };
    })
    .sort((a, b) => a.printedPage - b.printedPage);

  const pages: TutorialCoveragePage[] = ordered.map((entry) => {
    const audit = auditByPrinted.get(entry.printedPage);
    if (!audit) {
      throw new Error(`coverage: pageAudit 缺少 p.${entry.printedPage}`);
    }
    const pageId = pageIdByPrinted.get(entry.printedPage);
    if (!pageId) {
      throw new Error(`coverage: 原稿 p.${entry.printedPage} 没有归属页面`);
    }
    const items = audit.examples.map((example) => {
      if (example.selected) {
        const blockId = example.id
          ? blockIdByInventoryId.get(example.id)
          : undefined;
        if (!blockId) {
          throw new Error(
            `coverage: ${example.id ?? example.title} 缺少 tutorialBlockId`,
          );
        }
        return {
          label: example.label,
          title: example.title,
          status: "verified" as const,
          blockId,
        };
      }
      return {
        label: example.label,
        title: example.title,
        status:
          example.status as TutorialCoveragePage["items"][number]["status"],
        ...(example.reason ? { reason: example.reason } : {}),
      };
    });
    return {
      printedPage: entry.printedPage,
      chapter: entry.chapter,
      topic: entry.topic,
      pageId,
      examples: items.length,
      imported: items.filter((item) => item.status === "verified").length,
      deferred: items.filter((item) => item.status === "catalogued").length,
      items,
    };
  });

  const chapterNumbers = [
    ...new Set(ordered.map((entry) => entry.chapter)),
  ].sort((a, b) => a - b);
  const chapters: TutorialCoverageChapter[] = chapterNumbers.map((chapter) => {
    const chapterPages = pages.filter((page) => page.chapter === chapter);
    return {
      chapter,
      topic: chapterPages[0]?.topic ?? "",
      fromPage: Math.min(...chapterPages.map((page) => page.printedPage)),
      toPage: Math.max(...chapterPages.map((page) => page.printedPage)),
      examples: chapterPages.reduce((sum, page) => sum + page.examples, 0),
      imported: chapterPages.reduce((sum, page) => sum + page.imported, 0),
      deferred: chapterPages.reduce((sum, page) => sum + page.deferred, 0),
    };
  });

  const imported = pages.reduce((sum, page) => sum + page.imported, 0);
  const totals: TutorialCoverage["totals"] = {
    records: pages.reduce((sum, page) => sum + page.examples, 0),
    uniqueExamples: inventory.selection.uniqueExamples,
    imported,
    deferred: pages.reduce((sum, page) => sum + page.deferred, 0),
    needsReview: pages.reduce(
      (sum, page) =>
        sum +
        page.items.filter((item) => item.status === "needs-review").length,
      0,
    ),
    duplicate: pages.reduce(
      (sum, page) =>
        sum + page.items.filter((item) => item.status === "duplicate").length,
      0,
    ),
    coveragePct:
      inventory.selection.uniqueExamples > 0
        ? Math.round(
            (imported / inventory.selection.uniqueExamples) * 1000,
          ) / 10
        : 0,
  };

  const coverage: TutorialCoverage = {
    tutorialKey: "shuliang",
    generatedAt: new Date().toISOString(),
    printedPages: pages.length,
    totals,
    chapters,
    pages,
  };
  writeFileSync(
    path.join(CONTENT_DIR, "coverage.json"),
    `${JSON.stringify(coverage, null, 2)}\n`,
    "utf8",
  );
  console.log(
    `[coverage] ${pages.length} 页 / ${totals.records} 条记录 / 导入 ${totals.imported} / 未导入 ${totals.deferred} / 覆盖率 ${totals.coveragePct}%`,
  );
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^shuliang-c(?:[1-9]|1[0-9])-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 4,
      tutorialKey: "shuliang",
      title: "数量关系（小P）",
      subtitle: "数量关系 · 18 讲 + 广东省考近 5 年真题",
      description:
        "小P 数量关系理论课：18 讲结构化讲义（含数推）+ 8 套课后作业 + 2022–2026 广东省考近 5 年数学运算真题复盘（61 题）。",
      categoryCode: "shuliang",
    },
    sourceLabel:
      "小P 数量关系理论课笔记 1–18 与课后作业 + 【2022-2026】广东省考近 5 年数量关系真题复盘（本地 PDF，仅个人本地学习，不公开、不分发）",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "shuliang-c1-p0",
    pageNumbers: printedPageSet(sourcePages),
    idHint: "shuliang-c{讲}-p{页}（讲 1–19）",
    tutorialKey: "shuliang",
    enhancementsDir: path.join(ROOT, "content-enhancements", "shuliang"),
  };

  try {
    runTutorialBuild(config, args);
    if (args.all && !args.dryRun) writeCoverage(sourcePages);
  } catch (error) {
    if (error instanceof BuildFailedError) {
      console.error("构建失败，作者稿未通过质量门禁：");
      for (const problem of error.problems) console.error(`  ✗ ${problem}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

main();
