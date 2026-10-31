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
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BuildFailedError,
  printedPageSet,
  readSourcePages,
  runTutorialBuild,
} from "./lib/tutorial-build.ts";
import type {
  BuildPlanChapter,
  TutorialBuildConfig,
} from "./lib/tutorial-build.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "shuliang");
const MANIFEST_KEY = "shuliang/xiaop-13";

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
      { id: "shuliang-c1-p0", title: "导学：数量关系怎么考、13 讲怎么学" },
      { id: "shuliang-c1-p1", title: "方程思维总论：两类等量关系与构建方程" },
      { id: "shuliang-c1-p2", title: "鸡兔同笼：不设未知数的盈亏法" },
      { id: "shuliang-c1-p3", title: "不定方程：整数解、系数变化与选项验证" },
      { id: "shuliang-c1-p4", title: "非整数型不定方程：赋零法与整体关系" },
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
    ],
  },
  {
    title: "第四讲 · 工程问题",
    pages: [
      { id: "shuliang-c4-p1", title: "牛吃草：初始量、净效率与检票口" },
      { id: "shuliang-c4-p2", title: "统筹规划：分工合作与相对优势" },
      { id: "shuliang-c4-p3", title: "消除变化与整体思维" },
      { id: "shuliang-c4-p4", title: "效率增减、合作超时与代入验证" },
    ],
  },
  {
    title: "第五讲 · 行程问题（一）",
    pages: [
      { id: "shuliang-c5-p1", title: "基础行程与相对运动：三量关系与相对速度" },
      { id: "shuliang-c5-p2", title: "相遇与追及：相对速度与多主体" },
      { id: "shuliang-c5-p3", title: "环形运动：同起点、不同起点与套圈" },
      { id: "shuliang-c5-p4", title: "流水行船与综合" },
    ],
  },
  {
    title: "第六讲 · 行程问题（二）",
    pages: [
      { id: "shuliang-c6-p1", title: "火车过桥与等路程平均速度" },
      { id: "shuliang-c6-p2", title: "等路程平均速度与匀变速" },
      { id: "shuliang-c6-p3", title: "钟面问题与间歇运动" },
      { id: "shuliang-c6-p4", title: "发车间隔与换乘综合" },
    ],
  },
  {
    title: "第七讲 · 溶液问题",
    pages: [
      { id: "shuliang-c7-p1", title: "浓度三要素与蒸发加水" },
      { id: "shuliang-c7-p2", title: "溶液混合：线段混合与十字交叉" },
      { id: "shuliang-c7-p3", title: "反复操作与综合" },
    ],
  },
  {
    title: "第八讲 · 最值问题",
    pages: [
      { id: "shuliang-c8-p1", title: "抽屉原理与最不利构造" },
      { id: "shuliang-c8-p2", title: "构造数列" },
      { id: "shuliang-c8-p3", title: "多集合反向构造" },
      { id: "shuliang-c8-p4", title: "非典型最值：多集合、整数倍数与统筹" },
    ],
  },
  {
    title: "第九讲 · 排列组合（一）",
    pages: [
      { id: "shuliang-c9-p1", title: "计数规则：加法、乘法与排列组合公式" },
      { id: "shuliang-c9-p2", title: "分组分配与平均分堆" },
      { id: "shuliang-c9-p3", title: "捆绑法与反面思想" },
      { id: "shuliang-c9-p4", title: "环形排列与综合" },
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
];

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const sourcePages = readSourcePages(CONTENT_DIR);
  const config: TutorialBuildConfig = {
    contentDir: CONTENT_DIR,
    idPattern: /^shuliang-c(?:[1-9]|1[0-3])-p\d+$/u,
    plan: PLAN,
    meta: {
      id: 4,
      tutorialKey: "shuliang",
      title: "数量关系（小P）",
      subtitle: "数量关系 · 13 讲",
      description:
        "小P 数量关系理论课：13 讲结构化讲义 + 原稿批注 + 互动例题。",
      categoryCode: "shuliang",
    },
    sourceLabel:
      "小P 数量关系理论课笔记 1–13（本地 PDF，仅个人本地学习，不公开、不分发）",
    manifestTutorialKey: MANIFEST_KEY,
    defaultPageId: "shuliang-c1-p0",
    pageNumbers: printedPageSet(sourcePages),
    idHint: "shuliang-c{讲}-p{页}（讲 1–13）",
    tutorialKey: "shuliang",
  };

  try {
    runTutorialBuild(config, args);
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
